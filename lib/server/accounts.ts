// Server only. Who is signed in, until when they can send (the free trial from their first sign-in, plus any passes
// they've bought), and how many gifts they've sent in the current stretch. Accounts and pass purchases live in the
// realtime database where only this service account can write (the database rules give browsers no access to either).
import { getGoogleAccessToken } from "./google-auth.ts";
import { cleanGiftId, extendGift, readGiftPhotos, readGiftStatus, readGiftSummary, readGiftWords, unlockGift, updateGiftContent } from "./gift-store.ts";
import { countWords, encodeGift, validateGift, type GiftData } from "../gift.ts";
import { findPaidPayment, type CheckoutSession } from "./paymongo.ts";
import { fetchPaypalOrder, findCapture } from "./paypal.ts";
import { formatPolarAmount, isPolarCheckoutPaid, isPolarOrderPaid, planFromPolarProductId, type PolarCheckout, type PolarOrder } from "./polar.ts";
import { formatHitpayAmount, hitpayConfigured, isHitpayAmountValid, isHitpayPaid, parseHitpayReference, type HitpayPaymentRequest } from "./hitpay.ts";
import { getLiveUsdRates, usdToPolarMinor } from "./fx.ts";
import { passMinimum, readPassOrder } from "./price-quote.ts";
import { activePlanCentavos, activePlanUsd, DAY, FREE_GIFT_ENABLED, giftExpiresAt, isPlanId, limitsOf, planForPayment, PLANS, planMs, tierRank, TRIAL_MS, type AccountStatus, type PlanId, type SentGiftSummary, type TierId } from "../plans.ts";

export class AuthError extends Error {}

const projectId = () => (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "aphrodite-fafe0").trim();
const dbUrl = () =>
  (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "https://aphrodite-fafe0-default-rtdb.firebaseio.com").replace(/\/$/, "");

/* ---------- Who is signed in ---------- */

const KEYS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
let keyCache: { keys: Array<JsonWebKey & { kid: string }>; until: number } | null = null;

async function signingKeys() {
  if (keyCache && keyCache.until > Date.now()) return keyCache.keys;
  const res = await fetch(KEYS_URL);
  if (!res.ok) throw new Error("Could not check your sign-in right now. Please try again.");
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") || "")?.[1] || 3600);
  const { keys } = (await res.json()) as { keys: Array<JsonWebKey & { kid: string }> };
  keyCache = { keys, until: Date.now() + maxAge * 1000 };
  return keys;
}

const fromBase64Url = (part: string) => Uint8Array.from(atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=")), c => c.charCodeAt(0));
const decodePart = <T>(part: string) => JSON.parse(new TextDecoder().decode(fromBase64Url(part))) as T;

/**
 * The signed-in person behind a request's `Authorization: Bearer <Firebase ID token>`: the token must be signed by
 * Firebase (Google's published keys), issued for this project, and unexpired.
 */
export async function verifyUser(request: Request): Promise<{ uid: string; email: string; emailVerified: boolean }> {
  const token = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") || "")?.[1]?.trim();
  if (!token) throw new AuthError("Please sign in first.");
  const [head, body, signature] = token.split(".");
  if (!head || !body || !signature) throw new AuthError("Your sign-in has expired. Please sign in again.");
  const header = decodePart<{ alg?: string; kid?: string }>(head);
  const claims = decodePart<{ aud?: string; iss?: string; sub?: string; exp?: number; iat?: number; email?: string; email_verified?: boolean }>(body);
  const jwk = header.alg === "RS256" ? (await signingKeys()).find(k => k.kid === header.kid) : undefined;
  if (!jwk) throw new AuthError("Your sign-in has expired. Please sign in again.");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromBase64Url(signature), new TextEncoder().encode(`${head}.${body}`));
  const now = Date.now() / 1000;
  if (!valid || claims.aud !== projectId() || claims.iss !== `https://securetoken.google.com/${projectId()}` || !claims.sub
    || !claims.exp || claims.exp < now || (claims.iat ?? 0) > now + 300) {
    throw new AuthError("Your sign-in has expired. Please sign in again.");
  }
  return { uid: claims.sub, email: claims.email || "", emailVerified: Boolean(claims.email_verified) };
}

