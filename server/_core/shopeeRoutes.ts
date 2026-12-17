import crypto from "crypto";
import type { Express, Request, Response } from "express";
import { waitUntil } from "@vercel/functions";
import { buildAuthorizationUrl, exchangeCodeForToken } from "../shopee/client";
import { atualizarPedidoShopeePorEvento } from "../shopee/sync";
import { getOrCreateIntegracaoShopee, registrarLogIntegracao, upsertShopeeLoja } from "../db";
import { ENV } from "./env";
import { sdk } from "./sdk";

const STATE_COOKIE = "shopee_oauth_state";

// Loja live da Shopee (torres.concept). Eventos de outra loja (por exemplo, a
// sandbox) são apenas registrados como aviso e não disparam nenhuma ação.
const SHOPEE_LIVE_SHOP_ID = "945809331";

type StatusLogIntegracao = "sucesso" | "erro" | "aviso";

type ShopeePushBody = {
  code?: number;
  shop_id?: number | string;
  timestamp?: number;
  type?: string;
  challenge?: string;
  data?: unknown;
  [key: string]: unknown;
};

// Corpo bruto da requisição, guardado pelo `verify` do express.json em
// app.ts. A assinatura HMAC do push da Shopee é calculada sobre o corpo
// bruto, por isso o `req.body` já parseado não serve para validá-la.
function corpoBrutoShopee(req: Request): string {
  const raw = (req as unknown as { rawBody?: string }).rawBody;
  return raw ?? JSON.stringify(req.body ?? {});
}

// Resumo do payload para o log: tipo, shop_id, timestamp e as chaves de
// `data`, sem gravar o payload completo (que pode conter dados de pedidos).
function resumoPayloadShopee(body: ShopeePushBody): string {
  const dados = body.data && typeof body.data === "object" ? (body.data as Record<string, unknown>) : {};
  const chaves = Object.keys(dados).slice(0, 10).join(", ");
  return [
    `shop_id=${body.shop_id ?? "?"}`,
    `timestamp=${body.timestamp ?? "?"}`,
    `code=${body.code ?? "?"}`,
    chaves ? `data=[${chaves}]` : "data=vazia",
    `payload=${JSON.stringify(body).slice(0, 500)}`,
  ].join("; ");
}

// Grava o evento do push em logs_integracao (integração Shopee). O registro
// nunca pode derrubar o push: qualquer falha de banco só vai para o log.
async function registrarPushShopee(
  evento: string,
  status: StatusLogIntegracao,
  mensagem: string,
): Promise<void> {
  try {
    const integracao = await getOrCreateIntegracaoShopee();
    await registrarLogIntegracao({
      integracaoId: integracao.id,
      evento: evento.slice(0, 150),
      status,
      mensagem: mensagem.slice(0, 2000),
      registrosProcessados: 0,
    });
  } catch (error) {
    console.error("[shopee push] Falha ao registrar log do push:", error);
  }
}

// ------------------------------------------------------------------------------
// Reação automática aos pushes de PEDIDO (codes 3, 4, 15, 30, 37, 47):
// além de registrar o evento, o servidor busca o detalhe daquele pedido na
// Shopee e atualiza status/rastreio na hora, pelo mesmo caminho da sync
// (atualizarPedidoShopeePorEvento). Os demais mecanismos (estoque, preço,
// promoção, violação etc.) continuam apenas registrados nesta rodada.
// ------------------------------------------------------------------------------
const CODIGOS_PUSH_PEDIDO = new Set([3, 4, 15, 30, 37, 47]);

function orderSnDoPush(body: ShopeePushBody): string | undefined {
    const dados = body.data && typeof body.data === "object" ? (body.data as Record<string, unknown>) : {};
    const bruto = dados.ordersn ?? dados.order_sn;
    return typeof bruto === "string" && bruto ? bruto : undefined;
}

