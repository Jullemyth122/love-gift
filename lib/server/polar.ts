// Server only. Polar.sh checkout sessions (cards, Apple Pay, Google Pay, Alipay, WeChat Pay, KakaoPay, UPI)
// and Standard Webhooks verification. Never imported into browser code.
import crypto from "node:crypto";
import { activePlanUsd, type PlanId } from "../plans.ts";
import { regionOf } from "../pricing.ts";
import { getLiveUsdRates, usdToPolarMinor } from "./fx.ts";

const API = "https://api.polar.sh/v1";

const DEFAULT_PRODUCTS: Record<PlanId, string> = {
  month: "f3794292-248e-4562-894a-633e0db68bb0",
  quarter: "39502eef-7f01-454f-b8a6-0059de8cc815",
  year: "4ca161ff-d2ae-4cf7-8bc0-85d08fa39bf2",
  lifetime: "3f364d14-0b9e-4072-9d3b-3004a7a354f7",
};

const PRODUCT_ENV: Record<PlanId, string> = {
  month: "POLAR_PRODUCT_MONTH",
  quarter: "POLAR_PRODUCT_QUARTER",
  year: "POLAR_PRODUCT_YEAR",
  lifetime: "POLAR_PRODUCT_LIFETIME",
};

export interface PolarCheckout {
  id: string;
  url?: string;
  status?: string;
  amount?: number;
  total_amount?: number;
  currency?: string;
  product_id?: string;
  external_customer_id?: string | null;
  metadata?: Record<string, string | number | boolean>;
}

export interface PolarOrder {
  id: string;
  status?: string;
  paid?: boolean;
  amount?: number;
  total_amount?: number;
  net_amount?: number;
  currency?: string;
  product_id?: string;
  checkout_id?: string | null;
  customer?: { external_id?: string | null } | null;
  metadata?: Record<string, string | number | boolean>;
}

const accessToken = () => process.env.POLAR_ACCESS_TOKEN?.trim() || "";

export function polarProductId(plan: PlanId): string {
  return process.env[PRODUCT_ENV[plan]]?.trim() || DEFAULT_PRODUCTS[plan];
}

export function planFromPolarProductId(productId?: string | null): PlanId | null {
  const id = (productId ?? "").trim();
  if (!id) return null;
  for (const plan of ["month", "quarter", "year", "lifetime"] as const) {
    if (polarProductId(plan) === id || DEFAULT_PRODUCTS[plan] === id) return plan;
  }
  return null;
}

export function polarConfigured(): boolean {
  return Boolean(accessToken() && polarProductId("month") && polarProductId("quarter") && polarProductId("year") && polarProductId("lifetime"));
}

function authHeader() {
  const token = accessToken();
  if (!token) throw new Error("Polar checkout is not configured yet.");
  return `Bearer ${token}`;
}

async function polarRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: authHeader(),
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { detail?: unknown; error?: string };
  if (!res.ok) {
    const detail = typeof data.detail === "string" ? data.detail : data.error || `Polar request failed (${res.status})`;
    throw new Error(detail);
  }
  return data;
}

/** Maps visitor country codes to the best presentment currency supported by Polar (unlocking Alipay, WeChat Pay, UPI, KakaoPay, Naver Pay, Samsung Pay, iDEAL, etc.). */
const COUNTRY_CURRENCY: Record<string, string> = {
  PH: "php",
  ID: "idr",
  MY: "myr",
  TH: "thb",
  VN: "vnd",
  IN: "inr",
  CN: "cny",
  HK: "hkd",
  MO: "hkd",
  TW: "twd",
  SG: "sgd",
  BN: "sgd",
  JP: "jpy",
  KR: "krw",
  AU: "aud",
  NZ: "nzd",
  GB: "gbp",
  CA: "cad",
  CH: "chf",
  BR: "brl",
  MX: "mxn",
  PL: "pln",
  SE: "sek",
  NO: "nok",
  DK: "dkk",
  AT: "eur", BE: "eur", CY: "eur", DE: "eur", EE: "eur", ES: "eur", FI: "eur", FR: "eur",
  GR: "eur", HR: "eur", IE: "eur", IT: "eur", LT: "eur", LU: "eur", LV: "eur", MT: "eur",
  NL: "eur", PT: "eur", SI: "eur", SK: "eur",
};

export function polarCurrencyFor(country?: string | null): string {
  const code = (country ?? "").trim().toUpperCase();
  return COUNTRY_CURRENCY[code] || "usd";
}

/**
 * Starts a Polar Checkout session for a one-time Aphrodite pass at the exact same uniform global price
 * ($3.39 / $7.39 / $14.99 / $34.99 USD or matching real-time local-currency equivalent) across every country.
 * Always passes org default `php` + `usd` + optional local currency so Polar surfaces local wallets
 * (Alipay, WeChat Pay, UPI, KakaoPay/Naver Pay/Samsung Pay, iDEAL, Apple/Google Pay, cards) with automatic
 * fallback to USD if a regional presentment currency is ever rejected.
 */