/* ---------- The database, with compare-and-set so two payments can't overwrite each other ---------- */

const NO_RECORD = "null_etag";

async function read<T>(path: string): Promise<{ value: T | null; etag: string }> {
  const res = await fetch(`${dbUrl()}/${path}.json`, {
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "X-Firebase-ETag": "true" },
  });
  if (!res.ok) throw new Error(`Account database request failed (${res.status})`);
  return { value: (await res.json()) as T | null, etag: res.headers.get("etag") || NO_RECORD };
}

/** Writes only if the record is still as read (`etag`); false if someone else wrote it first. */
async function writeIf(path: string, etag: string, value: unknown) {
  const res = await fetch(`${dbUrl()}/${path}.json`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json", "if-match": etag },
    body: JSON.stringify(value),
  });
  if (res.status === 412) return false;
  if (!res.ok) throw new Error(`Account database request failed (${res.status})`);
  return true;
}

async function remove(path: string) {
  await fetch(`${dbUrl()}/${path}.json`, { method: "DELETE", headers: { Authorization: `Bearer ${await getGoogleAccessToken()}` } });
}

/* ---------- Accounts ---------- */

/** One bought pass: its plan's limits apply until it ends. */
type Pass = { plan: PlanId; until: number; grantedAt?: number };
/** The current stretch of sending: when its first gift went out, and how many have gone out since. */
type Usage = { since: number; count: number };
type Account = { email: string; createdAt: number; trialEndsAt: number; passUntil: number; lastPassGrantedAt?: number; passes?: Pass[]; usage?: Usage; priceNoticeSeenAt?: number };
const accountPath = (uid: string) => `accounts/${encodeURIComponent(cleanGiftId(uid))}`;
const usagePath = (uid: string) => `${accountPath(uid)}/usage`;

/** The best pass they hold that hasn't ended (a pass bought on top of another counts from the day it's bought). */
function passTier(account: Account, now: number): PlanId | null {
  // Passes bought before there were tiers get the most generous limits.
  if (!account.passes?.length) return (account.passUntil || 0) > now ? "year" : null;
  return account.passes.filter(p => p.until > now && isPlanId(p.plan))
    .reduce<PlanId | null>((best, p) => (best && tierRank(best) >= tierRank(p.plan) ? best : p.plan), null);
}

export function statusOf(account: Account, now = Date.now()): AccountStatus {
  // The free allowance belongs to this account forever, not to a sign-in session or a rolling window, and only exists
  // while FREE_GIFT_ENABLED: this is the one place it's granted, so turned off, sending takes a pass.
  // Accounts with a paid pass retain their existing expiry and renewal behavior.
  const tier: TierId | null = passTier(account, now) ?? (FREE_GIFT_ENABLED && !account.passUntil ? "trial" : null);
  const activeUntil = tier && tier !== "trial" ? Math.max(account.trialEndsAt || 0, account.passUntil || 0) : 0;
  const limits = tier ? limitsOf(tier) : { sends: 0, perDays: 0, giftDays: 0, words: 0, photos: 0 };
  // Any usage stretch started before the most recently granted pass is cleared so repeat pass purchases & upgrades
  // immediately grant a full fresh send quota instead of staying locked by the previous pass's cooldown!
  const rawUsage = account.usage;
  const usage = rawUsage && account.lastPassGrantedAt && rawUsage.since < account.lastPassGrantedAt ? undefined : rawUsage;
  const resetAt = usage && tier !== "trial" ? usage.since + limits.perDays * DAY : 0;
  const running = Boolean(tier && usage && (tier === "trial" || resetAt > now));
  const sendsLeft = tier ? Math.max(0, limits.sends - (running ? usage!.count : 0)) : 0;
  return {
    email: account.email || "",
    trialEndsAt: account.trialEndsAt || 0,
    passUntil: account.passUntil || 0,
    activeUntil,
    active: tier !== null,
    source: tier === "trial" ? "trial" : tier ? "pass" : "none",
    tier,
    sendLimit: limits.sends,
    perDays: limits.perDays,
    giftDays: limits.giftDays,
    wordLimit: limits.words,
    photoLimit: limits.photos,
    sendsLeft,
    sendsResetAt: running ? resetAt : 0,
    canSend: tier !== null && sendsLeft > 0,
    priceNotice: Boolean((account.passUntil || 0) > 0 && tier !== "lifetime" && !account.priceNoticeSeenAt),
  };
}

