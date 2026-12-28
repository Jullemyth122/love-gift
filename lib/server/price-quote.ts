// Server only. A PayPal pass order carries the price the server quoted for it, signed, in its custom_id: the buyer's
// page can't lower it, and the payment is checked against it (also when PayPal's webhook brings it, with no buyer's
// address to look at). Orders from before quotes carry none: they're held to the price for the buyer's country.
import { activePlanUsd, isPlanId, PLANS, type PlanId } from "../plans.ts";
import { regionOf, usdFor } from "../pricing.ts";

const secret = () => process.env.PRICE_SECRET?.trim() || process.env.PAYPAL_CLIENT_SECRET?.trim() || process.env.CRON_SECRET?.trim() || "";

async function sign(plan: PlanId, uid: string, usd: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`pass:${plan}:${uid}:${usd}`)));
  return Array.from(mac.slice(0, 12), b => b.toString(16).padStart(2, "0")).join("");
}

/** The price to charge this buyer for this pass, and the custom_id that carries it: `PASS:plan:uid:usd:signature`. */
export async function passQuote(plan: PlanId, uid: string, country: string | null) {
  const usd = usdFor(plan, regionOf(country));
  if (!secret()) return { value: usd, customId: `PASS:${plan}:${uid}` };
  return { value: usd, customId: `PASS:${plan}:${uid}:${usd}:${await sign(plan, uid, usd)}` };
}

/** A pass order's custom_id, read: who, which plan, and the quoted price if it carries one. */
export function readPassOrder(customId: string): { plan: PlanId; uid: string; usd?: string; signature?: string } | null {
  const [kind, plan, uid, usd, signature, ...rest] = customId.split(":");
  if (kind !== "PASS" || !isPlanId(plan) || !uid || rest.length) return null;
  if (usd === undefined && signature === undefined) return { plan, uid };
  return usd && signature ? { plan, uid, usd, signature } : null;
}

/**
 * The least a payment for this order must be: its signed quote (never below the usual price), or, for an order without
 * one, the price for the buyer's country (`country` undefined when no buyer is asking, as with PayPal's webhook: then
 * the high-income price). Null for a quote that isn't ours.
 */
export async function passMinimum(order: { plan: PlanId; uid: string; usd?: string; signature?: string }, country?: string | null) {
  if (order.usd !== undefined) {
    if (!secret() || !order.signature || order.signature !== (await sign(order.plan, order.uid, order.usd))) return null;
    return Number(order.usd) >= Math.min(Number(PLANS[order.plan].usd), Number(activePlanUsd(order.plan))) ? order.usd : null;
  }
  return country === undefined ? activePlanUsd(order.plan) : usdFor(order.plan, regionOf(country));
}
