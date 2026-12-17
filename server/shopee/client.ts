import crypto from "crypto";
import { ProxyAgent, type Dispatcher } from "undici";
import { ENV } from "../_core/env";

/**
 * Se SHOPEE_PROXY_URL estiver configurado, todas as chamadas servidor-a-
 * servidor pra Shopee passam por esse proxy (que deve ter IP de saída
 * fixo) — necessário pro IP Whitelist declarado no Go Live pra liberar
 * dados sensíveis desmascarados. Sem a env, comportamento inalterado.
 */
let proxyDispatcher: Dispatcher | undefined;
function getProxyDispatcher(): Dispatcher | undefined {
  if (!ENV.shopee.proxyUrl) return undefined;
  if (!proxyDispatcher) proxyDispatcher = new ProxyAgent(ENV.shopee.proxyUrl);
  return proxyDispatcher;
}

type FetchInitComDispatcher = RequestInit & { dispatcher?: Dispatcher };

/**
 * Thin client for the Shopee Open Platform v2 API.
 *
 * Docs: https://open.shopee.com/documents (Authorization and Authentication).
 * Every request must be signed with HMAC-SHA256 using the app's Partner Key.
 * There are two kinds of sign base strings:
 *  - Public APIs (auth/token endpoints): partner_id + path + timestamp
 *  - Shop APIs (product/order/etc):      partner_id + path + timestamp + access_token + shop_id
 */

export type ShopeeAmbiente = "sandbox" | "producao";
export type ShopeeRegiao = "global" | "br";

const AUTH_HOSTS: Record<ShopeeAmbiente, Record<ShopeeRegiao, string>> = {
  producao: {
    global: "https://open.shopee.com",
    br: "https://open.shopee.com.br",
  },
  sandbox: {
    global: "https://open.sandbox.test-stable.shopee.com",
    br: "https://open.sandbox.test-stable.shopee.com.br",
  },
};

const API_HOSTS: Record<ShopeeAmbiente, string> = {
  producao: "https://partner.shopeemobile.com",
  sandbox: "https://openplatform.sandbox.test-stable.shopee.sg",
};

function getPartnerId(): number {
  const id = Number(ENV.shopee.partnerId);
  if (!id) throw new Error("SHOPEE_PARTNER_ID nao configurado");
  return id;
}

function getPartnerKey(): string {
  if (!ENV.shopee.partnerKey) throw new Error("SHOPEE_PARTNER_KEY nao configurado");
  return ENV.shopee.partnerKey;
}

function sign(baseString: string): string {
  return crypto.createHmac("sha256", getPartnerKey()).update(baseString).digest("hex");
}

export function getApiHost(): string {
  return API_HOSTS[ENV.shopee.ambiente];
}

/**
 * Builds the browser-facing authorization link the seller must open to
 * connect (or reconnect) a shop. `state` is echoed back untouched to the
 * callback and is used here to carry a CSRF token.
 */
export function buildAuthorizationUrl(state: string): string {
  const partnerId = getPartnerId();
  const host = AUTH_HOSTS[ENV.shopee.ambiente][ENV.shopee.regiao];
  const params = new URLSearchParams({
    partner_id: String(partnerId),
    auth_type: "seller",
    redirect_uri: ENV.shopee.redirectUrl,
    response_type: "code",
    state,
  });
  return `${host}/auth?${params.toString()}`;
}

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expire_in?: number;
  shop_id?: number;
  error?: string;
  message?: string;
  request_id?: string;
};

/** Signs a "Public API" call (used for the auth/token endpoints). */
function signPublicRequest(path: string) {
  const partnerId = getPartnerId();
  const timestamp = Math.floor(Date.now() / 1000);
  const baseString = `${partnerId}${path}${timestamp}`;
  return { partnerId, timestamp, sign: sign(baseString) };
}