/** Their account, created on first sign-in with the free trial starting then. */
export async function ensureAccount(uid: string, email: string): Promise<Account> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { value, etag } = await read<Account>(accountPath(uid));
    if (value) return value;
    const now = Date.now();
    const fresh: Account = { email, createdAt: now, trialEndsAt: now + TRIAL_MS, passUntil: 0 };
    if (await writeIf(accountPath(uid), etag, fresh)) return fresh;
  }
  throw new Error("Could not set up your account. Please try again.");
}

/** One sent gift's place in its sender's words-at-once: when it closes, and the words it holds. */
type OpenGift = { until: number; words: number };
const openPath = (uid: string) => `${accountPath(uid)}/open`;
/** Files a sent gift under its sender's open gifts, and drops the ones that have closed since. */
async function keepOpenGift(uid: string, id: string, gift: OpenGift) {
  const now = Date.now();
  const { value } = await read<Record<string, OpenGift>>(openPath(uid));
  const closed = Object.entries(value ?? {}).filter(([, g]) => !g || g.until <= now).map(([key]) => [key, null] as const);
  await fetch(`${dbUrl()}/${openPath(uid)}.json`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify(Object.fromEntries([...closed, [id, gift]])),
  });
}

/** Their gifts still open now stay open as long as `giftDays` allows, counted from when each was sent. */
async function extendOpenGifts(uid: string, giftDays: number) {
  const { value } = await read<Record<string, number>>(`${accountPath(uid)}/gifts`);
  const now = Date.now();
  await Promise.allSettled(Object.entries(value ?? {})
    .filter(([, sentAt]) => typeof sentAt === "number" && sentAt + giftDays * DAY > now)
    .map(([id, sentAt]) => extendGift(id, sentAt + giftDays * DAY, now)));
}

/**
 * Adds a bought pass to an account, once per payment however often it's checked (the return page, the webhook, a
 * refresh): the payment is recorded first, and only the request that records it adds the time. The time starts
 * when their current time ends (free trial or earlier pass), so nothing they had is lost, and gifts they've already
 * sent stay open as long as the pass allows.
 */
export async function grantPass(p: { uid: string; plan: PlanId; provider: "paypal" | "paymongo" | "polar" | "hitpay" | "manual_qr" | "admin"; ref: string; amount: string }) {
  const claimPath = `passClaims/${encodeURIComponent(cleanGiftId(`${p.provider}_${p.ref}`))}`;
  const claim = { uid: p.uid, plan: p.plan, provider: p.provider, ref: p.ref, amount: p.amount, createdAt: Date.now() };
  if (!(await writeIf(claimPath, NO_RECORD, claim))) {
    const { value } = await read<Account>(accountPath(p.uid));
    return value ? statusOf(value) : null; // already added
  }
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const { value, etag } = await read<Account>(accountPath(p.uid));
      const now = Date.now();
      const account: Account = value ?? { email: "", createdAt: now, trialEndsAt: now + TRIAL_MS, passUntil: 0 };
      const from = Math.max(now, account.trialEndsAt || 0, account.passUntil || 0);
      const until = from + planMs(p.plan);
      // Buying or renewing any pass (PayPal, PayMongo, Polar, HitPay, or approved Manual QR) immediately refills
      // the sender's gift quota by clearing the previous pass's usage stretch!
      const { usage: _previousUsage, ...baseAccount } = account;
      const next: Account = {
        ...baseAccount,
        passUntil: until,
        lastPassGrantedAt: now,
        passes: [...(account.passes ?? []), { plan: p.plan, until, grantedAt: now }],
        // Anyone buying a pass at the new prices already knows them; only earlier paid users see the one-time notice.
        priceNoticeSeenAt: account.priceNoticeSeenAt ?? now,
      };
      if (await writeIf(accountPath(p.uid), etag, next)) {
        await remove(usagePath(p.uid)).catch(() => {});
        const status = statusOf(next, now);
        await extendOpenGifts(p.uid, status.giftDays).catch(() => {});
        return status;
      }
    }
    throw new Error("Could not add your pass. Please try again.");
  } catch (err) {
    // Not added after all: forget the payment so checking it again can add it.
    await remove(claimPath).catch(() => {});
    throw err;
  }
}

