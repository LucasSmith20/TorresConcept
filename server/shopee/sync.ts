import { callShopApi, getComments, getConversationList, getMessages, sendChatMessage } from "./client"; import type { ShopeeConversation } from "./client"; import { syncFinanceiroShopee } from "./financeiro";
import {
  createItemPedido,
  createPedido,
  getPedidoByNumeroPedido,
  atualizarPedidoDaSincronizacao,
  getPedidosParaAtualizarShopee,
  getProdutoByCodigoInterno,
  upsertAnuncioShopee,
  upsertAnuncioVariacao,
  getProdutoBySku,
  getAnuncioShopeeByItemId,
  vincularVariacoesAProdutos,
  getShopeeLojaByShopId,
  updateShopeeLojaSincronizacao,
  getAvaliacaoByCommentId,
  listAvaliacoesByCommentIds,
  createAvaliacaoShopee,
  updateAvaliacaoShopee,
  getConfiguracaoRespostasAvaliacao,
  upsertConversaShopee,
  getConversaByConversationId,
  getMensagemShopeeByMessageId,
  createMensagemShopeeChat,
  listMensagensShopeeChat,
  getPedidoMaisRecentePorComprador,
} from "../db";
import type { NfeDadosExtras } from "../nfe/payload"; import { simularWritebackShopee } from "./writeback";

// Palavras-chave (sem acento, minúsculas) que indicam uma pergunta objetiva
// sobre status/rastreio do pedido — o bot só responde automaticamente
// quando reconhece uma dessas E consegue achar o pedido do comprador.
// Qualquer outra coisa (reclamação, reembolso, dúvida fora do script) fica
// pendente para um humano responder pelo Atendimento.
const PALAVRAS_CHAVE_RASTREIO = [
  "rastreio", "rastreamento", "cade meu pedido", "cadê meu pedido", "cade o pedido", "cadê o pedido",
  "onde esta meu pedido", "onde está meu pedido", "previsao de entrega", "previsão de entrega",
  "status do pedido", "meu pedido chegou", "chegou o pedido", "quando chega", "quando vai chegar",
  "numero de rastreio", "número de rastreio", "codigo de rastreio", "código de rastreio",
  "ja foi enviado", "já foi enviado", "ja despachou", "já despachou",
];

function normalizarTexto(texto: string): string {
  return texto.toLowerCase();
}

function pareceperguntaDeRastreio(texto: string): boolean {
  const normalizado = normalizarTexto(texto);
  return PALAVRAS_CHAVE_RASTREIO.some((p) => normalizado.includes(p));
}

const STATUS_FRASE: Record<string, string> = {
  em_separacao: "está sendo separado pela nossa equipe",
  separado: "já foi separado e vai para embalagem",
  embalado: "já foi embalado e está quase saindo",
  etiqueta_impressa: "está com a etiqueta pronta, prestes a ser despachado",
  despachado: "já foi despachado e está a caminho",
};

const SHOPEE_IMG = "https://down-br.img.susercontent.com/file/";
const imgUrl = (id?: string | null) => (id ? `${SHOPEE_IMG}${id}` : null);
const num = (v: unknown) => (v === undefined || v === null || v === "" ? null : String(v));
const tsShopee = (s?: number) => (s ? new Date(s * 1000) : null);
const STATUS_TEXTO: Record<string, string> = {
  NORMAL: "ativo",
  UNLIST: "deslistado",
  BANNED: "banido",
  REVIEWING: "revisao",
  SELLER_DELETE: "excluido",
  SHOPEE_DELETE: "excluido",
};

type ShopeeItemBase = {
  item_id: number;
  item_name: string;
  item_sku?: string;
  item_status?: string;
  has_model?: boolean;
  create_time?: number;
  update_time?: number;
  category_id?: number;
  image?: { image_id_list?: string[]; image_url_list?: string[] };
  price_info?: { original_price?: number; current_price?: number }[];
  stock_info_v2?: { summary_info?: { total_available_stock?: number } };
};

type ShopeeModel = {
  model_id: number;
  model_sku?: string;
  model_name?: string;
  tier_index?: number[];
  price_info?: { original_price?: number; current_price?: number }[];
  stock_info_v2?: {
    summary_info?: { total_available_stock?: number };
    seller_stock?: { stock?: number }[];
  };
  image?: { image_id?: string; image_url?: string };
};

type ShopeeTier = { name?: string; option_list?: { option?: string; image?: { image_id?: string } }[] };

/**
 * Sincroniza TODO o catálogo da loja (todas as páginas, anúncios ativos e
 * deslistados) para anuncios_shopee + anuncio_variacoes, e garante 1 produto
 * físico por SKU de variação (vincularVariacoesAProdutos). Idempotente.
 *
 * Endpoints (Open API v2): product.get_item_list (paginado, até 100/página),
 * product.get_item_base_info (até 50 ids), product.get_item_extra_info
 * (vendidos/visualizações/curtidas) e product.get_model_list (por item com variação).
 */
