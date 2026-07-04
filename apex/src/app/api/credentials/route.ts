import { z } from "zod";
import { isEncryptionConfigured } from "@/lib/crypto";
import { listCredentials, upsertCredential } from "@/lib/credentials";

/**
 * Credential vault API (P4). Secrets are write-only: POST stores an encrypted
 * secret, GET lists metadata but NEVER returns plaintext. Sandbox targets only
 * (enforced in the service against the auto-mode allowlist).
 */

const CredentialSchema = z.object({
  label: z.string().min(1),
  host: z.string().min(1),
  username: z.string().optional(),
  secret: z.string().min(1),
});

export async function GET() {
  const items = await listCredentials();
  return Response.json({ items });
}

export async function POST(request: Request) {
  if (!isEncryptionConfigured()) {
    return Response.json(
      { error: "APEX_ENCRYPTION_KEY is not set — set it before storing credentials." },
      { status: 503 },
    );
  }
  const parsed = CredentialSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  try {
    const item = await upsertCredential(parsed.data);
    return Response.json({ item }, { status: 201 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Failed to store credential" },
      { status: 400 },
    );
  }
}
