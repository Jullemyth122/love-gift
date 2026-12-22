"use client";
// The real-time prices this visitor sees, by their country (asked of the server once a visit, remembered briefly so
// the page doesn't flicker between renders). Automatically invalidates whenever base USD prices change or after 1 hour.
import { useSyncExternalStore } from "react";
import { PLANS } from "./plans";
import { pricingFor, type Pricing } from "./pricing";

const KEY = "aphrodite.pricing.v6";
const CACHE_TTL_MS = 60 * 60 * 1000;
const fallback = pricingFor(null);
let pricing: Pricing | null = null;
let asked = false;
const listeners = new Set<() => void>();

function isValidPricing(value: unknown): value is Pricing {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<Pricing>;
  return Boolean(
    p.usd
    && p.usd.month === PLANS.month.usd
    && p.usd.quarter === PLANS.quarter.usd
    && p.usd.year === PLANS.year.usd
    && p.usd.lifetime === PLANS.lifetime.usd
    && p.regularUsd
    && p.regularUsd.month === PLANS.month.regularUsd
    && p.regularUsd.quarter === PLANS.quarter.regularUsd
    && p.regularUsd.year === PLANS.year.regularUsd
    && p.regularUsd.lifetime === PLANS.lifetime.regularUsd
    && p.sale
    && typeof p.sale.active === "boolean"
    && (p.local === null || Boolean(p.local?.prices?.month && p.local?.regularPrices?.month))
    && typeof p.peso === "boolean",
  );
}

function remembered(): Pricing {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || "null") as { pricing?: Pricing; savedAt?: number } | null;
    if (saved && typeof saved.savedAt === "number" && Date.now() - saved.savedAt < CACHE_TTL_MS && isValidPricing(saved.pricing)) {
      return saved.pricing;
    }
  } catch { /* optional */ }
  return fallback;
}

function ask() {
  if (asked) return;
  asked = true;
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
const snapshot = () => (pricing ??= remembered());

/** The real-time prices to show this visitor. */
export const usePricing = () => useSyncExternalStore(subscribe, snapshot, () => fallback);
