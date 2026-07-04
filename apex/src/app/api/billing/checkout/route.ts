import { z } from "zod";
import { BILLING_ENABLED, BillingDisabledError, createCheckoutSession } from "@/lib/billing";

/**
 * Billing checkout (P4 scaffold). Returns 501 while billing is flagged off —
 * present so the productization surface is complete and testable.
 */

const CheckoutSchema = z.object({ plan: z.enum(["free", "pro"]) });

export async function POST(request: Request) {
  if (!BILLING_ENABLED) {
    return Response.json(
      { error: "Billing is not enabled.", enabled: false },
      { status: 501 },
    );
  }
  const parsed = CheckoutSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  try {
    const session = await createCheckoutSession(parsed.data.plan);
    return Response.json(session);
  } catch (error) {
    if (error instanceof BillingDisabledError) {
      return Response.json({ error: error.message, enabled: false }, { status: 501 });
    }
    return Response.json(
      { error: error instanceof Error ? error.message : "Checkout failed" },
      { status: 500 },
    );
  }
}
