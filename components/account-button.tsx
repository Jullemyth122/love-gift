"use client";

// Sign in with Google or Facebook, in the header: a "Sign in" button, or, once signed in, the person's picture with a
// menu showing how long they can send and a way to get more time. Also hosts the sign-in and plans dialogs for the
// whole page, and finishes a PayMongo pass purchase on the way back from checkout.
import Link from "next/link";
import { CreatorCode } from "@/components/creator-code";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Clock3, ExternalLink, Flower2, LogOut, Pencil, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { ADMIN_EMAIL } from "@/lib/manual-qr";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { HITPAY_SESSION_KEY, PASS_SESSION_KEY, PassCheckout, POLAR_SESSION_KEY } from "@/components/pass-checkout";
import { hasSeenPriceNoticeLocally, markPriceNoticeSeenLocally, PriceNoticeDialog } from "@/components/price-notice-dialog";
import {
  accountRequest, closePlans, closeSignIn, inAppBrowser, isGiftWaiting, openPlans, openSignIn, refreshAccount, remindersChoice, setRemindersChoice,
  signIn, signInMessage, signOut, startAccount, useAccount,
} from "@/lib/account-store";
import { describeGiftExpiry, describeLimits, describeSends, describeTime, limitsOf, sendCostLine, type AccountStatus, type SentGiftSummary } from "@/lib/plans";
import { usePricing } from "@/lib/price-store";
import type { Provider } from "@/lib/firebase-client";

import { t, useLanguage } from "@/lib/i18n";
function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.2-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function FacebookMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#1877F2" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z" />
      <path fill="#fff" d="m16.7 15.5.5-3.5h-3.4V9.8c0-1 .5-1.9 2-1.9h1.5v-3s-1.4-.2-2.7-.2c-2.7 0-4.5 1.6-4.5 4.7V12h-3v3.5h3v8.4a12 12 0 0 0 3.7 0v-8.4h2.9z" />
    </svg>
  );
}

/** "Pass · until Dec 26, 2026", "Lifetime supporter ♥", "No pass yet", "Free gift ready". */
export function accessLabel(account: AccountStatus | null) {
  if (!account) return "";
  if (!account.active) return account.passUntil ? "Pass ended" : "No pass yet";
  if (account.tier === "lifetime") return "Lifetime supporter ♥";
  if (account.source === "trial") return account.sendsLeft ? "Free gift ready · link open 3 days" : "Free gift used";
  return `Pass · ${describeTime(account.activeUntil)}`;
}

/** The Google and Facebook buttons, with a note for in-app browsers where Google sign-in can't work. */
export function SignInButtons() {
  useLanguage();
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState("");
  const [inApp] = useState(inAppBrowser);
  const [remind, setRemind] = useState(remindersChoice);
  const go = async (which: Provider) => {
    setBusy(which); setError("");
    try { await signIn(which); } catch (e) { setError(signInMessage(e)); } finally { setBusy(null); }
  };
  return (
    <>
      {inApp && (
        <p className="auth-inapp" role="note">
          {t("You’re in")}{" "}{inApp}{t("’s browser, where Google sign-in doesn’t work. Use Facebook below, or tap")}{" "}<strong>⋯</strong> {t("and choose")}{" "}<strong>{t("Open in browser")}</strong>.
        </p>
      )}
      <label className="auth-remind">
        <input
          type="checkbox"
          checked={remind}
          onChange={e => { setRemind(e.target.checked); setRemindersChoice(e.target.checked); }}
        />
        <span>
          <strong>{t("YES, REMIND ME BEFORE SPECIAL DAYS")}</strong> {t("like Valentine’s, Christmas and New Year.")}
          <span className="auth-remind-note">
            {t("Our reminder emails may land in your")}{" "}<strong>{t("SPAM FOLDER")}</strong>{t(", so please")}{" "}<strong>{t("CHECK YOUR SPAM EVERY 2 WEEKS TO 1 MONTH")}</strong>.
          </span>
        </span>
      </label>
      <div className="auth-buttons">
        <button type="button" className="auth-provider" onClick={() => go("google")} disabled={busy !== null}>
          <GoogleMark /> {busy === "google" ? t("Opening Google…") : t("Continue with Google")}
        </button>
        <button type="button" className="auth-provider" onClick={() => go("facebook")} disabled={busy !== null}>
          <FacebookMark /> {busy === "facebook" ? t("Opening Facebook…") : t("Continue with Facebook")}
        </button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <p className="auth-fineprint">
        {t("By continuing you agree to our")}{" "}<Link href="/terms">{t("Terms")}</Link> {t("and")}{" "}<Link href="/privacy">{t("Privacy Policy")}</Link>.
      </p>
    </>
  );
}

