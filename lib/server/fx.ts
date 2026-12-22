// Server only. Real-time USD -> local currency exchange rates with 1-hour in-memory caching,
// dual-provider redundancy (open.er-api.com -> jsDelivr currency-api), and safe static fallback.
import { FALLBACK_FX_RATES, ZERO_DECIMAL_CURRENCIES } from "../pricing.ts";

const PRIMARY_FX_URL = "https://open.er-api.com/v6/latest/USD";
const BACKUP_FX_URL = "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json";
const TTL_MS = 60 * 60 * 1000; // 1 hour cache per serverless instance
const FETCH_TIMEOUT_MS = 2500;

export interface FxSnapshot {
  rates: Record<string, number>;
  updatedAt: number;
  live: boolean;
}

let cached: FxSnapshot | null = null;
let inFlight: Promise<FxSnapshot> | null = null;

function isTestRunner(): boolean {
  if (process.env.DISABLE_LIVE_FX === "1") return true;
  if (process.env.NODE_ENV === "test") return true;
  if (process.env.NODE_TEST_CONTEXT) return true;
  return process.argv.some(arg => /\.test\.[cm]?[jt]s$/.test(arg));
}

function mergeRates(incoming: Record<string, unknown>): Record<string, number> {
  const merged: Record<string, number> = { ...FALLBACK_FX_RATES };
  for (const [k, v] of Object.entries(incoming)) {
    const code = k.trim().toUpperCase();
    const num = typeof v === "number" ? v : Number(v);
    if (/^[A-Z]{3}$/.test(code) && Number.isFinite(num) && num > 0) {
      merged[code] = num;
    }
  }
  merged.USD = 1;
  return merged;
}

async function fetchJsonWithTimeout(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`FX HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Fetches fresh USD rates directly from upstream FX providers without using the test-runner bypass. */
export async function fetchLiveUsdRates(): Promise<FxSnapshot> {
  try {
    const data = (await fetchJsonWithTimeout(PRIMARY_FX_URL)) as { result?: string; rates?: Record<string, unknown> };
    if (data?.rates && typeof data.rates === "object" && Number(data.rates.EUR) > 0) {
      return { rates: mergeRates(data.rates), updatedAt: Date.now(), live: true };
    }
  } catch { /* try backup */ }

  try {
    const data = (await fetchJsonWithTimeout(BACKUP_FX_URL)) as { usd?: Record<string, unknown> };
    if (data?.usd && typeof data.usd === "object" && Number(data.usd.eur) > 0) {
      return { rates: mergeRates(data.usd), updatedAt: Date.now(), live: true };
    }
  } catch { /* fall back to static rates */ }

  return { rates: { ...FALLBACK_FX_RATES }, updatedAt: Date.now(), live: false };
}

/** Returns cached real-time USD exchange rates (refreshes hourly; deterministic fallback in unit tests). */
export async function getLiveUsdRates(): Promise<FxSnapshot> {
  if (isTestRunner()) {
    return { rates: { ...FALLBACK_FX_RATES }, updatedAt: 0, live: false };
  }
  if (cached && Date.now() - cached.updatedAt < TTL_MS) return cached;
  if (!inFlight) {
    inFlight = fetchLiveUsdRates()
      .then(snap => {
        // Keep a previously successful live snapshot if the upstream hiccups briefly.
        if (snap.live || !cached?.live) cached = snap;
        else cached = { ...cached, updatedAt: Date.now() - TTL_MS + 5 * 60 * 1000 };
        return cached;
      })
      .finally(() => { inFlight = null; });
  }
  return inFlight;
}

/** Converts a USD price to Polar's minor-unit integer amount (e.g. 339 for USD, 21700 for PHP, 547 for JPY, 4490 for KRW). */
export function usdToPolarMinor(currency: string, usd: number, rates: Readonly<Record<string, number>>): number {
  const code = currency.trim().toUpperCase();
  if (code === "USD") return Math.round(usd * 100);
  const rate = rates[code] ?? FALLBACK_FX_RATES[code];
  if (!rate || !Number.isFinite(rate) || rate <= 0) return Math.round(usd * 100);
  const raw = usd * rate;
  if (ZERO_DECIMAL_CURRENCIES.has(code)) {
    if (code === "VND") return Math.max(100, Math.round(raw / 100) * 100);
    if (code === "KRW") return Math.max(10, Math.round(raw / 10) * 10);
    return Math.max(1, Math.round(raw));
  }
  // Whole-unit display currencies (PHP, INR, THB, IDR, TWD, MXN): align checkout to the exact clean whole amount shown in UI.
  if (code === "IDR") return Math.max(100, Math.round(raw / 100) * 100) * 100;
  if (code === "PHP" || code === "INR" || code === "THB" || code === "TWD" || code === "MXN") {
    return Math.max(1, Math.round(raw)) * 100;
  }
  return Math.max(1, Math.round(raw * 100));
}

/** Converts a USD price to HitPay's expected amount string (integer for zero-decimal/IDR, 2-decimal for others). */
export function usdToHitpayAmount(currency: string, usd: number, rates: Readonly<Record<string, number>>): string {
  const code = currency.trim().toUpperCase();
  const rate = code === "USD" ? 1 : (rates[code] ?? FALLBACK_FX_RATES[code]);
  if (!rate || !Number.isFinite(rate) || rate <= 0) return usd.toFixed(2);
  const raw = usd * rate;
  if (code === "VND" || code === "IDR") return String(Math.max(100, Math.round(raw / 100) * 100));
  if (code === "KRW") return String(Math.max(10, Math.round(raw / 10) * 10));
  if (code === "JPY") return String(Math.max(1, Math.round(raw)));
  if (code === "PHP" || code === "INR" || code === "THB") return Math.max(1, Math.round(raw)).toFixed(2);
  return (Math.round(raw * 100) / 100).toFixed(2);
}

/** Exposed for unit tests that want to reset cache state cleanly. */
export function resetFxCacheForTests() {
  cached = null;
  inFlight = null;
}
