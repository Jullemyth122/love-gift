"use client";

// Choosing and buying a pass: the three timed plans and the lifetime one below them, then PayPal (in place) or PayMongo (GCash, Maya, QR Ph; a short trip to
// PayMongo's checkout and back). Used in the studio's send step and in the plans dialog.
import { useEffect, useState } from "react";
import { Check, CreditCard, Heart } from "lucide-react";
import PaypalCheckout from "@/components/paypal-checkout";
import { accountRequest, useAccount } from "@/lib/account-store";
import { describeLimits, PLANS, timedPlanIds, type AccountStatus, type PlanId } from "@/lib/plans";
import { usePricing } from "@/lib/price-store";

import { t, useLanguage } from "@/lib/i18n";
/** Where a PayMongo pass checkout is remembered across the trip to PayMongo and back. */
export const PASS_SESSION_KEY = "aphrodite_pass_session";

export function PlanCards({ value, onChange, disabled }: { value: PlanId; onChange: (plan: PlanId) => void; disabled?: boolean }) {
  useLanguage();
  const pricing = usePricing(); // (dollars by the visitor's country; pesos only where they're offered)
  const lifetime = PLANS.lifetime;
  return (
    <div className="plan-cards" role="radiogroup" aria-label={t("Choose a pass")}>
      {timedPlanIds.map(id => {
        const plan = PLANS[id];
        return (
          <button type="button" key={id} role="radio" aria-checked={value === id} disabled={disabled} className={`plan-card${value === id ? " is-active" : ""}`} onClick={() => onChange(id)}>
            <span className="plan-card-label">{t(plan.label)}{id === "year" && <em>{t("Best value")}</em>}</span>
            <strong className="plan-card-price">${pricing.usd[id]}{pricing.peso && <small><span className="plan-card-dot"> · </span>{plan.php}</small>}</strong>
            <span className="plan-card-limits">{describeLimits(plan)}</span>
            <span className="plan-card-note">{t(plan.note)}</span>
            {value === id && <Check className="plan-card-check" size={14} aria-hidden="true" />}
          </button>
        );
      })}
      <button type="button" role="radio" aria-checked={value === "lifetime"} disabled={disabled} className={`plan-card plan-card-lifetime${value === "lifetime" ? " is-active" : ""}`} onClick={() => onChange("lifetime")}>
        <span className="plan-card-label"><Heart size={13} strokeWidth={1.8} aria-hidden="true" />{t("Lifetime supporter")}<em>{t("Donation")}</em></span>
        <strong className="plan-card-price">${pricing.usd.lifetime}{pricing.peso && <small><span className="plan-card-dot"> · </span>{lifetime.php}</small>}</strong>
        <span className="plan-card-limits">{describeLimits(lifetime)} {t("· forever")}</span>
        <span className="plan-card-note">{t(lifetime.note)}</span>
        {value === "lifetime" && <Check className="plan-card-check" size={14} aria-hidden="true" />}
      </button>
    </div>
  );
}

