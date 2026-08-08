import crypto from "crypto";
import type { Express } from "express";
import { buildAuthorizationUrl, exchangeCodeForToken } from "../shopee/client";
import { getOrCreateIntegracaoShopee, upsertShopeeLoja } from "../db";
import { ENV } from "./env";
import { sdk } from "./sdk";

const STATE_COOKIE = "shopee_oauth_state";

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
}