export async function syncProdutosShopee(shopId: string) {
  const loja = await getShopeeLojaByShopId(shopId);
  if (!loja) throw new Error("Loja Shopee nao encontrada ou nao conectada");

  // 1) Todos os item_id (paginado)
  const itemIds: number[] = [];
  for (const status of ["NORMAL", "UNLIST"]) {
    let offset = 0;
    for (let guarda = 0; guarda < 200; guarda++) {
      const resp = await callShopApi<{
        response?: { item?: { item_id: number }[]; has_next_page?: boolean; next_offset?: number };
        error?: string;
        message?: string;
      }>("/api/v2/product/get_item_list", shopId, loja.accessToken, {
        query: { offset, page_size: 100, item_status: status },
      });
      if (resp.error) throw new Error(`Shopee product.get_item_list: ${resp.message ?? resp.error}`);
      for (const i of resp.response?.item ?? []) itemIds.push(i.item_id);
      if (!resp.response?.has_next_page) break;
      offset = resp.response.next_offset ?? offset + 100;
    }
  }

  let novos = 0;
  let atualizados = 0;
  let variacoes = 0;

  // 2) Detalhes em lotes de 50
  for (let i = 0; i < itemIds.length; i += 50) {
    const lote = itemIds.slice(i, i + 50);
    const base = await callShopApi<{ response?: { item_list?: ShopeeItemBase[] }; error?: string; message?: string }>(
      "/api/v2/product/get_item_base_info",
      shopId,
      loja.accessToken,
      { query: { item_id_list: lote.join(",") } }
    );
    if (base.error) throw new Error(`Shopee product.get_item_base_info: ${base.message ?? base.error}`);

    const extra = await callShopApi<{
      response?: { item_list?: { item_id: number; sale?: number; views?: number; likes?: number }[] };
      error?: string;
    }>("/api/v2/product/get_item_extra_info", shopId, loja.accessToken, {
      query: { item_id_list: lote.join(",") },
    });
    const extraPorItem = new Map((extra.response?.item_list ?? []).map((e) => [e.item_id, e]));

    const itensLote = base.response?.item_list ?? [];
    const processarItem = async (item: ShopeeItemBase) => {
      const capaId = item.image?.image_id_list?.[0] ?? null;
      const ex = extraPorItem.get(item.item_id);
      let models: ShopeeModel[] = [];
      let tiers: ShopeeTier[] = [];
      if (item.has_model) {
        const ml = await callShopApi<{
          response?: { model?: ShopeeModel[]; tier_variation?: ShopeeTier[] };
          error?: string;
          message?: string;
        }>("/api/v2/product/get_model_list", shopId, loja.accessToken, { query: { item_id: item.item_id } });
        if (ml.error) throw new Error(`Shopee product.get_model_list (${item.item_id}): ${ml.message ?? ml.error}`);
        models = ml.response?.model ?? [];
        tiers = ml.response?.tier_variation ?? [];
      }

      const precosOrig = models.length
        ? models.map((m) => m.price_info?.[0]?.original_price ?? 0)
        : [item.price_info?.[0]?.original_price ?? 0];
      const precosAtuais = models.length
        ? models.map((m) => m.price_info?.[0]?.current_price ?? 0)
        : [item.price_info?.[0]?.current_price ?? 0];
      const estoqueTotal = models.length
        ? models.reduce((s, m) => s + (m.stock_info_v2?.summary_info?.total_available_stock ?? 0), 0)
        : item.stock_info_v2?.summary_info?.total_available_stock ?? 0;

      const anuncioId = await upsertAnuncioShopee({
        itemId: item.item_id,
        nome: item.item_name,
        skuPai: item.item_sku || null,
        status: null,
        statusTexto: STATUS_TEXTO[item.item_status ?? ""] ?? item.item_status ?? null,
        capaImagemId: capaId,
        capaUrl: imgUrl(capaId),
        precoMin: num(Math.min(...precosOrig)),
        precoMax: num(Math.max(...precosOrig)),
        precoVendaMin: num(Math.min(...precosAtuais)),
        precoVendaMax: num(Math.max(...precosAtuais)),
        temDesconto: precosAtuais.some((p, k) => p > 0 && p < precosOrig[k]),
        estoqueTotal,
        vendidos: ex?.sale ?? 0,
        visualizacoes: ex?.views ?? 0,
        curtidas: ex?.likes ?? 0,
        temVariacoes: models.length > 0,
        categoriaPath: item.category_id ? [item.category_id] : null,
        criadoShopeeEm: tsShopee(item.create_time),
        atualizadoShopeeEm: tsShopee(item.update_time),
      });
      if (models.length === 0) {
        // Anúncio sem variação: 1 linha com modelId 0
        await upsertAnuncioVariacao({
          anuncioId,
          itemId: item.item_id,
          modelId: 0,
          nome: null,
          sku: item.item_sku || null,
          tierIndex: [0],
          imagemId: capaId,
          imagemUrl: imgUrl(capaId),
          precoOriginal: num(item.price_info?.[0]?.original_price),
          precoPromocional:
            item.price_info?.[0]?.current_price &&
            item.price_info[0].current_price < (item.price_info[0].original_price ?? 0)
              ? num(item.price_info[0].current_price)
              : null,
          estoqueDisponivel: item.stock_info_v2?.summary_info?.total_available_stock ?? 0,
          estoqueVendedor: item.stock_info_v2?.summary_info?.total_available_stock ?? 0,
          vendidos: ex?.sale ?? 0,
          isDefault: true,
        });
        variacoes += 1;
      } else {
        for (const m of models) {
          // Nome da variação = opções das tiers ("Preto", "2un", "Preto + 2un")
          const nomeVar =
            m.model_name ||
            (m.tier_index ?? [])
              .map((idx, t) => tiers[t]?.option_list?.[idx]?.option)
              .filter(Boolean)
              .join(" / ") ||
            null;
          const imgVar = m.image?.image_id ?? tiers[0]?.option_list?.[m.tier_index?.[0] ?? -1]?.image?.image_id ?? capaId;
          const orig = m.price_info?.[0]?.original_price;
          const atual = m.price_info?.[0]?.current_price;
          await upsertAnuncioVariacao({
            anuncioId,
            itemId: item.item_id,
            modelId: m.model_id,
            nome: nomeVar,
            sku: m.model_sku || item.item_sku || null,
            tierIndex: m.tier_index ?? null,
            imagemId: imgVar,
            imagemUrl: imgUrl(imgVar),
            precoOriginal: num(orig),
            precoPromocional: atual && orig && atual < orig ? num(atual) : null,
            estoqueDisponivel: m.stock_info_v2?.summary_info?.total_available_stock ?? 0,
            estoqueVendedor: (m.stock_info_v2?.seller_stock ?? []).reduce((s, x) => s + (x.stock ?? 0), 0),
            vendidos: 0, // a Open API não traz vendidos por variação
            isDefault: false,
          });
          variacoes += 1;
        }
      }
    };
    for (let k = 0; k < itensLote.length; k += 20) {
      await Promise.all(itensLote.slice(k, k + 20).map(processarItem));
    }
  }

  const vinculo = await vincularVariacoesAProdutos();
  novos = vinculo.produtosCriados;
  atualizados = itemIds.length;

  await updateShopeeLojaSincronizacao(shopId, "ultimaSincProdutos"); /* FASE 0 do write-back: simulação do estoque/preço sobre o espelho recém-atualizado (reconciliação). Só calcula e loga — NUNCA escreve na Shopee. Falha aqui não pode derrubar a sync. */ try { await simularWritebackShopee({ registrarLogs: true, origem: "sync_produtos" }); } catch (erro) { console.warn("[syncProdutosShopee] Simulação de write-back falhou (sync segue normal):", erro); }
  // processados = anúncios lidos; novos = produtos físicos criados; atualizados = anúncios gravados
  return { processados: itemIds.length, novos, atualizados, variacoes };
}

