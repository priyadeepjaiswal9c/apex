/**
 * Billing scaffold (P4 productize) — feature-flagged OFF by default.
 *
 * APEX is single-operator today; billing is scaffolding for the multi-tenant
 * SaaS turn (the ideation doc's "become the category"). Kept intentionally thin
 * so no payment dependency or key is required to build/run. Flip on with
 * APEX_BILLING_ENABLED=true and wire the Stripe SDK where marked.
 */

export const BILLING_ENABLED = process.env.APEX_BILLING_ENABLED === "true";

export const PLANS = {
  free: { id: "free", name: "Solo", priceUsd: 0, autoRunsPerMonth: 0 },
  pro: { id: "pro", name: "Pro", priceUsd: 19, autoRunsPerMonth: 200 },
} as const;

export type PlanId = keyof typeof PLANS;

export class BillingDisabledError extends Error {
  constructor() {
    super("Billing is disabled (set APEX_BILLING_ENABLED=true to enable).");
    this.name = "BillingDisabledError";
  }
}

export interface CheckoutSession {
  url: string;
  plan: PlanId;
}

/**
 * Create a checkout session. Skeleton only: throws when billing is disabled.
 * When enabled, wire Stripe here:
 *   const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
 *   const session = await stripe.checkout.sessions.create({ ... });
 *   return { url: session.url!, plan };
 */
export async function createCheckoutSession(plan: PlanId): Promise<CheckoutSession> {
  if (!BILLING_ENABLED) throw new BillingDisabledError();
  if (!(plan in PLANS)) throw new Error(`Unknown plan: ${plan}`);
  // TODO(P5): integrate Stripe (STRIPE_SECRET_KEY + webhook for entitlement).
  throw new Error("Billing enabled but Stripe integration is not wired yet.");
}
