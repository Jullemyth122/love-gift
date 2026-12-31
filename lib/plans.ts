// What sending costs: a pass for a month, three months, a year, or for good (the lifetime pass, really a donation). A
// pass is bought once (it never renews by itself). Every way of sending has limits: how many gifts you can send in a stretch
// of days, how long each gift's link stays open before the gift is deleted, and how many words each note can hold. Better
// passes raise all three.

/**
 * The one free gift per account, turned off: signing in alone sends nothing. The server's statusOf() decides from this
 * constant, so no browser, request, or environment variable can turn it back on; only a code change can. To bring it
 * back, set this to true and put the free gift back in the Terms and Privacy pages and the FAQ in site.ts.
 */
export const FREE_GIFT_ENABLED: boolean = false;

// Preserve the existing pass carry-over calculation; free sends no longer have a claim deadline.
export const TRIAL_DAYS = 14;
const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;
export const TRIAL_MS = TRIAL_DAYS * DAY;

export type Limits = {
  /** How many gifts can be sent… */
  sends: number;
  /** …in this many days, counted from the first gift; 0 means once per account, without refills. */
  perDays: number;
  /** How long each gift's link stays open, in days. */
  giftDays: number;
  /** How many words each gift's note can hold. */
  words: number;
  /** How many photos a gift's collage can hold (kept in the sender's own Google Drive); 0 means no collage. */
  photos: number;
  /** The most words all of one sender's open gifts may hold together; none means only `sends` and `words` bound it. */
  liveWords?: number;
};

export const planIds = ["month", "quarter", "year", "lifetime"] as const;
export type PlanId = typeof planIds[number];
export type TierId = "trial" | PlanId;

/**
 * Christmas Sale stays active through the final second of 2026 (Dec 31, 2026 23:59:59 UTC+8 / PHT)
 * and automatically turns off on January 1, 2027 at 00:00:00 UTC+8.
 */
export const CHRISTMAS_SALE_ENDS_AT = Date.parse("2027-01-01T00:00:00+08:00");

export function isChristmasSaleActive(now = Date.now()): boolean {
  return now < CHRISTMAS_SALE_ENDS_AT;
}

export const CHRISTMAS_SALE = {
  get active(): boolean {
    return isChristmasSaleActive();
  },
  label: "Christmas Sale",
  endsAt: CHRISTMAS_SALE_ENDS_AT,
} as const;

export type Plan = Limits & {
  id: PlanId;
  label: string;
  /** How long it lasts. */
  days: number;
  usd: string;
  /** Regular (pre-discount) dollar price, shown crossed out during the Christmas Sale and restored once the sale ends. */
  regularUsd: string;
  php: string;
  /** Regular (pre-discount) peso price, shown crossed out during the Christmas Sale and restored once the sale ends. */
  regularPhp: string;
  /** The PayMongo amount during the sale, in centavos. */
  centavos: number;
  /** Regular (post-sale) PayMongo amount, in centavos. */
  regularCentavos: number;
  /** A short line under the price. */
  note: string;
};

// One free gift per account, with no send deadline or refills; its link is open for three days.
export const TRIAL: Limits = { sends: 1, perDays: 0, giftDays: 3, words: 200, photos: 0 };