export async function createPolarCheckout(input: {
  plan: PlanId;
  uid: string;
  email?: string;
  origin: string;
  country?: string | null;
}): Promise<PolarCheckout> {
  const productId = polarProductId(input.plan);
  const region = regionOf(input.country);
  const currency = polarCurrencyFor(input.country);
  const cleanOrigin = input.origin.replace(/\/$/, "");
  const usdAmount = Number(activePlanUsd(input.plan));
  const { rates } = await getLiveUsdRates();
  const phpMinor = usdToPolarMinor("php", usdAmount, rates);
  const usdCents = Math.round(usdAmount * 100);
  const basePrices: Array<{ amount_type: "fixed"; price_amount: number; price_currency: string }> = [
    { amount_type: "fixed", price_amount: phpMinor, price_currency: "php" },
    { amount_type: "fixed", price_amount: usdCents, price_currency: "usd" },
  ];
  const priceList = [...basePrices];
  if (currency !== "usd" && currency !== "php") {
    priceList.push({ amount_type: "fixed", price_amount: usdToPolarMinor(currency, usdAmount, rates), price_currency: currency });
  }
  const makeBody = (cur: string, prices: typeof basePrices): Record<string, unknown> => ({
    products: [productId],
    currency: cur,
    prices: { [productId]: prices },
    external_customer_id: input.uid,
    ...(input.email ? { customer_email: input.email } : {}),
    metadata: { kind: "pass", uid: input.uid, plan: input.plan, region },
    success_url: `${cleanOrigin}/?polar_pass=${input.plan}&checkout_id={CHECKOUT_ID}`,
    return_url: `${cleanOrigin}/?polar_pass_cancel=${input.plan}`,
  });
  try {
    return await polarRequest<PolarCheckout>("/checkouts/", {
      method: "POST",
      body: JSON.stringify(makeBody(currency, priceList)),
    });
  } catch (err) {
    // If Polar ever rejects a non-USD regional presentment currency, fall back seamlessly to uniform USD!
    if (currency !== "usd") {
      return polarRequest<PolarCheckout>("/checkouts/", {
        method: "POST",
        body: JSON.stringify(makeBody("usd", basePrices)),
      });
    }
    throw err;
  }
}

export async function fetchPolarCheckout(checkoutId: string): Promise<PolarCheckout> {
  if (!checkoutId) throw new Error("Missing Polar checkout ID.");
  return polarRequest<PolarCheckout>(`/checkouts/${encodeURIComponent(checkoutId)}`);
}

export async function fetchPolarOrder(orderId: string): Promise<PolarOrder> {
  if (!orderId) throw new Error("Missing Polar order ID.");
  return polarRequest<PolarOrder>(`/orders/${encodeURIComponent(orderId)}`);
}

export function isPolarCheckoutPaid(checkout: PolarCheckout): boolean {
  return checkout.status === "succeeded";
}

export function isPolarCheckoutPending(checkout: PolarCheckout): boolean {
  return checkout.status === "confirmed";
}

export function isPolarOrderPaid(order: PolarOrder): boolean {
  return Boolean(order.paid || order.status === "paid");
}

export function formatPolarAmount(amount?: number, currency?: string, fallbackPlan?: PlanId): string {
  const cur = (currency || "USD").toUpperCase();
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    return `${fallbackPlan ? activePlanUsd(fallbackPlan) : "0.00"} USD`;
  }
  const zeroDecimal = cur === "JPY" || cur === "KRW" || cur === "VND";
  return `${zeroDecimal ? amount : (amount / 100).toFixed(2)} ${cur}`;
}

/**
 * Verifies a Standard Webhooks signature from Polar (`webhook-id`, `webhook-timestamp`, `webhook-signature`).
 * Accepts both Polar's `polar_whs_...` and Standard Webhooks `whsec_...` secret formats.
 */
export function verifyPolarWebhookSignature(rawBody: string, headers: Headers) {
  const secret = process.env.POLAR_WEBHOOK_SECRET?.trim() || "";
  if (!secret) return; // local/unconfigured webhook secret skips signature check; order is still re-fetched from Polar

  const id = headers.get("webhook-id")?.trim() || "";
  const timestamp = headers.get("webhook-timestamp")?.trim() || "";
  const sigHeader = headers.get("webhook-signature")?.trim() || "";
  if (!id || !timestamp || !sigHeader) throw new Error("Missing Polar webhook signature headers");

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    throw new Error("Polar webhook timestamp is outside the allowed window");
  }

  const signedContent = `${id}.${timestamp}.${rawBody}`;
  const candidates: Buffer[] = [Buffer.from(secret, "utf8")];
  const stripped = secret.replace(/^(whsec_|polar_whs_)/, "");
  if (stripped !== secret) {
    candidates.push(Buffer.from(stripped, "utf8"));
    try {
      const b64 = Buffer.from(stripped, "base64");
      if (b64.length > 0) candidates.push(b64);
    } catch { /* ignore invalid base64 */ }
  }

  const headerSigs = sigHeader
    .split(/\s+/)
    .map(part => part.split(","))
    .filter(([ver, val]) => ver === "v1" && Boolean(val))
    .map(([, val]) => val);

  const matched = candidates.some(key => {
    const expected = crypto.createHmac("sha256", key).update(signedContent).digest("base64");
    const expectedBuf = Buffer.from(expected, "utf8");
    return headerSigs.some(sig => {
      const sigBuf = Buffer.from(sig, "utf8");
      return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
    });
  });

  if (!matched) throw new Error("Invalid Polar webhook signature");
}
