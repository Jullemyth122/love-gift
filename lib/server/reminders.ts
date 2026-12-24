// Server only. Reminder emails before special days, for people who left the box ticked when signing in.
// Who said yes lives at `reminders/{uid}` in the realtime database, which only this service account can reach (paths
// without a rule are closed to browsers). The mail goes out through Gmail, as GMAIL_USER, signed in with a Google
// App Password (GMAIL_APP_PASSWORD). With no password set, nothing is sent.
import nodemailer from "nodemailer";
import { getGoogleAccessToken } from "./google-auth.ts";
import { cleanGiftId } from "./gift-store.ts";
import { statusOf } from "./accounts.ts";
import { DAY } from "../plans.ts";
import { SITE_NAME, SITE_URL } from "../site.ts";

/** Their answer to the box, the address to remind, when they last answered, and when we last emailed them. */
export type Reminder = { on: boolean; email: string; at: number; sentAt?: number };

/** Without a pass: every 2 weeks. With one: once a month. */
export const FREE_EVERY = 14 * DAY;
export const PAID_EVERY = 30 * DAY;

const dbUrl = () =>
  (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "https://aphrodite-fafe0-default-rtdb.firebaseio.com").replace(/\/$/, "");
const reminderPath = (uid: string) => `reminders/${encodeURIComponent(cleanGiftId(uid))}`;

async function db(path: string, method: "GET" | "PATCH", body?: unknown) {
  const res = await fetch(`${dbUrl()}/${path}.json`, {
    method,
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(`Reminder database request failed (${res.status})`);
  return res.json();
}

/** Records their latest answer (each sign-in), keeping when we last emailed them. */
export async function setReminder(uid: string, email: string, on: boolean) {
  await db(reminderPath(uid), "PATCH", { on, email, at: Date.now() });
}

/* ---------- Special days ---------- */

/** The `n`th Sunday of a month (UTC), e.g. Mother's Day is the 2nd Sunday of May. */
const nthSunday = (year: number, month: number, n: number) => {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return Date.UTC(year, month, 1 + ((7 - first) % 7) + (n - 1) * 7);
};

const daysOf = (year: number) => [
  { name: "New Year", at: Date.UTC(year, 0, 1), line: "Start the year by telling someone they matter." },
  { name: "Valentine’s Day", at: Date.UTC(year, 1, 14), line: "Flowers that never wilt, grown from your own words." },
  { name: "Mother’s Day", at: nthSunday(year, 4, 2), line: "A bouquet for Mom, with a note only you could write." },
  { name: "Father’s Day", at: nthSunday(year, 5, 3), line: "Dads deserve flowers too." },
  { name: "Christmas", at: Date.UTC(year, 11, 25), line: "The gift that arrives the second you send it." },
];

/** The next special day after `now`, and how many days away it is (at least 1). */
export function nextSpecialDay(now: number) {
  const today = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
  const year = new Date(now).getUTCFullYear();
  const day = [...daysOf(year), ...daysOf(year + 1)].find(d => d.at > today)!;
  return { ...day, inDays: Math.round((day.at - today) / DAY) };
}

/** Whether this person is due an email now: never sooner than their gap after they last answered or were emailed. */
export function isDue(reminder: Reminder, paid: boolean, now: number) {
  if (!reminder.on || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reminder.email || "")) return false;
  const since = Math.max(reminder.at || 0, reminder.sentAt || 0);
  return now - since >= (paid ? PAID_EVERY : FREE_EVERY);
}

/* ---------- Unsubscribe links ---------- */

const secret = () => process.env.REMINDER_SECRET?.trim() || process.env.CRON_SECRET?.trim() || "";

/** A token proving an unsubscribe link was made by us for this person, so nobody can turn off someone else's. */
export async function unsubscribeToken(uid: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`unsubscribe:${uid}`)));
  return Array.from(mac.slice(0, 16), b => b.toString(16).padStart(2, "0")).join("");
}

export const unsubscribeUrl = async (uid: string) =>
  `${SITE_URL}/api/reminders/unsubscribe?u=${encodeURIComponent(uid)}&t=${await unsubscribeToken(uid)}`;