type OrderDetail = {
  order_sn: string;
  order_status?: string;
  total_amount?: number | string;
  actual_shipping_fee?: number | string;
  estimated_shipping_fee?: number | string;
  buyer_cpf_id?: string;
  buyer_username?: string;
  buyer_user_id?: number;
  invoice_data?: { number?: string; tax_id?: string };
  package_list?: { package_number?: string }[]; shipping_carrier?: string; checkout_shipping_carrier?: string; fulfillment_type?: string;
  
  recipient_address?: {
    name?: string;
    phone?: string;
    full_address?: string;
    district?: string;
    city?: string;
    state?: string;
    zipcode?: string;
  };
  item_list?: {
    item_id?: number;
    item_name?: string;
    item_sku?: string;
    model_sku?: string;
    model_name?: string;
    model_quantity_purchased?: number;
    model_discounted_price?: number;
    model_original_price?: number;
  }[];
};

/* REGRA Entrega Rápida (16/12/2026): a Shopee devolve em order.get_order_detail (response_optional_fields: shipping_carrier, checkout_shipping_carrier, fulfillment_type) a transportadora do envio. Ajuste 16/12/2026 após a 1ª sincronização: valores reais observados no sync de 16/12/2026 09:56 (loja 945809331, 198 pedidos): {"Shopee Express":138,"Entrega Rápida":58,"Retirada pelo Comprador":2}. "Shopee Express" é o envio PADRÃO da loja (138 pedidos) e NÃO é o canal rápido; só o valor literal "Entrega Rápida" (58 pedidos) indica o canal rápido. Não basta conter "express": J&T Express e Total Express também são envio Normal. */ function classificarOpcaoEnvio(order: { shipping_carrier?: string | null; checkout_shipping_carrier?: string | null }): { opcaoEnvio: "Entrega Rápida" | "Normal"; transportadora: string | null } { const transportadora = order.shipping_carrier || order.checkout_shipping_carrier || null; const bruto = [order.shipping_carrier, order.checkout_shipping_carrier].filter(Boolean).join(" ").toLowerCase(); const ehRapida = bruto.includes("entrega rápida") || bruto.includes("entrega rapida"); return { opcaoEnvio: ehRapida ? "Entrega Rápida" : "Normal", transportadora }; } const mapearStatus = (shopeeStatus: string | undefined, statusLocalAtual: string): typeof pedidos_status_ok | null => {
  switch (shopeeStatus) {
    case "CANCELLED":
      return "cancelado";
    case "READY_TO_SHIP": case "TO_SHIP": return statusLocalAtual === "nao_pago" ? "em_separacao" : null; case "UNPAID": // READY_TO_SHIP/TO_SHIP (pedido pago, pronto para envio) recupera nao_pago para em_separacao; os demais status não regridem.
      return statusLocalAtual === "em_separacao" ? "nao_pago" : null;
    case "SHIPPED":
    case "TO_CONFIRM_RECEIVE":
    case "COMPLETED":
      return statusLocalAtual === "despachado" || statusLocalAtual === "cancelado" ? null : "despachado";
    default:
      return null;
  }
};
type pedidos_status_ok = "em_separacao" | "etiqueta_gerada" | "etiqueta_impressa" | "separado" | "embalado" | "despachado" | "cancelado" | "nao_pago";

async function buscarRastreioShopee(shopId: string, accessToken: string, order: OrderDetail): Promise<string| undefined> {
  const pkg = order.package_list?.[0]?.package_number;
  try {
    const tr = await callShopApi<{ response?: { tracking_number?: string } }>(
      "/api/v2/logistics/get_tracking_number",
      shopId,
      accessToken,
      { query: { order_sn: order.order_sn, ...(pkg ? { package_number: pkg } : {}) } }
    );
    return tr.response?.tracking_number || undefined;
  } catch (erro) {
      console.warn("[syncPedidosShopee] get_tracking_number falhou para o pedido", order.order_sn, erro);
    return undefined;
  }
}

type ResultadoProcessamentoPedido = {
    resultado: "novo" | "atualizado" | "ignorado";
  rastreioPreenchido: boolean;
  transportadora: string | null;
  opcaoEnvio: "EntregaRápida" | "Normal";
};

type LojaShopeeConectada = NonNullable<Awaited<ReturnType<typeof getShopeeLojaByShopId>>>;

