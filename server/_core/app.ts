import "dotenv/config";
import cors from "cors";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { ENV } from "./env";
import { registerShopeeRoutes } from "./shopeeRoutes";
import { registerStorageProxy } from "./storageProxy";

/**
 * Builds the Express app (routes + middleware) without binding to a port.
 * Used both by the traditional Node server (index.ts) and by the Vercel
 * serverless entrypoint (api/index.ts).
 */
export function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(
    cors({
      origin: ENV.corsOrigins.length > 0 ? ENV.corsOrigins : true,
      credentials: true,
    })
  );
  app.use(
    express.json({
      limit: "50mb",
      // Guarda o corpo bruto da requisição em `req.rawBody`: a assinatura
      // HMAC do push da Shopee é calculada sobre a URL de callback + "|" +
      // corpo bruto, e o corpo já parseado não serve para validá-la.
      verify: (req, _res, buf) => {
        (req as unknown as { rawBody?: string }).rawBody = buf.toString("utf8");
      },
    })
  );
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  registerStorageProxy(app);
  registerShopeeRoutes(app);
  app.get("/healthz", (_req, res) => res.status(200).json({ ok: true }));
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  return app;
}
