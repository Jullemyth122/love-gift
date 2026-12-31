// Server only. Owner-only account & stacked-pass inspector, pass editor, and Gmail notification sender for /admin.
import nodemailer from "nodemailer";
import { getGoogleAccessToken } from "./google-auth.ts";
import { grantPass, statusOf } from "./accounts.ts";
import { cleanGiftId } from "./gift-store.ts";
import { ValidationError } from "./manual-qr.ts";
import { ADMIN_EMAIL } from "../manual-qr.ts";
import { isPlanId, PLANS, planMs, type PlanId, type TierId } from "../plans.ts";
import { SITE_NAME, SITE_URL } from "../site.ts";

const NO_RECORD = "null_etag";
const dbUrl = () =>
  (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "https://aphrodite-fafe0-default-rtdb.firebaseio.com").replace(/\/$/, "");

type StoredPass = { plan: PlanId; until: number; grantedAt?: number };
type StoredUsage = { since: number; count: number };
type StoredAccount = {
  email?: string;
  createdAt?: number;
  trialEndsAt?: number;
  passUntil?: number;
  lastPassGrantedAt?: number;
  passes?: StoredPass[];
  usage?: StoredUsage;
  gifts?: Record<string, number>;
  priceNoticeSeenAt?: number;
  adminEditedAt?: number;
  adminEditedBy?: string;
};
type StoredClaim = {
  uid?: string;
  plan?: string;
  provider?: string;
  ref?: string;
  amount?: string;
  createdAt?: number;
};

export interface AdminPassEntry {
  plan: PlanId;
  until: number;
  grantedAt: number;
  active: boolean;
}

export interface AdminClaimEntry {
  id: string;
  plan: PlanId | string;
  provider: string;
  ref: string;
  amount: string;
  createdAt: number;
}

export interface AdminAccountRow {
  uid: string;
  email: string;
  createdAt: number;
  passUntil: number;
  lastPassGrantedAt: number;
  active: boolean;
  tier: TierId | null;
  sendsLeft: number;
  sendLimit: number;
  perDays: number;
  sendsResetAt: number;
  canSend: boolean;
  usageCount: number;
  usageSince: number;
  giftsSent: number;
  passCount: number;
  activePassCount: number;
  stacked: boolean;
  passes: AdminPassEntry[];
  claims: AdminClaimEntry[];
  adminEditedAt?: number;
  adminEditedBy?: string;
}

export interface AdminAccountCounts {
  total: number;
  paidActive: number;
  paidEver: number;
  paidExpired: number;
  stacked: number;
  quotaExhausted: number;
}

export interface AdminPaymentRow {
  id: string;
  uid: string;
  email: string;
  provider: string;
  plan: PlanId | string;
  ref: string;
  amount: string;
  createdAt: number;
  accountActive: boolean;
  accountTier: TierId | null;
  accountPassUntil: number;
  accountSendsLeft: number;
  accountSendLimit: number;
  accountStacked: boolean;
}

export interface AdminPaymentCounts {
  all: number;
  integrated: number;
  polar: number;
  paymongo: number;
  paypal: number;
  hitpay: number;
  admin: number;
  manualQr: number;
}

async function readDb<T>(path: string): Promise<{ value: T | null; etag: string }> {
  const res = await fetch(`${dbUrl()}/${path}.json`, {
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "X-Firebase-ETag": "true" },
  });
  if (!res.ok) throw new Error(`Admin accounts database read failed (${res.status})`);
  return { value: (await res.json()) as T | null, etag: res.headers.get("etag") || NO_RECORD };
}

async function writeDbIf(path: string, etag: string, value: unknown): Promise<boolean> {
  const res = await fetch(`${dbUrl()}/${path}.json`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json", "if-match": etag },
    body: JSON.stringify(value),
  });
  if (res.status === 412) return false;
  if (!res.ok) throw new Error(`Admin accounts database write failed (${res.status})`);
  return true;
}

