// Server only. Talking to PayMongo: checkout sessions, the payments in them, and webhook signatures.
import { createHmac, timingSafeEqual } from "node:crypto";

const PAYMONGO_API = "https://api.paymongo.com/v1";
// Tried in order until PayMongo accepts one (accounts differ in which methods are switched on).
export const FALLBACK_METHOD_SETS = [
  ["qrph", "gcash", "paymaya"],
  ["qrph"],
  ["gcash", "paymaya"],
  ["gcash"],
  ["paymaya"],
  ["card"],
];

export interface PaymongoPayment {
  id: string;
  attributes: {
    amount: number;
    currency: string;
    status: string;
    livemode: boolean;
    paid_at?: number | null;
    source?: { type?: string } | null;
  };
}

export interface CheckoutSession {
  id: string;
  attributes: {
    checkout_url: string;
    status: string;
    livemode: boolean;
    metadata?: Record<string, string> | null;
    payments?: PaymongoPayment[] | null;
    payment_method_used?: string | null;
  };
}

function getSecretKey(): string {
  const key = (process.env.PAYMONGO_SECRET_KEY || "").trim();
  if (!key) throw new Error("PayMongo is temporarily unavailable. Please choose another payment method.");
  return key;
}

export async function paymongoRequest<T>(path: string, body?: unknown): Promise<T> {
  const secretKey = getSecretKey();
  const res = await fetch(`${PAYMONGO_API}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`,
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = (await res.json().catch(() => ({}))) as { errors?: Array<{ code?: string; detail?: string }> };
  if (!res.ok) {
    const rawDetail = payload.errors?.map(e => e.detail).filter(Boolean).join("; ") || "";
    const isAuthOrUpstream =
      res.status === 401 ||
      res.status === 403 ||
      payload.errors?.some(e => e.code === "authentication_invalid" || e.code === "network_error") ||
      /received non-200 response/i.test(rawDetail);
    if (isAuthOrUpstream) {
      throw new Error("PayMongo is temporarily unavailable. Please choose Card & Asian Wallets or PayPal.");
    }
    throw new Error(rawDetail || `PayMongo request failed (${res.status})`);
  }
  return payload as T;
}

/**
 * Verifies whether the configured PayMongo key is actually accepted by PayMongo's API (cached briefly so opening
 * checkout is fast while still hiding/fallback-routing PayMongo if the key is revoked, invalid, or PayMongo is down).
 */
let readyCache: { ready: boolean; at: number } | null = null;
export async function paymongoReady(): Promise<boolean> {
  const key = (process.env.PAYMONGO_SECRET_KEY || "").trim();
  if (!key) return false;
  const ttl = readyCache?.ready ? 5 * 60_000 : 60_000;
  if (readyCache && Date.now() - readyCache.at < ttl) return readyCache.ready;
  const ready = await paymongoRequest("/webhooks").then(() => true, () => false);
  readyCache = { ready, at: Date.now() };
  return ready;
}

export const fetchSession = async (sessionId: string) =>
  (await paymongoRequest<{ data: CheckoutSession }>(`/checkout_sessions/${encodeURIComponent(sessionId)}`)).data;

/** The paid PHP payment in a session for at least `centavos`, if there is one. */
export function findPaidPayment(session: CheckoutSession, centavos: number): PaymongoPayment | undefined {
  return (session.attributes.payments || []).find(
    p => p.attributes.status === "paid" && p.attributes.currency === "PHP" && p.attributes.amount >= centavos,
  );
}

/** How it was paid (QR Ph, GCash…), for the records. */
export const methodUsed = (session: CheckoutSession, paid: PaymongoPayment) =>
  paid.attributes.source?.type || session.attributes.payment_method_used || "qrph";

/** Creates a checkout session, trying each set of payment methods until PayMongo accepts one. */
export async function createCheckout(attributes: Record<string, unknown>) {
  const configured = process.env.PAYMONGO_PAYMENT_METHODS?.split(",").map(m => m.trim()).filter(Boolean);
  const methodSets = configured?.length ? [configured] : FALLBACK_METHOD_SETS;
  let lastError: unknown;
  for (const methods of methodSets) {
    try {
      const { data } = await paymongoRequest<{ data: CheckoutSession }>("/checkout_sessions", {
        data: { attributes: { ...attributes, payment_method_types: methods } },
      });
      return data;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error("Could not create PayMongo checkout session");
}

/** Checks a webhook really came from PayMongo, when a webhook secret is set. */
export function verifyWebhookSignature(rawBody: string, header: string | null) {
  const secret = process.env.PAYMONGO_WEBHOOK_SECRET?.trim();
  if (!secret || !header) return;
  const parts = Object.fromEntries(header.split(",").map(part => {
    const i = part.indexOf("=");
    return [part.slice(0, i).trim(), part.slice(i + 1).trim()];
  }));
  const expected = Buffer.from(createHmac("sha256", secret).update(`${parts.t}.${rawBody}`).digest("hex"));
  const valid = [parts.li, parts.te].some(sig => {
    if (!sig) return false;
    const given = Buffer.from(sig);
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
  if (!valid) throw new Error("Invalid PayMongo webhook signature");
}