// Since 2026-11-28 a pass's gifts refill on the same stretch its links stay open: 3 every 14 days, 6 every 30, 12 every
// 60, 20 every 90 (each open that long). Since 2026-11-24 each tier sends more and keeps links open longer. Gifts already sent keep the time
// they were sent with; new sends use these. Sizing (two copies of each note, ~16 bytes a word): the most one sender
// can hold open is 6,000 / 60,000 / 270,000 / 300,000 words, so 1,000 paid senders stay well inside a 1 GB database.
// Christmas Sale prices (through Dec 31, 2026) on 1-month & 3-month passes: $2.99 / $6.99 (reverts automatically to $3.39 / $7.39 on Jan 1, 2027).
export const PLANS: Record<PlanId, Plan> = {
  month: { id: "month", label: "1 month", days: 30, usd: "2.99", regularUsd: "3.39", php: "₱192", regularPhp: "₱217", centavos: 19200, regularCentavos: 21700, note: "For a sweet surprise", sends: 3, perDays: 14, giftDays: 14, words: 2000, photos: 12 },
  quarter: { id: "quarter", label: "3 months", days: 90, usd: "6.99", regularUsd: "7.39", php: "₱448", regularPhp: "₱474", centavos: 44800, regularCentavos: 47400, note: "For every monthsary", sends: 6, perDays: 30, giftDays: 30, words: 5000, photos: 24 },
  year: { id: "year", label: "1 year", days: 365, usd: "14.99", regularUsd: "14.99", php: "₱960", regularPhp: "₱960", centavos: 96000, regularCentavos: 96000, note: "Every occasion all year", sends: 12, perDays: 60, giftDays: 60, words: 7500, photos: 24 },
  // For good (100 years counts as forever): the most gifts, open the longest. 20 every 90 days, open 90 days, hold at
  // most 150,000 words at once; the 300,000 cap on its open gifts together stays as a backstop.
  lifetime: { id: "lifetime", label: "Lifetime", days: 36500, usd: "34.99", regularUsd: "34.99", php: "₱2,242", regularPhp: "₱2,242", centavos: 224200, regularCentavos: 224200, note: "A one-time donation that keeps Aphrodite alive, with the most gifts, open the longest", sends: 20, perDays: 90, giftDays: 90, words: 7500, photos: 24, liveWords: 300000 },
};

/** Effective USD price for a plan at `now` (Christmas Sale price through Dec 31, 2026; regular price from Jan 1, 2027). */
export const activePlanUsd = (plan: PlanId, now = Date.now()): string =>
  isChristmasSaleActive(now) ? PLANS[plan].usd : PLANS[plan].regularUsd;

/** Effective fallback PHP display price for a plan at `now`. */
export const activePlanPhp = (plan: PlanId, now = Date.now()): string =>
  isChristmasSaleActive(now) ? PLANS[plan].php : PLANS[plan].regularPhp;

/** Effective fallback PHP centavos for a plan at `now`. */
export const activePlanCentavos = (plan: PlanId, now = Date.now()): number =>
  isChristmasSaleActive(now) ? PLANS[plan].centavos : PLANS[plan].regularCentavos;

/** The time-limited passes, shown side by side; the lifetime pass sits below them. */
export const timedPlanIds = planIds.filter(id => id !== "lifetime");
export type TimedPlanId = typeof timedPlanIds[number];

/** How many months each timed pass covers, for savings and per-month comparisons. */
export const PLAN_MONTHS: Record<TimedPlanId, number> = { month: 1, quarter: 3, year: 12 };

/** Whole-percent discount compared to buying the 1-month pass repeatedly (0 for 1 month). */
export function planSavingsPct(plan: TimedPlanId, usd: Record<PlanId, string> = { month: PLANS.month.usd, quarter: PLANS.quarter.usd, year: PLANS.year.usd, lifetime: PLANS.lifetime.usd }) {
  const months = PLAN_MONTHS[plan];
  if (months <= 1) return 0;
  const monthly = Number(usd.month);
  const total = Number(usd[plan]);
  if (!monthly || !total) return 0;
  return Math.max(0, Math.round((1 - total / (monthly * months)) * 100));
}

/** Effective monthly dollar cost of a timed pass, formatted to two decimals (e.g. "2.50", "1.25"). */
export function planMonthlyUsd(plan: TimedPlanId, usd: Record<PlanId, string>) {
  return (Number(usd[plan]) / PLAN_MONTHS[plan]).toFixed(2);
}

/** What paying month-by-month for the same duration would cost (e.g. "8.97", "35.88"). */
export function planCompareUsd(plan: TimedPlanId, usd: Record<PlanId, string>) {
  return (Number(usd.month) * PLAN_MONTHS[plan]).toFixed(2);
}