async function removeDb(path: string): Promise<void> {
  await fetch(`${dbUrl()}/${path}.json`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}` },
  });
}

function toAccountRow(uid: string, raw: StoredAccount, claims: AdminClaimEntry[], now: number): AdminAccountRow {
  const normalized = {
    email: raw.email || "",
    createdAt: Number(raw.createdAt || 0),
    trialEndsAt: Number(raw.trialEndsAt || 0),
    passUntil: Number(raw.passUntil || 0),
    lastPassGrantedAt: raw.lastPassGrantedAt ? Number(raw.lastPassGrantedAt) : undefined,
    passes: Array.isArray(raw.passes) ? raw.passes.filter(p => p && isPlanId(p.plan) && typeof p.until === "number") : undefined,
    usage: raw.usage && typeof raw.usage.count === "number" && typeof raw.usage.since === "number" ? raw.usage : undefined,
    priceNoticeSeenAt: raw.priceNoticeSeenAt,
  };
  const status = statusOf(normalized, now);
  const passes: AdminPassEntry[] = (normalized.passes ?? []).map(p => ({
    plan: p.plan,
    until: p.until,
    grantedAt: Number(p.grantedAt || 0),
    active: p.until > now,
  }));
  const sortedClaims = [...claims].sort((a, b) => b.createdAt - a.createdAt);
  const activePassCount = passes.filter(p => p.active).length;
  const passCount = passes.length;
  const stacked = passCount >= 2 || sortedClaims.length >= 2;
  const giftsSent = raw.gifts && typeof raw.gifts === "object" ? Object.keys(raw.gifts).length : 0;

  return {
    uid,
    email: normalized.email,
    createdAt: normalized.createdAt,
    passUntil: normalized.passUntil,
    lastPassGrantedAt: normalized.lastPassGrantedAt || 0,
    active: status.active,
    tier: status.tier,
    sendsLeft: status.sendsLeft,
    sendLimit: status.sendLimit,
    perDays: status.perDays,
    sendsResetAt: status.sendsResetAt,
    canSend: status.canSend,
    usageCount: normalized.usage?.count || 0,
    usageSince: normalized.usage?.since || 0,
    giftsSent,
    passCount,
    activePassCount,
    stacked,
    passes,
    claims: sortedClaims,
    adminEditedAt: raw.adminEditedAt,
    adminEditedBy: raw.adminEditedBy,
  };
}

/** Lists all user accounts, their pass stack, and the full payment ledger for the owner /admin console. */
export async function listAdminAccounts(now = Date.now()): Promise<{
  accounts: AdminAccountRow[];
  counts: AdminAccountCounts;
  payments: AdminPaymentRow[];
  paymentCounts: AdminPaymentCounts;
}> {
  const [{ value: accountsMap }, { value: claimsMap }] = await Promise.all([
    readDb<Record<string, StoredAccount>>("accounts"),
    readDb<Record<string, StoredClaim>>("passClaims"),
  ]);

  const claimsByUid = new Map<string, AdminClaimEntry[]>();
  for (const [id, c] of Object.entries(claimsMap || {})) {
    if (!c || !c.uid) continue;
    const list = claimsByUid.get(c.uid) || [];
    list.push({
      id,
      plan: c.plan || "month",
      provider: c.provider || "unknown",
      ref: c.ref || id,
      amount: c.amount || "",
      createdAt: Number(c.createdAt || 0),
    });
    claimsByUid.set(c.uid, list);
  }

  const rows: AdminAccountRow[] = Object.entries(accountsMap || {})
    .filter(([, acc]) => Boolean(acc && typeof acc === "object"))
    .map(([uid, acc]) => toAccountRow(uid, acc, claimsByUid.get(uid) || [], now));

  rows.sort((a, b) => {
    // Surface stacked & active paid accounts first, then expired paid, then newest activity.
    if (a.stacked !== b.stacked) return a.stacked ? -1 : 1;
    if (a.active !== b.active) return a.active ? -1 : 1;
    const aPaidEver = a.passUntil > 0 || a.claims.length > 0;
    const bPaidEver = b.passUntil > 0 || b.claims.length > 0;
    if (aPaidEver !== bPaidEver) return aPaidEver ? -1 : 1;
    const aRecent = Math.max(a.lastPassGrantedAt, a.passUntil, a.createdAt);
    const bRecent = Math.max(b.lastPassGrantedAt, b.passUntil, b.createdAt);
    return bRecent - aRecent;
  });

  const rowByUid = new Map(rows.map(r => [r.uid, r]));

  const payments: AdminPaymentRow[] = Object.entries(claimsMap || {})
    .filter(([, c]) => Boolean(c && typeof c === "object"))
    .map(([id, c]) => {
      const uid = String(c.uid || "");
      const row = rowByUid.get(uid);
      return {
        id,
        uid,
        email: row?.email || "",
        provider: String(c.provider || "unknown").toLowerCase(),
        plan: c.plan || "month",
        ref: String(c.ref || id),
        amount: String(c.amount || ""),
        createdAt: Number(c.createdAt || 0),
        accountActive: Boolean(row?.active && row.tier && row.tier !== "trial"),
        accountTier: row?.tier ?? null,
        accountPassUntil: row?.passUntil ?? 0,
        accountSendsLeft: row?.sendsLeft ?? 0,
        accountSendLimit: row?.sendLimit ?? 0,
        accountStacked: Boolean(row?.stacked),
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);

  const paidActive = rows.filter(r => r.active && r.tier && r.tier !== "trial").length;
  const paidEver = rows.filter(r => r.passUntil > 0 || r.claims.length > 0).length;
  const paidExpired = rows.filter(r => (r.passUntil > 0 || r.claims.length > 0) && !(r.active && r.tier && r.tier !== "trial")).length;

  const counts: AdminAccountCounts = {
    total: rows.length,
    paidActive,
    paidEver,
    paidExpired,
    stacked: rows.filter(r => r.stacked).length,
    quotaExhausted: rows.filter(r => r.active && r.tier && r.tier !== "trial" && !r.canSend).length,
  };

  const paymentCounts: AdminPaymentCounts = {
    all: payments.length,
    integrated: payments.filter(p => p.provider !== "manual_qr").length,
    polar: payments.filter(p => p.provider === "polar").length,
    paymongo: payments.filter(p => p.provider === "paymongo").length,
    paypal: payments.filter(p => p.provider === "paypal").length,
    hitpay: payments.filter(p => p.provider === "hitpay").length,
    admin: payments.filter(p => p.provider === "admin").length,
    manualQr: payments.filter(p => p.provider === "manual_qr").length,
  };

  return { accounts: rows, counts, payments, paymentCounts };
}

async function readSingleAccountRow(uid: string): Promise<AdminAccountRow> {
  const safeUid = cleanGiftId(uid);
  const [{ value: acc }, { value: claimsMap }] = await Promise.all([
    readDb<StoredAccount>(`accounts/${encodeURIComponent(safeUid)}`),
    readDb<Record<string, StoredClaim>>("passClaims"),
  ]);
  if (!acc) throw new ValidationError("Account not found.");
  const claims: AdminClaimEntry[] = Object.entries(claimsMap || {})
    .filter(([, c]) => c && c.uid === safeUid)
    .map(([id, c]) => ({
      id,
      plan: c.plan || "month",
      provider: c.provider || "unknown",
      ref: c.ref || id,
      amount: c.amount || "",
      createdAt: Number(c.createdAt || 0),
    }));
  return toAccountRow(safeUid, acc, claims, Date.now());
}

/** Immediately refills an account's gift send quota by clearing usage and updating lastPassGrantedAt. */
export async function adminRefillAccountSends(uid: string, adminEmail: string): Promise<AdminAccountRow> {
  const safeUid = cleanGiftId(uid);
  if (!safeUid) throw new ValidationError("Missing account UID.");
  const path = `accounts/${encodeURIComponent(safeUid)}`;

  for (let attempt = 0; attempt < 5; attempt++) {
    const { value, etag } = await readDb<StoredAccount>(path);
    if (!value) throw new ValidationError("Account not found.");
    const now = Date.now();
    const { usage: _dropped, ...rest } = value;
    const next: StoredAccount = {
      ...rest,
      lastPassGrantedAt: now,
      adminEditedAt: now,
      adminEditedBy: adminEmail,
    };
    if (await writeDbIf(path, etag, next)) {
      await removeDb(`${path}/usage`).catch(() => {});
      return readSingleAccountRow(safeUid);
    }
  }
  throw new Error("Could not refill sends right now. Please try again.");
}

/** Stacks a new pass onto an account (same atomic logic as paid passes, immediately refilling sends). */
export async function adminStackPass(uid: string, plan: unknown, adminEmail: string): Promise<AdminAccountRow> {
  const safeUid = cleanGiftId(uid);
  if (!safeUid) throw new ValidationError("Missing account UID.");
  if (!isPlanId(String(plan || ""))) throw new ValidationError("Choose a valid pass plan (month, quarter, year, or lifetime).");
  const planId = String(plan) as PlanId;
  const ref = `ADM-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  await grantPass({
    uid: safeUid,
    plan: planId,
    provider: "admin",
    ref,
    amount: `Admin (${adminEmail}) · ${PLANS[planId].label}`,
  });
  return readSingleAccountRow(safeUid);
}