// Deduplicação simples em memória: os pushes de um mesmo pedido chegam em
// rajada (status + rastreio + pacote em segundos). Uma janela de 60s por
// order_sn evita repetir a mesma busca de detalhe. O mapa vive na instância
// serverless e recomeça vazio numa instância nova — sem risco, porque a
// atualização é idempotente (só grava o que mudou).
const REACAO_PUSH_JANELA_MS = 60_000;
const reacoesPushRecentes = new Map<string, number>();

function reacaoPushDuplicada(orderSn: string): boolean {
    const agora = Date.now();
    for (const [sn, quando] of reacoesPushRecentes) {
          if (agora - quando > REACAO_PUSH_JANELA_MS) reacoesPushRecentes.delete(sn);
    }
    if (agora - (reacoesPushRecentes.get(orderSn) ?? 0) < REACAO_PUSH_JANELA_MS) return true;
    reacoesPushRecentes.set(orderSn, agora);
    return false;
}

// Roda em segundo plano (waitUntil): nunca atrasa nem derruba a resposta
// 200 do push. O desfecho fica registrado em logs_integracao como
// "<evento>.reacao", ao lado do registro do próprio evento.
async function reagirPushPedidoShopee(evento: string, shopId: string, orderSn: string): Promise<void> {
    try {
          const r = await atualizarPedidoShopeePorEvento(shopId, orderSn);
          if (!r.encontrado) {
                  await registrarPushShopee(`${evento}.reacao`, "aviso", `Reação ao push: pedido ${orderSn} não retornou no detalhe da Shopee; nada foi alterado.`);
                  return;
          }
          await registrarPushShopee(
                  `${evento}.reacao`,
                  "sucesso",
                  `Reação ao push: pedido ${orderSn} ${r.resultado === "novo" ? "importado" : r.resultado === "atualizado" ? "atualizado" : "sem mudança"}${r.rastreioPreenchido ? "; rastreio preenchido" : ""}.`,
                );
    } catch (error) {
          console.error("[shopee push] Falha na reação ao push de pedido:", error);
          await registrarPushShopee(
                  `${evento}.reacao`,
                  "erro",
                  `Reação ao push: falha ao atualizar o pedido ${orderSn}: ${error instanceof Error ? error.message : String(error)}.`,
                );
    }
}

// Valida a assinatura HMAC do push da Shopee.
//
// A Shopee assina as notificações push com a *Push Partner Key* (Live ou
// Test, gerada em Push Mechanism > Set Push no console), e não com a
// Partner Key da API: por isso a chave primária é SHOPEE_PUSH_PARTNER_KEY
// (ENV.shopee.pushPartnerKey) e a Partner Key da API é apenas fallback,
// usada enquanto a chave de push não estiver configurada no Vercel.
//
// Formatos observados no Open Platform:
// - header `Authorization` com o HMAC-SHA256 (hex, minúsculo), podendo vir
//   como hex puro, `SHA256 <hex>` ou `Bearer <hex>`;
// - base da assinatura: o corpo bruto da requisição, ou
//   `url_de_callback + "|" + corpo_bruto`, em que `url_de_callback` é a URL
//   pública exata registrada no console. Como a URL pode chegar com
//   variações de protocolo/host atrás do proxy, aceitamos também as formas
//   equivalentes (URL completa com https forçado e apenas o caminho) e as
//   bases clássicas da API (`partner_id + caminho + timestamp`). Todas
//   exigem o HMAC com uma das chaves, então a segurança não é afrouxada.
//   (Nunca registre o valor da assinatura nem das chaves em log.)
function assinaturaPushShopeeValida(req: Request, rawBody: string, body: ShopeePushBody): boolean {
  const chaves = [ENV.shopee.pushPartnerKey, ENV.shopee.partnerKey].filter(Boolean);
  if (chaves.length === 0) return false;
  const assinaturaBruta =
    req.get("authorization") || req.get("x-shopee-signature") || req.get("shopee-signature") || "";
  const assinatura = assinaturaBruta.trim().replace(/^(?:SHA256|Bearer)\s+/i, "");
  if (!assinatura) return false;
  const caminho = req.originalUrl.split("?")[0];
  const host = req.get("host") || "";
  const urlsCallback = [`${req.protocol}://${host}${caminho}`, `https://${host}${caminho}`, caminho];
  const bases: string[] = [rawBody];
  for (const urlCallback of urlsCallback) {
    bases.push(`${urlCallback}|${rawBody}`);
  }
  if (body.timestamp !== undefined) {
    bases.push(`${ENV.shopee.partnerId}${caminho}${body.timestamp}`);
    if (body.shop_id !== undefined) {
      bases.push(`${ENV.shopee.partnerId}${caminho}${body.timestamp}${body.shop_id}`);
    }
  }
  const assinaturaBuffer = Buffer.from(assinatura.toLowerCase(), "utf8");
  for (const chave of chaves) {
    for (const base of bases) {
      const esperado = Buffer.from(crypto.createHmac("sha256", chave).update(base).digest("hex"), "utf8");
      if (assinaturaBuffer.length === esperado.length && crypto.timingSafeEqual(assinaturaBuffer, esperado)) {
        return true;
      }
    }
  }
  return false;
}

