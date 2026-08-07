import type { Express } from "express";
import { storageGetSignedUrl } from "../storage";
import { ENV } from "./env";

/**
 * Fallback download route used only when S3_PUBLIC_URL is not configured
 * (i.e. the bucket is private). Generates a short-lived signed URL and
 * redirects to it. If you're using a public bucket (recommended for
 * product images / labels), set S3_PUBLIC_URL and this route is unused.
 */
export function registerStorageProxy(app: Express) {
  app.get("/storage-proxy/*", async (req, res) => {
    const key = (req.params as Record<string, string>)[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }

    if (!ENV.s3.accessKeyId || !ENV.s3.secretAccessKey || !ENV.s3.bucket) {
      res.status(500).send("Storage proxy not configured");
      return;
    }

    try {
      const url = await storageGetSignedUrl(key);
      res.set("Cache-Control", "no-store");
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  });
}