export function PassCheckout({ initialPlan = "month", onPurchased, beforeRedirect }: {
  initialPlan?: PlanId;
  onPurchased: (account: AccountStatus) => void;
  /** Called just before leaving for PayMongo, to save anything that must survive the trip. */
  beforeRedirect?: () => void;
}) {
  useLanguage();
  const { user } = useAccount();
  const [plan, setPlan] = useState<PlanId>(initialPlan);
  const [method, setMethod] = useState<"paypal" | "paymongo">("paypal");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [paypalReady, setPaypalReady] = useState<boolean | null>(null);
  const [paymongo, setPaymongo] = useState<{ configured: boolean; mode?: "test" | "live" } | null>(null);
  const pricing = usePricing();
  // The PayPal price comes from the server, by the buyer's country, in an order it signs: the page can't change it.
  const [quote, setQuote] = useState<{ plan: PlanId; value: string; customId: string } | null>(null);
  const [quoteFailedFor, setQuoteFailedFor] = useState<PlanId | null>(null);

  // Offer only what the server can confirm, so nobody pays for time that can't be added.
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/unlock", { signal: controller.signal }).then(r => r.json() as Promise<{ paypal?: boolean }>)
      .then(c => { setPaypalReady(Boolean(c.paypal)); if (!c.paypal) setMethod("paymongo"); })
      .catch(() => { if (!controller.signal.aborted) { setPaypalReady(false); setMethod("paymongo"); } });
    fetch("/api/paymongo", { signal: controller.signal }).then(r => r.json() as Promise<{ configured: boolean; mode?: "test" | "live" }>)
      .then(setPaymongo).catch(() => { if (!controller.signal.aborted) setPaymongo({ configured: false }); });
    return () => controller.abort();
  }, []);

  const chosen = PLANS[plan];
  // GCash, Maya and QR Ph (in pesos) are offered in the Philippines, or anywhere when PayPal isn't working.
  const quoteFailed = quoteFailedFor === plan;
  const pesos = pricing.peso || paypalReady === false || quoteFailed;
  const shown = pesos ? method : "paypal";
  const usd = quote?.plan === plan ? quote.value : pricing.usd[plan];

  useEffect(() => {
    if (!user) return;
    let current = true;
    accountRequest<{ value: string; customId: string }>({ action: "paypal-quote", plan })
      .then(q => { if (current) setQuote({ plan, ...q }); })
      .catch(() => { if (current) setQuoteFailedFor(plan); });
    return () => { current = false; };
  }, [plan, user]);

  async function payWithPaymongo() {
    setBusy(true); setError("");
    try {
      const { checkoutUrl, sessionId } = await accountRequest<{ checkoutUrl: string; sessionId: string }>({ action: "paymongo-checkout", plan, origin: window.location.origin });
      try { window.localStorage.setItem(PASS_SESSION_KEY, sessionId); } catch { /* optional */ }
      beforeRedirect?.();
      window.location.assign(checkoutUrl);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="pass-checkout">
      <PlanCards value={plan} onChange={p => { setPlan(p); setError(""); }} disabled={busy} />
      <div className="payment-tabs" role="group" aria-label={t("Choose payment method")}>
        <button type="button" aria-pressed={shown === "paypal"} disabled={busy} className={`payment-tab${shown === "paypal" ? " is-active" : ""}`} onClick={() => setMethod("paypal")}>
          <strong>{t("PayPal")}</strong><span>${usd} {t("USD")}</span>
        </button>
        {pesos && (
          <button type="button" aria-pressed={shown === "paymongo"} disabled={busy} className={`payment-tab${shown === "paymongo" ? " is-active" : ""}`} onClick={() => setMethod("paymongo")}>
            <strong>{t("PayMongo")}</strong><span>{chosen.php} {t("· GCash · Maya · QR Ph")}</span>
          </button>
        )}
      </div>
      <div className="payment-channel-box">
        {shown === "paypal" && (paypalReady && user && quote?.plan === plan
          ? <PaypalCheckout
              txId={`PASS-${plan}`}
              order={{ value: quote.value, customId: quote.customId, description: `Aphrodite ${chosen.label} pass` }}
              onCaptured={async details => {
                try {
                  const { account } = await accountRequest<{ account: AccountStatus }>({ action: "paypal", plan, orderId: String(details.id || "") });
                  onPurchased(account);
                } catch (err) {
                  setError(t("{0} If you were charged, contact us and we’ll add your pass.", { 0: (err as Error).message }));
                }
              }}
              onBusy={setBusy}
              onError={setError}
            />
          : <p className="payment-channel-desc" role="status">{paypalReady === null || (paypalReady && !quoteFailed) ? t("Checking PayPal…") : t("PayPal is temporarily unavailable. Please pay with PayMongo (GCash, Maya, QR Ph).")}</p>)}
        {shown === "paymongo" && (
          <div className="paymongo-checkout">
            {paymongo?.mode === "test" && <p className="payment-test-notice" role="status">{t("Test mode — this checkout does not collect live payments.")}</p>}
            {paymongo && !paymongo.configured && <p className="payment-channel-desc" role="status">{t("PayMongo is temporarily unavailable. Please choose PayPal.")}</p>}
            <button type="button" className="primary-button payment-external-btn" onClick={payWithPaymongo} disabled={busy || !paymongo?.configured}>
              <CreditCard size={15} />
              {busy ? t("Opening PayMongo…") : !paymongo ? t("Checking PayMongo…") : t("Pay {0} with PayMongo", { 0: chosen.php })}
            </button>
          </div>
        )}
      </div>
      <p className="pass-fineprint">{t("One-time payment, no auto-renew. Each gift’s link stays open for the days shown, then the gift is deleted. Every pass is a small donation that keeps Aphrodite alive. Thank you ♥")}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
