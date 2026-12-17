import {
  getDadosSimulacaoWriteback,
  getOrCreateIntegracaoShopee,
  registrarLogIntegracao,
} from "../db";

// ═══════════════════════════════════════════════════════════════════════════
// WRITE-BACK SHOPEE — FASE 0: SIMULAÇÃO (de-para aprovado em 17/12/2026)
// ═══════════════════════════════════════════════════════════════════════════
// Este módulo NUNCA escreve na Shopee: não há update_stock/update_price no
// client e a fase 0 não os cria. Ele lê o espelho (anuncio_variacoes) e o
// físico (estoque/produtos), calcula o que o write-back FARIA e registra a
// decisão em logs_integracao:
//   - shopee.writeback.estoque.simulacao
//   - shopee.writeback.preco.simulacao
// As fases 1/2 reaproveitam este cálculo e ligam a escrita pelos kill
// switches abaixo — hoje apenas constantes desligadas, sem nenhuma chamada
// real pendurada nelas.
// ═══════════════════════════════════════════════════════════════════════════

// ─── CONFIGURAÇÃO (defaults do desenho — o Lucas ajusta os valores ────────
// ─── AQUI quando decidir, sem tocar na lógica) ────────────────────────────
export const WRITEBACK_PROFUNDIDADE_PADRAO = 1000; // P: profundidade alvo da vitrine
export const WRITEBACK_TETO_GLOBAL = 1000; // teto absoluto: V nunca passa daqui
export const WRITEBACK_PRECO_LIMITE_AUTO_PCT = 10; // |Δ%| acima disto → cairia em confirmação
export const WRITEBACK_PRECO_MARGEM_MINIMA_PCT = 0; // piso: preço efetivo >= custo total × (1 + margem)
// Kill switches das fases futuras (fase 0 não escreve NADA, com ou sem flag):
export const WRITEBACK_ESTOQUE_ATIVO = false;
export const WRITEBACK_PRECO_ATIVO = false;

// ─── Tipos ──────────────────────────────────────────────────────────────────
export type SituacaoWriteback =
  | "ok" // dentro das travas: a escrita aconteceria direto
  | "confirmacao" // só aconteceria com confirmação do Lucas/admin
  | "bloqueado" // a escrita NÃO aconteceria (trava dura)
  | "sem_vinculo" // variação sem produtoId: fora do write-back
  | "fora"; // produto inativo/insumo/embalagem: fora do write-back

export interface LinhaSimulacaoWriteback {
  variacaoId: number;
  itemId: number;
  modelId: number;
  anuncioNome: string;
  variacaoNome: string | null;
  sku: string | null;
  produtoId: number | null;
  produtoNome: string | null;
  isKit: boolean;
  // Estoque
  fisico: number | null; // F efetivo (kit: mínimo dos componentes); null = fora/sem vínculo
  fisicoNegativo: boolean;
  vitrineAtual: number; // espelho: anuncio_variacoes.estoqueVendedor
  vitrineCalculada: number | null; // V pela fórmula; null = fora/sem vínculo
  situacaoEstoque: SituacaoWriteback;
  motivoEstoque: string | null;
  // Preço
  listaAtual: number | null; // espelho: precoOriginal (original_price de hoje)
  precoListaShopee: number | null; // campo-fonte do ERP
  deltaPrecoPct: number | null; // (listaERP − listaAtual) / listaAtual × 100
  situacaoPreco: SituacaoWriteback;
  motivoPreco: string | null;
}

export interface ResumoSimulacaoWriteback {
  totalVariacoes: number;
  vinculadas: number;
  semVinculo: number;
  estoqueDivergentes: number; // geraram (ou gerariam) log de estoque
  estoqueSemMudanca: number; // anti-flapping: calculado = espelho, sem log
  precoDivergentes: number; // geraram (ou gerariam) log de preço
  precoSemMudanca: number;
  precoConfirmacao: number;
  precoBloqueados: number;
}

