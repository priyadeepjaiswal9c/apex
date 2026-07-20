import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

/**
 * AES-256-GCM at-rest encryption for stored credentials (P4 productize).
 * The key is derived from APEX_ENCRYPTION_KEY via scrypt, so any passphrase
 * works. V2 ciphertext is self-describing and persists its random salt:
 * v2.base64(salt).base64(iv).base64(tag).base64(data).
 *
 * Trust posture (per the ideation doc's "become the vault"): secrets are only
 * ever written encrypted; the API never returns plaintext.
 */

const LEGACY_SALT = "apex.credential.v1";
const KEY_VERSION = "v2";

class EncryptionNotConfiguredError extends Error {
  constructor() {
    super("APEX_ENCRYPTION_KEY is not set — cannot store or read credentials.");
    this.name = "EncryptionNotConfiguredError";
  }
}

export function isEncryptionConfigured(): boolean {
  return Boolean(process.env.APEX_ENCRYPTION_KEY);
}

function key(salt: Buffer | string): Buffer {
  const secret = process.env.APEX_ENCRYPTION_KEY;
  if (!secret) throw new EncryptionNotConfiguredError();
  return scryptSync(secret, salt, 32);
}

export function encryptSecret(plaintext: string): string {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(salt), iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    KEY_VERSION,
    salt.toString("base64"),
    iv.toString("base64"),
    tag.toString("base64"),
    data.toString("base64"),
  ].join(".");
}

export function decryptSecret(payload: string): string {
  const parts = payload.split(".");
  const versioned = parts[0] === KEY_VERSION;
  const [salt, ivB64, tagB64, dataB64] = versioned
    ? [Buffer.from(parts[1] ?? "", "base64"), parts[2], parts[3], parts[4]]
    : [LEGACY_SALT, parts[0], parts[1], parts[2]];
  if (
    !ivB64 ||
    !tagB64 ||
    !dataB64 ||
    (versioned && (!(salt instanceof Buffer) || salt.length !== 16 || parts.length !== 5)) ||
    (!versioned && parts.length !== 3)
  ) {
    throw new Error("malformed ciphertext");
  }
  const decipher = createDecipheriv("aes-256-gcm", key(salt), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export { EncryptionNotConfiguredError };