async function processarPedidoShopee(ctx: { shopId: string; loja: LojaShopeeConectada }, order: OrderDetail): Promise<ResultadoProcessamentoPedido> {
    const { shopId, loja } = ctx;
  const cpfCnpjComprador = order.invoice_data?.number || order.invoice_data?.tax_id || order.buyer_cpf_id || undefined;
  const existente = await getPedidoByNumeroPedido(order.order_sn); const envio = classificarOpcaoEnvio(order); 

  if (existente) {
    const novoStatus = mapearStatus(order.order_status, existente.status);
    const extrasAntigos = (existente.dadosExtras ?? {}) as Record<string, unknown>;
    const nfeAntiga = (extrasAntigos.nfe ?? {}) as Record<string, unknown>;
    const precisaRastreio =
      !existente.numeroRastreio &&
      (existente.status === "despachado" ||
        existente.status === "etiqueta_gerada" ||
        existente.status === "etiqueta_impressa" ||
        order.order_status === "PROCESSED" ||
        order.order_status === "RETRY_SHIP" ||
        order.order_status === "SHIPPED" ||
        order.order_status === "TO_CONFIRM_RECEIVE" ||
        order.order_status === "COMPLETED");
  const rastreio = precisaRastreio ? await buscarRastreioShopee(shopId, loja.accessToken, order) : undefined;
    const extrasNovos: Record<string, unknown> = {
      ...extrasAntigos,
      shopId,
      buyerUsername: order.buyer_username ?? extrasAntigos.buyerUsername,
      buyerUserId: order.buyer_user_id ?? extrasAntigos.buyerUserId,
      shopeeStatus: order.order_status, opcaoEnvio: envio.opcaoEnvio, transportadora: envio.transportadora,
      nfe: { ...nfeAntiga, ...(cpfCnpjComprador && !nfeAntiga.cpfCnpjComprador ? { cpfCnpjComprador } : {}) },
    };
    const envioMudou = envio.opcaoEnvio !== extrasAntigos.opcaoEnvio || envio.transportadora !== extrasAntigos.transportadora; if (novoStatus || rastreio || envioMudou) {
      await atualizarPedidoDaSincronizacao(order.order_sn, {
        ...(novoStatus ? { status: novoStatus } : {}),
        ...(novoStatus === "despachado" && !existente.dataDespacho ? { dataDespacho: new Date() } : {}),
        ...(rastreio ? { numeroRastreio: rastreio } : {}),
        dadosExtras: extrasNovos,
      });
      return { resultado: "atualizado", rastreioPreenchido: Boolean(rastreio), transportadora: envio.transportadora, opcaoEnvio: envio.opcaoEnvio };
    } else {
      await atualizarPedidoDaSincronizacao(order.order_sn, { dadosExtras: extrasNovos });
      return { resultado: "ignorado", rastreioPreenchido: false, transportadora: envio.transportadora, opcaoEnvio: envio.opcaoEnvio };
    }
  }

  const nfeExtras: NfeDadosExtras = {
    cpfCnpjComprador,
    cep: order.recipient_address?.zipcode,
    bairro: order.recipient_address?.district,
    cidade: order.recipient_address?.city,
    uf: order.recipient_address?.state,
    telefoneComprador: order.recipient_address?.phone,
    valorTotalPago: order.total_amount !== undefined ? Number(order.total_amount) : undefined,
    valorFrete: order.actual_shipping_fee !== undefined ? Number(order.actual_shipping_fee) : undefined,
  };
  const statusInicial = mapearStatus(order.order_status, "em_separacao") ?? "em_separacao";
  const rastreioNovo =
    statusInicial === "despachado" || order.order_status === "PROCESSED" || order.order_status === "RETRY_SHIP"
    ? await buscarRastreioShopee(shopId, loja.accessToken, order)
    : undefined;

  await createPedido({
    numeroPedido: order.order_sn,
    clienteNome: order.recipient_address?.name,
    clienteEndereco: order.recipient_address?.full_address,
    plataforma: "shopee",
    status: statusInicial,
    ...(rastreioNovo ? { numeroRastreio: rastreioNovo } : {}),
    ...(statusInicial === "despachado" ? { dataDespacho: new Date() } : {}),
    skuPrincipal: order.item_list?.[0]?.item_sku || undefined,
    dadosExtras: { nfe: nfeExtras, shopId, buyerUsername: order.buyer_username, buyerUserId: order.buyer_user_id, shopeeStatus: order.order_status, opcaoEnvio: envio.opcaoEnvio, transportadora: envio.transportadora },
  });

  const pedidoCriado = await getPedidoByNumeroPedido(order.order_sn);
  if (pedidoCriado) {
    for (const item of order.item_list ?? []) {
      const skuVendido = item.model_sku || item.item_sku || undefined;
      const produto =
        (skuVendido ? await getProdutoBySku(skuVendido) : undefined) ??
        (item.item_id ? await getProdutoByCodigoInterno(`SHOPEE-${item.item_id}`) : undefined);
      await createItemPedido({
        pedidoId: pedidoCriado.id,
        produtoId: produto?.id,
        skuAnuncio: skuVendido,
        nomeProduto: item.item_name || item.model_name || undefined,
        quantidade: item.model_quantity_purchased || 1,
        precoUnitario: item.model_discounted_price !== undefined
          ? String(item.model_discounted_price)
          : item.model_original_price !== undefined
            ? String(item.model_original_price)
            : "0.00",
      });
    }
  }
  return { resultado: "novo", rastreioPreenchido: Boolean(rastreioNovo), transportadora: envio.transportadora, opcaoEnvio: envio.opcaoEnvio };
}

/**
 * Pulls recent orders (last 15 days) from a connected Shopee shop and
 * creates a local `pedido` for any order not yet imported.
 */
