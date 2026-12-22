"use client";

// One-time update pop-up for existing paid users when they open Aphrodite after the price adjustment.
// Keeps their active pass completely untouched, thanks them warmly for supporting the site, and explains
// that future passes reflect the updated prices due to taxes, payment fees, and server costs.
import { Heart } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { describeTime, planSalePct, planSavingsPct, PLANS, timedPlanIds, type AccountStatus } from "@/lib/plans";
import type { Pricing } from "@/lib/pricing";
import { t, useLanguage } from "@/lib/i18n";

export const PRICE_NOTICE_KEY_PREFIX = "aphrodite.priceNotice.v1.";

export function hasSeenPriceNoticeLocally(uid: string) {
  try { return window.localStorage.getItem(`${PRICE_NOTICE_KEY_PREFIX}${uid}`) === "1"; } catch { return false; }
}

export function markPriceNoticeSeenLocally(uid: string) {
  try { window.localStorage.setItem(`${PRICE_NOTICE_KEY_PREFIX}${uid}`, "1"); } catch { /* optional */ }
}

export function PriceNoticeDialog({ open, onDismiss, account, pricing }: {
  open: boolean;
  onDismiss: () => void;
  account?: AccountStatus | null;
  pricing: Pricing;
}) {
  useLanguage();
  const stillActive = Boolean(account?.active && account.source === "pass" && account.activeUntil > Date.now());
  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onDismiss(); }}>
      <DialogContent className="share-dialog price-notice-dialog">
        <p className="eyebrow price-notice-eyebrow"><Heart size={12} strokeWidth={2} aria-hidden="true" /> {t("THANK YOU FOR SUPPORTING APHRODITE")}</p>
        <DialogTitle>{t("A quick note about our updated pass prices")}</DialogTitle>
        <DialogDescription className="price-notice-lead">
          {t("First, thank you so much for using Aphrodite and sharing flowers with the people you love. Your support genuinely keeps this little studio alive.")}
        </DialogDescription>

        <div className="price-notice-reassure" role="status">
          <strong>{t("Your current pass stays completely unchanged.")}</strong>{" "}
          {stillActive
            ? t("Nothing changes on your active pass ({0}), and nothing renews automatically.", { 0: describeTime(account!.activeUntil) })
            : t("Passes never renew automatically — this only applies the next time you choose a pass.")}
        </div>

        <p className="price-notice-why">
          {t("Because of rising taxes, payment processing fees, and the server costs that keep your 3D scenes and gift links online, our pass prices will be slightly higher on your next purchase:")}
        </p>

        <ul className="price-notice-rates" aria-label={t("Updated pass prices")}>
          {timedPlanIds.map(id => {
            const plan = PLANS[id];
            const savePct = planSavingsPct(id, pricing.usd);
            return (
              <li key={id}>
                <span className="price-notice-plan">
                  <strong>{t(plan.label)}</strong>
                  {savePct > 0 && <em>{t("Save {0}%", { 0: savePct })}</em>}
                </span>
                <span className="price-notice-amount">
                  {pricing.sale.active && planSalePct(id, pricing.usd, pricing.regularUsd) > 0 && <><s className="price-strike">${pricing.regularUsd[id]}</s>{" "}</>}
                  ${pricing.usd[id]}{pricing.local && <small> · {pricing.local.prices[id]}</small>}
                </span>
              </li>
            );
          })}
        </ul>

        <p className="price-notice-thanks">
          {t("Thank you again for being part of Aphrodite and helping keep every bouquet blooming ♥")}
        </p>

        <button type="button" className="primary-button price-notice-btn" onClick={onDismiss}>
          {t("Got it, thank you")}
        </button>
      </DialogContent>
    </Dialog>
  );
}