/** Turns their reminders off, if the link is genuine. */
export async function unsubscribe(uid: string, token: string) {
  if (!uid || !secret() || token !== (await unsubscribeToken(uid))) return false;
  await db(reminderPath(uid), "PATCH", { on: false, at: Date.now() });
  return true;
}

/* ---------- The email ---------- */

const escape = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function reminderEmail(p: { paid: boolean; now: number; unsubscribe: string }) {
  const day = nextSpecialDay(p.now);
  const when = day.inDays === 1 ? "tomorrow" : `in ${day.inDays} days`;
  const subject = `💐 ${day.name} is ${when}`;
  const action = p.paid
    ? "Your pass is ready, so you can grow a bouquet and send it today."
    : "Grow a 3D bouquet from your own words and send it with a love note, by link.";
  const text = [
    `${day.name} is ${when}.`,
    "",
    day.line,
    action,
    "",
    `Make one now: ${SITE_URL}`,
    "",
    "If this landed in Spam, tap “Not spam” so you never miss a reminder.",
    `Don’t want these reminders? Turn them off: ${p.unsubscribe}`,
    "",
    `— ${SITE_NAME}`,
  ].join("\n");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f3f6fb;font-family:Arial,sans-serif;color:#0e1a2e">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:28px">
<p style="margin:0 0 6px;font-size:13px;color:#637189">${escape(SITE_NAME)}</p>
<h1 style="margin:0 0 14px;font-size:24px;color:#132a52">${escape(day.name)} is ${escape(when)}</h1>
<p style="margin:0 0 8px;font-size:15px;line-height:1.6">${escape(day.line)}</p>
<p style="margin:0 0 22px;font-size:15px;line-height:1.6">${escape(action)}</p>
<p style="margin:0 0 26px"><a href="${escape(SITE_URL)}" style="display:inline-block;background:#1d3a6e;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold">Make a bouquet</a></p>
<p style="margin:0 0 6px;font-size:12px;color:#637189">If this landed in Spam, tap <b>“Not spam”</b> so you never miss a reminder.</p>
<p style="margin:0;font-size:12px;color:#637189">Don’t want these? <a href="${escape(p.unsubscribe)}" style="color:#637189">Turn off reminders</a>.</p>
</div></body></html>`;
  return { subject, text, html };
}

/* ---------- A one-time hello to everyone who signed in before the reminders box existed ---------- */

/**
 * Who it's for: people who had signed in before this date and have no pass. Each gets it once (marked under
 * `announcements/{id}/{uid}`), and never if they've turned reminders off.
 */
export const ANNOUNCEMENT = { id: "aphrodite-3d-2026-11", signedInBefore: Date.UTC(2026, 10, 13), endsAt: Date.UTC(2026, 11, 24) };

export function announcementEmail(p: { now: number; unsubscribe: string }) {
  const day = nextSpecialDay(p.now);
  const when = day.inDays === 1 ? "tomorrow" : `in ${day.inDays} days`;
  const site = SITE_URL.replace(/^https?:\/\//, "");
  const subject = `🌹 Aphrodite, the 3D gift app: ${day.name} is ${when}`;
  const text = [
    "Hi! You signed in to Aphrodite, the 3D Gift App on the web.",
    "",
    "Type a few words about someone you love, and Aphrodite grows them a 3D bouquet you can turn and explore.",
    "Add a love note and send it by link. Nothing to download: it opens right in their browser.",
    "",
    `${day.name} is ${when}. Make one for someone special: ${SITE_URL}`,
    "",
    "If this landed in Spam, tap “Not spam” so our reminders reach you before special days.",
    `Don’t want emails from us? Turn them off: ${p.unsubscribe}`,
    "",
    `— ${SITE_NAME} · ${site}`,
  ].join("\n");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f3f6fb;font-family:Arial,sans-serif;color:#0e1a2e">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:28px">
<p style="margin:0 0 6px;font-size:13px;color:#637189">${escape(SITE_NAME)} · the 3D Gift App</p>
<h1 style="margin:0 0 14px;font-size:24px;color:#132a52">${escape(day.name)} is ${escape(when)} 🌹</h1>
<p style="margin:0 0 10px;font-size:15px;line-height:1.6">Hi! You signed in to <b>Aphrodite, the 3D Gift App</b> on the web.</p>
<p style="margin:0 0 10px;font-size:15px;line-height:1.6">Type a few words about someone you love, and Aphrodite grows them a <b>3D bouquet</b> you can turn and explore. Add a love note and send it by link. Nothing to download: it opens right in their browser.</p>
<p style="margin:0 0 22px;font-size:15px;line-height:1.6">Make one for someone special before ${escape(day.name)}.</p>
<p style="margin:0 0 26px"><a href="${escape(SITE_URL)}" style="display:inline-block;background:#1d3a6e;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold">Open Aphrodite</a></p>
<p style="margin:0 0 6px;font-size:12px;color:#637189">If this landed in Spam, tap <b>“Not spam”</b> so our reminders reach you before special days.</p>
<p style="margin:0;font-size:12px;color:#637189">Don’t want emails from us? <a href="${escape(p.unsubscribe)}" style="color:#637189">Turn them off</a>. · ${escape(site)}</p>
</div></body></html>`;
  return { subject, text, html };
}