export function AccountButton() {
  useLanguage();
  const { user, account, signIn: signInDialog, plans } = useAccount();
  const pricing = usePricing();
  const [menu, setMenu] = useState(false);
  const [sentOpen, setSentOpen] = useState(false);
  const [sentGifts, setSentGifts] = useState<SentGiftSummary[] | null>(null);
  const [sentLoading, setSentLoading] = useState(false);
  const [bought, setBought] = useState<AccountStatus | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [returnError, setReturnError] = useState("");
  const [priceNoticeDismissed, setPriceNoticeDismissed] = useState(false);
  const [devPreviewNotice, setDevPreviewNotice] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Development-only preview trigger (?preview_price_notice=1) stripped in production builds.
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("preview_price_notice") === "1") setDevPreviewNotice(true);
  }, []);

  // Firebase loads after the page is up, so it never slows the first paint.
  useEffect(() => {
    const t = window.setTimeout(startAccount, 600);
    return () => window.clearTimeout(t);
  }, []);

  // Back from a PayMongo or Polar pass checkout: poll smoothly while payment settles so users never hit false errors.
  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(window.location.search);
    const paymongoReturn = params.has("paymongo_pass") || params.has("paymongo_pass_cancel");
    const polarReturn = params.has("polar_pass") || params.has("polar_pass_cancel");
    const hitpayReturn = params.has("hitpay_pass");
    if (!paymongoReturn && !polarReturn && !hitpayReturn) return;

    let alive = true;
    const wait = (ms: number) => new Promise(resolve => window.setTimeout(resolve, ms));

    const verifyWithRetry = async (
      provider: "paymongo" | "polar" | "hitpay",
      payload: Record<string, string>,
      storageKey: string,
      pendingMsg: string,
    ) => {
      setConfirming(true);
      setReturnError("");
      try {
        const beforePassUntil = account?.passUntil || 0;
        for (let attempt = 0; attempt < 6; attempt++) {
          if (!alive) return;
          const result = await accountRequest<{ status: string; account?: AccountStatus }>(payload);
          if (!alive) return;
          if (result.status === "paid" && result.account) {
            try { window.localStorage.removeItem(storageKey); } catch { /* optional */ }
            setConfirming(false);
            if (!isGiftWaiting()) setBought(result.account);
            return;
          }
          // Check if the webhook already credited Firebase while we waited.
          if (attempt >= 2) {
            const fresh = await refreshAccount().catch(() => null);
            if (!alive) return;
            if (fresh && fresh.active && fresh.passUntil > beforePassUntil) {
              try { window.localStorage.removeItem(storageKey); } catch { /* optional */ }
              setConfirming(false);
              if (!isGiftWaiting()) setBought(fresh);
              return;
            }
          }
          if (attempt < 5) await wait(1800);
        }
        if (!alive) return;
        setConfirming(false);
        setReturnError(pendingMsg);
      } catch (err) {
        if (!alive) return;
        setConfirming(false);
        setReturnError((err as Error).message);
      }
      void provider;
    };

    if (paymongoReturn) {
      const cancelled = params.has("paymongo_pass_cancel");
      let sessionId = "";
      try { sessionId = window.localStorage.getItem(PASS_SESSION_KEY) || ""; if (cancelled) window.localStorage.removeItem(PASS_SESSION_KEY); } catch { /* optional */ }
      params.delete("paymongo_pass"); params.delete("paymongo_pass_cancel");
      window.history.replaceState(null, "", `${window.location.pathname}${params.size ? `?${params}` : ""}${window.location.hash}`);
      if (cancelled || !sessionId) return;
      void verifyWithRetry(
        "paymongo",
        { action: "paymongo-verify", sessionId },
        PASS_SESSION_KEY,
        t("PayMongo hasn’t confirmed your payment yet. If you paid, it will be added in a minute; refresh to check."),
      );
      return () => { alive = false; };
    }

    if (hitpayReturn) {
      const statusParam = (params.get("status") || "").toLowerCase();
      const cancelled = statusParam === "canceled" || statusParam === "cancelled" || statusParam === "failed";
      let requestId = params.get("reference") || "";
      try {
        if (!requestId) requestId = window.localStorage.getItem(HITPAY_SESSION_KEY) || "";
        if (cancelled) window.localStorage.removeItem(HITPAY_SESSION_KEY);
      } catch { /* optional */ }
      params.delete("hitpay_pass"); params.delete("reference"); params.delete("status");
      window.history.replaceState(null, "", `${window.location.pathname}${params.size ? `?${params}` : ""}${window.location.hash}`);
      if (cancelled || !requestId) return;
      void verifyWithRetry(
        "hitpay",
        { action: "hitpay-verify", requestId },
        HITPAY_SESSION_KEY,
        "HitPay hasn’t confirmed your payment yet. If you paid, it will be added in a minute; refresh to check.",
      );
      return () => { alive = false; };
    }

    const cancelled = params.has("polar_pass_cancel");
    let checkoutId = params.get("checkout_id") || "";
    try {
      if (!checkoutId) checkoutId = window.localStorage.getItem(POLAR_SESSION_KEY) || "";
      if (cancelled) window.localStorage.removeItem(POLAR_SESSION_KEY);
    } catch { /* optional */ }
    params.delete("polar_pass"); params.delete("polar_pass_cancel"); params.delete("checkout_id");
    window.history.replaceState(null, "", `${window.location.pathname}${params.size ? `?${params}` : ""}${window.location.hash}`);
    if (cancelled || !checkoutId) return;
    void verifyWithRetry(
      "polar",
      { action: "polar-verify", checkoutId },
      POLAR_SESSION_KEY,
      t("Polar hasn’t confirmed your payment yet. If you paid, it will be added in a minute; refresh to check."),
    );
    return () => { alive = false; };
  }, [user]);

  // The menu closes on a click outside it or on Escape.
  useEffect(() => {
    if (!menu) { setSentOpen(false); return; }
    const away = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [menu]);

  // Lazily fetch the user's sent & pending gifts only when they slide open "Sent flowers".
  useEffect(() => {
    if (!menu || !sentOpen || !user) return;
    let alive = true;
    setSentLoading(true);
    accountRequest<{ gifts?: SentGiftSummary[] }>({ action: "list-gifts" })
      .then(res => { if (alive) setSentGifts(Array.isArray(res.gifts) ? res.gifts : []); })
      .catch(() => { if (alive) setSentGifts([]); })
      .finally(() => { if (alive) setSentLoading(false); });
    return () => { alive = false; };
  }, [menu, sentOpen, user]);

  function openGiftToEdit(txId: string) {
    setMenu(false);
    setSentOpen(false);
    if (typeof window !== "undefined" && window.location.pathname === "/") {
      window.dispatchEvent(new CustomEvent("aphrodite:edit-gift", { detail: { txId } }));
      return;
    }
    window.location.href = `/?edit=${encodeURIComponent(txId)}#create`;
  }

  const name = user?.displayName || user?.email || "You";
  const isGiftView = typeof window !== "undefined" && (new URLSearchParams(window.location.search).has("tx") || window.location.hash.startsWith("#gift="));
  const showPriceNotice = devPreviewNotice || (
    Boolean(user && account?.priceNotice)
    && !priceNoticeDismissed
    && !isGiftView
    && !plans.open
    && !signInDialog.open
    && !bought
    && !returnError
    && Boolean(user && !hasSeenPriceNoticeLocally(user.uid))
  );

  function dismissNotice() {
    setDevPreviewNotice(false);
    setPriceNoticeDismissed(true);
    if (user) {
      markPriceNoticeSeenLocally(user.uid);
      accountRequest({ action: "dismiss-price-notice" }).catch(() => {});
    }
  }

  return (
    <>
      {user ? (
        <div className="account" ref={menuRef}>
          <button type="button" className="account-avatar" onClick={() => setMenu(m => !m)} aria-label={t("Account: {0}", { 0: name })} aria-expanded={menu} aria-haspopup="menu">
            {user.photoURL
              // eslint-disable-next-line @next/next/no-img-element -- a provider's profile picture, any host
              ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" />
              : <span>{name.charAt(0).toUpperCase()}</span>}
          </button>
          {menu && (
            <div className="account-menu" role="menu">
              <p className="account-name">{user.displayName || t("Signed in")}</p>
              {user.email && <p className="account-email">{user.email}</p>}
              {account && <p className={`account-access${account.active ? "" : " is-ended"}`}><Clock3 size={13} /> {accessLabel(account)}</p>}
              {account?.active && <p className="account-sends">{describeSends(account)}</p>}
              <div className="account-sent-wrap">
                <button
                  type="button"
                  className="account-sent-toggle"
                  aria-expanded={sentOpen}
                  onClick={() => setSentOpen(o => !o)}
                >
                  <Flower2 size={14} />
                  <span>{t("Sent flowers")}{sentGifts ? ` (${sentGifts.length})` : ""}</span>
                  <ChevronDown size={14} className={`account-sent-chevron${sentOpen ? " is-open" : ""}`} />
                </button>
                <div className={`account-sent-slide${sentOpen ? " is-open" : ""}`}>
                  <div className="account-sent-inner">
                    {sentLoading ? (
                      <p className="account-sent-empty">{t("Loading…")}</p>
                    ) : !sentGifts?.length ? (
                      <p className="account-sent-empty">{t("No active flowers yet.")}</p>
                    ) : (
                      <ul className="account-sent-list">
                        {sentGifts.map(item => (
                          <li key={item.txId} className="account-sent-item">
                            <div className="account-sent-meta">
                              <span className="account-sent-name" title={item.name}>{item.name}</span>
                              <span className={`account-sent-expiry${item.status === "pending" ? " is-pending" : ""}`}>
                                {describeGiftExpiry(item)}
                              </span>
                            </div>
                            <div className="account-sent-actions">
                              <button
                                type="button"
                                className="account-sent-action"
                                title={item.status === "pending" ? t("Edit or finish paying") : t("Edit gift")}
                                onClick={() => openGiftToEdit(item.txId)}
                              >
                                <Pencil size={12} /> {t("Edit")}
                              </button>
                              {item.status === "unlocked" && (
                                <a
                                  href={`/?tx=${encodeURIComponent(item.txId)}`}
                                  className="account-sent-open"
                                  title={t("Open gift link")}
                                  onClick={() => setMenu(false)}
                                >
                                  <ExternalLink size={12} />
                                </a>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
              {account?.tier !== "lifetime" && <button type="button" role="menuitem" onClick={() => { setMenu(false); openPlans(); }}><Sparkles size={14} /> {account?.source === "pass" ? t("Add more time") : t("Get a pass")}</button>}
              {user.email?.toLowerCase() === ADMIN_EMAIL && (
                <a href="/admin" role="menuitem" className="account-menu-link" onClick={() => setMenu(false)}>
                  <ShieldCheck size={14} /> Admin · QR Receipts
                </a>
              )}
              <button type="button" role="menuitem" onClick={() => { setMenu(false); signOut(); }}><LogOut size={14} /> {t("Sign out")}</button>
            </div>
          )}
        </div>
      ) : (
        <button type="button" className="nav-signin" onClick={() => openSignIn()}>
          <UserRound size={15} aria-hidden="true" /><span>{t("Sign in")}</span>
        </button>
      )}

      <Dialog open={signInDialog.open} onOpenChange={open => { if (!open) closeSignIn(); }}>
        <DialogContent className="share-dialog auth-dialog">
          <p className="eyebrow">{t("WELCOME TO APHRODITE")}</p>
          <DialogTitle>{t("Sign in")}</DialogTitle>
          <DialogDescription>{signInDialog.reason || t("Sign in to send your gifts. {0}", { 0: sendCostLine(t, pricing) })}</DialogDescription>
          <SignInButtons />
        </DialogContent>
      </Dialog>

      <Dialog open={plans.open || Boolean(bought) || confirming || Boolean(returnError)} onOpenChange={open => { if (!open && !confirming) { closePlans(); setBought(null); setReturnError(""); } }}>
        <DialogContent className="share-dialog plans-dialog">
          {bought ? (
            <>
              <p className="eyebrow">{t("THANK YOU")}</p>
              <DialogTitle>{t("Your pass is ready.")}</DialogTitle>
              <DialogDescription>{bought.tier && bought.tier !== "trial" ? `${describeLimits(limitsOf(bought.tier))}, ` : ""}{describeTime(bought.activeUntil)}{t(". Gifts you’ve already sent now stay open")}{" "}{bought.giftDays === 1 ? t("1 day") : t("{0} days", { 0: bought.giftDays })} {t("from when you sent them, too. Thank you for helping keep Aphrodite alive ♥")}</DialogDescription>
              <button type="button" className="primary-button" onClick={() => { setBought(null); closePlans(); document.getElementById("create")?.scrollIntoView({ behavior: "smooth" }); }}>{t("Send a gift")}</button>
            </>
          ) : confirming ? (
            <>
              <p className="eyebrow">{t("ALMOST THERE")}</p>
              <DialogTitle>{t("Checking your payment")}</DialogTitle>
              <DialogDescription>{t("Confirming your payment and activating your pass…")}</DialogDescription>
            </>
          ) : returnError ? (
            <>
              <p className="eyebrow">{t("ALMOST THERE")}</p>
              <DialogTitle>{t("Checking your payment")}</DialogTitle>
              <DialogDescription>{returnError}</DialogDescription>
              <button type="button" className="secondary-button" onClick={() => { setReturnError(""); refreshAccount().catch(() => {}); }}>{t("Close")}</button>
            </>
          ) : (
            <>
              <p className="eyebrow">{account?.active ? accessLabel(account).toUpperCase() : t("SEND YOUR GIFTS")}</p>
              <DialogTitle>{t("Choose your pass")}</DialogTitle>
              <DialogDescription>{t("Send gifts with links that stay open longer. Your best pass sets your limits; time you buy starts after the time you have.")}</DialogDescription>
              <PassCheckout initialPlan={plans.plan} onPurchased={account => { closePlans(); setBought(account); }} />
              {/* The site owner's own way past the paywall, here where sending asks for a pass. */}
              <CreatorCode onAccepted={() => window.setTimeout(closePlans, 900)} />
            </>
          )}
        </DialogContent>
      </Dialog>

      <PriceNoticeDialog
        open={showPriceNotice}
        onDismiss={dismissNotice}
        account={devPreviewNotice ? { email: "member@example.com", trialEndsAt: 0, passUntil: Date.now() + 21 * 86400000, activeUntil: Date.now() + 21 * 86400000, active: true, source: "pass", tier: "month", sendLimit: 3, perDays: 14, giftDays: 14, wordLimit: 2000, photoLimit: 12, sendsLeft: 2, sendsResetAt: 0, canSend: true, priceNotice: true } : account}
        pricing={pricing}
      />
    </>
  );
}
