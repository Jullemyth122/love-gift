"use client";
// The prices this visitor sees, by their country (asked of the server once a visit, remembered for the next one so
// the page doesn't flicker from one price to another). Until the answer comes back: the usual prices, pesos included.
import { useSyncExternalStore } from "react";
import { pricingFor, type Pricing } from "./pricing";

const KEY = "aphrodite.pricing";
const fallback = pricingFor(null);
let pricing: Pricing | null = null;
let asked = false;
const listeners = new Set<() => void>();

function remembered(): Pricing {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || "null") as { country?: string | null } | null;
    if (saved && "country" in saved) return pricingFor(saved.country);
  } catch { /* optional */ }
  return fallback;
}

function ask() {
  if (asked) return;
  asked = true;
  fetch("/api/prices", { cache: "no-store" })
    .then(r => (r.ok ? (r.json() as Promise<Pricing>) : Promise.reject(new Error("prices"))))
    .then(answer => {
      // (Rebuilt from the country, by the same rule the server charges by.)
      pricing = pricingFor(answer.country);
      try { window.localStorage.setItem(KEY, JSON.stringify({ country: pricing.country })); } catch { /* optional */ }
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

/** The prices to show this visitor. */
export const usePricing = () => useSyncExternalStore(subscribe, snapshot, () => fallback);