/** Marks the one-time price-update thank-you notice as seen on this account so it never opens again. */
export async function dismissPriceNotice(uid: string): Promise<AccountStatus | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { value, etag } = await read<Account>(accountPath(uid));
    if (!value) return null;
    if (value.priceNoticeSeenAt) return statusOf(value);
    const next: Account = { ...value, priceNoticeSeenAt: Date.now() };
    if (await writeIf(accountPath(uid), etag, next)) return statusOf(next);
  }
  return null;
}

/** A paid PayMongo pass session: adds its time to the buyer's account. Null while unpaid. */
export async function grantPaidPass(session: CheckoutSession) {
  const { uid = "", plan = "" } = session.attributes.metadata || {};
  if (!uid || !isPlanId(plan)) return null;
  const { rates } = await getLiveUsdRates();
  const liveCentavos = usdToPolarMinor("PHP", Number(activePlanUsd(plan)), rates);
  // Allow slight FX drift between checkout and webhook while still blocking underpayment.
  const minCentavos = Math.min(activePlanCentavos(plan), Math.round(liveCentavos * 0.90));
  const paid = findPaidPayment(session, minCentavos);
  if (!paid) return null;
  return grantPass({ uid, plan: planForPayment(plan, { centavos: paid.attributes.amount }), provider: "paymongo", ref: paid.id, amount: `${(paid.attributes.amount / 100).toFixed(2)} PHP` });
}

/** A succeeded Polar checkout session: adds its time to the buyer's account once. Null while unpaid. */
export async function grantPolarCheckoutPass(checkout: PolarCheckout, expectedUid?: string) {
  if (!isPolarCheckoutPaid(checkout)) return null;
  const meta = checkout.metadata || {};
  const uid = String(meta.uid || checkout.external_customer_id || "").trim();
  const plan = String(meta.plan || planFromPolarProductId(checkout.product_id) || "").trim();
  if ((meta.kind && meta.kind !== "pass") || !uid || !isPlanId(plan)) return null;
  if (expectedUid && uid !== expectedUid) return null;
  const amount = formatPolarAmount(checkout.total_amount ?? checkout.amount, checkout.currency, plan);
  return grantPass({ uid, plan, provider: "polar", ref: checkout.id, amount });
}

/** A paid Polar order (from webhook): uses checkout_id as claim ref when present so return + webhook never double-grant. */
export async function grantPolarOrderPass(order: PolarOrder) {
  if (!isPolarOrderPaid(order)) return null;
  const meta = order.metadata || {};
  const uid = String(meta.uid || order.customer?.external_id || "").trim();
  const plan = String(meta.plan || planFromPolarProductId(order.product_id) || "").trim();
  if ((meta.kind && meta.kind !== "pass") || !uid || !isPlanId(plan)) return null;
  const ref = String(order.checkout_id || order.id);
  const amount = formatPolarAmount(order.total_amount ?? order.amount, order.currency, plan);
  return grantPass({ uid, plan, provider: "polar", ref, amount });
}

/** A completed HitPay payment request: adds its time to the buyer's account once. Null while disabled, unpaid, or underpaid. */
export async function grantHitpayPass(pr: HitpayPaymentRequest, expectedUid?: string) {
  if (!hitpayConfigured()) return null;
  if (!isHitpayPaid(pr)) return null;
  const parsed = parseHitpayReference(pr.reference_number);
  if (!parsed) return null;
  if (expectedUid && parsed.uid !== expectedUid) return null;
  const { rates } = await getLiveUsdRates();
  if (!isHitpayAmountValid(pr, parsed.plan, rates)) return null;
  const amount = formatHitpayAmount(pr, parsed.plan);
  return grantPass({ uid: parsed.uid, plan: parsed.plan, provider: "hitpay", ref: pr.id, amount });
}

