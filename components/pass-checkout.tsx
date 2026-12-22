"use client";

// Choosing and buying a pass: the three timed plans and the lifetime one below them, then streamlined local & global
// payment tabs tailored to the visitor's country (Polar for Cards + Alipay/WeChat/UPI/KakaoPay/iDEAL/Apple/Google Pay,
// HitPay Local QR for APAC countries, PayPal globally, and PayMongo GCash/Maya/QR Ph in the Philippines).
import { useEffect, useState } from "react";
import { Check, CreditCard, Globe, Heart, QrCode, Sparkles } from "lucide-react";
import PaypalCheckout from "@/components/paypal-checkout";
import { accountRequest, useAccount } from "@/lib/account-store";
import { describeLimits, planMonthlyUsd, planSalePct, planSaleSavingsUsd, planSavingsPct, PLANS, timedPlanIds, type AccountStatus, type PlanId } from "@/lib/plans";
import { usePricing } from "@/lib/price-store";

import { t, useLanguage } from "@/lib/i18n";
/** Where a PayMongo pass checkout is remembered across the trip to PayMongo and back. */
export const PASS_SESSION_KEY = "aphrodite_pass_session";
/** Where a Polar pass checkout is remembered across the trip to Polar and back. */
export const POLAR_SESSION_KEY = "aphrodite_polar_checkout";
/** Where a HitPay pass checkout is remembered across the trip to HitPay and back. */
export const HITPAY_SESSION_KEY = "aphrodite_hitpay_request";

/** APAC countries where HitPay Cross-Border Local QR & e-wallets apply. */
const APAC_QR_COUNTRIES = new Set(["SG", "MY", "TH", "VN", "ID", "PH", "KR", "IN", "CN", "BN"]);

/** Countries whose local currency Polar presents directly at checkout (matching lib/server/polar.ts). */
const POLAR_LOCAL_COUNTRIES = new Set([
  "PH", "ID", "MY", "TH", "VN", "IN", "CN", "HK", "MO", "TW", "SG", "BN", "JP", "KR",
  "AU", "NZ", "GB", "CA", "CH", "BR", "MX", "PL", "SE", "NO", "DK",
  "AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK",
]);

function polarMeta(country: string | null): { title: string; shortSub: string; summary: string } {
  switch (country) {
    case "CN":
      return { title: "Alipay · WeChat", shortSub: "Card & Wallets", summary: "Alipay, WeChat Pay, Visa, Mastercard" };
    case "HK":
    case "MO":
      return { title: "Alipay · WeChat", shortSub: "Card · Apple Pay", summary: "Alipay, WeChat Pay, Apple Pay, Google Pay, Card" };
    case "IN":
      return { title: "UPI · Card", shortSub: "Google Pay · Card", summary: "UPI, Google Pay, Apple Pay, Visa, Mastercard" };
    case "KR":
      return { title: "KakaoPay · Card", shortSub: "Naver · Samsung Pay", summary: "KakaoPay, Naver Pay, Samsung Pay, Korean & global cards" };
    case "JP":
      return { title: "Card · Apple Pay", shortSub: "JCB · Google Pay", summary: "Visa, Mastercard, JCB, Apple Pay, Google Pay" };
    case "NL":
      return { title: "iDEAL · Card", shortSub: "Apple · Google Pay", summary: "iDEAL, Visa, Mastercard, Apple Pay, Google Pay" };
    case "BE":
      return { title: "Bancontact · Card", shortSub: "Apple · Google Pay", summary: "Bancontact, Visa, Mastercard, Apple Pay, Google Pay" };
    case "AT":
      return { title: "EPS · Card", shortSub: "Apple · Google Pay", summary: "EPS, Visa, Mastercard, Apple Pay, Google Pay" };
    case "PL":
      return { title: "BLIK · Card", shortSub: "Apple · Google Pay", summary: "BLIK, Visa, Mastercard, Apple Pay, Google Pay" };
    default:
      return { title: "Card & Wallets", shortSub: "Apple · Google Pay", summary: "Visa, Mastercard, Apple Pay, Google Pay" };
  }
}

