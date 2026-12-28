// Server only. HitPay v1 Payment Requests (PayNow, DuitNow, PromptPay, VietQR, GrabPay, QR Ph, GCash, Maya, cards)
// and HMAC-SHA256 webhook verification. Never imported into browser code.
//
// Safety gating:
//   - In Production (`NODE_ENV === "production"`), HitPay stays DISABLED for end users until your store verification
//     clears AND `HITPAY_LIVE_ENABLED=true` is explicitly set with a live key (`HITPAY_ENV !== "sandbox"`).
//   - In local development / test (`NODE_ENV !== "production"`), HitPay is enabled whenever `HITPAY_API_KEY` is present
//     so you can preview the UI and test sandbox/dev flows safely without exposing unverified checkout to live users.
import crypto from "node:crypto";
import { activePlanCentavos, activePlanUsd, isPlanId, PLANS, type PlanId } from "../plans.ts";
import { FALLBACK_FX_RATES } from "../pricing.ts";
import { getLiveUsdRates, usdToHitpayAmount } from "./fx.ts";

const LIVE_API = "https://api.hit-pay.com/v1";
const SANDBOX_API = "https://api.sandbox.hit-pay.com/v1";

export interface HitpayPaymentRequest {
  id: string;
  url?: string;
  status?: string;
  amount?: string | number;
  currency?: string;
  reference_number?: string | null;
  email?: string | null;
  purpose?: string | null;
  payment_methods?: string[];
  payments?: Array<{ id?: string; status?: string; amount?: string | number; currency?: string; payment_type?: string }>;
}

const apiKey = () => process.env.HITPAY_API_KEY?.trim() || "";
const webhookSalt = () => process.env.HITPAY_SALT?.trim() || "";

export function hitpayMode(): "live" | "sandbox" {
  const env = (process.env.HITPAY_ENV || "").trim().toLowerCase();
  const flag = (process.env.HITPAY_SANDBOX || "").trim().toLowerCase();
  if (env === "sandbox" || env === "test" || flag === "true" || flag === "1") return "sandbox";
  return "live";
}

function apiBase(): string {
  return hitpayMode() === "sandbox" ? SANDBOX_API : LIVE_API;
}

/** True only when HitPay is safe to show and accept checkouts in the current environment. */
export function hitpayConfigured(): boolean {
  if (!apiKey()) return false;
  if (process.env.NODE_ENV === "production") {
    return hitpayMode() === "live" && process.env.HITPAY_LIVE_ENABLED?.trim().toLowerCase() === "true";
  }
  return true;
}

export function hitpayStatus() {
  const hasKey = Boolean(apiKey());
  const mode = hitpayMode();
  const configured = hitpayConfigured();
  const devOnly = hasKey && process.env.NODE_ENV !== "production" && process.env.HITPAY_LIVE_ENABLED?.trim().toLowerCase() !== "true";
  return { configured, mode, ...(devOnly ? { devOnly: true } : {}) };
}

/** Maps APAC & global visitor country codes to the best HitPay presentment currency. */
const COUNTRY_HITPAY_CURRENCY: Record<string, string> = {
  PH: "PHP",
  SG: "SGD",
  BN: "SGD",
  MY: "MYR",
  TH: "THB",
  VN: "VND",
  KR: "KRW",
  IN: "INR",
  CN: "CNY",
  ID: "IDR",
  AU: "AUD",
  GB: "GBP",
  CA: "CAD",
  AT: "EUR", BE: "EUR", CY: "EUR", DE: "EUR", EE: "EUR", ES: "EUR", FI: "EUR", FR: "EUR",
  GR: "EUR", HR: "EUR", IE: "EUR", IT: "EUR", LT: "EUR", LU: "EUR", LV: "EUR", MT: "EUR",
  NL: "EUR", PT: "EUR", SI: "EUR", SK: "EUR",
};