/** Whole-percent Christmas Sale discount off the plan's regular price (e.g. 12, 19, 20, 29). */
export function planSalePct(
  plan: PlanId,
  usd: Record<PlanId, string> = { month: PLANS.month.usd, quarter: PLANS.quarter.usd, year: PLANS.year.usd, lifetime: PLANS.lifetime.usd },
  regularUsd: Record<PlanId, string> = { month: PLANS.month.regularUsd, quarter: PLANS.quarter.regularUsd, year: PLANS.year.regularUsd, lifetime: PLANS.lifetime.regularUsd },
) {
  const regular = Number(regularUsd[plan]);
  const sale = Number(usd[plan]);
  if (!regular || !sale || sale >= regular) return 0;
  return Math.max(0, Math.round((1 - sale / regular) * 100));
}

/** Dollar amount saved during the Christmas Sale (e.g. "0.40", "1.40", "3.00", "10.00"). */
export function planSaleSavingsUsd(
  plan: PlanId,
  usd: Record<PlanId, string> = { month: PLANS.month.usd, quarter: PLANS.quarter.usd, year: PLANS.year.usd, lifetime: PLANS.lifetime.usd },
  regularUsd: Record<PlanId, string> = { month: PLANS.month.regularUsd, quarter: PLANS.quarter.regularUsd, year: PLANS.year.regularUsd, lifetime: PLANS.lifetime.regularUsd },
) {
  return Math.max(0, Number(regularUsd[plan]) - Number(usd[plan])).toFixed(2);
}

/** Puts a message into words: the page passes its translator (lib/i18n `t`); the server keeps English. */
type Translate = (english: string, vars?: Record<string, string | number>) => string;
const english: Translate = (s, vars) => (vars ? s.replace(/\{(\d+)\}/g, (_, k: string) => String(vars[k] ?? "")) : s);

/** What sending costs, in a line, wherever the page mentions it: with the visitor's local currency when non-USD. */
export const sendCostLine = (tr: Translate = english, prices?: { usd: Record<PlanId, string>; peso: boolean; local?: { currency: string; prices: Record<PlanId, string> } | null }) => {
  const usd = prices?.usd.month ?? activePlanUsd("month");
  if (FREE_GIFT_ENABLED) return tr("Your first gift is free, then a pass from ${0}.", { 0: usd });
  const localMonth = prices ? (prices.local?.prices.month ?? (prices.peso ? activePlanPhp("month") : null)) : activePlanPhp("month");
  return !localMonth ? tr("Passes from ${0}.", { 0: usd }) : tr("Passes from ${0} or {1}.", { 0: usd, 1: localMonth });
};

export const limitsOf = (tier: TierId): Limits => (tier === "trial" ? TRIAL : PLANS[tier]);
/** Higher is better: the trial, then each plan in order. */
export const tierRank = (tier: TierId) => (tier === "trial" ? 0 : planIds.indexOf(tier) + 1);

export const isPlanId = (value: unknown): value is PlanId => typeof value === "string" && (planIds as readonly string[]).includes(value);
export const planMs = (plan: PlanId) => PLANS[plan].days * DAY;
/** The smallest pass whose notes hold this many words. */
export const planForWords = (words: number): PlanId => planIds.find(id => PLANS[id].words >= words) ?? "year";
/** The longest any pass keeps a link open, in days. */
export const LONGEST_GIFT_DAYS = Math.max(...planIds.map(id => PLANS[id].giftDays));
/** When a gift sent now with these limits closes. */
export const giftExpiresAt = (limits: Limits, now = Date.now()) => now + limits.giftDays * DAY;