/**
 * A completed PayPal pass order: adds its time to the buyer's account (the one named in the order's custom_id; when
 * `uid` is given, only if it's theirs). Null while unpaid, underpaid, or not a pass. Paid at least the price quoted in
 * the order (see price-quote.ts), or for an order without a quote, the price in `country` (the buyer's, when they ask;
 * undefined for PayPal's webhook).
 */
export async function grantPaypalPass(orderId: string, uid?: string, country?: string | null) {
  const order = await fetchPaypalOrder(orderId);
  for (const unit of order.purchase_units ?? []) {
    const pass = readPassOrder(unit.custom_id || "");
    if (!pass || (uid && pass.uid !== uid)) continue;
    const least = await passMinimum(pass, country);
    if (!least) continue;
    const capture = findCapture(order, unit.custom_id!, least);
    if (!capture) continue;
    const usd = capture.amount?.value ?? PLANS[pass.plan].usd;
    return grantPass({ uid: pass.uid, plan: planForPayment(pass.plan, { usd: Number(usd) }), provider: "paypal", ref: capture.id, amount: `${usd} USD` });
  }
  return null;
}

/** Sending one gift uses one of the stretch's sends; a new stretch starts with the first gift after the last one ends. */
async function spendSend(uid: string, account: Account) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { value: usage, etag } = await read<Usage>(usagePath(uid));
    const now = Date.now();
    const status = statusOf({ ...account, usage: usage ?? undefined }, now);
    if (!status.canSend) return { status, used: false as const };
    const next: Usage = status.sendsResetAt && usage ? { since: usage.since, count: usage.count + 1 } : { since: now, count: 1 };
    if (await writeIf(usagePath(uid), etag, next)) return { status: statusOf({ ...account, usage: next }, now), used: true as const, usage: next };
  }
  throw new Error("Could not send your gift. Please try again.");
}

/** Gives back a send whose gift didn't go out after all. */
async function returnSend(uid: string, used: Usage) {
  const { value, etag } = await read<Usage>(usagePath(uid));
  if (value?.since === used.since && value.count > 0) await writeIf(usagePath(uid), etag, { ...value, count: value.count - 1 });
}

/**
 * Sends (unlocks) a wrapped gift on the sender's free trial or pass, within its limits, and files it under their
 * account. The gift stays open for as long as their trial or best pass allows.
 */
export async function sendWithAccount(uid: string, email: string, txId: string) {
  const account = await ensureAccount(uid, email);
  const id = cleanGiftId(txId);
  // Sending a gift that already went out (a retry, a second tab) costs nothing.
  if ((await readGiftStatus(id)) === "unlocked") {
    const status = statusOf(account);
    return { status, sent: true as const, ref: `${status.source}-${id}` };
  }

  // Browsers save gifts themselves, so the note is held to the pass here, before a send is spent on it.
  const pass = statusOf(account);
  let words = 0;
  if (pass.active) {
    words = await readGiftWords(id);
    if (words > pass.wordLimit) return { status: pass, sent: false as const, words };
    // Photos live in the sender's own Drive, but how many a gift shows is still the pass's to say.
    const photos = await readGiftPhotos(id);
    if (photos > pass.photoLimit) return { status: pass, sent: false as const, photos };
    // A pass may also hold all of a sender's open gifts to so many words together (the lifetime pass).
    const cap = pass.tier ? limitsOf(pass.tier).liveWords : undefined;
    if (cap) {
      const now = Date.now();
      const open = Object.values((await read<Record<string, OpenGift>>(openPath(uid))).value ?? {}).filter(g => g && g.until > now);
      const held = open.reduce((sum, g) => sum + (g.words || 0), 0);
      if (held + words > cap) return { status: pass, sent: false as const, live: { held, words, cap, nextAt: Math.min(...open.map(g => g.until)) } };
    }
  }

  const result = await spendSend(uid, account);
  if (!result.used) return { status: result.status, sent: false as const };
  const { status } = result;
  const ref = `${status.source}-${id}`;
  const expiresAt = giftExpiresAt(limitsOf(status.tier!));
  try {
    await unlockGift({ txId, paymentMethod: "pass", paymentRef: ref, amount: "0.00", expiresAt, details: { accessSource: status.source, tier: status.tier! } });
  } catch (err) {
    await returnSend(uid, result.usage).catch(() => {});
    throw err;
  }
  await fetch(`${dbUrl()}/${accountPath(uid)}/gifts/${encodeURIComponent(id)}.json`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify(Date.now()),
  }).catch(() => {});
  await keepOpenGift(uid, id, { until: expiresAt, words }).catch(() => {});
  return { status, sent: true as const, ref, expiresAt };
}

