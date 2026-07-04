import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

/**
 * AES-256-GCM at-rest encryption for stored credentials (P4 productize).
 * The key is derived from APEX_ENCRYPTION_KEY via scrypt, so any passphrase
 * works. Ciphertext is self-describing: base64(iv).base64(tag).base64(data).
 *
 * Trust posture (per the ideation doc's "become the vault"): secrets are only
 * ever written encrypted; the API never returns plaintext.
 */

const SALT = "apex.credential.v1"; // fixed salt — the passphrase carries the entropy

class EncryptionNotConfiguredError extends Error {
  constructor() {
    super("APEX_ENCRYPTION_KEY is not set — cannot store or read credentials.");
    this.name = "EncryptionNotConfiguredError";
  }
}

export function isEncryptionConfigured(): boolean {
  return Boolean(process.env.APEX_ENCRYPTION_KEY);
}

function key(): Buffer {
  const secret = process.env.APEX_ENCRYPTION_KEY;
  if (!secret) throw new EncryptionNotConfiguredError();
  return scryptSync(secret, SALT, 32);
}

export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("base64"), tag.toString("base64"), data.toString("base64")].join(".");
}

export function decryptSecret(payload: string): string {
  const [ivB64, tagB64, dataB64] = payload.split(".");
  if (!ivB64 || !tagB64 || !dataB64) throw new Error("malformed ciphertext");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export { EncryptionNotConfiguredError };