export async function syncPedidosShopee(shopId: string) {
  const loja = await getShopeeLojaByShopId(shopId);
  if (!loja) throw new Error("Loja Shopee nao encontrada ou nao conectada");

  const now = Math.floor(Date.now() / 1000);
  const quinzeDiasAtras = now - 15 * 24 * 60 * 60;

  // 1) Coleta dos order_sn em duas frentes, pensada para caber no limite
  // de execução: (a) pedidos NOVOS desde a última sincronização (janela por
  // create_time com 2h de sobreposição) e (b) REFRESH dos pedidos locais
  // ainda abertos (ou despachados sem rastreio), buscados direto pelo número.
  const snsSet = new Set<string>();
  const desdeMs = (loja.ultimaSincPedidos ? loja.ultimaSincPedidos.getTime() : Date.now() - 15 * 24 * 60 * 60 * 1000) - 2 * 60 * 60 * 1000;
  const timeFrom = Math.max(quinzeDiasAtras, Math.floor(desdeMs / 1000));
  {
    let cursor = ""; for (let guarda = 0; guarda < 20; guarda++) {
      const listResp = await callShopApi<{
        response?: { order_list?: { order_sn: string }[]; more?: boolean; next_cursor?: string };
        error?: string;
        message?: string;
      }>("/api/v2/order/get_order_list", shopId, loja.accessToken, {
        query: {
          time_range_field: "create_time",
          time_from: timeFrom,
          time_to: now,
          page_size: 100,
          ...(cursor ? { cursor } : {}),
        },
      });
      if (listResp.error) {
        throw new Error(`Shopee order.get_order_list: ${listResp.message ?? listResp.error}`);
      }
      for (const o of listResp.response?.order_list ?? []) snsSet.add(o.order_sn);
      if (!listResp.response?.more || !listResp.response?.next_cursor) break;
      cursor = listResp.response.next_cursor;
    }
  }
  const abertos = await getPedidosParaAtualizarShopee(1000);
  for (const p of abertos) {
    const extras = (p.dadosExtras ?? {}) as Record<string, unknown>;
    if (extras.shopId && String(extras.shopId) !== String(shopId)) continue;
    snsSet.add(p.numeroPedido);
  }
  const orderSns = [...snsSet];

  if (orderSns.length === 0) {
    await updateShopeeLojaSincronizacao(shopId, "ultimaSincPedidos");
    return { processados: 0, novos: 0, atualizados: 0, ignorados: 0, rastreiosPreenchidos: 0, enviosPorTransportadora: {}, opcaoEnvioContagem: { "Entrega Rápida": 0, Normal: 0 } };
  }


  let novos = 0; let rastreiosPreenchidos = 0; const enviosPorTransportadora: Record<string, number> = {}; const opcaoEnvioContagem: Record<string, number> = { "Entrega Rápida": 0, Normal: 0 };
  let atualizados = 0;
  let ignorados = 0;

  // O processamento unitário vive no nível do módulo (processarPedidoShopee)
    // para ser reusado pela sync em lote e pela reação aos pushes da Shopee.
    // Aqui ele é embrulhado só para agregar os contadores desta rodada.
    const processarPedido = async (order: OrderDetail) => {
          const r = await processarPedidoShopee({ shopId, loja }, order);
          enviosPorTransportadora[r.transportadora ?? "sem transportadora"] =
                  (enviosPorTransportadora[r.transportadora ?? "sem transportadora"] ?? 0) + 1;
          opcaoEnvioContagem[r.opcaoEnvio] = (opcaoEnvioContagem[r.opcaoEnvio] ?? 0) + 1;
          if (r.resultado === "novo") novos += 1;
          else if (r.resultado === "atualizado") atualizados += 1;
          else ignorados += 1;
          if (r.rastreioPreenchido) rastreiosPreenchidos += 1;
    };

  // 2) Detalhes em lotes de 50, processando 10 pedidos por vez
  for (let i = 0; i < orderSns.length; i += 50) {
    const lote = orderSns.slice(i, i + 50);
    const detailResp = await callShopApi<{
      response?: { order_list?: OrderDetail[] };
      error?: string;
      message?: string;
    }>("/api/v2/order/get_order_detail", shopId, loja.accessToken, {
      query: {
        order_sn_list: lote.join(","),
        response_optional_fields: "recipient_address,item_list,total_amount,actual_shipping_fee,buyer_cpf_id,invoice_data,buyer_username,buyer_user_id,package_list,shipping_carrier,checkout_shipping_carrier,fulfillment_type",
      },
    });
    if (detailResp.error) {
      throw new Error(`Shopee order.get_order_detail: ${detailResp.message ?? detailResp.error}`);
    }
    const pedidosLote = detailResp.response?.order_list ?? [];
    for (let k = 0; k < pedidosLote.length; k += 10) {
      await Promise.all(pedidosLote.slice(k, k + 10).map(processarPedido));
    }
  }

  await updateShopeeLojaSincronizacao(shopId, "ultimaSincPedidos");
  console.log("[syncPedidosShopee] loja", shopId, "processados:", orderSns.length, "novos:", novos, "atualizados:", atualizados, "ignorados:", ignorados, "rastreiosPreenchidos:", rastreiosPreenchidos, "opcaoEnvio:", opcaoEnvioContagem, "enviosPorTransportadora:", enviosPorTransportadora); return { processados: orderSns.length, novos, atualizados, ignorados, rastreiosPreenchidos, enviosPorTransportadora, opcaoEnvioContagem, resumoFinanceiro: await syncFinanceiroShopee(shopId, { orderSns: orderSns.slice(0, 35) }).catch(() => null) }; // FASE 1: escrow por pedido (best-effort)
}

/**
 * Puxa as avaliações/comentários que os compradores deixaram na loja
 * (`product.get_comment`) e, para as que ainda não têm resposta da loja,
 * gera uma sugestão de resposta a partir dos modelos configurados —
 * fica pendente de revisão do admin, nunca publica sozinho.
 */

// A Shopee não garante a ordem das URLs de mídia entre chamadas: comparar
// as listas como CONJUNTO (ordenadas), senão avaliações com 2+ fotos/vídeos
// "mudam" a cada rodada e a sync nunca converge (parada antecipada morta)
const mesmaListaMidia = (a: string[], b: string[]) =>
    JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
