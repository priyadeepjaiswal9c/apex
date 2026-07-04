import { prisma } from "@/lib/db";
import { checkAllowed } from "@/lib/auto/allowlist";
import { decryptSecret, encryptSecret } from "@/lib/crypto";

/**
 * Credential vault service (P4). Stores secrets for SANDBOX auto-mode targets
 * only. A credential can only be saved for a host auto mode is actually allowed
 * to act on — you can't stash a real-account login here.
 */

export interface CredentialInput {
  label: string;
  host: string;
  username?: string;
  secret: string;
}

/** Public (safe) view — never includes the secret. */
export interface CredentialView {
  id: string;
  label: string;
  host: string;
  username: string | null;
  createdAt: Date;
}

export async function upsertCredential(input: CredentialInput): Promise<CredentialView> {
  // Guard: only sandbox/allowlisted hosts may have stored credentials.
  const gate = checkAllowed(`https://${input.host}`);
  if (!gate.ok) {
    throw new Error(
      `Refusing to store credentials for "${input.host}": ${gate.reason}. The vault is for sandbox auto-mode targets only.`,
    );
  }
  const secret = encryptSecret(input.secret);
  const row = await prisma.credential.upsert({
    where: { host_label: { host: input.host, label: input.label } },
    create: { label: input.label, host: input.host, username: input.username ?? null, secret },
    update: { username: input.username ?? null, secret },
  });
  return view(row);
}

export async function listCredentials(): Promise<CredentialView[]> {
  const rows = await prisma.credential.findMany({ orderBy: { createdAt: "desc" } });
  return rows.map(view);
}

/** Internal use only (the auto runner) — returns decrypted secret. */
export async function getSecret(host: string, label: string): Promise<string | null> {
  const row = await prisma.credential.findUnique({
    where: { host_label: { host, label } },
  });
  return row ? decryptSecret(row.secret) : null;
}

function view(row: {
  id: string;
  label: string;
  host: string;
  username: string | null;
  createdAt: Date;
}): CredentialView {
  return {
    id: row.id,
    label: row.label,
    host: row.host,
    username: row.username,
    createdAt: row.createdAt,
  };
}