/** Exchanges the one-time authorization `code` for an access/refresh token pair. */
export async function exchangeCodeForToken(code: string, shopId: string): Promise<TokenResponse> {
  const path = "/api/v2/auth/token/get";
  const { partnerId, timestamp, sign: signature } = signPublicRequest(path);
  const url = `${getApiHost()}${path}?partner_id=${partnerId}&timestamp=${timestamp}&sign=${signature}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, shop_id: Number(shopId), partner_id: partnerId }),
    dispatcher: getProxyDispatcher(),
  } as FetchInitComDispatcher);
  return res.json();
}

/** Refreshes an access token using the shop's current refresh_token. */
export async function refreshShopToken(shopId: string, refreshToken: string): Promise<TokenResponse> {
  const path = "/api/v2/auth/access_token/get";
  const { partnerId, timestamp, sign: signature } = signPublicRequest(path);
  const url = `${getApiHost()}${path}?partner_id=${partnerId}&timestamp=${timestamp}&sign=${signature}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shop_id: Number(shopId), refresh_token: refreshToken, partner_id: partnerId }),
    dispatcher: getProxyDispatcher(),
  } as FetchInitComDispatcher);
  return res.json();
}

/**
 * Calls an authenticated Shop API (product/order/logistics endpoints) with
 * the correct HMAC signature and shop-level access token.
 */
async function callShopApiRaw<T = any>(
  path: string,
  shopId: string,
  accessToken: string,
  options: { method?: "GET" | "POST"; query?: Record<string, string | number>; body?: unknown } = {}
): Promise<T> {
  const partnerId = getPartnerId();
  const timestamp = Math.floor(Date.now() / 1000);
  const baseString = `${partnerId}${path}${timestamp}${accessToken}${shopId}`;
  const signature = sign(baseString);

  const query = new URLSearchParams({
    partner_id: String(partnerId),
    timestamp: String(timestamp),
    sign: signature,
    access_token: accessToken,
    shop_id: String(shopId),
    ...Object.fromEntries(Object.entries(options.query ?? {}).map(([k, v]) => [k, String(v)])),
  });

  const method = options.method ?? "GET";
  const res = await fetch(`${getApiHost()}${path}?${query.toString()}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: method === "POST" && options.body ? JSON.stringify(options.body) : undefined,
    dispatcher: getProxyDispatcher(),
  } as FetchInitComDispatcher);
  return res.json();
}

/**
 * Same signing/auth as `callShopApi`, but for endpoints that return a raw
 * binary payload (e.g. `download_shipping_document`, which returns a PDF)
 * instead of JSON. Shopee returns a JSON error body (not a PDF) when the
 * request fails, so we sniff the content-type to tell the two apart.
 */
async function callShopApiBinaryRaw(
  path: string,
  shopId: string,
  accessToken: string,
  body: unknown
): Promise<Buffer> {
  const partnerId = getPartnerId();
  const timestamp = Math.floor(Date.now() / 1000);
  const baseString = `${partnerId}${path}${timestamp}${accessToken}${shopId}`;
  const signature = sign(baseString);

  const query = new URLSearchParams({
    partner_id: String(partnerId),
    timestamp: String(timestamp),
    sign: signature,
    access_token: accessToken,
    shop_id: String(shopId),
  });

  const res = await fetch(`${getApiHost()}${path}?${query.toString()}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    dispatcher: getProxyDispatcher(),
  } as FetchInitComDispatcher);

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(`Shopee retornou erro em ${path}: ${JSON.stringify(errJson)}`);
  }

  const arrayBuf = await res.arrayBuffer();
  return Buffer.from(arrayBuf);
}

// ─── LOGISTICS: DOCUMENTOS DE ENVIO (ETIQUETA OFICIAL) ────────────────────────
export type ShippingDocumentType = "THERMAL_AIR_WAYBILL" | "NORMAL_AIR_WAYBILL";

export interface ShippingDocOrderRef {
  order_sn: string;
  package_number?: string;
}