/** What the browser is told about an account. */
export type AccountStatus = {
  email: string;
  /** Legacy trial end, retained for existing pass carry-over. Does not reset or expire the free send. */
  trialEndsAt: number;
  /** When the paid time ends, if they've ever bought a pass. */
  passUntil: number;
  /** Paid access end; 0 for the one-time free gift, which has no claim deadline. */
  activeUntil: number;
  active: boolean;
  /** What the current time comes from. */
  source: "trial" | "pass" | "none";
  /** Whose limits apply now: the trial or the best pass they hold; null when neither. */
  tier: TierId | null;
  sendLimit: number;
  perDays: number;
  giftDays: number;
  /** How many words each note can hold; 0 without a pass. */
  wordLimit: number;
  /** How many photos each gift's collage can hold; 0 without a pass. */
  photoLimit: number;
  /** Gifts they can still send in the current stretch. */
  sendsLeft: number;
  /** When the current stretch ends and sends refill; 0 when no stretch is running. */
  sendsResetAt: number;
  /** Active, with sends left. */
  canSend: boolean;
  /** True once for existing paid users (not lifetime) who have not yet seen the price-update thank-you notice. */
  priceNotice?: boolean;
};

/** The PayPal order's custom_id for a pass: ties the payment to who bought it and which plan. */
export const passOrderId = (plan: PlanId, uid: string) => `PASS:${plan}:${uid}`;
/** Who bought which plan, from a pass order's custom_id; null for anything else (such as a single gift). */
export function parsePassOrderId(customId: string): { plan: PlanId; uid: string } | null {
  const [kind, plan, ...rest] = customId.split(":");
  const uid = rest.join(":");
  return kind === "PASS" && isPlanId(plan) && uid ? { plan, uid } : null;
}

/** Paying at least the lifetime price is a donation: it's the lifetime pass, whichever plan it was paid for. */
export const planForPayment = (plan: PlanId, paid: { usd?: number; centavos?: number }) =>
  (paid.usd ?? 0) >= Number(PLANS.lifetime.usd) || (paid.centavos ?? 0) >= PLANS.lifetime.centavos ? "lifetime" : plan;