/** Files a wrapped (unpaid/pending) gift under the signed-in sender's account so they can recover/edit or pay it later. */
export async function trackGiftForAccount(uid: string, txId: string): Promise<boolean> {
  const id = cleanGiftId(txId);
  if (!id) return false;
  const giftStatus = await readGiftStatus(id);
  if (giftStatus === null) return false;
  const existing = await read<number>(`${accountPath(uid)}/gifts/${encodeURIComponent(id)}`);
  if (typeof existing.value === "number") return true;
  await fetch(`${dbUrl()}/${accountPath(uid)}/gifts/${encodeURIComponent(id)}.json`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify(Date.now()),
  });
  return true;
}

/** Lists this account's active sent and pending (unpaid) gifts, newest first (name + expiration only). */
export async function listAccountGifts(uid: string, now = Date.now()): Promise<SentGiftSummary[]> {
  const { value } = await read<Record<string, number>>(`${accountPath(uid)}/gifts`);
  const entries = Object.entries(value ?? {})
    .filter(([, ts]) => typeof ts === "number")
    .sort((a, b) => b[1] - a[1])
    .slice(0, 24);
  if (!entries.length) return [];
  const results = await Promise.all(entries.map(async ([id]) => {
    try { return await readGiftSummary(id, now); } catch { return null; }
  }));
  const live: SentGiftSummary[] = [];
  const stale: string[] = [];
  results.forEach((summary, idx) => {
    if (summary) live.push(summary);
    else stale.push(entries[idx][0]);
  });
  // Clean up expired/deleted keys lazily so the sender's list stays fast.
  if (stale.length) {
    fetch(`${dbUrl()}/${accountPath(uid)}/gifts.json`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(stale.map(k => [k, null]))),
    }).catch(() => {});
  }
  return live.sort((a, b) => b.createdAt - a.createdAt);
}

/** Saves edits to an existing gift owned by this signed-in account, keeping its link & expiration intact. */
export async function updateOwnedGift(uid: string, email: string, txId: string, rawGift: unknown) {
  const id = cleanGiftId(txId);
  if (!id) throw new Error("Missing gift ID.");
  const { value: trackedAt } = await read<number>(`${accountPath(uid)}/gifts/${encodeURIComponent(id)}`);
  if (typeof trackedAt !== "number") throw new Error("You can only edit gifts created under your own account.");
  const summary = await readGiftSummary(id);
  if (!summary) throw new Error("This gift has already expired.");

  const validated: GiftData = validateGift(rawGift);
  const account = await ensureAccount(uid, email);
  const pass = statusOf(account);
  const words = countWords(validated.message);
  const photos = validated.collage?.photos.length ?? 0;

  if (summary.status === "unlocked" && pass.active) {
    const prevWords = await readGiftWords(id).catch(() => 0);
    const prevPhotos = await readGiftPhotos(id).catch(() => 0);
    const maxWords = Math.max(pass.wordLimit, prevWords);
    const maxPhotos = Math.max(pass.photoLimit, prevPhotos);
    if (words > maxWords) return { updated: false as const, words, status: pass };
    if (photos > maxPhotos) return { updated: false as const, photos, status: pass };
  }

  const encoded = encodeGift(validated);
  await updateGiftContent(id, validated, encoded);
  return { updated: true as const, status: pass, giftStatus: summary.status, expiresAt: summary.expiresAt };
}

