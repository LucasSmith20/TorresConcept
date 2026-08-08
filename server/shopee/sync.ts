import { callShopApi, getComments, getConversationList, getMessages, sendChatMessage } from "./client";
import {
  createItemPedido,
  createPedido,
  createProduto,
  getPedidoByNumeroPedido,
  getProdutoByCodigoInterno,
  getShopeeLojaByShopId,
  updateShopeeLojaSincronizacao,
  getAvaliacaoByCommentId,
  createAvaliacaoShopee,
  getConfiguracaoRespostasAvaliacao,
  upsertConversaShopee,
  getConversaByConversationId,
  getMensagemShopeeByMessageId,
  createMensagemShopeeChat,
  getPedidoMaisRecentePorComprador,
} from "../db";
import type { NfeDadosExtras } from "../nfe/payload";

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

/**
 * Pulls the first page of active products from a connected Shopee shop and
 * upserts them into the local `produtos` catalog. Products are matched by
 * `codigoInterno = SHOPEE-<item_id>` so re-running sync is idempotent.
 */
export async function syncProdutosShopee(shopId: string) {
  const loja = await getShopeeLojaByShopId(shopId);
  if (!loja) throw new Error("Loja Shopee nao encontrada ou nao conectada");

  const listResp = await callShopApi<{
    response?: { item?: { item_id: number }[] };
    error?: string;
    message?: string;
  }>("/api/v2/product/get_item_list", shopId, loja.accessToken, {
    query: { offset: 0, page_size: 50, item_status: "NORMAL" },
  });

  if (listResp.error) {
    throw new Error(`Shopee product.get_item_list: ${listResp.message ?? listResp.error}`);
  }

  const itemIds = (listResp.response?.item ?? []).map((i) => i.item_id);
  if (itemIds.length === 0) {
    await updateShopeeLojaSincronizacao(shopId, "ultimaSincProdutos");
    return { processados: 0, novos: 0, atualizados: 0 };
  }

  const infoResp = await callShopApi<{
    response?: {
      item_list?: {
        item_id: number;
        item_name: string;
        item_sku?: string;
        image?: { image_url_list?: string[] };
        price_info?: { current_price?: number }[];
      }[];
    };
    error?: string;
    message?: string;
  }>("/api/v2/product/get_item_base_info", shopId, loja.accessToken, {
    query: { item_id_list: itemIds.join(",") },
  });

  if (infoResp.error) {
    throw new Error(`Shopee product.get_item_base_info: ${infoResp.message ?? infoResp.error}`);
  }

  let novos = 0;
  let atualizados = 0;

  for (const item of infoResp.response?.item_list ?? []) {
    const codigoInterno = `SHOPEE-${item.item_id}`;
    const existente = await getProdutoByCodigoInterno(codigoInterno);
    if (existente) {
      atualizados += 1;
      continue;
    }
    await createProduto({
      codigoInterno,
      sku: item.item_sku || undefined,
      nome: item.item_name,
      fotoUrl: item.image?.image_url_list?.[0] || undefined,
      precoVenda: item.price_info?.[0]?.current_price ? String(item.price_info[0].current_price) : "0.00",
    });
    novos += 1;
  }

  await updateShopeeLojaSincronizacao(shopId, "ultimaSincProdutos");
  return { processados: itemIds.length, novos, atualizados };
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

  const listResp = await callShopApi<{
    response?: { order_list?: { order_sn: string }[] };
    error?: string;
    message?: string;
  }>("/api/v2/order/get_order_list", shopId, loja.accessToken, {
    query: {
      time_range_field: "create_time",
      time_from: quinzeDiasAtras,
      time_to: now,
      page_size: 50,
    },
  });

  if (listResp.error) {
    throw new Error(`Shopee order.get_order_list: ${listResp.message ?? listResp.error}`);
  }

  const orderSns = (listResp.response?.order_list ?? []).map((o) => o.order_sn);
  if (orderSns.length === 0) {
    await updateShopeeLojaSincronizacao(shopId, "ultimaSincPedidos");
    return { processados: 0, novos: 0, ignorados: 0 };
  }

  // Campos extras pedidos especificamente para conseguir emitir NF-e depois:
  // valor total pago, frete e CPF do comprador (obrigatorio para a nota).
  // Nomes de campo do "invoice_data"/"buyer_cpf_id" seguem a doc publica da
  // Shopee para o Brasil — vale confirmar contra a resposta real da sua loja
  // na primeira sincronizacao (Registo de Sincronizacoes mostra o log).
  const detailResp = await callShopApi<{
    response?: {
      order_list?: {
        order_sn: string;
        total_amount?: number | string;
        actual_shipping_fee?: number | string;
        estimated_shipping_fee?: number | string;
        buyer_cpf_id?: string;
        buyer_username?: string;
        buyer_user_id?: number;
        invoice_data?: { number?: string; tax_id?: string };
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
      }[];
    };
    error?: string;
    message?: string;
  }>("/api/v2/order/get_order_detail", shopId, loja.accessToken, {
    query: {
      order_sn_list: orderSns.join(","),
      response_optional_fields: "recipient_address,item_list,total_amount,actual_shipping_fee,buyer_cpf_id,invoice_data,buyer_username,buyer_user_id",
    },
  });

  if (detailResp.error) {
    throw new Error(`Shopee order.get_order_detail: ${detailResp.message ?? detailResp.error}`);
  }

  let novos = 0;
  let ignorados = 0;

  for (const order of detailResp.response?.order_list ?? []) {
    const existente = await getPedidoByNumeroPedido(order.order_sn);
    if (existente) {
      ignorados += 1;
      continue;
    }

    const cpfCnpjComprador = order.invoice_data?.number || order.invoice_data?.tax_id || order.buyer_cpf_id || undefined;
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

    await createPedido({
      numeroPedido: order.order_sn,
      clienteNome: order.recipient_address?.name,
      clienteEndereco: order.recipient_address?.full_address,
      plataforma: "shopee",
      status: "em_separacao",
      skuPrincipal: order.item_list?.[0]?.item_sku || undefined,
      // shopId e buyerUsername ficam salvos aqui (não há colunas dedicadas em
      // `pedidos`): shopId agrupa pedidos por loja para gerar etiquetas via
      // API; buyerUsername liga o pedido à conversa de chat do comprador.
      dadosExtras: { nfe: nfeExtras, shopId, buyerUsername: order.buyer_username, buyerUserId: order.buyer_user_id },
    });

    const pedidoCriado = await getPedidoByNumeroPedido(order.order_sn);
    if (pedidoCriado) {
      for (const item of order.item_list ?? []) {
        const produto = item.item_id ? await getProdutoByCodigoInterno(`SHOPEE-${item.item_id}`) : undefined;
        await createItemPedido({
          pedidoId: pedidoCriado.id,
          produtoId: produto?.id,
          skuAnuncio: item.item_sku || item.model_sku || undefined,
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

    novos += 1;
  }

  await updateShopeeLojaSincronizacao(shopId, "ultimaSincPedidos");
  return { processados: orderSns.length, novos, ignorados };
}

/**
 * Puxa as avaliações/comentários que os compradores deixaram na loja
 * (`product.get_comment`) e, para as que ainda não têm resposta da loja,
 * gera uma sugestão de resposta a partir dos modelos configurados —
 * fica pendente de revisão do admin, nunca publica sozinho.
 */
export async function syncAvaliacoesShopee(shopId: string) {
  const loja = await getShopeeLojaByShopId(shopId);
  if (!loja) throw new Error("Loja Shopee nao encontrada ou nao conectada");

  const config = await getConfiguracaoRespostasAvaliacao();

  let cursor = "";
  let novos = 0;
  let paginas = 0;
  const MAX_PAGINAS = 10; // limite de segurança para lojas com muito histórico

  do {
    const resp = await getComments(shopId, loja.accessToken, { cursor, pageSize: 50 });
    if (resp.error) {
      throw new Error(`Shopee product.get_comment: ${resp.message ?? resp.error}`);
    }

    const comentarios = resp.response?.item_comment_list ?? [];
    for (const c of comentarios) {
      if (!c.comment_id) continue;
      const existente = await getAvaliacaoByCommentId(String(c.comment_id));
      if (existente) continue;

      const nota = c.rating_star ?? 5;
      let nomeProduto = c.item_id ? `Item ${c.item_id}` : "Produto";
      if (c.item_id) {
        const produto = await getProdutoByCodigoInterno(`SHOPEE-${c.item_id}`);
        if (produto) nomeProduto = produto.nome;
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
        respostaSugerida,
        respostaStatus: jaTemResposta ? "enviada" : respostaStatus,
        respostaLoja: c.comment_reply?.reply,
        dataAvaliacao: c.create_time ? new Date(c.create_time * 1000) : undefined,
      });
      novos++;
    }

    cursor = resp.response?.next_cursor ?? "";
    paginas++;
    if (!resp.response?.more || !cursor) break;
  } while (paginas < MAX_PAGINAS);

  return { novos, paginas };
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
export async function syncConversasShopeeChat(shopId: string) {
  const loja = await getShopeeLojaByShopId(shopId);
  if (!loja) throw new Error("Loja Shopee nao encontrada ou nao conectada");

  const listResp = await getConversationList(shopId, loja.accessToken, { pageSize: 25 });
  if (listResp.error) {
    throw new Error(`Shopee sellerchat.get_conversation_list: ${listResp.message ?? listResp.error}`);
  }

  const conversas = listResp.response?.conversations ?? [];
  let novasMensagens = 0;
  let respondidasPeloBot = 0;

  for (const conv of conversas) {
    const conversationId = String(conv.conversation_id);
    const msgsResp = await getMessages(shopId, loja.accessToken, conversationId, { pageSize: 10 });
    if (msgsResp.error) continue; // não derruba o lote inteiro por uma conversa com erro

    const mensagens = (msgsResp.response?.messages ?? []).slice().reverse(); // mais antigas primeiro
    let ultimaMensagemTexto: string | undefined;
    let ultimaMensagemEm: Date | undefined;
    let novaMensagemDoComprador: { texto: string; fromId?: number } | undefined;

    for (const m of mensagens) {
      if (!m.message_id) continue;
      const existente = await getMensagemShopeeByMessageId(String(m.message_id));
      const texto = m.content?.text ?? "";
      const remetente: "comprador" | "loja" = m.from_id && m.from_id === conv.to_id ? "comprador" : "loja";

      if (!existente) {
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

        const envio = await sendChatMessage(shopId, loja.accessToken, conv.to_id, respostaBot);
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
    } else if (!novasMensagens) {
      // Sem mensagem nova nesta sincronização: mantém o status atual se a
      // conversa já existir, ou marca como aguardando humano se for nova.
      const existenteConversa = await getConversaByConversationId(conversationId);
      statusAtendimento = (existenteConversa?.statusAtendimento as typeof statusAtendimento) ?? "aguardando_humano";
    }

    await upsertConversaShopee({
      shopId,
      conversationId,
      compradorUserId: conv.to_id ? String(conv.to_id) : undefined,
      compradorUsername: conv.to_name,
      pedidoId: pedido?.id,
      ultimaMensagem: ultimaMensagemTexto ?? conv.last_message_content?.text,
      ultimaMensagemEm,
      naoLidas: conv.unread_count ?? 0,
      statusAtendimento,
    });
  }

  return { conversas: conversas.length, novasMensagens, respondidasPeloBot };
}