/** "5 days left", "until Dec 26, 2026", "forever". */
export function describeTime(until: number, now = Date.now()) {
  const days = Math.ceil((until - now) / DAY);
  if (days <= 0) return "ended";
  if (days > 50 * 365) return "forever";
  if (days <= 14) return days === 1 ? "1 day left" : `${days} days left`;
  return `until ${new Date(until).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
}

/** "in 5 hours", "in 2 days". */
export function describeWait(until: number, now = Date.now()) {
  const ms = Math.max(0, until - now);
  if (ms < HOUR) { const m = Math.max(1, Math.ceil(ms / 60000)); return `in ${m} minute${m === 1 ? "" : "s"}`; }
  if (ms < DAY) { const h = Math.ceil(ms / HOUR); return `in ${h} hour${h === 1 ? "" : "s"}`; }
  const d = Math.ceil(ms / DAY);
  return `in ${d} day${d === 1 ? "" : "s"}`;
}

const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);
/** "a day", "a week", "every 14 days", "every 30 days": the stretch in days, so it reads the same as how long gifts stay open. */
export const perWindow = (perDays: number) => (perDays === 1 ? "a day" : perDays === 7 ? "a week" : `every ${days(perDays)}`);
/** "10,000". */
export const formatWords = (words: number) => words.toLocaleString("en-US");
/** "3 gifts every 14 days · each open 14 days · notes up to 2,000 words"; the trial's "1 free gift · open 3 days". */
export const describeLimits = (l: Limits) => l === TRIAL
  ? `${l.sends} free gift${l.sends === 1 ? "" : "s"} · open ${days(l.giftDays)}`
  : `${l.sends} gifts ${perWindow(l.perDays)} · each open ${days(l.giftDays)} · notes up to ${formatWords(l.words)} words`;

/** "2 of 3 sends left · refills in 5 hours", "3 sends every 14 days", "Free gift used". */
export function describeSends(a: AccountStatus, now = Date.now()) {
  if (!a.tier || !a.active) return "";
  if (a.tier === "trial") return a.sendsLeft ? `${a.sendsLeft} free gift${a.sendsLeft === 1 ? "" : "s"} left` : "Free gift used";
  if (!a.sendsResetAt) return `${a.sendLimit} sends ${perWindow(a.perDays)}`;
  return `${a.sendsLeft} of ${a.sendLimit} sends left · refills ${describeWait(a.sendsResetAt, now)}`;
}

/** Why this note can't go out on their pass, and what they can do about it. */
export function noteTooLongMessage(words: number, limit: number) {
  const plan = PLANS[planForWords(words)];
  return `Your note is ${formatWords(words)} words and your pass holds ${formatWords(limit)}. Shorten it, or move up to the ${plan.label} pass for notes up to ${formatWords(plan.words)} words.`;
}

/** The smallest pass whose collages hold this many photos. */
export const planForPhotos = (photos: number): PlanId => planIds.find(id => PLANS[id].photos >= photos) ?? "quarter";
/** Why this collage can't go out on their pass, and what they can do about it. */
/** Why a note can't go out while the sender's other open gifts already hold the pass's words-at-once. */
export function liveWordsMessage(held: number, words: number, cap: number, nextAt: number, now = Date.now()) {
  return `Your open gifts already hold ${formatWords(held)} words, and your pass keeps up to ${formatWords(cap)} words open at once. This ${formatWords(words)}-word note can go out ${nextAt ? `when an older gift closes, ${describeWait(nextAt, now)}` : "once an older gift closes"}, or shorten it.`;
}

export function tooManyPhotosMessage(photos: number, limit: number) {
  const plan = PLANS[planForPhotos(photos)];
  return limit
    ? `Your collage has ${photos} photos and your pass holds ${limit}. Remove a few, or move up to the ${plan.label} pass for up to ${plan.photos}.`
    : "Photo collages come with a pass. Choose a pass to send your photos.";
}

/** Why they can't send right now, and what they can do about it. */
export function sendBlockedMessage(a: AccountStatus, now = Date.now(), tr: Translate = english) {
  if (!a.active) return a.passUntil ? tr("Your pass has ended. Choose a pass to keep sending.") : tr("Choose a pass to send your gift.");
  if (a.tier === "trial") return tr("You’ve used your one free gift for this account. Get a pass from ${0} or {1} to keep sending.", { 0: activePlanUsd("month", now), 1: activePlanPhp("month", now) });
  const wait = describeWait(a.sendsResetAt, now);
  return `You’ve sent all ${a.sendLimit} gifts your pass allows ${perWindow(a.perDays)}. You can send more ${wait}${a.tier && tierRank(a.tier) >= tierRank("lifetime") ? "." : ", or get a pass now to refill your gifts right away."}`;
}

/** Compact summary of a sent or pending (unpaid) flower gift shown inside the sender's account dropdown (no images). */
export type SentGiftSummary = {
  txId: string;
  name: string;
  to: string;
  status: "unlocked" | "pending";
  createdAt: number;
  /** When the gift expires; null means it stays open forever. Pending (unpaid) gifts expire ~6 hours after wrapping. */
  expiresAt: number | null;
};

/** Short remaining time label for a sent or unpaid gift ("Unpaid · 5h left", "13d left", "18h left", "Never expires"). */
export function describeGiftExpiry(item: Pick<SentGiftSummary, "status" | "expiresAt">, now = Date.now()): string {
  if (item.status === "pending") {
    const left = Math.max(0, (item.expiresAt ?? now) - now);
    if (left <= 0) return "Expired";
    const mins = Math.max(1, Math.ceil(left / 60000));
    if (mins < 60) return `Unpaid · ${mins}m left`;
    const hrs = Math.ceil(left / 3600000);
    return `Unpaid · ${hrs}h left`;
  }
  if (item.expiresAt === null) return "Never expires";
  const left = Math.max(0, item.expiresAt - now);
  if (left <= 0) return "Expired";
  const hrs = Math.ceil(left / 3600000);
  if (hrs < 24) return hrs <= 1 ? `${Math.max(1, Math.ceil(left / 60000))}m left` : `${hrs}h left`;
  const d = Math.ceil(left / DAY);
  return d === 1 ? "1 day left" : `${d} days left`;
}