export async function syncAvaliacoesShopee(shopId: string) {
  const loja = await getShopeeLojaByShopId(shopId);
  if (!loja) throw new Error("Loja Shopee nao encontrada ou nao conectada");

  const config = await getConfiguracaoRespostasAvaliacao();

  let cursor = ""; let novosNaPagina = 0;
    let atualizadosNaPagina = 0;
  let novos = 0;
  let atualizados = 0;
  let paginas = 0;
  const MAX_PAGINAS = 10; // limite de segurança para lojas com muito histórico
  let parcial = false;
  let processados = 0;
  const inicio = Date.now();
  const estourouPrazo = () => Date.now() - inicio > PRAZO_SYNC_AVALIACOES_MS;

  do {
    if (paginas > 0 && estourouPrazo()) { parcial = true; break; }
    const resp = await getComments(shopId, loja.accessToken, { cursor, pageSize: 100 });
    if (resp.error) {
      throw new Error(`Shopee product.get_comment: ${resp.message ?? resp.error}`);
    }

    const comentarios = resp.response?.item_comment_list ?? [];
    // Busca em lote dos já importados desta página (1 query em vez de 1 por
    // comentário): a página inteira custava ~100 SELECTs sequenciais (~48s).
    const mapaExistentes = new Map(
        (await listAvaliacoesByCommentIds(comentarios.map((c) => String(c.comment_id)))).map((a) => [a.commentId, a]),
      );
    for (const c of comentarios) {
      if (++processados % 20 === 0 && estourouPrazo()) { parcial = true; break; }
      if (!c.comment_id) continue;
      const existente = mapaExistentes.get(String(c.comment_id));
      if (existente) {
        // Reconciliação de registros já importados: a Shopee é a fonte da
        // verdade para (a) a mídia do comprador e (b) a resposta da loja
        // dada direto na Central do Vendedor/app. Só grava quando algo
        // mudou — e nunca desfaz "enviada" (resposta que saiu daqui)
        // nem "dispensada" (decisão do admin).
        const imagensNovas = c.media?.image_url_list ?? [];
        const videosNovos = c.media?.video_url_list ?? [];
        const patchExistente: {
          imagens?: string[];
          videos?: string[];
          respostaStatus?: "enviada";
          respostaLoja?: string;
        } = {};
        if (!mesmaListaMidia(existente.imagens ?? [], imagensNovas)) patchExistente.imagens = imagensNovas;
        if (!mesmaListaMidia(existente.videos ?? [], videosNovos)) patchExistente.videos = videosNovos;
        if (c.comment_reply?.reply && existente.respostaStatus !== "enviada" && existente.respostaStatus !== "dispensada") {
          patchExistente.respostaStatus = "enviada";
          patchExistente.respostaLoja = c.comment_reply.reply;
        }
        if (Object.keys(patchExistente).length > 0) {
          await updateAvaliacaoShopee(existente.id, patchExistente);
          atualizados++;
          atualizadosNaPagina++;
        }
        continue;
      }
      

      const nota = c.rating_star ?? 5;
      let nomeProduto = c.item_id ? `Item ${c.item_id}` : "Produto";
      if (c.item_id) {
        const anuncio = await getAnuncioShopeeByItemId(c.item_id);
        const produto = anuncio ? undefined : await getProdutoByCodigoInterno(`SHOPEE-${c.item_id}`);
        if (anuncio) nomeProduto = anuncio.nome;
        else if (produto) nomeProduto = produto.nome;
      }

      let respostaSugerida: string | undefined;
      let respostaStatus: "sem_resposta" | "pendente" = "sem_resposta";
      const jaTemResposta = Boolean(c.comment_reply?.reply);
      if (config?.ativo && !jaTemResposta) {
        const template = nota >= 4 ? config.templatePositivo : nota === 3 ? config.templateNeutro : config.templateNegativo;
        if (template) {
          respostaSugerida = template
            .replace(/\{cliente\}/g, c.buyer_username || "Cliente")
            .replace(/\{produto\}/g, nomeProduto);
          respostaStatus = "pendente";
        }
      }

      await createAvaliacaoShopee({
        shopId,
        commentId: String(c.comment_id),
        orderSn: c.order_sn,
        itemId: c.item_id ? String(c.item_id) : undefined,
        nomeProduto,
        compradorUsername: c.buyer_username,
        nota,
        comentario: c.comment,
        imagens: c.media?.image_url_list ?? [],
        videos: c.media?.video_url_list ?? [],
        respostaSugerida,
        respostaStatus: jaTemResposta ? "enviada" : respostaStatus,
        respostaLoja: c.comment_reply?.reply,
        dataAvaliacao: c.create_time ? new Date(c.create_time * 1000) : undefined,
      });
      novos++; novosNaPagina++; } cursor = resp.response?.next_cursor ?? "";
if (parcial) break;
    paginas++; // Página sem nenhuma novidade (nem insert nem reconciliação) =>
    // todo o restante do histórico já está conferido — pode parar.
    if (novosNaPagina === 0 && atualizadosNaPagina === 0) break; novosNaPagina = 0;
    atualizadosNaPagina = 0; if (!resp.response?.more || !cursor) break;
  } while (paginas < MAX_PAGINAS);

  return { novos, atualizados, paginas, parcial };
}

/**
 * Puxa as conversas e mensagens novas do chat de compradores (sellerchat).
 * Para cada mensagem nova do comprador: se for uma pergunta objetiva de
 * rastreio/status E o pedido do comprador for encontrado, o bot responde
 * sozinho (envia de volta pela API da Shopee). Qualquer outra coisa —
 * reclamação, reembolso, pergunta fora do script, ou comprador sem pedido
 * localizado — fica marcada como "aguardando_humano" pra alguém da equipe
 * responder pelo Atendimento.
 */
const CONCORRENCIA_CONVERSAS_CHAT = 5;
const PRAZO_SYNC_CHAT_MS = 45_000;
const PRAZO_SYNC_AVALIACOES_MS = 45_000;

type ResultadoConversaChat = { novasMensagens: number; respondidasPeloBot: number };

/**
 * Processa UMA conversa do chat: busca as mensagens na Shopee, grava as novas,
 * roda a resposta automática de rastreio/status quando cabe e atualiza a linha
 * da conversa. Retorna null quando a Shopee devolve erro para ESTA conversa
 * (não derruba o lote; ela é tentada de novo na próxima rodada).
 * Corpo extraído do loop original de syncConversasShopeeChat, sem mudar a
 * lógica — exceto o dedupe de mensagens (1 consulta em vez de até 25) e o
 * contador local no ramo que preserva o status (ver patch v2).
 */