/** Who still gets the one-time hello: signed in before it, an email, no pass, not turned off, not sent yet. */
async function announcementList(now: number, reminders: Record<string, Reminder>, accounts: Record<string, Parameters<typeof statusOf>[0]>) {
  if (now >= ANNOUNCEMENT.endsAt) return [];
  const done = ((await db(`announcements/${ANNOUNCEMENT.id}`, "GET")) ?? {}) as Record<string, number>;
  return Object.entries(accounts)
    .filter(([uid, a]) => a && (a.createdAt || 0) < ANNOUNCEMENT.signedInBefore && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email || "")
      && !done[uid] && reminders[uid]?.on !== false && statusOf(a, now).source !== "pass")
    .sort(([, a], [, b]) => (a.createdAt || 0) - (b.createdAt || 0))
    .map(([uid, a]) => ({ uid, email: a.email }));
}

/**
 * The reminder list, plus a "yes" for anyone who signed up since the box existed but whose answer never reached us
 * (it waits in the browser during sign-in, and some phone browsers lose it). The box starts ticked, so "yes" is what
 * they saw; it counts from when they signed up and is saved the first time we email them. Everyone who signed up
 * before the box got the one-time hello instead, so they're left out.
 */
export function withMissingAnswers(reminders: Record<string, Reminder>, accounts: Record<string, Account>) {
  const all = { ...reminders };
  for (const [uid, a] of Object.entries(accounts))
    if (!all[uid] && a?.email && (a.createdAt || 0) >= ANNOUNCEMENT.signedInBefore) all[uid] = { on: true, email: a.email, at: a.createdAt || 0 };
  return all;
}

/* ---------- The daily run ---------- */

/**
 * The most we ever send in a day. A personal Gmail allows about 500 emails per rolling 24 hours (going over blocks
 * all sending from it, personal mail included, for up to a day), so 100 stay free for your own mail.
 * REMINDER_DAILY_LIMIT can set it lower.
 */
export const GMAIL_SAFE_MAX = 400;
/** Never fewer than this a day, so a small list goes out in one go. */
export const DAILY_FLOOR = 150;

/**
 * How many to send today, from how many people we remind: the steady rate their gaps need (free every 14 days, paid
 * every 30), with half again on top so a bunch who signed up together catch up in a few days, kept between the floor
 * and the Gmail-safe maximum. E.g. 600 free → 150/day; 2,100 → 225/day; 4,000+ → 400/day (the most Gmail allows us).
 */
export function dailyCap(free: number, paid: number, max = Number(process.env.REMINDER_DAILY_LIMIT) || GMAIL_SAFE_MAX) {
  const ceiling = Math.min(GMAIL_SAFE_MAX, Math.max(1, max));
  const steady = free / (FREE_EVERY / DAY) + paid / (PAID_EVERY / DAY);
  return Math.min(ceiling, Math.max(DAILY_FLOOR, Math.ceil(steady * 1.5)));
}