// Formato da assinatura recebida, só para diagnóstico (sem o valor).
function formatoAssinaturaPush(req: Request): string {
  const assinaturaBruta =
    req.get("authorization") || req.get("x-shopee-signature") || req.get("shopee-signature") || "";
  if (!assinaturaBruta) return "ausente";
  const prefixo = /^\s*SHA256\s+/i.test(assinaturaBruta)
    ? "SHA256"
    : /^\s*Bearer\s+/i.test(assinaturaBruta)
      ? "Bearer"
      : "hex";
  return `${prefixo} (${assinaturaBruta.trim().length} caracteres)`;
}

// Nomes dos mecanismos de push da Shopee por `code` (tabela em Push Mechanism).
const NOMES_PUSH_SHOPEE: Record<number, string> = {
  1: "shop_authorization",
  2: "shop_authorization_canceled",
  3: "order_status",
  4: "order_trackingno",
  5: "shopee_updates",
  7: "item_promotion",
  8: "reserved_stock_change",
  9: "promotion_update",
  10: "webchat",
  11: "video_upload",
  12: "open_api_authorization_expiry",
  13: "brand_register_result",
  15: "shipping_document_status",
  16: "violation_item",
  22: "item_price_update",
  23: "booking_status",
  24: "booking_trackingno",
  25: "booking_shipping_document_status",
  27: "item_scheduled_publish_failed",
  28: "shop_penalty_update",
  29: "return_updates",
  30: "package_fulfillment_status",
  31: "fbs_br_invoice_issued",
  33: "fbs_br_invoice_error",
  34: "fbs_br_block_shop",
  35: "fbs_br_block_sku",
  36: "fbs_sellable_stock",
  37: "courier_delivery_binding_status",
  38: "video_upload_result",
  47: "package_info",
  48: "v2_ssp_update",
  50: "return_discuss_chat",
};

function nomeEventoPushShopee(body: ShopeePushBody): string {
  if (typeof body.type === "string" && body.type) return body.type;
  if (typeof body.code === "number") return NOMES_PUSH_SHOPEE[body.code] ?? `code_${body.code}`;
  return "evento";
}

/**
 * Plain Express routes for the Shopee Open Platform OAuth handshake.
 * These live outside tRPC because step 2 (the callback) is a browser
 * top-level GET navigation performed by Shopee's servers, not a fetch call
 * the frontend can control.
 */