/**
 * Hourly maintenance for `accounts/`: removes dead pointers to already-deleted gifts from `accounts/<uid>/gifts`,
 * drops expired entries from `accounts/<uid>/open`, and clears stale `usage` on accounts whose passes have expired
 * (or whose usage predates `lastPassGrantedAt`). Preserves account identity, pass history, and `passClaims` for
 * audit and anti-replay protection.
 */
export async function cleanupStaleAccountData(now = Date.now()): Promise<{
  accountsCleaned: number;
  orphanGiftsRemoved: number;
  expiredOpenRemoved: number;
  staleUsageCleared: number;
}> {
  const token = await getGoogleAccessToken();
  const [{ value: accounts }, shallowRes] = await Promise.all([
    read<Record<string, Account & { gifts?: Record<string, number>; open?: Record<string, OpenGift> }>>("accounts"),
    fetch(`${dbUrl()}/gifts.json?shallow=true`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
  ]);
  if (!accounts) return { accountsCleaned: 0, orphanGiftsRemoved: 0, expiredOpenRemoved: 0, staleUsageCleared: 0 };

  let liveGiftKeys: Record<string, unknown> | null = null;
  if (shallowRes && shallowRes.ok) {
    liveGiftKeys = (await shallowRes.json().catch(() => null)) as Record<string, unknown> | null;
  }
  // Shallow keys list of every gift still in `/gifts` (fallback to full read only if shallow query is unsupported).
  let liveIds: Set<string>;
  if (liveGiftKeys && typeof liveGiftKeys === "object") {
    liveIds = new Set(Object.keys(liveGiftKeys));
  } else {
    const full = await read<Record<string, unknown>>("gifts").catch(() => ({ value: null }));
    liveIds = new Set(Object.keys(full.value ?? {}));
  }

  const patch: Record<string, null> = {};
  const touchedAccounts = new Set<string>();
  let orphanGiftsRemoved = 0;
  let expiredOpenRemoved = 0;
  let staleUsageCleared = 0;

  for (const [uid, acc] of Object.entries(accounts)) {
    if (!acc || typeof acc !== "object") continue;
    const base = accountPath(uid);

    // 1) Remove pointers in `accounts/<uid>/gifts` whose gift no longer exists in `/gifts`.
    if (acc.gifts && typeof acc.gifts === "object") {
      for (const giftId of Object.keys(acc.gifts)) {
        if (!liveIds.has(giftId)) {
          patch[`${base}/gifts/${encodeURIComponent(giftId)}`] = null;
          orphanGiftsRemoved++;
          touchedAccounts.add(uid);
        }
      }
    }

    // 2) Remove expired entries in `accounts/<uid>/open` (`until <= now`).
    if (acc.open && typeof acc.open === "object") {
      for (const [giftId, openEntry] of Object.entries(acc.open)) {
        if (!openEntry || typeof openEntry.until !== "number" || openEntry.until <= now) {
          patch[`${base}/open/${encodeURIComponent(giftId)}`] = null;
          expiredOpenRemoved++;
          touchedAccounts.add(uid);
        }
      }
    }

    // 3) Clear stale `usage` when an account has no active pass or its usage predates `lastPassGrantedAt`.
    if (acc.usage && typeof acc.usage === "object") {
      const status = statusOf(acc, now);
      const isInactive = !status.active;
      const isBeforeLastGrant = Boolean(acc.lastPassGrantedAt && acc.usage.since < acc.lastPassGrantedAt);
      const isPastResetWindow = Boolean(status.active && status.tier !== "trial" && status.sendsResetAt === 0 && acc.usage.count > 0);
      if (isInactive || isBeforeLastGrant || isPastResetWindow) {
        patch[`${base}/usage`] = null;
        staleUsageCleared++;
        touchedAccounts.add(uid);
      }
    }
  }

  if (Object.keys(patch).length > 0) {
    const res = await fetch(`${dbUrl()}/.json`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error(`Account cleanup write failed (${res.status})`);
  }

  return {
    accountsCleaned: touchedAccounts.size,
    orphanGiftsRemoved,
    expiredOpenRemoved,
    staleUsageCleared,
  };
}
