"use client";

// Choosing and buying a pass: the three timed plans and the lifetime one below them, then streamlined local & global
// payment tabs tailored to the visitor's country (Polar for Cards + Alipay/WeChat/UPI/KakaoPay/iDEAL/Apple/Google Pay,
// HitPay Local QR for APAC countries, PayPal globally, and PayMongo GCash/Maya/QR Ph in the Philippines).
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, CheckCircle2, Clock3, Copy, CreditCard, Download, Globe, Heart, QrCode, RefreshCw, ShieldCheck, Sparkles, XCircle } from "lucide-react";
import PaypalCheckout from "@/components/paypal-checkout";
import { accountRequest, refreshAccount, useAccount } from "@/lib/account-store";
import {
  basePhpCentavosFor,
  centavoTagFromSeed,
  formatPhpCentavos,
  formatTransferDateTime,
  nowLocalDateTimeInput,
  QR_CHANNEL_MAP,
  QR_CHANNELS,
  type ManualQrChannel,
  type ManualQrOrder,
} from "@/lib/manual-qr";
import { describeLimits, planMonthlyUsd, planSalePct, planSaleSavingsUsd, planSavingsPct, PLANS, timedPlanIds, type AccountStatus, type PlanId } from "@/lib/plans";
import { APAC_QR_COUNTRIES, recommendPaymentMethod, type CheckoutMethod } from "@/lib/pricing";
import { usePricing } from "@/lib/price-store";