const SUPPORTED_HITPAY_CURRENCIES: ReadonlySet<string> = new Set([
  "PHP", "USD", "SGD", "MYR", "THB", "VND", "KRW", "INR", "CNY", "IDR", "AUD", "GBP", "CAD", "EUR",
]);

export function hitpayCurrencyFor(country?: string | null): string {
  const code = (country ?? "").trim().toUpperCase();
  return COUNTRY_HITPAY_CURRENCY[code] || "PHP";
}

export function makeHitpayReference(plan: PlanId, uid: string): string {
  return `PASS:${plan}:${uid}:${Date.now().toString(36)}`;
}

export function parseHitpayReference(reference?: string | null): { plan: PlanId; uid: string } | null {
  const raw = (reference ?? "").trim();
  const parts = raw.split(":");
  if (parts.length < 3 || parts[0] !== "PASS") return null;
  const plan = parts[1];
  // UID may never contain ':' in Firebase, but join middle segments safely in case a nonce was appended at the end.
  const uid = parts.length >= 4 ? parts.slice(2, -1).join(":") : parts[2];
  return isPlanId(plan) && uid ? { plan, uid } : null;
}

async function hitpayRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const key = apiKey();
  if (!key) throw new Error("HitPay checkout is not configured yet.");
  const res = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: {
      "X-BUSINESS-API-KEY": key,
      "X-Requested-With": "XMLHttpRequest",
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string; error?: string; errors?: Record<string, string[]> };
  if (!res.ok) {
    const firstFieldErr = data.errors ? Object.values(data.errors).flat()[0] : "";
    const detail = data.message || firstFieldErr || data.error || `HitPay request failed (${res.status})`;
    throw new Error(detail);
  }
  return data;
}

/**
 * Starts a HitPay Payment Request for a one-time Aphrodite pass.
 * Tries the visitor's local APAC currency first (to unlock PayNow, DuitNow, PromptPay, VietQR, etc.) and falls back
 * seamlessly to PHP (the merchant's base currency) if a cross-border currency isn't enabled on the HitPay store yet.
 */
export async function createHitpayPaymentRequest(input: {
  plan: PlanId;
  uid: string;
  email?: string;
  origin: string;
  country?: string | null;
}): Promise<HitpayPaymentRequest> {
  if (!hitpayConfigured()) {
    throw new Error("HitPay checkout is currently disabled.");
  }
  const currency = hitpayCurrencyFor(input.country);
  const cleanOrigin = input.origin.replace(/\/$/, "");
  const isPublicHttps = /^https:\/\/(?!localhost\b|127\.0\.0\.1\b)/i.test(cleanOrigin);
  const plan = PLANS[input.plan];
  const usdAmount = Number(activePlanUsd(input.plan));
  const { rates } = await getLiveUsdRates();

  const makePayload = (cur: string) => ({
    amount: usdToHitpayAmount(cur, usdAmount, rates),
    currency: cur,
    purpose: `Aphrodite ${plan.label} pass`,
    reference_number: makeHitpayReference(input.plan, input.uid),
    redirect_url: `${cleanOrigin}/?hitpay_pass=${input.plan}`,
    ...(isPublicHttps ? { webhook: `${cleanOrigin}/api/hitpay` } : {}),
    ...(input.email ? { email: input.email } : {}),
    allow_repeated_payments: false,
  });

  try {
    return await hitpayRequest<HitpayPaymentRequest>("/payment-requests", {
      method: "POST",
      body: JSON.stringify(makePayload(currency)),
    });
  } catch (err) {
    if (currency !== "PHP") {
      return hitpayRequest<HitpayPaymentRequest>("/payment-requests", {
        method: "POST",
        body: JSON.stringify(makePayload("PHP")),
      });
    }
    throw err;
  }
}

export async function fetchHitpayPaymentRequest(id: string): Promise<HitpayPaymentRequest> {
  if (!id) throw new Error("Missing HitPay payment request ID.");
  return hitpayRequest<HitpayPaymentRequest>(`/payment-requests/${encodeURIComponent(id)}`);
}