async function processarConversaShopeeChat(
  ctx: { shopId: string; accessToken: string },
  conv: ShopeeConversation,
): Promise<ResultadoConversaChat | null> {
  const { shopId, accessToken } = ctx;
  const conversationId = String(conv.conversation_id);
  let novasMensagens = 0;
  let respondidasPeloBot = 0;

  const msgsResp = await getMessages(shopId, accessToken, conversationId, { pageSize: 25 });
  if (msgsResp.error) return null; // não derruba o lote inteiro por uma conversa com erro

  const mensagens = (msgsResp.response?.messages ?? []).slice().reverse(); // mais antigas primeiro
  const idsConhecidos = new Set(
    (await listMensagensShopeeChat(conversationId)).map((m) => m.messageId),
  );
  let ultimaMensagemTexto: string | undefined;
  let ultimaMensagemEm: Date | undefined;
  let novaMensagemDoComprador: { texto: string; fromId?: number } | undefined;

  for (const m of mensagens) {
    if (!m.message_id) continue;
    const texto = m.content?.text ?? "";
    const remetente: "comprador" | "loja" = m.from_id && m.from_id === conv.to_id ? "comprador" : "loja";

    if (!idsConhecidos.has(String(m.message_id))) {
      await createMensagemShopeeChat({
        conversationId,
        messageId: String(m.message_id),
        remetente,
        conteudo: texto,
        createdAt: m.created_timestamp ? new Date(m.created_timestamp * 1000) : undefined,
      });
      novasMensagens++;
      if (remetente === "comprador") {
        novaMensagemDoComprador = { texto, fromId: m.from_id };
      }
    }

    if (texto) {
      ultimaMensagemTexto = texto;
      ultimaMensagemEm = m.created_timestamp ? new Date(m.created_timestamp * 1000) : new Date();
    }
  }

  // Tenta achar o pedido do comprador (pra responder rastreio/status e pra
  // deixar já vinculado na tela de Atendimento, mesmo se o bot não responder).
  const pedido = conv.to_name ? await getPedidoMaisRecentePorComprador(conv.to_name) : undefined;

  let statusAtendimento: "aguardando_bot" | "respondida_bot" | "aguardando_humano" | "respondida_humano" = "aguardando_humano";

  if (novaMensagemDoComprador) {
    const ehPerguntaDeRastreio = pareceperguntaDeRastreio(normalizarTexto(novaMensagemDoComprador.texto));
    if (ehPerguntaDeRastreio && pedido && conv.to_id) {
      const statusFrase = STATUS_FRASE[pedido.status] ?? "está em processamento";
      const rastreioFrase = pedido.numeroRastreio
        ? ` Código de rastreio: ${pedido.numeroRastreio}.`
        : " Assim que tivermos o código de rastreio, avisamos por aqui.";
      const respostaBot = `Oi! Seu pedido ${pedido.numeroPedido} ${statusFrase}.${rastreioFrase}`;

      const envio = await sendChatMessage(shopId, accessToken, conv.to_id, respostaBot);
      if (!envio.error) {
        await createMensagemShopeeChat({
          conversationId,
          messageId: envio.response?.message_id ? String(envio.response.message_id) : `bot-${Date.now()}-${conversationId}`,
          remetente: "bot",
          conteudo: respostaBot,
        });
        statusAtendimento = "respondida_bot";
        respondidasPeloBot++;
      }
    }
  } else if (novasMensagens === 0) {
    // Sem mensagem nova nesta sincronização: mantém o status atual se a
    // conversa já existir, ou marca como aguardando humano se for nova.
    // (Contador LOCAL da conversa — o código original lia o contador global
    // da sync e sobrescrevia o status de conversas antigas; ver patch v2.)
    const existenteConversa = await getConversaByConversationId(conversationId);
    statusAtendimento = (existenteConversa?.statusAtendimento as typeof statusAtendimento) ?? "aguardando_humano";
  }

  await upsertConversaShopee({
    shopId,
    conversationId,
    compradorUserId: conv.to_id ? String(conv.to_id) : undefined,
    compradorUsername: conv.to_name,
    pedidoId: pedido?.id,
    ultimaMensagem: ultimaMensagemTexto ?? conv.latest_message_content?.text,
    ultimaMensagemEm,
    ultimaMensagemIdSincronizada: conv.latest_message_id ? String(conv.latest_message_id) : undefined,
    naoLidas: conv.unread_count ?? 0,
    statusAtendimento,
  });

  return { novasMensagens, respondidasPeloBot };
}

