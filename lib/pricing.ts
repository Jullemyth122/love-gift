// Uniform global pass pricing (Christmas Sale active on 1-month & 3-month passes: $2.99 / $6.99, down from regular
// $3.39 / $7.39; 1-year stays $14.99 and Lifetime stays $34.99), converted into the visitor's local currency via live FX.
import { activePlanUsd, CHRISTMAS_SALE, CHRISTMAS_SALE_ENDS_AT, isChristmasSaleActive, PLANS, planIds, type PlanId } from "./plans.ts";

export type PriceRegion = "high" | "standard";

/**
 * The World Bank's high-income economies (FY2026 list, unchanged in the July 2026 update), as two-letter country
 * codes, with the territories that count under one of them (France's overseas departments, Åland).
 */
export const HIGH_INCOME_COUNTRIES: ReadonlySet<string> = new Set([
  "AD", "AE", "AG", "AT", "AU", "AW", "AX", "BB", "BE", "BG", "BH", "BL", "BM", "BN", "BS", "CA", "CH", "CL", "CR", "CW",
  "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FO", "FR", "GB", "GF", "GG", "GI", "GL", "GP", "GR", "GU", "HK", "HR", "HU",
  "IE", "IL", "IM", "IS", "IT", "JE", "JP", "KN", "KR", "KW", "KY", "LI", "LT", "LU", "LV", "MC", "MF", "MO", "MP", "MQ",
  "MT", "NC", "NL", "NO", "NR", "NZ", "OM", "PA", "PF", "PL", "PM", "PR", "PT", "PW", "QA", "RE", "RO", "RU", "SA", "SC",
  "SE", "SG", "SI", "SK", "SM", "SX", "TC", "TT", "TW", "US", "UY", "VA", "VG", "VI", "YT",
]);

/** Uniform global dollar prices (Christmas Sale on 1-month & 3-month; 1-year & Lifetime stay regular). */
export const HIGH_USD: Readonly<Record<PlanId, string>> = { month: "2.99", quarter: "6.99", year: "14.99", lifetime: "34.99" };

/** Regular (pre-discount) global dollar prices, shown crossed out alongside the Christmas Sale price. */
export const REGULAR_USD: Readonly<Record<PlanId, string>> = { month: "3.39", quarter: "7.39", year: "14.99", lifetime: "34.99" };

/** A two-letter country code, upper case, or null when it isn't one (unknown, or "XX"). */
export const cleanCountry = (country?: string | null) => {
  const code = (country ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) && code !== "XX" ? code : null;
};

export const regionOf = (country?: string | null): PriceRegion => {
  const code = cleanCountry(country);
  return code && HIGH_INCOME_COUNTRIES.has(code) ? "high" : "standard";
};

/** A pass's active dollar price (uniform worldwide across every country; reverts to regular price on Jan 1, 2027). */
export const usdFor = (plan: PlanId, _region: PriceRegion = "standard", now = Date.now()) => activePlanUsd(plan, now);

/** Pesos (and the Philippine wallets) are offered in the Philippines, and wherever the country isn't known. */
export const pesoFor = (country?: string | null) => {
  const code = cleanCountry(country);
  return !code || code === "PH";
};

export type LocalCurrency = {
  currency: string;
  prices: Record<PlanId, string>;
  /** Crossed-out regular local prices matching REGULAR_USD at the same live FX rate. */
  regularPrices: Record<PlanId, string>;
};

/** Zero-decimal currencies for payment processors (Polar / Stripe / HitPay). */
export const ZERO_DECIMAL_CURRENCIES: ReadonlySet<string> = new Set(["JPY", "KRW", "VND"]);

/**
 * Fallback USD -> local exchange rates (used for instant SSR before live FX arrives and offline/unit tests).
 * In production, `lib/server/fx.ts` overrides these with real-time rates refreshed hourly.
 */
export const FALLBACK_FX_RATES: Readonly<Record<string, number>> = {
  USD: 1,
  PHP: 64.0755,
  EUR: 0.9269,
  GBP: 0.7740,
  JPY: 161.40,
  KRW: 1325.31,
  SGD: 1.2965,
  AUD: 1.5328,
  NZD: 1.71,
  CAD: 1.4375,
  INR: 92.55,
  CNY: 6.688,
  HKD: 7.78,
  TWD: 31.80,
  IDR: 18412.77,
  MYR: 4.1729,
  THB: 33.956,
  VND: 26075.64,
  BRL: 5.7438,
  MXN: 19.90,
  CHF: 0.88,
  SEK: 10.75,
  NOK: 11.00,
  DKK: 6.91,
  PLN: 3.98,
  CZK: 23.30,
  HUF: 382,
  RON: 4.62,
  AED: 3.6725,
  SAR: 3.75,
  QAR: 3.64,
  KWD: 0.307,
  BHD: 0.376,
  OMR: 0.385,
  ILS: 3.63,
  TRY: 34.90,
  ZAR: 18.00,
  PKR: 278,
  BDT: 119.5,
  COP: 4320,
  CLP: 975,
  PEN: 3.75,
  ARS: 1020,
  NGN: 1620,
  EGP: 50.5,
};