export interface ShippingDocResultItem {
  order_sn: string;
  package_number?: string;
  status?: string; // "READY" | "FAILED" | "PROCESSING"
  fail_error?: string;
  fail_message?: string;
}

/** Pede à Shopee para gerar (assincronamente) o PDF oficial de etiquetas para os pedidos informados. */
export async function createShippingDocument(
  shopId: string,
  accessToken: string,
  orderList: ShippingDocOrderRef[],
  docType: ShippingDocumentType = "THERMAL_AIR_WAYBILL"
): Promise<{ response?: unknown; error?: string; message?: string }> {
  return callShopApi("/api/v2/logistics/create_shipping_document", shopId, accessToken, {
    method: "POST",
    body: { order_list: orderList, shipping_document_type: docType },
  });
}

/** Consulta se o(s) documento(s) pedido(s) em `createShippingDocument` já estão prontos para download. */
export async function getShippingDocumentResult(
  shopId: string,
  accessToken: string,
  orderList: ShippingDocOrderRef[],
  docType: ShippingDocumentType = "THERMAL_AIR_WAYBILL"
): Promise<{ response?: { result_list?: ShippingDocResultItem[] }; error?: string; message?: string }> {
  return callShopApi("/api/v2/logistics/get_shipping_document_result", shopId, accessToken, {
    method: "POST",
    body: { order_list: orderList, shipping_document_type: docType },
  });
}

/** Baixa o PDF oficial já pronto (uma página por pedido, na mesma ordem de `orderList`). */
export async function downloadShippingDocument(
  shopId: string,
  accessToken: string,
  orderList: ShippingDocOrderRef[],
  docType: ShippingDocumentType = "THERMAL_AIR_WAYBILL"
): Promise<Buffer> {
  return callShopApiBinary("/api/v2/logistics/download_shipping_document", shopId, accessToken, {
    order_list: orderList,
    shipping_document_type: docType,
  });
}

// ─── PRODUCT: AVALIAÇÕES/COMENTÁRIOS DE COMPRADORES ───────────────────────────
export interface ShopeeComment {
  comment_id: string;
  item_id?: number;
  model_id?: number;
  order_sn?: string;
  comment?: string;
  rating_star?: number;
  create_time?: number;
  buyer_username?: string;
  comment_reply?: { reply?: string; hidden?: boolean; create_time?: number };
  // Mídia anexada pelo comprador à avaliação (doc oficial de get_comment):
  // URLs públicas do CDN da Shopee — exibidas direto, sem baixar/re-hospedar.
  media?: { image_url_list?: string[]; video_url_list?: string[] };
}

/** Busca uma página de avaliações/comentários dos compradores da loja (paginado por cursor). */
export async function getComments(
  shopId: string,
  accessToken: string,
  opts: { cursor?: string; pageSize?: number } = {}
): Promise<{
  response?: { item_comment_list?: ShopeeComment[]; more?: boolean; next_cursor?: string };
  error?: string;
  message?: string;
}> {
  return callShopApi("/api/v2/product/get_comment", shopId, accessToken, {
    query: { cursor: opts.cursor ?? "", page_size: opts.pageSize ?? 50 },
  });
}

/** Publica a resposta da loja a um ou mais comentários. */
export async function replyComments(
  shopId: string,
  accessToken: string,
  respostas: { comment_id: string; comment: string }[]
): Promise<{
  response?: { result_list?: { comment_id: string; success?: boolean; fail_error?: string; fail_message?: string }[] };
  error?: string;
  message?: string;
}> {
  return callShopApi("/api/v2/product/reply_comment", shopId, accessToken, {
    method: "POST",
    body: { comment_list: respostas },
  });
}

