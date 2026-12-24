import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/** AES-256-GCM for refresh tokens at rest. TOKEN_KEY is 32 bytes, base64. */
function key(): Buffer {
  const raw = process.env.TOKEN_KEY;
  if (!raw) throw new Error("TOKEN_KEY is not set");
  const k = Buffer.from(raw, "base64");
  if (k.length !== 32) throw new Error("TOKEN_KEY must be 32 bytes, base64-encoded");
  return k;
}

export function encrypt(plain: string, k: Buffer = key()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

export function decrypt(sealed: string, k: Buffer = key()): string {
  const [iv, tag, body] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", k, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}
