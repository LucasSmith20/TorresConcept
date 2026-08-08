import crypto from "crypto";
import { ENV } from "../_core/env";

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
  });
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
  });
  return res.json();
}

/**
 * Calls an authenticated Shop API (product/order/logistics endpoints) with
 * the correct HMAC signature and shop-level access token.
 */
export async function callShopApi<T = any>(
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
  });
  return res.json();
}