// ─── SELLERCHAT: CONVERSAS COM COMPRADORES ────────────────────────────────────
export interface ShopeeConversation {
  conversation_id: number | string;
  to_id?: number;
  to_name?: string;
      // ATENÇÃO: na resposta de get_conversation_list os campos da última
    // mensagem usam o prefixo "latest_" (latest_message_id,
    // latest_message_content, latest_message_type) — NÃO existe
    // "last_message_id" na resposta (só "last_read_message_id", que é a
    // última mensagem lida). A sonda incremental da sync depende destes
    // nomes exatos; ver patch v3.
  latest_message_id?: string;

latest_message_content?: { text?: string };
    latest_message_type?: string;
  latest_message_from_id?: number;
  unread_count?: number;
}

/** Lista as conversas mais recentes da caixa de entrada da loja. */
export async function getConversationList(
  shopId: string,
  accessToken: string,
  opts: { type?: string; nextTimestampNano?: number; pageSize?: number } = {}
): Promise<{
  response?: {    conversations?: ShopeeConversation[];    page_result?: {      page_size?: number;      more?: boolean;      next_cursor?: { next_message_time_nano?: string; conversation_id?: string };    };  };
  error?: string;
  message?: string;
}> {
  return callShopApi("/api/v2/sellerchat/get_conversation_list", shopId, accessToken, {
    query: { direction: "latest", type: opts.type ?? "all", page_size: opts.pageSize ?? 25, ...(opts.nextTimestampNano ? { next_timestamp_nano: opts.nextTimestampNano } : {}) },
  });
}

export interface ShopeeChatMessage {
  message_id: string;
  conversation_id: string | number;
  from_id?: number;
  to_id?: number;
  from_shop_id?: number;
  message_type?: string;
  content?: { text?: string };
  created_timestamp?: number;
}

/** Busca as mensagens de uma conversa específica (mais recentes primeiro). */
export async function getMessages(
  shopId: string,
  accessToken: string,
  conversationId: string,
  opts: { offset?: string; pageSize?: number } = {}
): Promise<{
  response?: { messages?: ShopeeChatMessage[]; more?: boolean; next_offset?: string };
  error?: string;
  message?: string;
}> {
  return callShopApi("/api/v2/sellerchat/get_message", shopId, accessToken, {
    query: { conversation_id: conversationId, page_size: opts.pageSize ?? 25, ...(opts.offset ? { offset: opts.offset } : {}) },
  });
}

/** Envia uma mensagem de texto pra um comprador (`toId` é o user_id dele, não o conversation_id). */
export async function sendChatMessage(
  shopId: string,
  accessToken: string,
  toId: number | string,
  texto: string
): Promise<{ response?: { message_id?: string }; error?: string; message?: string }> {
  return callShopApi("/api/v2/sellerchat/send_message", shopId, accessToken, {
    method: "POST",
    body: { to_id: Number(toId), message_type: "text", content: { text: texto } },
  });
}

/**
 * Renovação automática do access_token da loja (expira em ~4h na Shopee).
 * Antes de cada chamada autenticada, confere `tokenExpiraEm` salvo em
 * `shopee_lojas`; se vencido (ou a vencer em <10 min), usa o refresh_token
 * salvo em `refreshShopToken` e PERSISTE o novo access_token, o
 * refresh_token ROTACIONADO e a nova expiração. Se a API responder erro de
 * token inválido mesmo assim, força um refresh e repete a chamada uma vez.
 * O import do db é dinâmico para não criar ciclo de imports com este client.
 */
const TOKEN_REFRESH_MARGIN_MS = 10 * 60 * 1000;
const refreshInFlight = new Map<string, Promise<string | null>>();