export interface ResultadoSimulacaoWriteback {
  resumo: ResumoSimulacaoWriteback;
  linhas: LinhaSimulacaoWriteback[];
}

const numDec = (v: string | number | null | undefined): number | null =>
  v === null || v === undefined || v === "" ? null : Number(v);
const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;

/**
 * Roda a simulação do write-back sobre TODO o espelho Shopee.
 *
 * - `registrarLogs: false` → só calcula e devolve as linhas (é o que a tela
 *   usa: números sempre frescos, sem poluir o Registo de Sincronizações).
 * - `registrarLogs: true` → além de calcular, grava 1 log por decisão
 *   divergente (estoque e/ou preço) + é o modo da rodada oficial (botão
 *   "Rodar simulação" e reconciliação no fim da sync de produtos).
 *
 * Anti-flapping: calculado igual ao espelho → não loga, só conta no resumo.
 * NENHUMA chamada à Shopee é feita aqui — nem de leitura.
 */
export async function simularWritebackShopee(opcoes?: {
  registrarLogs?: boolean;
  origem?: "manual" | "sync_produtos" | "tela";
}): Promise<ResultadoSimulacaoWriteback> {
  const registrarLogs = opcoes?.registrarLogs ?? false;
  const origem = opcoes?.origem ?? "tela";
  const P = Math.min(WRITEBACK_PROFUNDIDADE_PADRAO, WRITEBACK_TETO_GLOBAL);

  const { variacoes, componentes, estoques } = await getDadosSimulacaoWriteback();

  const mapaEstoque = new Map<number, number>(
    estoques.map((e) => [e.produtoId, e.quantidadeDisponivel]),
  );
  const mapaComponentes = new Map<number, { componenteProdutoId: number; quantidade: number }[]>();
  for (const c of componentes) {
    const lista = mapaComponentes.get(c.kitProdutoId) ?? [];
    lista.push({ componenteProdutoId: c.componenteProdutoId, quantidade: c.quantidade });
    mapaComponentes.set(c.kitProdutoId, lista);
  }

  // Físico efetivo do produto: kit deriva dos componentes (mínimo de
  // piso(estoque_componente / qtd_no_kit)); kit sem componente cadastrado
  // cai para o estoque do próprio produto (normalmente 0) e a tela o
  // sinaliza com isKit para conferência do cadastro.
  const fisicoEfetivo = (produtoId: number, isKit: boolean): number => {
    if (!isKit) return mapaEstoque.get(produtoId) ?? 0;
    const comps = mapaComponentes.get(produtoId) ?? [];
    if (comps.length === 0) return mapaEstoque.get(produtoId) ?? 0;
    return Math.min(
      ...comps.map((c) =>
        Math.floor((mapaEstoque.get(c.componenteProdutoId) ?? 0) / Math.max(1, c.quantidade)),
      ),
    );
  };

  const linhas: LinhaSimulacaoWriteback[] = [];
  const resumo: ResumoSimulacaoWriteback = {
    totalVariacoes: variacoes.length,
    vinculadas: 0,
    semVinculo: 0,
    estoqueDivergentes: 0,
    estoqueSemMudanca: 0,
    precoDivergentes: 0,
    precoSemMudanca: 0,
    precoConfirmacao: 0,
    precoBloqueados: 0,
  };

  // Logs da rodada (só preenchido se registrarLogs) — mesmo padrão do
  // registrarPushShopee: integração Shopee + try/catch por gravação, para
  // uma falha de log nunca derrubar quem chamou (sync/botão).
  let integracaoId: number | null = null;
  const logar = async (
    evento: string,
    status: "sucesso" | "erro" | "aviso",
    mensagem: string,
  ): Promise<void> => {
    if (!registrarLogs) return;
    try {
      if (integracaoId === null) {
        integracaoId = (await getOrCreateIntegracaoShopee()).id;
      }
      await registrarLogIntegracao({
        integracaoId,
        evento: evento.slice(0, 150),
        status,
        mensagem: mensagem.slice(0, 2000),
        registrosProcessados: 1,
      });
    } catch (erro) {
      console.error("[writeback simulacao] Falha ao gravar log:", erro);
    }
  };

  for (const v of variacoes) {
    const linha: LinhaSimulacaoWriteback = {
      variacaoId: v.variacaoId,
      itemId: v.itemId,
      modelId: v.modelId,
      anuncioNome: v.anuncioNome,
      variacaoNome: v.variacaoNome,
      sku: v.sku,
      produtoId: v.produtoId,
      produtoNome: v.produtoNome,
      isKit: Boolean(v.isKit),
      fisico: null,
      fisicoNegativo: false,
      vitrineAtual: v.estoqueVendedor,
      vitrineCalculada: null,
      situacaoEstoque: "sem_vinculo",
      motivoEstoque: null,
      listaAtual: numDec(v.precoOriginal),
      precoListaShopee: numDec(v.precoListaShopee),
      deltaPrecoPct: null,
      situacaoPreco: "sem_vinculo",
      motivoPreco: null,
    };

    // ── Fora do write-back: sem vínculo, produto inativo, insumo ou
    //    embalagem. A linha aparece na tela (pendência visível), mas nunca
    //    gera log nem escrita.
    if (v.produtoId === null) {
      linha.motivoEstoque = "Variação sem produto físico vinculado (produtoId nulo).";
      linha.motivoPreco = linha.motivoEstoque;
      resumo.semVinculo += 1;
      linhas.push(linha);
      continue;
    }
    if (v.produtoAtivo === false || v.isInsumo || v.isEmbalagem) {
      linha.situacaoEstoque = "fora";
      linha.situacaoPreco = "fora";
      linha.motivoEstoque = v.produtoAtivo === false
        ? "Produto físico inativo."
        : "Produto é insumo/embalagem — fora do write-back.";
      linha.motivoPreco = linha.motivoEstoque;
      linhas.push(linha);
      continue;
    }
    resumo.vinculadas += 1;

    // ── ESTOQUE: F > 0 → V = P; F <= 0 → V = 0 ───────────────────────────
    let F = fisicoEfetivo(v.produtoId, Boolean(v.isKit));
    if (F < 0) {
      linha.fisicoNegativo = true; // negativo trata como 0 + aviso
      F = 0;
    }
    linha.fisico = F;
    const V = F > 0 ? P : 0;
    linha.vitrineCalculada = V;
    linha.situacaoEstoque = "ok";
    if (V !== v.estoqueVendedor) {
      resumo.estoqueDivergentes += 1;
      await logar(
        "shopee.writeback.estoque.simulacao",
        linha.fisicoNegativo ? "aviso" : "sucesso",
        `SIMULAÇÃO (fase 0 — nada foi escrito na Shopee): faria update_stock ` +
          `item_id=${v.itemId} model_id=${v.modelId} SKU ${v.sku ?? "—"}: ` +
          `vitrine (seller_stock) ${v.estoqueVendedor} → ${V}. ` +
          `Físico F=${F} (produto #${v.produtoId} ${v.produtoNome ?? ""}${v.isKit ? ", kit pelo mínimo dos componentes" : ""}), ` +
          `profundidade P=${P}. Origem: ${origem}.` +
          (linha.fisicoNegativo ? " ATENÇÃO: físico estava negativo — tratado como 0." : ""),
      );
    } else {
      resumo.estoqueSemMudanca += 1;
    }

    // ── PREÇO: fonte = precoListaShopee; alvo = original_price ──────────
    const listaAtual = linha.listaAtual;
    const listaNova = linha.precoListaShopee;
    const custoTotal =
      (numDec(v.custoProduto) ?? 0) + (numDec(v.custoInsumos) ?? 0) + (numDec(v.custoOutros) ?? 0);

    if (listaNova === null) {
      linha.situacaoPreco = "bloqueado";
      linha.motivoPreco = "precoListaShopee não semeado — conferir a aplicação do add-preco-lista-shopee.sql.";
      resumo.precoBloqueados += 1;
    } else if (listaAtual === null || listaAtual <= 0) {
      // Sem preço no espelho não há Δ a calcular (variação nova/estranha):
      // nada a simular nesta rodada; a próxima sync de produtos resolve.
      linha.situacaoPreco = "ok";
      linha.motivoPreco = "Sem precoOriginal no espelho — nada a comparar nesta rodada.";
    } else {
      const delta = ((listaNova - listaAtual) / listaAtual) * 100;
      linha.deltaPrecoPct = Math.round(delta * 100) / 100;

      if (listaNova <= 0) {
        linha.situacaoPreco = "bloqueado";
        linha.motivoPreco = "Preço de lista inválido (≤ 0).";
      } else if (listaNova >= listaAtual * 10 || listaNova <= listaAtual / 10) {
        linha.situacaoPreco = "bloqueado";
        linha.motivoPreco = "Variação de ordem de grandeza (×10/÷10) — provável erro de digitação.";
      } else {
        // Piso de margem: preço efetivo = lista menos o maior desconto
        // conhecido do anúncio (descontoMaxPct do espelho).
        const descontoMax = v.descontoMaxPct ?? 0;
        const efetivo = listaNova * (1 - descontoMax / 100);
        const piso = custoTotal * (1 + WRITEBACK_PRECO_MARGEM_MINIMA_PCT / 100);
        if (custoTotal > 0 && efetivo < piso) {
          linha.situacaoPreco = "bloqueado";
          linha.motivoPreco =
            `Abaixo do piso de margem: efetivo estimado ${brl(efetivo)} ` +
            `(lista ${brl(listaNova)} − desconto máx. do anúncio ${descontoMax}%) ` +
            `< custo total ${brl(custoTotal)}.`;
        } else if (Math.abs(delta) > WRITEBACK_PRECO_LIMITE_AUTO_PCT) {
          linha.situacaoPreco = "confirmacao";
          linha.motivoPreco =
            `Variação de ${pct(delta)} acima do limite automático de ${WRITEBACK_PRECO_LIMITE_AUTO_PCT}% — cairia em confirmação.`;
        } else if (v.temDesconto && delta !== 0) {
          linha.situacaoPreco = "confirmacao";
          linha.motivoPreco = "Anúncio em promoção ativa (janela de promoção) — mudança de lista só com confirmação.";
        } else {
          linha.situacaoPreco = "ok";
          if (custoTotal <= 0) {
            linha.motivoPreco = "Custo não cadastrado — piso de margem não validado.";
          }
        }
      }

      if (linha.situacaoPreco === "bloqueado") resumo.precoBloqueados += 1;
      if (linha.situacaoPreco === "confirmacao") resumo.precoConfirmacao += 1;

      if (delta !== 0) {
        resumo.precoDivergentes += 1;
        await logar(
          "shopee.writeback.preco.simulacao",
          linha.situacaoPreco === "bloqueado"
            ? "erro"
            : linha.situacaoPreco === "confirmacao"
              ? "aviso"
              : "sucesso",
          `SIMULAÇÃO (fase 0 — nada foi escrito na Shopee): faria update_price ` +
            `item_id=${v.itemId} model_id=${v.modelId} SKU ${v.sku ?? "—"}: ` +
            `original_price ${brl(listaAtual)} → ${brl(listaNova)} (${pct(delta)}). ` +
            `Situação: ${linha.situacaoPreco}${linha.motivoPreco ? ` — ${linha.motivoPreco}` : ""} ` +
            `Origem: ${origem}.`,
        );
      } else {
        resumo.precoSemMudanca += 1;
      }
    }

    linhas.push(linha);
  }

  return { resumo, linhas };
}
