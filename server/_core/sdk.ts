import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { ForbiddenError } from "@shared/_core/errors";
import { parse as parseCookieHeader } from "cookie";
import type { Request } from "express";
import { SignJWT, jwtVerify } from "jose";
import type { User } from "../../drizzle/schema";
import * as db from "../db";
import { ENV } from "./env";

// Utility function
const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

export type SessionPayload = {
  openId: string;
  appId: string;
  name: string;
};

// Prefix for local (username/password) users — this is the only auth method
// used by Torres Concept (no third-party OAuth provider).
export const LOCAL_USER_PREFIX = "local_";

/**
 * Lightweight session/auth service based on signed JWT cookies.
 * Fully self-contained (no external OAuth provider) — safe to run on any
 * Node.js host (Render, Railway, Fly.io, etc.) without a Manus dependency.
 */
class SDKServer {
  private getSessionSecret() {
    const secret = ENV.jwtSecret;
    if (!secret) {
      console.warn(
        "[Auth] JWT_SECRET is not configured — sessions will not be valid across restarts."
      );
    }
    return new TextEncoder().encode(secret || "insecure-dev-secret-change-me");
  }

  /**
   * Create a session token for a given openId (e.g. `local_<username>`).
   * @example
   * const sessionToken = await sdk.createSessionToken(`local_${username}`, { name });
   */
  async createSessionToken(
    openId: string,
    options: { expiresInMs?: number; name?: string } = {}
  ): Promise<string> {
    return this.signSession(
      {
        openId,
        appId: ENV.appId,
        name: options.name || "",
      },
      options
    );
  }

  async signSession(
    payload: SessionPayload,
    options: { expiresInMs?: number } = {}
  ): Promise<string> {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1000);
    const secretKey = this.getSessionSecret();

    return new SignJWT({
      openId: payload.openId,
      appId: payload.appId,
      name: payload.name,
    })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setExpirationTime(expirationSeconds)
      .sign(secretKey);
  }

  async verifySession(
    cookieValue: string | undefined | null
  ): Promise<{ openId: string; appId: string; name: string } | null> {
    if (!cookieValue) {
      return null;
    }

    try {
      const secretKey = this.getSessionSecret();
      const { payload } = await jwtVerify(cookieValue, secretKey, {
        algorithms: ["HS256"],
      });
      const { openId, appId, name } = payload as Record<string, unknown>;

      if (!isNonEmptyString(openId) || !isNonEmptyString(appId) || !isNonEmptyString(name)) {
        console.warn("[Auth] Session payload missing required fields");
        return null;
      }

      return { openId, appId, name };
    } catch (error) {
      console.warn("[Auth] Session verification failed", String(error));
      return null;
    }
  }

  private parseCookies(cookieHeader: string | undefined) {
    if (!cookieHeader) {
      return new Map<string, string>();
    }
    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }

  async authenticateRequest(req: Request): Promise<AuthenticatedUser> {
    const cookies = this.parseCookies(req.headers.cookie);
    const sessionCookie = cookies.get(COOKIE_NAME);
    const session = await this.verifySession(sessionCookie);

    if (!session) {
      throw ForbiddenError("Invalid session cookie");
    }

    // Local username/password users have openId prefixed with "local_"
    if (session.openId.startsWith(LOCAL_USER_PREFIX)) {
      const username = session.openId.slice(LOCAL_USER_PREFIX.length);
      const user = await db.getUserByUsername(username);
      if (!user || !user.ativo) {
        throw ForbiddenError("User not found or inactive");
      }
      await db.updateUserLastSignedIn(user.id);
      return user;
    }

    // Fallback: any other openId-based user record (kept for future SSO support)
    const user = await db.getUserByOpenId(session.openId);
    if (!user) {
      throw ForbiddenError("User not found");
    }
    await db.updateUserLastSignedIn(user.id);
    return user;
  }
}

/** Result of `sdk.authenticateRequest`. */
export type AuthenticatedUser = User;

export const sdk = new SDKServer();