async function refreshAndPersistShopToken(
  shopId: string,
  refreshToken: string
): Promise<string | null> {
  const existing = refreshInFlight.get(shopId);
  if (existing) return existing;
  const task = (async (): Promise<string | null> => {
    try {
      const resp = await refreshShopToken(shopId, refreshToken);
      if (!resp.access_token || !resp.refresh_token) {
        console.error(
          `[Shopee] Falha ao renovar access_token da loja ${shopId}:`,
          resp.error ?? "",
          resp.message ?? ""
        );
        return null;
      }
      const { updateShopeeLojaTokens } = await import("../db");
      await updateShopeeLojaTokens(shopId, {
        accessToken: resp.access_token,
        refreshToken: resp.refresh_token,
        tokenExpiraEm: new Date(Date.now() + (resp.expire_in ?? 14400) * 1000),
      });
      console.log(`[Shopee] access_token renovado para a loja ${shopId}.`);
      return resp.access_token;
    } catch (err) {
      console.error(`[Shopee] Erro ao renovar access_token da loja ${shopId}:`, err);
      return null;
    } finally {
      refreshInFlight.delete(shopId);
    }
  })();
  refreshInFlight.set(shopId, task);
  return task;
}

async function ensureFreshAccessToken(
  shopId: string,
  accessToken: string
): Promise<string> {
  try {
    const { getShopeeLojaByShopId } = await import("../db");
    const loja = await getShopeeLojaByShopId(shopId);
    if (!loja?.refreshToken) return accessToken;
    const storedToken = loja.accessToken ?? accessToken;
    const expiraEm = loja.tokenExpiraEm
      ? new Date(loja.tokenExpiraEm).getTime()
      : 0;
    if (expiraEm > Date.now() + TOKEN_REFRESH_MARGIN_MS) return storedToken;
    const novoToken = await refreshAndPersistShopToken(shopId, loja.refreshToken);
    return novoToken ?? storedToken;
  } catch (err) {
    console.error(
      `[Shopee] Erro ao verificar expiração do token da loja ${shopId}:`,
      err
    );
    return accessToken;
  }
}

async function forceRefreshAccessToken(
  shopId: string,
  tokenUsado: string
): Promise<string | null> {
  try {
    const { getShopeeLojaByShopId } = await import("../db");
    const loja = await getShopeeLojaByShopId(shopId);
    if (!loja?.refreshToken) return null;
    // Outra chamada pode já ter renovado e persistido um token novo.
    if (loja.accessToken && loja.accessToken !== tokenUsado) {
      const expiraEm = loja.tokenExpiraEm
        ? new Date(loja.tokenExpiraEm).getTime()
        : 0;
      if (expiraEm > Date.now() + TOKEN_REFRESH_MARGIN_MS) {
        return loja.accessToken;
      }
    }
    return refreshAndPersistShopToken(shopId, loja.refreshToken);
  } catch (err) {
    console.error(
      `[Shopee] Erro ao forçar renovação do token da loja ${shopId}:`,
      err
    );
    return null;
  }
}

function isInvalidTokenResponse(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  const { error, message } = data as { error?: unknown; message?: unknown };
  const text = `${error ?? ""} ${message ?? ""}`.toLowerCase();
  return (
    text.includes("token") &&
    (text.includes("invalid") || text.includes("expired"))
  );
}

export async function callShopApi<T = any>(
  path: string,
  shopId: string,
  accessToken: string,
  options: {
    method?: "GET" | "POST";
    query?: Record<string, string | number>;
    body?: unknown;
  } = {}
): Promise<T> {
  const token = await ensureFreshAccessToken(shopId, accessToken);
  const data = await callShopApiRaw<T>(path, shopId, token, options);
  if (isInvalidTokenResponse(data)) {
    const novoToken = await forceRefreshAccessToken(shopId, token);
    if (novoToken && novoToken !== token) {
      return callShopApiRaw<T>(path, shopId, novoToken, options);
    }
  }
  return data;
}

export async function callShopApiBinary(
  path: string,
  shopId: string,
  accessToken: string,
  body: unknown
): Promise<Buffer> {
  const token = await ensureFreshAccessToken(shopId, accessToken);
  try {
    return await callShopApiBinaryRaw(path, shopId, token, body);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!isInvalidTokenResponse({ message: msg })) throw err;
    const novoToken = await forceRefreshAccessToken(shopId, token);
    if (!novoToken || novoToken === token) throw err;
    return callShopApiBinaryRaw(path, shopId, novoToken, body);
  }
}