type CurrencyDisplaySpec = {
  prefix?: string;
  suffix?: string;
  decimals: 0 | 2;
  /** Round whole-number currencies cleanly to nearest step (1, 10, or 100). */
  step?: number;
};

const CURRENCY_SPEC: Readonly<Record<string, CurrencyDisplaySpec>> = {
  PHP: { prefix: "₱", decimals: 0, step: 1 },
  EUR: { prefix: "€", decimals: 2 },
  GBP: { prefix: "£", decimals: 2 },
  JPY: { prefix: "¥", decimals: 0, step: 1 },
  KRW: { prefix: "₩", decimals: 0, step: 10 },
  SGD: { prefix: "S$", decimals: 2 },
  AUD: { prefix: "A$", decimals: 2 },
  NZD: { prefix: "NZ$", decimals: 2 },
  CAD: { prefix: "C$", decimals: 2 },
  INR: { prefix: "₹", decimals: 0, step: 1 },
  CNY: { prefix: "¥", decimals: 2 },
  HKD: { prefix: "HK$", decimals: 2 },
  TWD: { prefix: "NT$", decimals: 0, step: 1 },
  IDR: { prefix: "Rp", decimals: 0, step: 100 },
  MYR: { prefix: "RM", decimals: 2 },
  THB: { prefix: "฿", decimals: 0, step: 1 },
  VND: { prefix: "₫", decimals: 0, step: 100 },
  BRL: { prefix: "R$", decimals: 2 },
  MXN: { prefix: "MX$", decimals: 0, step: 1 },
  CHF: { prefix: "CHF ", decimals: 2 },
  SEK: { suffix: " kr", decimals: 0, step: 1 },
  NOK: { suffix: " kr", decimals: 0, step: 1 },
  DKK: { suffix: " kr", decimals: 0, step: 1 },
  PLN: { suffix: " zł", decimals: 2 },
  CZK: { suffix: " Kč", decimals: 0, step: 1 },
  HUF: { suffix: " Ft", decimals: 0, step: 10 },
  RON: { suffix: " lei", decimals: 2 },
  AED: { prefix: "AED ", decimals: 2 },
  SAR: { prefix: "SAR ", decimals: 2 },
  QAR: { prefix: "QAR ", decimals: 2 },
  KWD: { prefix: "KD ", decimals: 2 },
  BHD: { prefix: "BD ", decimals: 2 },
  OMR: { prefix: "OMR ", decimals: 2 },
  ILS: { prefix: "₪", decimals: 2 },
  TRY: { prefix: "₺", decimals: 0, step: 1 },
  ZAR: { prefix: "R", decimals: 0, step: 1 },
  PKR: { prefix: "Rs", decimals: 0, step: 10 },
  BDT: { prefix: "৳", decimals: 0, step: 1 },
  COP: { prefix: "COP ", decimals: 0, step: 100 },
  CLP: { prefix: "CLP ", decimals: 0, step: 10 },
  PEN: { prefix: "S/", decimals: 2 },
  ARS: { prefix: "ARS ", decimals: 0, step: 10 },
  NGN: { prefix: "₦", decimals: 0, step: 10 },
  EGP: { prefix: "EGP ", decimals: 0, step: 1 },
};