/** Directly edits an account's active pass tier, expiry date, and optionally refills send quota. */
export async function adminEditAccountPass(params: {
  uid: string;
  tier: unknown;
  passUntil?: number | null;
  refillSends?: boolean;
  adminEmail: string;
}): Promise<AdminAccountRow> {
  const safeUid = cleanGiftId(params.uid);
  if (!safeUid) throw new ValidationError("Missing account UID.");
  const tierRaw = String(params.tier || "").trim();
  if (tierRaw !== "none" && !isPlanId(tierRaw)) {
    throw new ValidationError("Tier must be month, quarter, year, lifetime, or none.");
  }

  const path = `accounts/${encodeURIComponent(safeUid)}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const { value, etag } = await readDb<StoredAccount>(path);
    if (!value) throw new ValidationError("Account not found.");
    const now = Date.now();
    const shouldRefill = params.refillSends !== false;

    let next: StoredAccount;
    if (tierRaw === "none") {
      const { usage: _dropped, passes: _oldPasses, ...rest } = value;
      next = {
        ...rest,
        passUntil: 0,
        lastPassGrantedAt: now,
        adminEditedAt: now,
        adminEditedBy: params.adminEmail,
      };
    } else {
      const planId = tierRaw as PlanId;
      let targetUntil: number;
      if (planId === "lifetime") {
        targetUntil = Math.max(now + planMs("lifetime"), Number(params.passUntil || 0));
      } else if (typeof params.passUntil === "number" && Number.isFinite(params.passUntil) && params.passUntil > now) {
        targetUntil = Math.round(params.passUntil);
      } else {
        targetUntil = now + planMs(planId);
      }

      // Preserve ended historical passes, replace active passes with the edited pass entry so the chosen tier/expiry wins cleanly.
      const historical = (Array.isArray(value.passes) ? value.passes : []).filter(p => p && p.until <= now);
      const updatedPasses: StoredPass[] = [...historical, { plan: planId, until: targetUntil, grantedAt: now }];
      const { usage: oldUsage, ...rest } = value;
      next = {
        ...rest,
        passUntil: targetUntil,
        passes: updatedPasses,
        lastPassGrantedAt: shouldRefill ? now : value.lastPassGrantedAt,
        ...(shouldRefill ? {} : oldUsage ? { usage: oldUsage } : {}),
        priceNoticeSeenAt: value.priceNoticeSeenAt ?? now,
        adminEditedAt: now,
        adminEditedBy: params.adminEmail,
      };
    }

    if (await writeDbIf(path, etag, next)) {
      if (shouldRefill || tierRaw === "none") {
        await removeDb(`${path}/usage`).catch(() => {});
      }
      return readSingleAccountRow(safeUid);
    }
  }
  throw new Error("Could not update account pass. Please try again.");
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Sends a clean English pass-ready / quota-refilled email to a buyer via the owner's configured Gmail SMTP. */
export async function adminEmailAccountUser(params: {
  uid: string;
  customNote?: string;
}): Promise<{ sentTo: string; subject: string }> {
  const row = await readSingleAccountRow(params.uid);
  if (!row.email) throw new ValidationError("This account has no email address on file.");

  const gmailUser = process.env.GMAIL_USER?.trim() || ADMIN_EMAIL;
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "") || "";
  if (!gmailPass) {
    throw new Error("GMAIL_APP_PASSWORD is not configured on this server.");
  }

  const tierName =
    row.tier && row.tier !== "trial" && row.tier in PLANS ? PLANS[row.tier as PlanId].label : "Aphrodite";
  const expiryText =
    row.tier === "lifetime"
      ? "Lifetime (never expires)"
      : row.passUntil > 0
        ? new Date(row.passUntil).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
        : "Active";

  const extraNote = String(params.customNote || "").trim().slice(0, 600);
  const subject = `💐 Your Aphrodite pass & ${row.sendsLeft} fresh gift${row.sendsLeft === 1 ? "" : "s"} are ready!`;

  const defaultIntro =
    "Thank you so much for reaching out, and we are really sorry for the trouble! We fixed the issue where your previous gift counter didn't reset automatically when your new pass was activated.";
  const bodyParagraph = extraNote || defaultIntro;

  const textLines = [
    "Hi there,",
    "",
    bodyParagraph,
    "",
    `Your ${tierName} pass is active${row.passUntil > 0 && row.tier !== "lifetime" ? ` until ${expiryText}` : ""}, and all ${row.sendsLeft} of ${row.sendLimit} gifts are unlocked and ready to send right now — no extra payment needed.`,
    "",
    `Just refresh or open Aphrodite here to send your 3D flower gift: ${SITE_URL}`,
    "",
    "Thank you for your patience and for supporting Aphrodite!",
    `— ${SITE_NAME}`,
  ];

  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f3f6fb;font-family:Arial,sans-serif;color:#0e1a2e">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:28px;border:1px solid #dfe7f3">
<p style="margin:0 0 6px;font-size:12px;color:#637189;text-transform:uppercase;letter-spacing:0.8px">${escapeHtml(SITE_NAME)}</p>
<h1 style="margin:0 0 14px;font-size:22px;color:#132a52">Your pass &amp; ${row.sendsLeft} fresh gift${row.sendsLeft === 1 ? "" : "s"} are ready! 💐</h1>
<p style="margin:0 0 14px;font-size:15px;line-height:1.6">${escapeHtml(bodyParagraph)}</p>
<table style="width:100%;border-collapse:collapse;font-size:14px;margin:16px 0 22px;background:#f8fafd;border-radius:10px">
<tr><td style="padding:10px 14px;color:#637189">Active Pass</td><td style="padding:10px 14px;font-weight:bold;text-align:right;color:#132a52">${escapeHtml(tierName)}</td></tr>
<tr><td style="padding:10px 14px;color:#637189">Gifts Ready Now</td><td style="padding:10px 14px;font-weight:bold;text-align:right;color:#177844">${row.sendsLeft} of ${row.sendLimit}</td></tr>
<tr><td style="padding:10px 14px;color:#637189">Valid Until</td><td style="padding:10px 14px;font-weight:bold;text-align:right;color:#132a52">${escapeHtml(expiryText)}</td></tr>
</table>
<p style="margin:0 0 22px;font-size:14.5px;line-height:1.6">Just refresh or open Aphrodite below and you can wrap and send your 3D flower gift right away — no extra payment needed.</p>
<p style="margin:0 0 20px"><a href="${escapeHtml(SITE_URL)}" style="display:inline-block;background:#1d3a6e;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:bold">Open Aphrodite</a></p>
<p style="margin:0;font-size:13px;color:#637189">Thank you for your patience and for supporting ${escapeHtml(SITE_NAME)}!</p>
</div></body></html>`;

  const transport = nodemailer.createTransport({
    service: "gmail",
    auth: { user: gmailUser, pass: gmailPass },
  });
  try {
    await transport.sendMail({
      from: { name: SITE_NAME, address: gmailUser },
      to: row.email,
      subject,
      text: textLines.join("\n"),
      html,
    });
  } finally {
    transport.close();
  }

  return { sentTo: row.email, subject };
}
