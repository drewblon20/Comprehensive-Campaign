import "server-only";
// Encrypts small secrets at rest (authenticator keys) with AES-256-GCM.
// The key is MFA_KEY: 32 random bytes, base64. Development uses a fixed key.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function key(): Buffer {
  const k = process.env.MFA_KEY;
  if (k) {
    const b = Buffer.from(k, "base64");
    if (b.length !== 32) throw new Error("MFA_KEY must be 32 bytes, base64-encoded.");
    return b;
  }
  if (process.env.NODE_ENV === "production") throw new Error("Two-step sign-in isn't configured on this server (MFA_KEY is missing).");
  return createHash("sha256").update("cc-dev-only-mfa-key").digest();
}

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

export function open(sealed: string): string {
  const [v, iv, tag, body] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !body) throw new Error("Unreadable secret.");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
}