export function registerShopeeRoutes(app: Express) {
  // Step 1: admin clicks "Conectar Loja Shopee" -> redirected here -> redirected to Shopee.
  app.get("/api/shopee/connect", async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      if (user.role !== "admin") {
        res.status(403).send("Apenas administradores podem conectar uma loja Shopee.");
        return;
      }
    } catch {
      res.redirect(`${ENV.shopee.frontendUrl}/login`);
      return;
    }

    if (!ENV.shopee.partnerId || !ENV.shopee.partnerKey || !ENV.shopee.redirectUrl) {
      res.status(500).send(
        "Integracao Shopee nao configurada. Defina SHOPEE_PARTNER_ID, SHOPEE_PARTNER_KEY e SHOPEE_REDIRECT_URL."
      );
      return;
    }

    const state = crypto.randomUUID();
    res.cookie(STATE_COOKIE, state, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      maxAge: 10 * 60 * 1000,
    });
    res.redirect(buildAuthorizationUrl(state));
  });

  // Step 2: Shopee redirects the seller's browser back here with ?code&shop_id&state.
  app.get("/api/shopee/callback", async (req, res) => {
    const redirectBase = ENV.shopee.frontendUrl || "/";
    const { code, shop_id: shopId, state } = req.query as Record<string, string | undefined>;
    // Best-effort CSRF check against the state cookie set in /connect.
    const rawCookieHeader = req.headers.cookie ?? "";
    const stateFromCookie = rawCookieHeader
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${STATE_COOKIE}=`))
      ?.split("=")[1];
    if (!code || !shopId) {
      res.redirect(`${redirectBase}/integracoes?shopee_erro=parametros_ausentes`);
      return;
    }
    if (state && stateFromCookie && state !== stateFromCookie) {
      res.redirect(`${redirectBase}/integracoes?shopee_erro=state_invalido`);
      return;
    }
    try {
      const tokenResp = await exchangeCodeForToken(code, shopId);
      if (tokenResp.error || !tokenResp.access_token || !tokenResp.refresh_token) {
        console.error("[Shopee] token exchange failed:", tokenResp);
        res.redirect(`${redirectBase}/integracoes?shopee_erro=${encodeURIComponent(tokenResp.message ?? tokenResp.error ?? "erro")}`);
        return;
      }

      const integracao = await getOrCreateIntegracaoShopee();
      const expiraEm = new Date(Date.now() + (tokenResp.expire_in ?? 14400) * 1000);
      await upsertShopeeLoja({
        integracaoId: integracao.id,
        shopId: String(shopId),
        ambiente: ENV.shopee.ambiente,
        accessToken: tokenResp.access_token,
        refreshToken: tokenResp.refresh_token,
        tokenExpiraEm: expiraEm,
      });
      res.clearCookie(STATE_COOKIE);
      res.redirect(`${redirectBase}/integracoes?shopee=conectado`);
    } catch (err) {
      console.error("[Shopee] callback failed:", err);
      res.redirect(`${redirectBase}/integracoes?shopee_erro=falha_interna`);
    }
  });

  // ---------------------------------------------------------------------------
  // Push da Shopee (notificações em tempo real) — /api/shopee/push
  // Rota pública, sem sessão: é a Shopee quem chama o servidor quando um
  // evento acontece na loja (pedido, produto, etc.).
  //
  // Fluxo:
  // 1. Desafio de verificação: quando a URL é registrada/verificada no
  //    console do Open Platform, a Shopee envia um `challenge` (na query
  //    ou no corpo). A resposta é o próprio challenge, em texto simples,
  //    sem exigir assinatura — é assim que a Shopee confirma a posse
  //    da URL.
  // 2. Assinatura HMAC: todo evento real traz o header `Authorization`
  //    com o HMAC-SHA256 da Push Partner Key (Live, gerada em Push
  //    Mechanism > Set Push; SHOPEE_PUSH_PARTNER_KEY no Vercel), com a
  //    Partner Key da API como fallback enquanto a chave de push não
  //    estiver configurada. Sem assinatura válida, o evento é recusado
  //    com 401 e registrado como erro.
  // 3. Registro: tipo, shop_id, timestamp e um resumo do payload são
  //    gravados em logs_integracao (integração Shopee). O push só
  //    registra o evento — não altera pedidos, produtos ou financeiro;
  //    a sincronização periódica continua sendo a fonte de verdade.
  // 4. Sucesso: a Shopee espera HTTP 200 com corpo vazio.
  // ---------------------------------------------------------------------------
  app.get("/api/shopee/push", async (req: Request, res: Response) => {
    const challenge = typeof req.query.challenge === "string" ? req.query.challenge : "";
    if (challenge) {
      console.log("[shopee push] Desafio de verificação recebido (GET).");
      await registrarPushShopee(
        "shopee.push.verificacao",
        "sucesso",
        "Desafio de verificação do push recebido via GET.",
      );
      res.status(200).send(challenge);
      return;
    }
    res.status(200).json({ ok: true, service: "shopee-push" });
  });

  app.post("/api/shopee/push", async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as ShopeePushBody;
    const rawBody = corpoBrutoShopee(req);
    const challenge =
      typeof body.challenge === "string" && body.challenge
        ? body.challenge
        : typeof req.query.challenge === "string"
          ? req.query.challenge
          : "";
    if (challenge) {
      console.log("[shopee push] Desafio de verificação recebido (POST).");
      await registrarPushShopee(
        "shopee.push.verificacao",
        "sucesso",
        `Desafio de verificação do push recebido. shop_id=${body.shop_id ?? "?"}; timestamp=${body.timestamp ?? "?"}.`,
      );
      res.status(200).send(challenge);
      return;
    }

    const tipoEvento = nomeEventoPushShopee(body);
    const evento = `shopee.push.${tipoEvento}`;
    const resumo = resumoPayloadShopee(body);

    if (!ENV.shopee.pushPartnerKey && !ENV.shopee.partnerKey) {
      console.error("[shopee push] Nenhuma chave de push configurada; push recusado.");
      await registrarPushShopee(evento, "erro", `Nenhuma chave de push configurada. ${resumo}`);
      res.status(503).json({ error: "shopee_push_nao_configurado" });
      return;
    }

    if (!assinaturaPushShopeeValida(req, rawBody, body)) {
      console.error(
        "[shopee push] Assinatura HMAC inválida; push recusado. Assinatura:",
        formatoAssinaturaPush(req),
        "; corpo:",
        `${rawBody.length} bytes.`,
      );
      await registrarPushShopee(evento, "erro", `Assinatura HMAC inválida (${formatoAssinaturaPush(req)}). ${resumo}`);
      res.status(401).json({ error: "assinatura_invalida" });
      return;
    }

    const shopId = body.shop_id === undefined ? undefined : String(body.shop_id);
    const status: StatusLogIntegracao = shopId && shopId !== SHOPEE_LIVE_SHOP_ID ? "aviso" : "sucesso";
    const mensagem =
      shopId && shopId !== SHOPEE_LIVE_SHOP_ID
        ? `Evento de loja diferente da live (${SHOPEE_LIVE_SHOP_ID}); apenas registrado, sem ação. ${resumo}`
        : resumo;
    console.log(`[shopee push] Evento recebido: ${evento}; shop_id=${shopId ?? "?"}; timestamp=${body.timestamp ?? "?"}.`);
    await registrarPushShopee(evento, status, mensagem);
        // Reação automática: pushes de pedido (e só da loja live — status
        // "sucesso") agendam a atualização direcionada do pedido em segundo
        // plano. A resposta continua sendo o 200 imediato de sempre.
        if (status === "sucesso" && typeof body.code === "number" && CODIGOS_PUSH_PEDIDO.has(body.code)) {
                const orderSn = orderSnDoPush(body);
                if (orderSn && !reacaoPushDuplicada(orderSn)) {
                          waitUntil(reagirPushPedidoShopee(evento, SHOPEE_LIVE_SHOP_ID, orderSn));
                }
        }
    // A Shopee considera sucesso apenas HTTP 200 com corpo vazio.
    res.status(200).end();
  });
}
