// Generic S3-compatible storage helpers.
// Works out of the box with Supabase Storage's S3-compatible API, as well as
// AWS S3, Cloudflare R2, MinIO, etc. Configure via S3_* environment variables.
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ENV } from "./_core/env";

let _client: S3Client | null = null;

function getClient(): S3Client {
  if (_client) return _client;

  const { endpoint, region, accessKeyId, secretAccessKey } = ENV.s3;
  if (!accessKeyId || !secretAccessKey) {
    throw new Error(
      "Storage config missing: set S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY (and S3_ENDPOINT for Supabase Storage)."
    );
  }

  _client = new S3Client({
    region,
    endpoint: endpoint || undefined,
    forcePathStyle: true, // required by Supabase Storage / R2 / MinIO
    credentials: { accessKeyId, secretAccessKey },
  });
  return _client;
}

function getBucket(): string {
  if (!ENV.s3.bucket) {
    throw new Error("Storage config missing: set S3_BUCKET.");
  }
  return ENV.s3.bucket;
}

function normalizeKey(relKey: string): string {
  return relKey.replace(/^\/+/, "");
}

function appendHashSuffix(relKey: string): string {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}

function publicUrlFor(key: string): string {
  if (ENV.s3.publicUrl) {
    return `${ENV.s3.publicUrl.replace(/\/+$/, "")}/${key}`;
  }
  // Fallback: serve through our own signed-URL proxy route.
  return `/storage-proxy/${key}`;
}

export async function storagePut(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream"
): Promise<{ key: string; url: string }> {
  const key = appendHashSuffix(normalizeKey(relKey));
  const body = typeof data === "string" ? Buffer.from(data) : Buffer.from(data);

  await getClient().send(
    new PutObjectCommand({
      Bucket: getBucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  );

  return { key, url: publicUrlFor(key) };
}

export async function storageGet(relKey: string): Promise<{ key: string; url: string }> {
  const key = normalizeKey(relKey);
  return { key, url: publicUrlFor(key) };
}

/** Generates a temporary signed URL — use for private buckets. */
export async function storageGetSignedUrl(relKey: string, expiresInSeconds = 3600): Promise<string> {
  const key = normalizeKey(relKey);
  const command = new GetObjectCommand({ Bucket: getBucket(), Key: key });
  return getSignedUrl(getClient(), command, { expiresIn: expiresInSeconds });
}

/** Lê os bytes de um objeto do storage (usado para juntar PDFs de etiqueta na impressão). */
export async function storageGetBytes(relKey: string): Promise<Uint8Array> {
  const key = normalizeKey(relKey);
  const out = await getClient().send(new GetObjectCommand({ Bucket: getBucket(), Key: key }));
  if (!out.Body) throw new Error(`Arquivo vazio no storage: ${key}`);
  return await (out.Body as { transformToByteArray(): Promise<Uint8Array> }).transformToByteArray();
}