/** Today's date in Manila (where the runs happen in the morning), the key for today's count. */
const manilaDay = (now: number) => new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);

type Account = Parameters<typeof statusOf>[0];

/**
 * One run (Vercel Cron starts it twice each morning, see vercel.json): emails everyone due, longest-waiting first,
 * then the one-time hello, until today's cap (shared by both runs through `reminderDays/{date}`) or `budgetMs` runs
 * out; the rest go next run. `dryRun` works out the numbers without sending anything.
 */
export async function sendDueReminders({ now = Date.now(), budgetMs = 240_000, dryRun = false } = {}) {
  const user = process.env.GMAIL_USER?.trim() || "mythicalxenon12@gmail.com";
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "") || "";
  if (!pass && !dryRun) return { sent: 0, due: 0, announced: 0, announceLeft: 0, failed: 0, skipped: "GMAIL_APP_PASSWORD is not set" };

  // Everyone, read once: who said yes, and each account (to tell paid from free without a read per person).
  const [saved, accounts] = await Promise.all([
    db("reminders", "GET").then(v => (v ?? {}) as Record<string, Reminder>),
    db("accounts", "GET").then(v => (v ?? {}) as Record<string, Account>),
  ]);
  const all = withMissingAnswers(saved, accounts);
  const isPaid = (uid: string) => Boolean(accounts[uid] && statusOf(accounts[uid], now).source === "pass");
  const subscribed = Object.entries(all).filter(([, r]) => r?.on);
  const paidCount = subscribed.filter(([uid]) => isPaid(uid)).length;
  const cap = dailyCap(subscribed.length - paidCount, paidCount);

  const day = manilaDay(now);
  const sentToday = Number(await db(`reminderDays/${day}`, "GET")) || 0;
  let room = Math.max(0, cap - sentToday);

  const due = subscribed
    .map(([uid, r]) => ({ uid, r, paid: isPaid(uid) }))
    .filter(({ r, paid }) => isDue(r, paid, now))
    .sort((a, b) => Math.max(a.r.at || 0, a.r.sentAt || 0) - Math.max(b.r.at || 0, b.r.sentAt || 0));
  const hello = await announcementList(now, all, accounts);

  const transport = dryRun ? null : nodemailer.createTransport({ service: "gmail", pool: true, maxConnections: 1, auth: { user, pass } });
  let sent = 0, announced = 0, failed = 0;
  const canSend = () => room > 0 && Date.now() - now <= budgetMs && !(failed >= 3 && sent + announced === 0);
  /** Sends one email and counts it against today; false if Gmail refused it. */
  const deliver = async (to: string, uid: string, make: (unsubscribe: string) => { subject: string; text: string; html: string }) => {
    const link = await unsubscribeUrl(uid);
    const mail = make(link);
    try {
      await transport!.sendMail({
        from: { name: SITE_NAME, address: user }, to, subject: mail.subject, text: mail.text, html: mail.html,
        headers: { "List-Unsubscribe": `<${link}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      });
      room--;
      await db("reminderDays", "PATCH", { [day]: cap - room });
      return true;
    } catch {
      failed++; // after 3 failures with nothing sent, the login or Gmail itself is failing: stop, try next run
      return false;
    }
  };

  try {
    for (const { uid, r, paid } of transport ? due : []) {
      if (!canSend()) break;
      if (await deliver(r.email, uid, unsubscribe => reminderEmail({ paid, now, unsubscribe }))) {
        await db(reminderPath(uid), "PATCH", saved[uid] ? { sentAt: Date.now() } : { ...r, sentAt: Date.now() });
        sent++;
      }
    }
    for (const { uid, email } of transport ? hello : []) {
      if (!canSend()) break;
      if (await deliver(email, uid, unsubscribe => announcementEmail({ now, unsubscribe }))) {
        await db(`announcements/${ANNOUNCEMENT.id}`, "PATCH", { [uid]: Date.now() });
        announced++;
      }
    }
  } finally {
    transport?.close();
  }
  return {
    cap, sentToday: cap - room, subscribers: subscribed.length, paid: paidCount,
    due: due.length, sent, announceLeft: hello.length - announced, announced, failed,
  };
}

/* ---------- One-time Christmas broadcast (respects unsubscribes, dedupes emails & obeys Gmail's 400/day safe cap) ---------- */

export const CHRISTMAS_BROADCAST_ID = "christmas-2026";

export function christmasEmail(p: { paid: boolean; unsubscribe: string }) {
  const site = SITE_URL.replace(/^https?:\/\//, "");
  const subject = "🎄 Merry Christmas from Aphrodite — send a 3D Christmas gift tonight";
  const action = p.paid
    ? "Your pass is active and ready — grow a 3D Christmas gift and send it in seconds."
    : "Holiday sale live now — grow a 3D Christmas tree, snowy village, or glowing bouquet from your own words and send it with a love note by link.";
  const text = [
    "Merry Christmas! 🎄✨",
    "",
    "Send someone you love a magical 3D Christmas gift that opens right in their browser — nothing to download.",
    "New for Christmas: realistic 3D Christmas trees & snowy village houses, flying Santa & reindeer sleigh, glowing green aurora dandelions, and cozy fireplace scenes.",
    "",
    action,
    "",
    `Create a Christmas gift now: ${SITE_URL}`,
    "",
    "If this landed in Spam, tap “Not spam” so you never miss our holiday updates.",
    `Don’t want emails from us? Turn them off: ${p.unsubscribe}`,
    "",
    `— ${SITE_NAME} · ${site}`,
  ].join("\n");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f3f6fb;font-family:Arial,sans-serif;color:#0e1a2e">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:28px;border:1px solid #e2e8f2">
<p style="margin:0 0 6px;font-size:13px;color:#637189">${escape(SITE_NAME)} · Merry Christmas</p>
<h1 style="margin:0 0 14px;font-size:24px;color:#132a52">Merry Christmas! Send a 3D gift tonight 🎄</h1>
<p style="margin:0 0 10px;font-size:15px;line-height:1.6">Surprise someone special with a custom <b>3D Christmas gift</b> &amp; love note that opens right in their browser — nothing to download.</p>
<p style="margin:0 0 12px;font-size:14.5px;line-height:1.6;color:#2c3b54">New this Christmas: <b>3D Christmas trees &amp; snowy alpine village houses</b>, <b>flying Santa &amp; reindeer sleigh</b>, <b>glowing aurora dandelions</b>, and cozy fireplace worlds.</p>
<p style="margin:0 0 22px;font-size:15px;line-height:1.6">${escape(action)}</p>
<p style="margin:0 0 26px"><a href="${escape(SITE_URL)}" style="display:inline-block;background:#1d3a6e;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:bold">Send a Christmas gift</a></p>
<p style="margin:0 0 6px;font-size:12px;color:#637189">If this landed in Spam, tap <b>“Not spam”</b> so our reminders reach your inbox.</p>
<p style="margin:0;font-size:12px;color:#637189">Don’t want emails from us? <a href="${escape(p.unsubscribe)}" style="color:#637189">Turn them off</a>. · ${escape(site)}</p>
</div></body></html>`;
  return { subject, text, html };
}

/**
 * Builds the deduplicated list of non-unsubscribed recipients for a one-time holiday broadcast.
 * Strictly skips anyone who turned reminders off (`reminders[uid].on === false`) and anyone already sent this campaign.
 */
export function collectBroadcastRecipients(
  reminders: Record<string, Reminder>,
  accounts: Record<string, Account>,
  alreadySent: Record<string, number> = {},
) {
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const uids = [...new Set([...Object.keys(accounts), ...Object.keys(reminders)])];
  const blockedEmails = new Set<string>();
  for (const uid of uids) {
    const rawEmail = (reminders[uid]?.email || accounts[uid]?.email || "").trim().toLowerCase();
    if (!rawEmail) continue;
    if (reminders[uid]?.on === false || alreadySent[uid]) blockedEmails.add(rawEmail);
  }
  const seenEmails = new Set<string>();
  const list: Array<{ uid: string; email: string; createdAt: number }> = [];

  for (const uid of uids) {
    if (reminders[uid]?.on === false || alreadySent[uid]) continue;
    const rawEmail = (reminders[uid]?.email || accounts[uid]?.email || "").trim();
    if (!emailRe.test(rawEmail)) continue;
    const key = rawEmail.toLowerCase();
    if (blockedEmails.has(key) || seenEmails.has(key)) continue;
    seenEmails.add(key);
    list.push({ uid, email: rawEmail, createdAt: accounts[uid]?.createdAt || reminders[uid]?.at || 0 });
  }
  return list.sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Force-notifies every non-unsubscribed user with the Christmas greeting, idempotently tracked under
 * `announcements/{campaignId}` so re-running continues cleanly without ever double-emailing anyone or exceeding Gmail's 400/day safe cap.
 */
export async function sendChristmasBroadcast({
  now = Date.now(),
  budgetMs = 240_000,
  dryRun = false,
  campaignId = CHRISTMAS_BROADCAST_ID,
} = {}) {
  const user = process.env.GMAIL_USER?.trim() || "mythicalxenon12@gmail.com";
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "") || "";
  if (!pass && !dryRun) {
    return { campaignId, cap: GMAIL_SAFE_MAX, sentToday: 0, eligible: 0, alreadySent: 0, sent: 0, left: 0, failed: 0, skipped: "GMAIL_APP_PASSWORD is not set" };
  }

  const [saved, accounts, done] = await Promise.all([
    db("reminders", "GET").then(v => (v ?? {}) as Record<string, Reminder>),
    db("accounts", "GET").then(v => (v ?? {}) as Record<string, Account>),
    db(`announcements/${campaignId}`, "GET").then(v => (v ?? {}) as Record<string, number>),
  ]);

  const isPaid = (uid: string) => Boolean(accounts[uid] && statusOf(accounts[uid], now).source === "pass");
  const recipients = collectBroadcastRecipients(saved, accounts, done);
  const day = manilaDay(now);
  const sentToday = Number(await db(`reminderDays/${day}`, "GET")) || 0;
  const cap = Math.min(GMAIL_SAFE_MAX, Math.max(1, Number(process.env.REMINDER_DAILY_LIMIT) || GMAIL_SAFE_MAX));
  let room = Math.max(0, cap - sentToday);

  const transport = dryRun
    ? null
    : nodemailer.createTransport({
        service: "gmail",
        pool: true,
        maxConnections: 1,
        rateDelta: 1000,
        rateLimit: 2,
        auth: { user, pass },
      });

  let sent = 0, failed = 0;
  const startedAt = Date.now();
  const canSend = () => room > 0 && Date.now() - startedAt <= budgetMs && !(failed >= 5 && sent === 0);

  try {
    for (const { uid, email } of transport ? recipients : []) {
      if (!canSend()) break;
      const link = await unsubscribeUrl(uid);
      const mail = christmasEmail({ paid: isPaid(uid), unsubscribe: link });
      try {
        await transport!.sendMail({
          from: { name: SITE_NAME, address: user },
          to: email,
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          headers: { "List-Unsubscribe": `<${link}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        });
        room--;
        sent++;
        await db("reminderDays", "PATCH", { [day]: cap - room });
        await db(`announcements/${campaignId}`, "PATCH", { [uid]: Date.now() });
        if (saved[uid]?.on) {
          await db(reminderPath(uid), "PATCH", { sentAt: Date.now() });
        }
      } catch {
        failed++;
      }
    }
  } finally {
    transport?.close();
  }

  return {
    campaignId,
    cap,
    sentToday: cap - room,
    alreadySent: Object.keys(done).length,
    eligible: recipients.length,
    sent,
    left: Math.max(0, recipients.length - sent),
    failed,
  };
}
