"use client";
// The real-time prices this visitor sees, by their country (asked of the server once a visit, remembered briefly so
// the page doesn't flicker between renders). Automatically invalidates whenever base USD prices change or after 1 hour.
import { useSyncExternalStore } from "react";
import { activePlanUsd, CHRISTMAS_SALE_ENDS_AT, isChristmasSaleActive, PLANS } from "./plans";
import { pricingFor, type Pricing } from "./pricing";

const KEY = "aphrodite.pricing.v7";
const CACHE_TTL_MS = 60 * 60 * 1000;
const fallback = pricingFor(null);
let pricing: Pricing | null = null;
let asked = false;
let saleEndTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function isValidPricing(value: unknown, now = Date.now()): value is Pricing {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<Pricing>;
  return Boolean(
    p.usd
    && p.usd.month === activePlanUsd("month", now)
    && p.usd.quarter === activePlanUsd("quarter", now)
    && p.usd.year === activePlanUsd("year", now)
    && p.usd.lifetime === activePlanUsd("lifetime", now)
    && p.regularUsd
    && p.regularUsd.month === PLANS.month.regularUsd
    && p.regularUsd.quarter === PLANS.quarter.regularUsd
    && p.regularUsd.year === PLANS.year.regularUsd
    && p.regularUsd.lifetime === PLANS.lifetime.regularUsd
    && p.sale
    && p.sale.active === isChristmasSaleActive(now)
    && (p.local === null || Boolean(p.local?.prices?.month && p.local?.regularPrices?.month))
    && typeof p.peso === "boolean",
  );
}

function scheduleSaleEndRefresh() {
  if (saleEndTimer || typeof window === "undefined") return;
  const remaining = CHRISTMAS_SALE_ENDS_AT - Date.now();
  // Automatically flip off the Christmas Sale right at midnight Jan 1, 2027 even if a tab stays open!
  if (remaining > 0 && remaining <= 24 * 60 * 60 * 1000) {
    saleEndTimer = setTimeout(() => {
      saleEndTimer = null;
      pricing = pricingFor(pricing?.country ?? null);
      asked = false;
      try { window.localStorage.removeItem(KEY); } catch { /* optional */ }
      listeners.forEach(l => l());
      ask();
    }, remaining + 250);
  }
}

function remembered(): Pricing {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || "null") as { pricing?: Pricing; savedAt?: number } | null;
    if (saved && typeof saved.savedAt === "number" && Date.now() - saved.savedAt < CACHE_TTL_MS && isValidPricing(saved.pricing)) {
      return saved.pricing;
    }
  } catch { /* optional */ }
  return pricingFor(null);
}

function ask() {
  if (asked) return;
  asked = true;
  scheduleSaleEndRefresh();
  fetch("/api/prices", { cache: "no-store" })
    .then(r => (r.ok ? (r.json() as Promise<unknown>) : Promise.reject(new Error("prices"))))
    .then(answer => {
      const country = answer && typeof answer === "object" && "country" in answer ? (answer as { country?: string | null }).country : null;
      pricing = isValidPricing(answer) ? answer : pricingFor(country);
      try { window.localStorage.setItem(KEY, JSON.stringify({ pricing, savedAt: Date.now() })); } catch { /* optional */ }
      listeners.forEach(l => l());
    })
    .catch(() => { asked = false; });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  ask();
  return () => { listeners.delete(listener); };
};
const snapshot = () => {
  if (!pricing || !isValidPricing(pricing)) pricing = remembered();
  return pricing;
};

/** The real-time prices to show this visitor. */
export const usePricing = () => useSyncExternalStore(subscribe, snapshot, () => fallback);
