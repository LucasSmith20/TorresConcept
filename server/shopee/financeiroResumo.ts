// FASE 2 — Resumo financeiro por produto/SKU (Shopee).
// Agrega somente dados reais de pedido_financeiro + itens_pedido + produtos.
// Custo unitário do SKU = produtos.custoProduto + custoInsumos + custoOutros
// (a mesma fórmula da tela de Produtos). Sem custo cadastrado (total 0), a
// margem não é calculada: a tela mostra "sem custo cadastrado".
// O repasse (escrow) de um pedido com vários SKUs é rateado entre os itens
// proporcionalmente ao valor de cada item; pedidos de um único SKU (a imensa
// maioria) não sofrem rateio.
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { getDb } from "../db";
import {
  itensPedido,
  pedidoFinanceiro,
  pedidos,
  produtos,
} from "../../drizzle/schema";

export type PeriodoFinanceiro = "hoje" | "7d" | "30d";

export interface LinhaFinanceiroProduto {
  sku: string;
  nomeProduto: string | null;
  pedidos: number;
  quantidade: number;
  receita: number;
  comissao: number;
  taxaServico: number;
  freteLiquido: number;
  repasse: number;
  custoUnitario: number | null;
  custoTotal: number | null;
  temCusto: boolean;
  margemReais: number | null;
  margemPercentual: number | null;
}

export interface ResumoFinanceiroPorProduto {
  periodo: PeriodoFinanceiro;
  inicio: string;
  fim: string;
  totais: {
    pedidos: number;
    receita: number;
    repasse: number;
    comissao: number;
    taxaServico: number;
    freteLiquido: number;
  };
  totalPedidosComFinanceiro: number;
  pedidosSemFinanceiro: number;
  porProduto: LinhaFinanceiroProduto[];
}

function num(v: unknown): number {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : 0;
  return Number.isFinite(n) ? n : 0;
}

function arredondar(v: number): number {
  return Math.round(v * 100) / 100;
}

/* Início/fim do período em horário de São Paulo (UTC-3, sem horário de verão). */
function janelaPeriodo(periodo: PeriodoFinanceiro): { inicio: Date; fim: Date } {
  const agora = new Date();
  const sp = new Date(agora.getTime() - 3 * 60 * 60 * 1000);
  const ano = sp.getUTCFullYear();
  const mes = sp.getUTCMonth();
  const dia = sp.getUTCDate();
  const dias = periodo === "hoje" ? 1 : periodo === "7d" ? 7 : 30;
  return {
    inicio: new Date(Date.UTC(ano, mes, dia - (dias - 1), 3, 0, 0)),
    fim: new Date(Date.UTC(ano, mes, dia + 1, 3, 0, 0)),
  };
}

function dataDoPedido(fin: any, ped: any): Date | null {
  const brutos = fin?.dadosBrutos as any;
  const ts = brutos?.create_time;
  if (typeof ts === "number" && ts > 0) return new Date(ts * 1000);
  if (typeof ts === "string" && Number(ts) > 0) return new Date(Number(ts) * 1000);
  if (ped?.createdAt) return new Date(ped.createdAt);
  if (fin?.sincronizadoEm) return new Date(fin.sincronizadoEm);
  return null;
}

