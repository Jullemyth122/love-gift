// What a pass costs depends on where the buyer is: the country comes from their internet address (Vercel tells the
// server), never from anything the page sends. High-income countries pay a little more in dollars; the Philippines
// pays in pesos (GCash, Maya, QR Ph) or the usual dollars; everyone else pays the usual dollars.
import { PLANS, planIds, type PlanId } from "./plans.ts";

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

/** The dollar prices in high-income countries (about half again the usual). */
export const HIGH_USD: Readonly<Record<PlanId, string>> = { month: "2.99", quarter: "8.99", year: "19.99", lifetime: "49.99" };

/** A two-letter country code, upper case, or null when it isn't one (unknown, or "XX"). */
export const cleanCountry = (country?: string | null) => {
  const code = (country ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) && code !== "XX" ? code : null;
};

export const regionOf = (country?: string | null): PriceRegion => {
  const code = cleanCountry(country);
  return code && HIGH_INCOME_COUNTRIES.has(code) ? "high" : "standard";
};

/** A pass's dollar price in a region. */
export const usdFor = (plan: PlanId, region: PriceRegion) => (region === "high" ? HIGH_USD[plan] : PLANS[plan].usd);

/** Pesos (and the Philippine wallets) are offered in the Philippines, and wherever the country isn't known. */
export const pesoFor = (country?: string | null) => {
  const code = cleanCountry(country);
  return !code || code === "PH";
};

/** Everything the page needs to show prices for one visitor. */
export type Pricing = { country: string | null; region: PriceRegion; peso: boolean; usd: Record<PlanId, string> };

export function pricingFor(country?: string | null): Pricing {
  const region = regionOf(country);
  return {
    country: cleanCountry(country), region, peso: pesoFor(country),
    usd: Object.fromEntries(planIds.map(id => [id, usdFor(id, region)])) as Record<PlanId, string>,
  };
}

/** "$2.99", or "$1.99 · ₱115" where pesos are offered. */
export const priceLine = (pricing: Pricing, plan: PlanId) => `$${pricing.usd[plan]}${pricing.peso ? ` · ${PLANS[plan].php}` : ""}`;

/** The visitor's country, from Vercel's header on the request (null in local development). */
export const countryOfRequest = (request: Request) => cleanCountry(request.headers.get("x-vercel-ip-country"));