import { t, useLanguage } from "@/lib/i18n";
/** Where a PayMongo pass checkout is remembered across the trip to PayMongo and back. */
export const PASS_SESSION_KEY = "aphrodite_pass_session";
/** Where a Polar pass checkout is remembered across the trip to Polar and back. */
export const POLAR_SESSION_KEY = "aphrodite_polar_checkout";
/** Where a HitPay pass checkout is remembered across the trip to HitPay and back. */
export const HITPAY_SESSION_KEY = "aphrodite_hitpay_request";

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
  const [method, setMethod] = useState<CheckoutMethod>("paypal");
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

  // Direct QR (GCash / GoTyme / MariBank) text-only receipt state — zero image uploads!
  const [qrChannel, setQrChannel] = useState<ManualQrChannel>("gcash");
  const [senderName, setSenderName] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [amountSent, setAmountSent] = useState("");
  const [transferDateTime, setTransferDateTime] = useState(() => nowLocalDateTimeInput());
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [qrOrders, setQrOrders] = useState<ManualQrOrder[]>([]);
  const [qrChecking, setQrChecking] = useState(false);
  const [qrSubmitting, setQrSubmitting] = useState(false);
  const [qrSalt] = useState(() => String(Math.floor(Date.now() / 600_000)));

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
  const chosen = PLANS[plan];
  const quoteFailed = quoteFailedFor === plan;
  const pesos = pricing.peso || (polarReady === false && (paypalReady === false || quoteFailed));
  const showManualQr = pesos;
  const recommendation = recommendPaymentMethod({
    country: pricing.country,
    paypalReady,
    polarReady,
    paymongo,
    hitpay,
    manualQrReady: showManualQr,
  });

  // Always default to the lowest-tax recommended gateway for the visitor's country (without overriding a user tap).
  useEffect(() => {
    if (pickedMethod) return;
    setMethod(recommendation.method);
  }, [pickedMethod, recommendation.method]);

  const showPolar = polarReady !== false;
  const shown = method === "manual_qr" && !showManualQr ? (paypalReady !== false ? "paypal" : "polar")
    : method === "paymongo" && !pesos ? (paypalReady !== false ? "paypal" : "polar")
    : method === "hitpay" && !showHitpay ? (paypalReady !== false ? "paypal" : "polar")
    : method === "polar" && !showPolar ? "paypal"
    : method;

  const usd = quote?.plan === plan ? quote.value : pricing.usd[plan];
  const localPrice = pricing.local?.prices[plan] ?? null;
  const polarShowsLocal = Boolean(localPrice && (!pricing.country || POLAR_LOCAL_COUNTRIES.has(pricing.country)));
  const polarDisplayPrice = polarShowsLocal && localPrice ? localPrice : `$${usd}`;
  const phpDisplayPrice = pricing.local?.currency === "PHP" ? pricing.local.prices[plan] : chosen.php;
  const polar = polarMeta(pricing.country);
  const qrMethods = hitpayMethods(pricing.country);

  // Unique centavo-tagged PHP transfer amount (e.g. ₱192.47) so admin matches incoming transfers in seconds without screenshots!
  const manualQrCentavos = useMemo(() => {
    const base = basePhpCentavosFor(plan, phpDisplayPrice);
    const tag = centavoTagFromSeed(`${user?.uid || "guest"}:${plan}:${qrSalt}`);
    return base + tag;
  }, [plan, phpDisplayPrice, user?.uid, qrSalt]);
  const manualQrAmountDisplay = formatPhpCentavos(manualQrCentavos);
  const manualQrPlainAmount = (manualQrCentavos / 100).toFixed(2);
  const activeQr = QR_CHANNEL_MAP[qrChannel];

  // Keep the Amount Sent input cleanly synced whenever the selected plan changes.
  useEffect(() => {
    setAmountSent(manualQrPlainAmount);
  }, [manualQrPlainAmount]);

  const loadMyQrOrders = useCallback(async (checkUnlock = false) => {
    if (!user) return;
    setQrChecking(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/manual-qr", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { orders?: ManualQrOrder[] };
      const list = data.orders || [];
      setQrOrders(list);
      // Check the newest receipt (not an older already-used receipt from a previous pass!) and confirm sends are unlocked.
      const newest = list[0];
      if (checkUnlock && newest?.status === "approved") {
        const refreshed = await refreshAccount();
        if (refreshed?.canSend) onPurchased(refreshed);
      }
    } catch {
      // Ignore transient poll errors
    } finally {
      setQrChecking(false);
    }
  }, [user, onPurchased]);

  useEffect(() => {
    if (user && showManualQr) loadMyQrOrders(false);
  }, [user, showManualQr, loadMyQrOrders]);

  const latestPendingQr = qrOrders.find(o => o.status === "pending_verification");
  const latestRejectedQr = !latestPendingQr ? qrOrders.find(o => o.status === "rejected" && Date.now() - o.createdAt < 48 * 3600_000) : undefined;

  useEffect(() => {
    if (!latestPendingQr || !user) return;
    // Poll every 4 seconds + immediately when returning to the tab so admin approvals unlock the gift in real time!
    const id = window.setInterval(() => { loadMyQrOrders(true); }, 4_000);
    const onWake = () => { if (document.visibilityState !== "hidden") loadMyQrOrders(true); };
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [latestPendingQr, user, loadMyQrOrders]);

  async function submitManualQrReceipt(e: React.FormEvent) {
    e.preventDefault();
    if (!user) { setError(t("Please sign in first.")); return; }
    setQrSubmitting(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/manual-qr", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: "submit",
          plan,
          channel: qrChannel,
          senderName: senderName.trim(),
          referenceNumber: referenceNumber.trim(),
          amountSent: amountSent.trim(),
          transferDateTime: transferDateTime.trim(),
          expectedCentavos: manualQrCentavos,
        }),
      });
      const data = (await res.json()) as { order?: ManualQrOrder; error?: string };
      if (!res.ok || !data.order) throw new Error(data.error || "Could not submit your receipt.");
      setQrOrders(prev => [data.order!, ...prev.filter(o => o.orderId !== data.order!.orderId)]);
      setReferenceNumber("");
      setTransferDateTime(nowLocalDateTimeInput());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit receipt.");
    } finally {
      setQrSubmitting(false);
    }
  }

  function copyManualAmount() {
    const plain = (manualQrCentavos / 100).toFixed(2);
    navigator.clipboard?.writeText(plain).then(() => {
      setCopiedAmount(true);
      window.setTimeout(() => setCopiedAmount(false), 1800);
    }).catch(() => {});
  }

  const recommendedLabel =
    recommendation.method === "paymongo" ? "PayMongo · PH Local"
    : recommendation.method === "manual_qr" ? "Direct QR (GCash · GoTyme · MariBank)"
    : recommendation.method === "hitpay" ? `HitPay · Local QR (${qrMethods})`
    : recommendation.method === "paypal" ? "PayPal"
    : polar.title;

  const taxTip =
    recommendation.reason === "ph-paymongo"
      ? {
          title: "Recommended for the Philippines · Avoid extra tax",
          copy: "Use PayMongo (GCash · Maya · QR Ph) to pay the exact local price without extra international checkout taxes.",
        }
      : recommendation.reason === "ph-manual-qr"
        ? {
            title: "Recommended for the Philippines · Zero extra tax",
            copy: "Scan our Direct QR (GCash, GoTyme Bank, or MariBank) and submit your receipt reference number — no screenshot needed, verified in ~5–30 mins. Need instant unlock? PayPal is ready too.",
          }
        : recommendation.reason === "asia-hitpay"
          ? {
              title: "Recommended for Asia · Avoid extra tax",
              copy: `Use HitPay Local QR (${qrMethods}) to pay in your local currency and avoid high international checkout taxes.`,
            }
          : recommendation.reason === "asia-paypal"
            ? {
                title: "Recommended for Asia · Avoid high taxes",
                copy: "Use PayPal to pay the exact USD price and avoid extra checkout VAT/sales taxes. Local Asia gateways (HitPay / PayMongo) activate automatically once approved.",
              }
            : recommendation.reason === "intl-paypal"
              ? {
                  title: "Recommended internationally · Avoid extra tax",
                  copy: "Use PayPal to avoid extra checkout VAT & sales taxes. Card & Wallets (Polar.sh) is also available if you prefer card checkout.",
                }
              : null;

  const availableTabs: Array<{ id: CheckoutMethod; title: string; subtitle: string }> = [
    ...(showManualQr ? [{ id: "manual_qr" as const, title: "Direct QR (PH)", subtitle: `${phpDisplayPrice} · GCash · GoTyme · MariBank` }] : []),
    ...(pesos ? [{ id: "paymongo" as const, title: "GCash · Maya", subtitle: `${phpDisplayPrice} · PayMongo QR Ph` }] : []),
    ...(showHitpay ? [{ id: "hitpay" as const, title: `Local QR${hitpay?.configured && (hitpay.mode === "sandbox" || hitpay.devOnly) ? " (Dev)" : ""}`, subtitle: `${localPrice || `$${usd}`} · ${qrMethods}` }] : []),
    { id: "paypal" as const, title: t("PayPal"), subtitle: `$${usd} ${t("USD")}` },
    ...(showPolar ? [{ id: "polar" as const, title: polar.title, subtitle: `${polarDisplayPrice} · ${polar.shortSub}` }] : []),
  ];
  // Always surface the recommended lowest-tax gateway first so visitors spot it immediately.
  const orderedTabs = [
    ...availableTabs.filter(tab => tab.id === recommendation.method),
    ...availableTabs.filter(tab => tab.id !== recommendation.method),
  ];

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
      {taxTip && (
        <div className="payment-tax-tip" role="note">
          <ShieldCheck size={15} strokeWidth={2} aria-hidden="true" />
          <p>
            <strong>{taxTip.title}</strong>
            <span>{taxTip.copy}</span>
          </p>
        </div>
      )}
      <div className="payment-tabs" role="group" aria-label={t("Choose payment method")}>
        {orderedTabs.map(tab => {
          const isRec = tab.id === recommendation.method;
          return (
            <button
              type="button"
              key={tab.id}
              aria-pressed={shown === tab.id}
              disabled={busy}
              className={`payment-tab${shown === tab.id ? " is-active" : ""}${isRec ? " is-recommended" : ""}`}
              onClick={() => { setPickedMethod(true); setMethod(tab.id); }}
            >
              {isRec && <em className="payment-tab-badge">Recommended</em>}
              <strong>{tab.title}</strong>
              <span>{tab.subtitle}</span>
            </button>
          );
        })}
      </div>
      <div className="payment-channel-box">
        {shown === "manual_qr" && (
          <div className="manual-qr-checkout">
            <div className="manual-qr-eta">
              <Clock3 size={13} aria-hidden="true" />
              <span>Manual approval within ~5–30 mins · No receipt image upload needed</span>
            </div>

            {latestPendingQr ? (
              <div className="manual-qr-pending" role="status">
                <div className="manual-qr-pending-head">
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <div>
                    <strong>Receipt submitted · Pending verification</strong>
                    <span>Order <code>{latestPendingQr.orderId}</code> · {QR_CHANNEL_MAP[latestPendingQr.channel]?.label}</span>
                  </div>
                </div>
                <div className="manual-qr-pending-meta">
                  <span>Amount sent: <strong>{latestPendingQr.amountSentDisplay || latestPendingQr.amountDisplay}</strong></span>
                  {latestPendingQr.transferDateTime && (
                    <span>Date &amp; time: <strong>{formatTransferDateTime(latestPendingQr.transferDateTime)}</strong></span>
                  )}
                  <span>Ref: <code>{latestPendingQr.referenceNumber}</code></span>
                  <span>Pass: <strong>{PLANS[latestPendingQr.plan].label}</strong></span>
                </div>
                <p className="payment-channel-desc">
                  We’re matching your transfer in our bank app now. You’ll also get an email the moment your pass activates — or tap below to check.
                </p>
                <button
                  type="button"
                  className="secondary-button payment-external-btn"
                  disabled={qrChecking}
                  onClick={() => loadMyQrOrders(true)}
                >
                  <RefreshCw size={14} className={qrChecking ? "is-spinning" : ""} />
                  {qrChecking ? "Checking approval…" : "Check approval status"}
                </button>
              </div>
            ) : (
              <>
                {latestRejectedQr && (
                  <p className="manual-qr-rejected" role="alert">
                    <XCircle size={14} aria-hidden="true" />
                    <span>
                      Previous receipt <code>{latestRejectedQr.orderId}</code> was not matched: {latestRejectedQr.reviewNote || "Please double-check your amount and reference number."} You can submit a corrected receipt below.
                    </span>
                  </p>
                )}

                <div className="manual-qr-channels" role="radiogroup" aria-label="Choose QR bank or e-wallet">
                  {QR_CHANNELS.map(ch => (
                    <button
                      type="button"
                      key={ch.id}
                      role="radio"
                      aria-checked={qrChannel === ch.id}
                      className={`manual-qr-pill${qrChannel === ch.id ? " is-active" : ""}`}
                      onClick={() => setQrChannel(ch.id)}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>

                <div className="manual-qr-card">
                  <div className="manual-qr-amount-row">
                    <div>
                      <small>Send exact amount (unique centavo tag)</small>
                      <strong>{manualQrAmountDisplay}</strong>
                    </div>
                    <button type="button" className="copy-acct-btn" onClick={copyManualAmount}>
                      {copiedAmount ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy amount</>}
                    </button>
                  </div>

                  <div className="manual-qr-img-wrap">
                    {/* eslint-disable-next-line @next/next/no-img-element -- static local QR card */}
                    <img src={activeQr.qrPath} alt={`${activeQr.label} QR Ph code for ${activeQr.accountName}`} className="manual-qr-img" />
                  </div>

                  <div className="manual-qr-meta-row">
                    <div>
                      <strong>{activeQr.accountName}</strong>
                      <span>{activeQr.accountHint} · {activeQr.network}</span>
                    </div>
                    <a
                      href={activeQr.qrPath}
                      download={`aphrodite-${activeQr.id}-qr.png`}
                      className="copy-acct-btn"
                    >
                      <Download size={12} /> Download QR
                    </a>
                  </div>
                </div>

                <form className="manual-qr-form" onSubmit={submitManualQrReceipt}>
                  <p className="manual-qr-form-title">After paying, enter your receipt details (no screenshot needed):</p>
                  <label className="manual-qr-field">
                    <span>Sender name (shown on your GCash / GoTyme / MariBank app) *</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={senderName}
                      onChange={e => setSenderName(e.target.value)}
                      placeholder="e.g. Juan Dela Cruz"
                      disabled={qrSubmitting}
                    />
                  </label>
                  <div className="manual-qr-row-2">
                    <label className="manual-qr-field">
                      <span>Amount sent (₱) *</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        required
                        value={amountSent}
                        onChange={e => setAmountSent(e.target.value.replace(/[^0-9.]/g, ""))}
                        placeholder={manualQrPlainAmount}
                        disabled={qrSubmitting}
                      />
                    </label>
                    <label className="manual-qr-field">
                      <span>Date &amp; time on receipt *</span>
                      <input
                        type="datetime-local"
                        required
                        value={transferDateTime}
                        onChange={e => setTransferDateTime(e.target.value)}
                        disabled={qrSubmitting}
                      />
                    </label>
                  </div>
                  <label className="manual-qr-field">
                    <span>Receipt Reference No. *</span>
                    <input
                      type="text"
                      required
                      minLength={6}
                      maxLength={40}
                      value={referenceNumber}
                      onChange={e => setReferenceNumber(e.target.value)}
                      placeholder="e.g. 9018472615293"
                      disabled={qrSubmitting}
                    />
                  </label>
                  <button
                    type="submit"
                    className="primary-button payment-external-btn"
                    disabled={qrSubmitting || !user}
                  >
                    <QrCode size={15} />
                    {!user
                      ? t("Please sign in first.")
                      : qrSubmitting
                        ? "Submitting receipt…"
                        : `Submit ${manualQrAmountDisplay} Receipt for Verification`}
                  </button>
                </form>
              </>
            )}
          </div>
        )}
        {shown === "polar" && (
          <div className="polar-checkout">
            {recommendation.method !== "polar" && (
              <p className="payment-polar-tax-note" role="note">
                <span>Polar.sh may add local VAT or sales tax at checkout.</span>{" "}
                <button
                  type="button"
                  className="payment-tax-switch"
                  onClick={() => { setPickedMethod(true); setMethod(recommendation.method); }}
                >
                  Use {recommendedLabel} instead
                </button>
              </p>
            )}
            <p className="payment-method-summary">
              <Globe size={14} strokeWidth={1.8} aria-hidden="true" />
              <span>{polar.summary} · Powered by Polar.sh</span>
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