function hitpayMethods(country: string | null): string {
  switch (country) {
    case "SG":
    case "BN": return "PayNow · GrabPay";
    case "MY": return "DuitNow · TNG";
    case "TH": return "PromptPay · LINE";
    case "VN": return "VietQR · ZaloPay";
    case "ID": return "QRIS · GoPay";
    case "KR": return "KakaoPay · Naver";
    case "IN": return "UPI · Local QR";
    case "CN": return "WeChat Pay";
    case "PH": return "QR Ph · GrabPay";
    default: return "PayNow · DuitNow · QR";
  }
}

export function PlanCards({ value, onChange, disabled }: { value: PlanId; onChange: (plan: PlanId) => void; disabled?: boolean }) {
  useLanguage();
  const pricing = usePricing();
  const lifetime = PLANS.lifetime;
  const saleOn = pricing.sale.active;
  const maxSalePct = saleOn ? Math.max(...timedPlanIds.map(id => planSalePct(id, pricing.usd, pricing.regularUsd))) : 0;
  return (
    <div className="plan-cards-wrap">
      {saleOn && maxSalePct > 0 && (
        <div className="christmas-sale-banner" role="status">
          <span className="christmas-sale-tag">
            <Sparkles size={12} strokeWidth={2.2} aria-hidden="true" />
            {pricing.sale.label}
          </span>
          <span className="christmas-sale-copy">
            Holiday discounts live now — from <s className="price-strike">${pricing.regularUsd.month}</s>{" "}
            <strong>${pricing.usd.month}</strong>
            {pricing.local && (
              <> ({<s className="price-strike">{pricing.local.regularPrices.month}</s>}{" "}
              <strong>{pricing.local.prices.month}</strong>)</>
            )}
            {" "}· up to {maxSalePct}% off
          </span>
        </div>
      )}
      <div className="plan-cards" role="radiogroup" aria-label={t("Choose a pass")}>
        {timedPlanIds.map(id => {
          const plan = PLANS[id];
          const savePct = planSavingsPct(id, pricing.usd);
          const salePct = saleOn ? planSalePct(id, pricing.usd, pricing.regularUsd) : 0;
          const saleSaveUsd = saleOn ? planSaleSavingsUsd(id, pricing.usd, pricing.regularUsd) : "0.00";
          const monthly = planMonthlyUsd(id, pricing.usd);
          return (
            <button type="button" key={id} role="radio" aria-checked={value === id} disabled={disabled} className={`plan-card${value === id ? " is-active" : ""}${id === "year" ? " is-best" : ""}${salePct > 0 ? " is-sale" : ""}`} onClick={() => onChange(id)}>
              <span className="plan-card-label">
                {t(plan.label)}
                {salePct > 0
                  ? <strong className="plan-card-sale-badge">-{salePct}%</strong>
                  : savePct > 0 && <strong className="plan-card-save">{t("Save {0}%", { 0: savePct })}</strong>}
                {id === "year" && <em>{t("Best value")}</em>}
              </span>
              {salePct > 0 && (
                <span className="plan-card-was">
                  <s>${pricing.regularUsd[id]}</s>
                  {pricing.local && <small> · <s>{pricing.local.regularPrices[id]}</s></small>}
                </span>
              )}
              <strong className="plan-card-price">${pricing.usd[id]}{pricing.local && <small><span className="plan-card-dot"> · </span>{pricing.local.prices[id]}</small>}</strong>
              <span className="plan-card-compare">
                {savePct > 0
                  ? <><strong>${monthly}{t("/mo")}</strong> <span className="plan-card-vs">{salePct > 0 ? `· Christmas save $${saleSaveUsd}` : `· ${t("Save {0}%", { 0: savePct })}`}</span></>
                  : salePct > 0
                    ? <strong className="plan-card-sale-save">Christmas price · Save ${saleSaveUsd}</strong>
                    : <>{t("Standard monthly rate")}</>}
              </span>
              <span className="plan-card-limits">{describeLimits(plan)}</span>
              <span className="plan-card-note">{t(plan.note)}</span>
              {value === id && <Check className="plan-card-check" size={14} aria-hidden="true" />}
            </button>
          );
        })}
        <button type="button" role="radio" aria-checked={value === "lifetime"} disabled={disabled} className={`plan-card plan-card-lifetime${value === "lifetime" ? " is-active" : ""}`} onClick={() => onChange("lifetime")}>
          <span className="plan-card-label">
            <Heart size={13} strokeWidth={1.8} aria-hidden="true" />
            {t("Lifetime supporter")}
            <em>{t("Donation")}</em>
          </span>
          <span className="plan-card-price-stack">
            <strong className="plan-card-price">${pricing.usd.lifetime}{pricing.local && <small><span className="plan-card-dot"> · </span>{pricing.local.prices.lifetime}</small>}</strong>
          </span>
          <span className="plan-card-limits">{describeLimits(lifetime)} {t("· forever")}</span>
          <span className="plan-card-note">{t(lifetime.note)}</span>
          {value === "lifetime" && <Check className="plan-card-check" size={14} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

export function PassCheckout({ initialPlan = "month", onPurchased, beforeRedirect }: {
  initialPlan?: PlanId;
  onPurchased: (account: AccountStatus) => void;
  /** Called just before leaving for an external checkout, to save anything that must survive the trip. */
  beforeRedirect?: () => void;
}) {
  useLanguage();
  const { user } = useAccount();
  const [plan, setPlan] = useState<PlanId>(initialPlan);
  const [method, setMethod] = useState<"polar" | "hitpay" | "paypal" | "paymongo">("polar");
  const [pickedMethod, setPickedMethod] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [paypalReady, setPaypalReady] = useState<boolean | null>(null);
  const [paymongo, setPaymongo] = useState<{ configured: boolean; mode?: "test" | "live" } | null>(null);
  const [polarReady, setPolarReady] = useState<boolean | null>(null);
  const [hitpay, setHitpay] = useState<{ configured: boolean; mode?: "sandbox" | "live"; devOnly?: boolean } | null>(null);
  const pricing = usePricing();
  // The PayPal price comes from the server in a signed order quote: the page can't change it.
  const [quote, setQuote] = useState<{ plan: PlanId; value: string; customId: string } | null>(null);
  const [quoteFailedFor, setQuoteFailedFor] = useState<PlanId | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/polar", { signal: controller.signal }).then(r => r.json() as Promise<{ configured?: boolean }>)
      .then(c => setPolarReady(Boolean(c.configured)))
      .catch(() => { if (!controller.signal.aborted) setPolarReady(false); });
    fetch("/api/unlock", { signal: controller.signal }).then(r => r.json() as Promise<{ paypal?: boolean }>)
      .then(c => setPaypalReady(Boolean(c.paypal)))
      .catch(() => { if (!controller.signal.aborted) setPaypalReady(false); });
    fetch("/api/paymongo", { signal: controller.signal }).then(r => r.json() as Promise<{ configured: boolean; mode?: "test" | "live" }>)
      .then(setPaymongo).catch(() => { if (!controller.signal.aborted) setPaymongo({ configured: false }); });
    fetch("/api/hitpay", { signal: controller.signal }).then(r => r.json() as Promise<{ configured: boolean; mode?: "sandbox" | "live"; devOnly?: boolean }>)
      .then(setHitpay).catch(() => { if (!controller.signal.aborted) setHitpay({ configured: false }); });
    return () => controller.abort();
  }, []);

  const showHitpay = !pricing.country || APAC_QR_COUNTRIES.has(pricing.country);
  const hitpayQrDefault = Boolean(pricing.country && ["SG", "MY", "TH", "VN", "ID"].includes(pricing.country));

  // Pick the most convenient working default method once provider readiness is known (without overriding a user tap).
  useEffect(() => {
    if (pickedMethod) return;
    if (pricing.peso && paymongo?.configured) { setMethod("paymongo"); return; }
    if (hitpayQrDefault && hitpay?.configured && hitpay.mode === "live" && !hitpay.devOnly) { setMethod("hitpay"); return; }
    if (polarReady) { setMethod("polar"); return; }
    if (showHitpay && hitpay?.configured) { setMethod("hitpay"); return; }
    if (paypalReady) { setMethod("paypal"); return; }
    if (paymongo?.configured) setMethod("paymongo");
  }, [pickedMethod, pricing.peso, hitpayQrDefault, showHitpay, hitpay?.configured, hitpay?.mode, hitpay?.devOnly, polarReady, paypalReady, paymongo?.configured]);

  const chosen = PLANS[plan];
  const quoteFailed = quoteFailedFor === plan;
  const pesos = pricing.peso || (polarReady === false && (paypalReady === false || quoteFailed));
  const showPolar = polarReady !== false;
  const shown = method === "paymongo" && !pesos ? (showPolar ? "polar" : "paypal")
    : method === "hitpay" && !showHitpay ? (showPolar ? "polar" : "paypal")
    : method === "polar" && !showPolar ? "paypal"
    : method;

  const usd = quote?.plan === plan ? quote.value : pricing.usd[plan];
  const localPrice = pricing.local?.prices[plan] ?? null;
  const polarShowsLocal = Boolean(localPrice && (!pricing.country || POLAR_LOCAL_COUNTRIES.has(pricing.country)));
  const polarDisplayPrice = polarShowsLocal && localPrice ? localPrice : `$${usd}`;
  const phpDisplayPrice = pricing.local?.currency === "PHP" ? pricing.local.prices[plan] : chosen.php;
  const polar = polarMeta(pricing.country);
  const qrMethods = hitpayMethods(pricing.country);

  useEffect(() => {
    if (!user) return;
    let current = true;
    setQuoteFailedFor(null);
    accountRequest<{ value: string; customId: string }>({ action: "paypal-quote", plan })
      .then(q => { if (current) { setQuote({ plan, ...q }); setQuoteFailedFor(null); } })
      .catch(() => { if (current) setQuoteFailedFor(plan); });
    return () => { current = false; };
  }, [plan, user]);

  async function payWithPolar() {
    setBusy(true); setError("");
    try {
      const { checkoutUrl, checkoutId } = await accountRequest<{ checkoutUrl: string; checkoutId: string }>({ action: "polar-checkout", plan, origin: window.location.origin });
      try { window.localStorage.setItem(POLAR_SESSION_KEY, checkoutId); } catch { /* optional */ }
      beforeRedirect?.();
      window.location.assign(checkoutUrl);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function payWithHitpay() {
    if (!hitpay?.configured) return;
    setBusy(true); setError("");
    try {
      const { checkoutUrl, requestId } = await accountRequest<{ checkoutUrl: string; requestId: string }>({ action: "hitpay-checkout", plan, origin: window.location.origin });
      try { window.localStorage.setItem(HITPAY_SESSION_KEY, requestId); } catch { /* optional */ }
      beforeRedirect?.();
      window.location.assign(checkoutUrl);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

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
        {showPolar && (
          <button type="button" aria-pressed={shown === "polar"} disabled={busy} className={`payment-tab${shown === "polar" ? " is-active" : ""}`} onClick={() => { setPickedMethod(true); setMethod("polar"); }}>
            <strong>{polar.title}</strong>
            <span>{polarDisplayPrice} · {polar.shortSub}</span>
          </button>
        )}
        {showHitpay && (
          <button type="button" aria-pressed={shown === "hitpay"} disabled={busy} className={`payment-tab${shown === "hitpay" ? " is-active" : ""}`} onClick={() => { setPickedMethod(true); setMethod("hitpay"); }}>
            <strong>Local QR{hitpay?.configured && (hitpay.mode === "sandbox" || hitpay.devOnly) ? " (Dev)" : ""}</strong>
            <span>{localPrice || `$${usd}`} · {qrMethods}</span>
          </button>
        )}
        <button type="button" aria-pressed={shown === "paypal"} disabled={busy} className={`payment-tab${shown === "paypal" ? " is-active" : ""}`} onClick={() => { setPickedMethod(true); setMethod("paypal"); }}>
          <strong>{t("PayPal")}</strong>
          <span>${usd} {t("USD")}</span>
        </button>
        {pesos && (
          <button type="button" aria-pressed={shown === "paymongo"} disabled={busy} className={`payment-tab${shown === "paymongo" ? " is-active" : ""}`} onClick={() => { setPickedMethod(true); setMethod("paymongo"); }}>
            <strong>GCash · Maya</strong>
            <span>{phpDisplayPrice} · QR Ph</span>
          </button>
        )}
      </div>
      <div className="payment-channel-box">
        {shown === "polar" && (
          <div className="polar-checkout">
            <p className="payment-method-summary">
              <Globe size={14} strokeWidth={1.8} aria-hidden="true" />
              <span>{polar.summary}</span>
            </p>
            <button type="button" className="primary-button payment-external-btn" onClick={payWithPolar} disabled={busy || !polarReady}>
              <CreditCard size={15} />
              {busy ? t("Opening checkout…") : polarReady === null ? t("Checking payment…") : `Pay ${polarDisplayPrice}`}
            </button>
          </div>
        )}
        {shown === "hitpay" && (
          <div className="hitpay-checkout">
            {hitpay?.configured && (hitpay.mode === "sandbox" || hitpay.devOnly) && (
              <p className="payment-test-notice" role="status">
                {hitpay.mode === "sandbox"
                  ? "Sandbox mode (dev only) — does not collect live payments."
                  : "Dev preview only — disabled for live users until HitPay verification clears."}
              </p>
            )}
            {hitpay && !hitpay.configured ? (
              <p className="payment-channel-desc" role="status">
                Local QR ({qrMethods}) is coming soon. Please use {polar.title} or PayPal for now.
              </p>
            ) : (
              <p className="payment-method-summary">
                <QrCode size={14} strokeWidth={1.8} aria-hidden="true" />
                <span>{qrMethods} · Powered by HitPay</span>
              </p>
            )}
            <button type="button" className="primary-button payment-external-btn" onClick={payWithHitpay} disabled={busy || !hitpay?.configured}>
              <QrCode size={15} />
              {busy ? "Opening Local QR…" : !hitpay ? "Checking Local QR…" : `Pay ${localPrice || `$${usd}`} with Local QR`}
            </button>
          </div>
        )}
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
          : <p className="payment-channel-desc" role="status">{!user ? t("Please sign in first.") : paypalReady === null || (paypalReady && !quoteFailed) ? t("Checking PayPal…") : `PayPal is temporarily unavailable. Please use ${polar.title}.`}</p>)}
        {shown === "paymongo" && (
          <div className="paymongo-checkout">
            {paymongo?.mode === "test" && <p className="payment-test-notice" role="status">{t("Test mode — this checkout does not collect live payments.")}</p>}
            {paymongo && !paymongo.configured && <p className="payment-channel-desc" role="status">GCash · Maya is temporarily unavailable. Please use {polar.title} or PayPal.</p>}
            <button type="button" className="primary-button payment-external-btn" onClick={payWithPaymongo} disabled={busy || !paymongo?.configured}>
              <CreditCard size={15} />
              {busy ? "Opening GCash · Maya…" : !paymongo ? "Checking GCash · Maya…" : `Pay ${phpDisplayPrice} with GCash · Maya`}
            </button>
          </div>
        )}
      </div>
      <p className="pass-fineprint">{t("One-time payment, no auto-renew. Every pass helps keep Aphrodite alive ♥")}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