export async function resumoFinanceiroPorProdutoShopee(
  shopId: string,
  periodo: PeriodoFinanceiro = "hoje",
): Promise<ResumoFinanceiroPorProduto> {
  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível");
  const { inicio, fim } = janelaPeriodo(periodo);

  const linhas = await db
    .select()
    .from(pedidoFinanceiro)
    .where(eq(pedidoFinanceiro.shopId, shopId))
    .orderBy(desc(pedidoFinanceiro.sincronizadoEm));

  const todosPedidos = await db
    .select()
    .from(pedidos)
    .where(eq(pedidos.plataforma, "shopee"));
  const pedidoPorId = new Map<number, any>(
    todosPedidos.map((p: any) => [p.id, p]),
  );
  const pedidoPorSn = new Map<string, any>(
    todosPedidos.map((p: any) => [p.numeroPedido, p]),
  );

  const pedidoIds = (linhas as any[])
    .map((l) => l.pedidoId)
    .filter((id): id is number => typeof id === "number");
  const itens = pedidoIds.length
    ? await db
        .select()
        .from(itensPedido)
        .where(inArray(itensPedido.pedidoId, pedidoIds))
    : [];
  const itensPorPedido = new Map<number, any[]>();
  for (const it of itens as any[]) {
    const lista = itensPorPedido.get(it.pedidoId) ?? [];
    lista.push(it);
    itensPorPedido.set(it.pedidoId, lista);
  }

  const listaProdutos = await db.select().from(produtos);
  const custoPorSku = new Map<string, number>();
  for (const p of listaProdutos as any[]) {
    const sku = String(p.sku ?? "").trim();
    if (!sku) continue;
    const total = num(p.custoProduto) + num(p.custoInsumos) + num(p.custoOutros);
    const atual = custoPorSku.get(sku) ?? 0;
    if (total > atual) custoPorSku.set(sku, total);
  }

  const semFin = await db
    .select({ id: pedidos.id })
    .from(pedidos)
    .leftJoin(pedidoFinanceiro, eq(pedidoFinanceiro.pedidoId, pedidos.id))
    .where(
      and(
        eq(pedidos.plataforma, "shopee"),
        or(
          isNull(pedidoFinanceiro.id),
          isNull(pedidoFinanceiro.valorEscrow),
        ),
      ),
    );

  const totais = {
    pedidos: 0,
    receita: 0,
    repasse: 0,
    comissao: 0,
    taxaServico: 0,
    freteLiquido: 0,
  };
  const agregado = new Map<string, LinhaFinanceiroProduto>();
  const pedidosPorSku = new Map<string, Set<string>>();

  for (const fin of linhas as any[]) {
    const ped = pedidoPorId.get(fin.pedidoId) ?? pedidoPorSn.get(fin.orderSn);
    const data = dataDoPedido(fin, ped);
    if (!data || data < inicio || data >= fim) continue;
    const receita = num(fin.precoOriginal) || num(fin.totalPedido);
    const comissao = num(fin.comissao);
    const taxa = num(fin.taxaServico);
    const freteLiq = num(fin.fretePagoComprador) - num(fin.freteReal);
    const repasse = num(fin.valorEscrow);
    totais.pedidos += 1;
    totais.receita += receita;
    totais.repasse += repasse;
    totais.comissao += comissao;
    totais.taxaServico += taxa;
    totais.freteLiquido += freteLiq;

    const itensDoPedido = itensPorPedido.get(fin.pedidoId) ?? [];
    let alocacao: { sku: string; nome: string | null; qtd: number; peso: number }[] = [];
    if (itensDoPedido.length > 0) {
      const valores = itensDoPedido.map((it: any) => ({
        sku: String(it.skuAnuncio ?? "").trim() || "sem-sku",
        nome: (it.nomeProduto ?? null) as string | null,
        qtd: num(it.quantidade) || 1,
        valor: num(it.precoUnitario) * (num(it.quantidade) || 1),
      }));
      const totalValor = valores.reduce((s, v) => s + v.valor, 0);
      alocacao = valores.map((v) => ({
        sku: v.sku,
        nome: v.nome,
        qtd: v.qtd,
        peso: totalValor > 0 ? v.valor / totalValor : 1 / valores.length,
      }));
    } else {
      const brutos = fin.dadosBrutos as any;
      const lista = Array.isArray(brutos?.item_list) ? brutos.item_list : [];
      if (lista.length > 0) {
        const valores = lista.map((it: any) => ({
          sku: String(it.model_sku ?? it.item_sku ?? "").trim() || "sem-sku",
          nome: (it.item_name ?? null) as string | null,
          qtd: num(it.model_quantity) || 1,
          valor:
            (num(it.model_discounted_price) || num(it.model_original_price)) *
            (num(it.model_quantity) || 1),
        }));
        const totalValor = valores.reduce((s, v) => s + v.valor, 0);
        alocacao = valores.map((v) => ({
          sku: v.sku,
          nome: v.nome,
          qtd: v.qtd,
          peso: totalValor > 0 ? v.valor / totalValor : 1 / valores.length,
        }));
      } else if (ped?.skuPrincipal) {
        alocacao = [
          {
            sku: String(ped.skuPrincipal).trim(),
            nome: (ped.nomeProduto ?? null) as string | null,
            qtd: 1,
            peso: 1,
          },
        ];
      } else {
        alocacao = [{ sku: "sem-sku", nome: null, qtd: 1, peso: 1 }];
      }
    }

    for (const a of alocacao) {
      let linha = agregado.get(a.sku);
      if (!linha) {
        linha = {
          sku: a.sku,
          nomeProduto: a.nome,
          pedidos: 0,
          quantidade: 0,
          receita: 0,
          comissao: 0,
          taxaServico: 0,
          freteLiquido: 0,
          repasse: 0,
          custoUnitario: null,
          custoTotal: null,
          temCusto: false,
          margemReais: null,
          margemPercentual: null,
        };
        agregado.set(a.sku, linha);
      }
      if (!linha.nomeProduto && a.nome) linha.nomeProduto = a.nome;
      linha.quantidade += a.qtd;
      linha.receita += receita * a.peso;
      linha.comissao += comissao * a.peso;
      linha.taxaServico += taxa * a.peso;
      linha.freteLiquido += freteLiq * a.peso;
      linha.repasse += repasse * a.peso;
      const set = pedidosPorSku.get(a.sku) ?? new Set<string>();
      set.add(String(fin.orderSn));
      pedidosPorSku.set(a.sku, set);
    }
  }

  const porProduto = [...agregado.values()]
    .map((linha) => {
      const custoUnit = custoPorSku.get(linha.sku) ?? 0;
      const temCusto = custoUnit > 0;
      const custoTotal = temCusto ? linha.quantidade * custoUnit : null;
      const margem =
        temCusto && custoTotal !== null ? linha.repasse - custoTotal : null;
      return {
        ...linha,
        pedidos: pedidosPorSku.get(linha.sku)?.size ?? 0,
        receita: arredondar(linha.receita),
        comissao: arredondar(linha.comissao),
        taxaServico: arredondar(linha.taxaServico),
        freteLiquido: arredondar(linha.freteLiquido),
        repasse: arredondar(linha.repasse),
        custoUnitario: temCusto ? arredondar(custoUnit) : null,
        custoTotal: custoTotal !== null ? arredondar(custoTotal) : null,
        temCusto,
        margemReais: margem !== null ? arredondar(margem) : null,
        margemPercentual:
          margem !== null && linha.receita > 0
            ? arredondar((margem / linha.receita) * 100)
            : null,
      };
    })
    .sort((a, b) => b.receita - a.receita);

  return {
    periodo,
    inicio: inicio.toISOString(),
    fim: fim.toISOString(),
    totais: {
      pedidos: totais.pedidos,
      receita: arredondar(totais.receita),
      repasse: arredondar(totais.repasse),
      comissao: arredondar(totais.comissao),
      taxaServico: arredondar(totais.taxaServico),
      freteLiquido: arredondar(totais.freteLiquido),
    },
    totalPedidosComFinanceiro: linhas.length,
    pedidosSemFinanceiro: semFin.length,
    porProduto,
  };
}
