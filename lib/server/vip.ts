// Server only. Creator / VIP passcodes live in DEV_VIP_CODES (no NEXT_PUBLIC_ prefix),
// so they never reach the browser bundle.
import { createHash, timingSafeEqual } from "node:crypto";
import { getGoogleAccessToken } from "./google-auth.ts";

const normalize = (code: string) => code.trim().toUpperCase().replace(/\s+/g, "");
const digest = (code: string) => createHash("sha256").update(normalize(code)).digest();

export function isVipCode(input: unknown): boolean {
  if (typeof input !== "string" || !normalize(input)) return false;
  const given = digest(input);
  const codes = (process.env.DEV_VIP_CODES || "").split(",").map(normalize).filter(Boolean);
  // Compare against every code so timing doesn't reveal which one (or how many) exist.
  return codes.reduce((match, code) => timingSafeEqual(digest(code), given) || match, false);
}

/* ---------- Wrong guesses are limited ---------- */

const HOUR = 60 * 60 * 1000;
/** Wrong passcodes one visitor may try in an hour; after that they're locked out until the hour is up. */
export const GUESSES_PER_VISITOR = 5;
/** Wrong passcodes the whole site accepts in an hour (someone switching addresses can't get round the limit). */
export const GUESSES_SITE_WIDE = 100;

type Tally = { count: number; since: number };
/** Where the tallies are kept: the realtime database (only the server can read or write it), or a stand-in for tests. */
export type GuessStore = { get(key: string): Promise<Tally | null>; set(key: string, tally: Tally): Promise<void> };

const dbUrl = () => (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "https://aphrodite-fafe0-default-rtdb.firebaseio.com").replace(/\/$/, "");
const databaseStore: GuessStore = {
  async get(key) {
    const res = await fetch(`${dbUrl()}/vipGuesses/${key}.json`, { headers: { Authorization: `Bearer ${await getGoogleAccessToken()}` } });
    if (!res.ok) throw new Error("Could not check the passcode right now. Please try again shortly.");
    return (await res.json()) as Tally | null;
  },
  async set(key, tally) {
    await fetch(`${dbUrl()}/vipGuesses/${key}.json`, {
      method: "PUT", headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json" }, body: JSON.stringify(tally),
    });
  },
};

/** Who's guessing, as a one-way fingerprint of their address: the address itself is never stored. */
export const visitorKey = (ip: string) => `v${createHash("sha256").update(`aphrodite-vip:${ip}`).digest("hex").slice(0, 32)}`;
/** The visitor's address, as Vercel passes it on. */
export const visitorIp = (request: Request) =>
  (request.headers.get("x-forwarded-for")?.split(",")[0] || request.headers.get("x-real-ip") || "unknown").trim();

export type VipResult = { ok: true } | { ok: false; locked: boolean; triesLeft: number; retryAt: number; message: string };

const live = (t: Tally | null, now: number) => (t && t.since + HOUR > now ? t : null);
const minutes = (ms: number) => { const m = Math.max(1, Math.ceil(ms / 60000)); return `${m} minute${m === 1 ? "" : "s"}`; };

/**
 * Checks a creator / VIP passcode, counting wrong ones: each visitor may get it wrong 5 times an hour, and the whole
 * site 100 times. While locked out, every try is refused (even the right code), so guessing can't go on until it hits.
 */
export async function checkVipCode(input: unknown, ip: string, store: GuessStore = databaseStore, now = Date.now()): Promise<VipResult> {
  const mine = visitorKey(ip);
  const [visitor, site] = (await Promise.all([store.get(mine), store.get("all")])).map(t => live(t, now));
  const lockedUntil = Math.max(
    visitor && visitor.count >= GUESSES_PER_VISITOR ? visitor.since + HOUR : 0,
    site && site.count >= GUESSES_SITE_WIDE ? site.since + HOUR : 0,
  );
  if (lockedUntil > now) {
    return { ok: false, locked: true, triesLeft: 0, retryAt: lockedUntil, message: `Too many wrong passcodes. For your safety, passcodes are paused here for ${minutes(lockedUntil - now)}.` };
  }
  if (isVipCode(input)) return { ok: true };
  const count = (visitor?.count ?? 0) + 1;
  await Promise.all([
    store.set(mine, { count, since: visitor?.since ?? now }),
    store.set("all", { count: (site?.count ?? 0) + 1, since: site?.since ?? now }),
  ]);
  const triesLeft = Math.max(0, GUESSES_PER_VISITOR - count);
  return triesLeft
    ? { ok: false, locked: false, triesLeft, retryAt: 0, message: `That passcode isn’t valid. ${triesLeft} ${triesLeft === 1 ? "try" : "tries"} left this hour.` }
    : { ok: false, locked: true, triesLeft: 0, retryAt: (visitor?.since ?? now) + HOUR, message: `That passcode isn’t valid. Passcodes are paused here for ${minutes((visitor?.since ?? now) + HOUR - now)}.` };
}

/** Clears tallies whose hour is over (run with the daily cleanup). Returns how many went. */
export async function clearOldGuesses(now = Date.now()) {
  const token = await getGoogleAccessToken();
  const res = await fetch(`${dbUrl()}/vipGuesses.json`, { headers: { Authorization: `Bearer ${token}` } });
  const all = ((await res.json().catch(() => null)) ?? {}) as Record<string, Tally>;
  const old = Object.keys(all).filter(k => !live(all[k], now));
  if (old.length) {
    await fetch(`${dbUrl()}/vipGuesses.json`, {
      method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(old.map(k => [k, null]))),
    });
  }
  return old.length;
}