export async function syncConversasShopeeChat(shopId: string) {
  const loja = await getShopeeLojaByShopId(shopId);
  if (!loja) throw new Error("Loja Shopee nao encontrada ou nao conectada");

  const inicio = Date.now();
  const estourouPrazo = () => Date.now() - inicio > PRAZO_SYNC_CHAT_MS;

  // ── Fase 1: listar as conversas (mais recentes primeiro) e classificar ──
// Sonda incremental v3 (só banco local, em paralelo por página): se a
  // conversa já existe E nada mudou desde a última sync, ela é pulada — não
  // vale gastar uma chamada lenta da Shopee nela. "Nada mudou" é provado por
  // QUALQUER uma das duas pernas:
  //   (a) marcador: o ultimaMensagemIdSincronizada gravado na conversa no
  //       último processamento é igual ao latest_message_id atual da lista;
  //   (b) mensagem: o latest_message_id já está em mensagens_shopee_chat
  //       (cobre as conversas processadas antes de o marcador existir).
  // A conversa pulada recebe só um refresh leve no banco (naoLidas/nome).
  // (v2 lia conv.last_message_id, campo que NÃO existe na resposta — a
  // Shopee devolve latest_message_id; a sonda nunca pulava ninguém.)
  const paraProcessar: ShopeeConversation[] = [];
    // A lista pagina por cursor e pode deslocar entre as paginas: a mesma
    // conversa pode aparecer duas vezes - processar uma so vez.
    const conversasJaEnfileiradas = new Set<string>();
  let totalListadas = 0;
  let ignoradasSemMudanca = 0;
  let listaIncompleta = false;
  let nextTimestampNano: number | undefined;
  const MAX_PAGINAS_CONVERSAS = 10;

  for (let pagina = 0; pagina < MAX_PAGINAS_CONVERSAS; pagina++) {
    if (pagina > 0 && estourouPrazo()) { listaIncompleta = true; break; }
    const listResp = await getConversationList(shopId, loja.accessToken, { pageSize: 25, nextTimestampNano });
    if (listResp.error) {
      throw new Error(`Shopee sellerchat.get_conversation_list: ${listResp.message ?? listResp.error}`);
    }

    const lote = listResp.response?.conversations ?? [];
    totalListadas += lote.length;

    const classificadas = await Promise.all(
      lote.map(async (conv): Promise<{ conv: ShopeeConversation; processar: boolean }> => {
        const conversationId = String(conv.conversation_id);
        if (!conv.latest_message_id) return { conv, processar: true };
        const [ultimaConhecida, conversaExistente] = await Promise.all([
          getMensagemShopeeByMessageId(String(conv.latest_message_id)),
          getConversaByConversationId(conversationId),
        ]);
      if (!conversaExistente) return { conv, processar: true };
        const marcadorIgual =
                conversaExistente.ultimaMensagemIdSincronizada != null &&
                conversaExistente.ultimaMensagemIdSincronizada === String(conv.latest_message_id);
              if (!marcadorIgual && !ultimaConhecida) return { conv, processar: true };

        // Refresh leve (só banco): mantém naoLidas e o nome do comprador
        // frescos sem chamar a Shopee. ultimaMensagem/status/pedido ficam
        // com os valores já gravados — nada mudou na conversa.
        await upsertConversaShopee({
          shopId,
          conversationId,
          compradorUserId: conv.to_id ? String(conv.to_id) : conversaExistente.compradorUserId ?? undefined,
          compradorUsername: conv.to_name ?? conversaExistente.compradorUsername ?? undefined,
          pedidoId: conversaExistente.pedidoId ?? undefined,
          ultimaMensagem: conversaExistente.ultimaMensagem ?? undefined,
          ultimaMensagemEm: conversaExistente.ultimaMensagemEm ?? undefined,
          naoLidas: conv.unread_count ?? 0,
          statusAtendimento: conversaExistente.statusAtendimento,
        });
        return { conv, processar: false };
      }),
    );
    for (const c of classificadas) {
      if (c.processar) {
            const idConversa = String(c.conv.conversation_id);
            if (conversasJaEnfileiradas.has(idConversa)) continue;
    conversasJaEnfileiradas.add(idConversa);
            paraProcessar.push(c.conv);
      } else ignoradasSemMudanca++;
    }

    const pageResult = listResp.response?.page_result;
    const proximo = pageResult?.next_cursor?.next_message_time_nano;
    if (!pageResult?.more || !proximo) break;
    const parsed = Number(proximo);
    if (!Number.isFinite(parsed)) break;
    nextTimestampNano = parsed;
  }

  // ── Fase 2: processar em lotes paralelos, do mais recente pro mais antigo ──
  // Prazo interno (45s < teto de 60s da função): ao estourar, a sync PARA por
  // conta própria, devolve o que falta em `restantes` e quem chamou grava o
  // log final — nada de morte silenciosa por timeout da plataforma. Como a
  // lista é da mais recente pra mais antiga e o que já foi processado é
  // pulado pela sonda da Fase 1, a próxima rodada continua de onde parou.
  let novasMensagens = 0;
  let respondidasPeloBot = 0;
  let processadas = 0;
  let comErro = 0;

  for (let i = 0; i < paraProcessar.length; i += CONCORRENCIA_CONVERSAS_CHAT) {
    if (i > 0 && estourouPrazo()) break;
    const lote = paraProcessar.slice(i, i + CONCORRENCIA_CONVERSAS_CHAT);
    const resultados = await Promise.all(
      lote.map((conv) => processarConversaShopeeChat({ shopId, accessToken: loja.accessToken }, conv)),
    );
    for (const r of resultados) {
      if (!r) { comErro++; continue; }
      processadas++;
      novasMensagens += r.novasMensagens;
      respondidasPeloBot += r.respondidasPeloBot;
    }
  }

  const restantes = paraProcessar.length - processadas;
  return {
    conversas: totalListadas,
    processadas,
    ignoradasSemMudanca,
    restantes,
    comErro,
    listaIncompleta,
    parcial: restantes > 0 || listaIncompleta,
    novasMensagens,
    respondidasPeloBot,
  };
}

/**
 * Atualiza UM pedido a partir de um evento em tempo real (push da Shopee):
 * busca o detalhe só dele e passa pelo mesmo processarPedidoShopee da sync
 * em lote. Usada pela reação automática em server/_core/shopeeRoutes.ts.
 * Não mexe em ultimaSincPedidos nem no financeiro — a sync periódica segue
 * sendo a fonte de verdade e cobre o restante.
 */
export async function atualizarPedidoShopeePorEvento(shopId: string, orderSn: string) {
  const loja = await getShopeeLojaByShopId(shopId);
  if (!loja) throw new Error("Loja Shopee nao encontrada ou nao conectada");

  const detailResp = await callShopApi<{
    response?: { order_list?: OrderDetail[] };
    error?: string;
    message?: string;
  }>("/api/v2/order/get_order_detail", shopId, loja.accessToken, {
    query: {
      order_sn_list: orderSn,
      response_optional_fields: "recipient_address,item_list,total_amount,actual_shipping_fee,buyer_cpf_id,invoice_data,buyer_username,buyer_user_id,package_list,shipping_carrier,checkout_shipping_carrier,fulfillment_type",
    },
  });
  if (detailResp.error) {
    throw new Error(`Shopee order.get_order_detail: ${detailResp.message ?? detailResp.error}`);
  }
  const order = detailResp.response?.order_list?.[0];
  if (!order) return { encontrado: false as const };

  const r = await processarPedidoShopee({ shopId, loja }, order);
  return { encontrado: true as const, ...r };
}
