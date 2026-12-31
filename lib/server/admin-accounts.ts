// Server only. Owner-only account & stacked-pass inspector and pass editor for /admin.
import { getGoogleAccessToken } from "./google-auth.ts";
import { grantPass, statusOf } from "./accounts.ts";
import { cleanGiftId } from "./gift-store.ts";
import { ValidationError } from "./manual-qr.ts";
import { isPlanId, PLANS, planMs, type PlanId, type TierId } from "../plans.ts";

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
  stacked: number;
  quotaExhausted: number;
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

/** Lists all user accounts and their pass stack + payment claims for the owner /admin console. */
export async function listAdminAccounts(now = Date.now()): Promise<{ accounts: AdminAccountRow[]; counts: AdminAccountCounts }> {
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
    // Surface stacked & active paid accounts first, then newest activity.
    if (a.stacked !== b.stacked) return a.stacked ? -1 : 1;
    if (a.active !== b.active) return a.active ? -1 : 1;
    const aRecent = Math.max(a.lastPassGrantedAt, a.passUntil > 0 ? a.createdAt : 0, a.createdAt);
    const bRecent = Math.max(b.lastPassGrantedAt, b.passUntil > 0 ? b.createdAt : 0, b.createdAt);
    return bRecent - aRecent;
  });

  const counts: AdminAccountCounts = {
    total: rows.length,
    paidActive: rows.filter(r => r.active && r.tier && r.tier !== "trial").length,
    stacked: rows.filter(r => r.stacked).length,
    quotaExhausted: rows.filter(r => r.active && r.tier && r.tier !== "trial" && !r.canSend).length,
  };

  return { accounts: rows, counts };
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