export const COUNTRY_LOCAL_CURRENCY: Readonly<Record<string, string>> = {
  PH: "PHP",
  JP: "JPY", KR: "KRW", SG: "SGD", AU: "AUD", NZ: "NZD", CA: "CAD", GB: "GBP",
  IN: "INR", CN: "CNY", HK: "HKD", MO: "HKD", TW: "TWD",
  ID: "IDR", MY: "MYR", BN: "SGD", TH: "THB", VN: "VND",
  BR: "BRL", MX: "MXN", CO: "COP", CL: "CLP", PE: "PEN", AR: "ARS",
  CH: "CHF", LI: "CHF", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", CZ: "CZK", HU: "HUF", RO: "RON",
  AE: "AED", SA: "SAR", QA: "QAR", KW: "KWD", BH: "BHD", OM: "OMR", IL: "ILS", TR: "TRY",
  ZA: "ZAR", PK: "PKR", BD: "BDT", NG: "NGN", EG: "EGP",
  AT: "EUR", BE: "EUR", CY: "EUR", DE: "EUR", EE: "EUR", ES: "EUR", FI: "EUR", FR: "EUR",
  GR: "EUR", HR: "EUR", IE: "EUR", IT: "EUR", LT: "EUR", LU: "EUR", LV: "EUR", MT: "EUR",
  NL: "EUR", PT: "EUR", SI: "EUR", SK: "EUR", AD: "EUR", MC: "EUR", SM: "EUR", VA: "EUR", ME: "EUR", XK: "EUR",
};