export function isHitpayPaid(pr: HitpayPaymentRequest): boolean {
  const status = (pr.status ?? "").toLowerCase();
  if (status === "completed" || status === "succeeded") return true;
  return Boolean(pr.payments?.some(p => {
    const ps = (p.status ?? "").toLowerCase();
    return ps === "completed" || ps === "succeeded";
  }));
}

/** Ensures the actually paid HitPay amount meets at least 88% of the real-time plan price in that currency (tolerates live FX drift while blocking underpayment tampering). */
export function isHitpayAmountValid(pr: HitpayPaymentRequest, plan: PlanId, rates: Readonly<Record<string, number>> = FALLBACK_FX_RATES): boolean {
  const cur = (pr.currency || "").trim().toUpperCase();
  if (!SUPPORTED_HITPAY_CURRENCIES.has(cur)) return false;
  const expected = Number(usdToHitpayAmount(cur, Number(activePlanUsd(plan)), rates));
  const rawPaid = pr.payments?.find(p => {
    const ps = (p.status ?? "").toLowerCase();
    return ps === "completed" || ps === "succeeded";
  })?.amount ?? pr.amount;
  const paid = typeof rawPaid === "number" ? rawPaid : Number(String(rawPaid ?? "").trim());
  return Number.isFinite(paid) && Number.isFinite(expected) && expected > 0 && paid >= expected * 0.88;
}

export function isHitpayPending(pr: HitpayPaymentRequest): boolean {
  const status = (pr.status ?? "").toLowerCase();
  return status === "pending" || status === "processing";
}

export function formatHitpayAmount(pr: HitpayPaymentRequest, fallbackPlan?: PlanId): string {
  const cur = (pr.currency || "PHP").toUpperCase();
  const raw = typeof pr.amount === "number" ? pr.amount.toFixed(2) : (pr.amount ?? "").trim();
  if (raw) return `${raw} ${cur}`;
  return fallbackPlan ? `${(activePlanCentavos(fallbackPlan) / 100).toFixed(2)} PHP` : `0.00 ${cur}`;
}

function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a.trim().toLowerCase(), "utf8");
  const bb = Buffer.from(b.trim().toLowerCase(), "utf8");
  return ba.length > 0 && ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

/**
 * Verifies HitPay's HMAC-SHA256 webhook signature.
 * Supports both:
 *  1. Modern Event Webhooks (`Hitpay-Signature` header = hex HMAC-SHA256 of raw request body using `HITPAY_SALT`).
 *  2. Legacy form-urlencoded Payment Request webhooks (`hmac` form field = hex HMAC-SHA256 of sorted `key + value` pairs).
 */
export function verifyHitpayWebhookSignature(rawBody: string, headers: Headers, formParams?: URLSearchParams) {
  const salt = webhookSalt();
  if (!salt) {
    if (process.env.NODE_ENV === "production") throw new Error("HitPay webhook salt is not configured");
    return; // local dev without salt skips signature check; payment is still re-fetched from HitPay's API
  }

  const headerSig = headers.get("hitpay-signature")?.trim() || "";
  if (headerSig) {
    const expected = crypto.createHmac("sha256", salt).update(rawBody).digest("hex");
    if (safeEqualHex(headerSig, expected)) return;
    throw new Error("Invalid HitPay webhook signature");
  }

  const formHmac = formParams?.get("hmac")?.trim() || "";
  if (formParams && formHmac) {
    const keys = [...new Set([...formParams.keys()].filter(k => k !== "hmac"))].sort();
    const payload = keys.map(k => `${k}${formParams.get(k) ?? ""}`).join("");
    const expected = crypto.createHmac("sha256", salt).update(payload).digest("hex");
    if (safeEqualHex(formHmac, expected)) return;
    throw new Error("Invalid HitPay webhook HMAC");
  }

  throw new Error("Missing HitPay webhook signature");
}
