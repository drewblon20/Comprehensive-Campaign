// Video storage on Cloudflare R2 (S3-compatible, no charge for viewing).
// Off until these are set in the hosting settings:
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL (the bucket's public address).
// Files go straight from the uploader to R2 with a short-lived signed address, so large videos never pass through this server.
import { AwsClient } from "aws4fetch";
import { createHash } from "node:crypto";

export const r2Enabled = () =>
  Boolean(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET && process.env.R2_PUBLIC_URL);

const client = () => new AwsClient({ accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "", secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "", service: "s3", region: "auto" });
const bucketUrl = () => `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${process.env.R2_BUCKET}`;
export const r2PublicBase = () => (process.env.R2_PUBLIC_URL ?? "").replace(/\/$/, "");

/** A safe storage name: folder plus a cleaned file name. */
export function r2Key(folder: string, name: string): string {
  const safe = name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "").slice(-80) || "file";
  return `${folder.replace(/[^a-z0-9-]/g, "")}/${safe}`;
}

/** A signed address the uploader can PUT the file to for the next hour. */
export async function presignPut(key: string): Promise<string> {
  const url = new URL(`${bucketUrl()}/${key.split("/").map(encodeURIComponent).join("/")}`);
  url.searchParams.set("X-Amz-Expires", "3600");
  const signed = await client().sign(new Request(url, { method: "PUT" }), { aws: { signQuery: true } });
  return signed.url;
}

export const r2PublicUrl = (key: string) => `${r2PublicBase()}/${key}`;

/** Lets browsers on the platform's own address upload to the bucket (needed for the admin upload button). */
export async function allowBrowserUploads(origins: string[]): Promise<boolean> {
  const rules = origins.map((o) => `<CORSRule><AllowedOrigin>${o}</AllowedOrigin><AllowedMethod>PUT</AllowedMethod><AllowedMethod>GET</AllowedMethod><AllowedMethod>HEAD</AllowedMethod><AllowedHeader>*</AllowedHeader><MaxAgeSeconds>3600</MaxAgeSeconds></CORSRule>`).join("");
  const body = `<?xml version="1.0" encoding="UTF-8"?><CORSConfiguration>${rules}</CORSConfiguration>`;
  const md5 = createHash("md5").update(body).digest("base64");
  const r = await client().fetch(`${bucketUrl()}?cors`, { method: "PUT", body, headers: { "Content-Type": "application/xml", "Content-MD5": md5 } }).catch(() => null);
  return Boolean(r?.ok);
}

/** Size of a stored file at its public address, or null if it can't be read. */
export async function publicSize(url: string): Promise<number | null> {
  const r = await fetch(url, { method: "HEAD" }).catch(() => null);
  if (!r?.ok) return null;
  const n = Number(r.headers.get("content-length"));
  return Number.isFinite(n) ? n : null;
}

/** Removes a stored file. */
export async function r2Delete(key: string): Promise<void> {
  await client().fetch(`${bucketUrl()}/${key.split("/").map(encodeURIComponent).join("/")}`, { method: "DELETE" }).catch(() => null);
}