/** Converts a USD amount to a cleanly formatted local currency string (e.g. "₱217", "S$4.40", "₩4,490", "€3.14"). */
export function formatLocalPrice(currency: string, usdAmount: number, rate: number): string {
  const code = currency.toUpperCase();
  const spec = CURRENCY_SPEC[code];
  const raw = usdAmount * rate;
  if (!spec) return `${code} ${raw.toFixed(2)}`;
  if (spec.decimals === 2) {
    const rounded = Math.round(raw * 100) / 100;
    const formatted = rounded.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${spec.prefix ?? ""}${formatted}${spec.suffix ?? ""}`;
  }
  const step = spec.step ?? 1;
  const rounded = Math.max(step, Math.round(raw / step) * step);
  const formatted = rounded.toLocaleString("en-US", { maximumFractionDigits: 0 });
  return `${spec.prefix ?? ""}${formatted}${spec.suffix ?? ""}`;
}

/** Returns the visitor's local currency display prices, or `null` for USD countries (so USD is never repeated twice). */
export function localCurrencyFor(country?: string | null, rates?: Readonly<Record<string, number>>, now = Date.now()): LocalCurrency | null {
  const code = cleanCountry(country);
  const currency = !code ? "PHP" : COUNTRY_LOCAL_CURRENCY[code];
  if (!currency) return null;
  const rate = rates?.[currency] ?? FALLBACK_FX_RATES[currency];
  if (!rate || !Number.isFinite(rate) || rate <= 0) return null;
  const prices = Object.fromEntries(
    planIds.map(id => [id, formatLocalPrice(currency, Number(activePlanUsd(id, now)), rate)]),
  ) as Record<PlanId, string>;
  const regularPrices = Object.fromEntries(
    planIds.map(id => [id, formatLocalPrice(currency, Number(PLANS[id].regularUsd), rate)]),
  ) as Record<PlanId, string>;
  return { currency, prices, regularPrices };
}

/** Everything the page needs to show prices for one visitor. */
export type Pricing = {
  country: string | null;
  region: PriceRegion;
  peso: boolean;
  usd: Record<PlanId, string>;
  /** Regular pre-discount global USD prices, shown crossed out during the active sale. */
  regularUsd: Record<PlanId, string>;
  sale: { active: boolean; label: string; endsAt?: number };
  /** Visitor's real-time local currency equivalents, or null for USD countries (where no second currency is printed). */
  local: LocalCurrency | null;
};

export function pricingFor(country?: string | null, rates?: Readonly<Record<string, number>>, now = Date.now()): Pricing {
  const region = regionOf(country);
  return {
    country: cleanCountry(country),
    region,
    peso: pesoFor(country),
    usd: Object.fromEntries(planIds.map(id => [id, usdFor(id, region, now)])) as Record<PlanId, string>,
    regularUsd: Object.fromEntries(planIds.map(id => [id, PLANS[id].regularUsd])) as Record<PlanId, string>,
    sale: { active: isChristmasSaleActive(now), label: CHRISTMAS_SALE.label, endsAt: CHRISTMAS_SALE_ENDS_AT },
    local: localCurrencyFor(country, rates, now),
  };
}

/** "$2.99", or "$2.99 · ₱192" / "$2.99 · ¥483" / "$2.99 · €2.77" in non-USD countries. */
export const priceLine = (pricing: Pricing, plan: PlanId) =>
  `$${pricing.usd[plan]}${pricing.local ? ` · ${pricing.local.prices[plan]}` : ""}`;

/** The visitor's country, from Vercel's header on the request (null in local development). */
export const countryOfRequest = (request: Request) => cleanCountry(request.headers.get("x-vercel-ip-country"));

/** Asian countries where local APAC gateways (PayMongo / HitPay) or low-tax Asia guidance apply. */
export const ASIA_COUNTRIES: ReadonlySet<string> = new Set([
  "PH", "SG", "MY", "TH", "VN", "ID", "BN", "KR", "JP", "CN", "HK", "MO", "TW",
  "IN", "PK", "BD", "LK", "NP", "KH", "LA", "MM", "MN", "KZ", "UZ",
]);

/** APAC countries supported by HitPay Cross-Border Local QR & Asian e-wallets. */
export const APAC_QR_COUNTRIES: ReadonlySet<string> = new Set([
  "SG", "MY", "TH", "VN", "ID", "PH", "KR", "IN", "CN", "BN",
]);

export const isAsiaCountry = (country?: string | null): boolean => {
  const code = cleanCountry(country);
  return Boolean(code && ASIA_COUNTRIES.has(code));
};

export type CheckoutMethod = "paypal" | "polar" | "hitpay" | "paymongo" | "manual_qr";

export interface PaymentRecommendationInput {
  country?: string | null;
  paypalReady: boolean | null;
  polarReady: boolean | null;
  paymongo?: { configured: boolean; mode?: "test" | "live" } | null;
  hitpay?: { configured: boolean; mode?: "sandbox" | "live"; devOnly?: boolean } | null;
  /** True when the Direct QR (GCash / GoTyme / MariBank) manual verification flow is enabled in PH. */
  manualQrReady?: boolean;
}

export interface PaymentRecommendation {
  /** Best gateway to avoid extra Merchant-of-Record VAT/sales taxes for this visitor's country. */
  method: CheckoutMethod;
  /** Whether the visitor is in Asia (controls country-tailored copy & tab ordering). */
  isAsia: boolean;
  /** Whether the visitor is specifically in the Philippines. */
  isPhilippines: boolean;
  /** True when PayMongo is live/approved for production checkout. */
  paymongoApproved: boolean;
  /** True when HitPay is live/approved for production checkout (not sandbox/dev-only). */
  hitpayApproved: boolean;
  /** Short reason bucket used to render clear tax-saving guidance in the UI. */
  reason: "ph-paymongo" | "ph-manual-qr" | "asia-hitpay" | "asia-paypal" | "intl-paypal" | "fallback-polar";
}

/**
 * Picks the recommended lowest-tax payment gateway based on the visitor's country and live gateway approvals:
 *  - Philippines (PH): PayMongo (if live/approved) -> HitPay (if live/approved) -> Direct QR (if enabled) -> PayPal -> Polar
 *  - Asia APAC (SG, MY, TH, VN, ID, KR, IN, CN, BN): HitPay (if live/approved) -> PayPal -> Polar
 *  - Other Asia (JP, HK, TW, etc.) & International (US, EU, UK, CA, AU, global): PayPal ALWAYS recommended over Polar.sh to avoid high checkout VAT/sales taxes -> Polar only if PayPal is unavailable.
 */
export function recommendPaymentMethod(input: PaymentRecommendationInput): PaymentRecommendation {
  const code = cleanCountry(input.country);
  const isPhilippines = code === "PH";
  const isAsia = Boolean(code && ASIA_COUNTRIES.has(code));
  const hitpaySupported = Boolean(code && APAC_QR_COUNTRIES.has(code));

  const paymongoApproved = Boolean(input.paymongo?.configured && input.paymongo.mode === "live");
  const hitpayApproved = Boolean(input.hitpay?.configured && input.hitpay.mode === "live" && !input.hitpay.devOnly);
  const paypalAvailable = input.paypalReady !== false;

  if (isPhilippines && paymongoApproved) {
    return { method: "paymongo", isAsia: true, isPhilippines: true, paymongoApproved, hitpayApproved, reason: "ph-paymongo" };
  }
  if (hitpaySupported && hitpayApproved) {
    return { method: "hitpay", isAsia: true, isPhilippines, paymongoApproved, hitpayApproved, reason: "asia-hitpay" };
  }
  if (isPhilippines && input.manualQrReady) {
    return { method: "manual_qr", isAsia: true, isPhilippines: true, paymongoApproved, hitpayApproved, reason: "ph-manual-qr" };
  }
  if (paypalAvailable) {
    return {
      method: "paypal",
      isAsia,
      isPhilippines,
      paymongoApproved,
      hitpayApproved,
      reason: isAsia ? "asia-paypal" : "intl-paypal",
    };
  }
  return { method: "polar", isAsia, isPhilippines, paymongoApproved, hitpayApproved, reason: "fallback-polar" };
}
