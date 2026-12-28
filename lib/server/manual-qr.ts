// Server only. Manual QR (GCash / GoTyme Bank / MariBank) text-only receipt verification queue,
// duplicate-reference lock, mythicalxenon12@gmail.com-only admin approval, atomic pass granting, and Gmail alerts.
import crypto from "node:crypto";
import nodemailer from "nodemailer";
import { getGoogleAccessToken } from "./google-auth.ts";
import { AuthError, grantPass, verifyUser } from "./accounts.ts";
import { cleanGiftId } from "./gift-store.ts";
import { activePlanCentavos, isPlanId, PLANS, type AccountStatus, type PlanId } from "../plans.ts";
import {
  ADMIN_EMAIL,
  formatPhpCentavos,
  formatTransferDateTime,
  isManualQrChannel,
  normalizeReferenceNumber,
  parsePhpToCentavos,
  QR_CHANNEL_MAP,
  type ManualQrChannel,
  type ManualQrOrder,
} from "../manual-qr.ts";
import { SITE_NAME, SITE_URL } from "../site.ts";

export class ForbiddenError extends Error {}
export class ConflictError extends Error {}
export class ValidationError extends Error {}

const NO_RECORD = "null_etag";
const dbUrl = () =>
  (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "https://aphrodite-fafe0-default-rtdb.firebaseio.com").replace(/\/$/, "");

export function adminEmail(): string {
  return (process.env.ADMIN_EMAIL?.trim() || ADMIN_EMAIL).toLowerCase();
}

export function isAdminIdentity(user: { email: string; emailVerified?: boolean }): boolean {
  return Boolean(user.emailVerified && user.email.trim().toLowerCase() === adminEmail());
}

/** Strictly allows ONLY the verified admin Google account (`mythicalxenon12@gmail.com`). */
export async function verifyAdmin(request: Request): Promise<{ uid: string; email: string }> {
  const user = await verifyUser(request);
  if (!isAdminIdentity(user)) {
    throw new ForbiddenError("Admin access is restricted to the Aphrodite owner account.");
  }
  return { uid: user.uid, email: user.email };
}

async function readDb<T>(path: string): Promise<{ value: T | null; etag: string }> {
  const res = await fetch(`${dbUrl()}/${path}.json`, {
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "X-Firebase-ETag": "true" },
  });
  if (!res.ok) throw new Error(`Manual QR database read failed (${res.status})`);
  return { value: (await res.json()) as T | null, etag: res.headers.get("etag") || NO_RECORD };
}

async function writeDbIf(path: string, etag: string, value: unknown): Promise<boolean> {
  const res = await fetch(`${dbUrl()}/${path}.json`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json", "if-match": etag },
    body: JSON.stringify(value),
  });
  if (res.status === 412) return false;
  if (!res.ok) throw new Error(`Manual QR database write failed (${res.status})`);
  return true;
}

async function patchDb(path: string, value: unknown): Promise<void> {
  const res = await fetch(`${dbUrl()}/${path}.json`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify(value),
  });
  if (!res.ok) throw new Error(`Manual QR database patch failed (${res.status})`);
}

async function removeDb(path: string): Promise<void> {
  await fetch(`${dbUrl()}/${path}.json`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}` },
  });
}

function makeOrderId(): string {
  const bytes = crypto.randomBytes(5);
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let suffix = "";
  for (let i = 0; i < bytes.length; i++) suffix += alphabet[bytes[i] % alphabet.length];
  return `MQR-${suffix}`;
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

async function sendNotificationMail(to: string, subject: string, text: string, html: string) {
  const user = process.env.GMAIL_USER?.trim() || ADMIN_EMAIL;
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "") || "";
  if (!pass || !to) return;
  const transport = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
  try {
    await transport.sendMail({ from: { name: SITE_NAME, address: user }, to, subject, text, html });
  } catch {
    // Non-blocking: receipt submission / approval still succeeds even if Gmail rate-limits.
  } finally {
    transport.close();
  }
}

export interface SubmitManualQrInput {
  uid: string;
  email: string;
  plan: unknown;
  channel: unknown;
  senderName: unknown;
  referenceNumber: unknown;
  amountSent: unknown;
  transferDateTime: unknown;
  expectedCentavos?: unknown;
}

/**
 * Validates and submits a text-only Direct QR receipt proof (no images stored!).
 * Enforces an atomic unique lock on `normalizedRef` so no receipt reference can ever be reused.
 */
export async function submitManualQrOrder(input: SubmitManualQrInput): Promise<ManualQrOrder> {
  if (!isPlanId(input.plan)) throw new ValidationError("Please choose a valid pass plan.");
  if (!isManualQrChannel(input.channel)) throw new ValidationError("Please choose GCash, GoTyme Bank, or MariBank.");

  const senderName = String(input.senderName || "").trim().replace(/\s+/g, " ");
  if (senderName.length < 2 || senderName.length > 80) {
    throw new ValidationError("Please enter the sender name shown on your bank or e-wallet receipt.");
  }

  const rawRef = String(input.referenceNumber || "").trim();
  const normalizedRef = normalizeReferenceNumber(rawRef);
  if (normalizedRef.length < 6 || normalizedRef.length > 40) {
    throw new ValidationError("Please enter a valid receipt reference number (at least 6 letters/digits).");
  }

  const amountSentCentavos = parsePhpToCentavos(input.amountSent);
  if (!amountSentCentavos || amountSentCentavos < 100 || amountSentCentavos > 10_000_000) {
    throw new ValidationError("Please enter the exact peso amount you sent (e.g. 192.94).");
  }

  const transferDateTime = String(input.transferDateTime || "").trim().slice(0, 40);
  if (transferDateTime.length < 8) {
    throw new ValidationError("Please enter the date and time shown on your payment receipt.");
  }

  const plan: PlanId = input.plan;
  const channel: ManualQrChannel = input.channel;

  // Validate expected amount: accept the active plan's PHP base (or live FX PHP within reasonable bounds) + 0..99 centavo tag.
  const baseCentavos = activePlanCentavos(plan);
  const floorCentavos = Math.max(5000, Math.round(baseCentavos * 0.85));
  const ceilingCentavos = Math.round(baseCentavos * 1.25) + 99;
  const requested = Number(input.expectedCentavos);
  const expectedCentavos =
    Number.isFinite(requested) && Number.isInteger(requested) && requested >= floorCentavos && requested <= ceilingCentavos
      ? requested
      : baseCentavos;

  const orderId = makeOrderId();
  const now = Date.now();

  // Atomic duplicate-reference claim: only one submission can ever claim `manualQrRefs/{normalizedRef}`!
  const refPath = `manualQrRefs/${encodeURIComponent(normalizedRef)}`;
  const claimed = await writeDbIf(refPath, NO_RECORD, { orderId, uid: input.uid, createdAt: now });
  if (!claimed) {
    throw new ConflictError("This receipt reference number has already been submitted. If you already paid, check your status below or contact support.");
  }

  const order: ManualQrOrder = {
    orderId,
    uid: input.uid,
    buyerEmail: input.email || "",
    plan,
    channel,
    expectedCentavos,
    amountDisplay: formatPhpCentavos(expectedCentavos),
    amountSentCentavos,
    amountSentDisplay: formatPhpCentavos(amountSentCentavos),
    transferDateTime,
    senderName,
    referenceNumber: rawRef,
    normalizedRef,
    status: "pending_verification",
    createdAt: now,
  };

  try {
    const written = await writeDbIf(`manualQrOrders/${encodeURIComponent(orderId)}`, NO_RECORD, order);
    if (!written) throw new Error("Could not save your receipt. Please try again.");
    await patchDb(`manualQrByUser/${encodeURIComponent(cleanGiftId(input.uid))}`, { [orderId]: now });
  } catch (err) {
    await removeDb(refPath).catch(() => {});
    throw err;
  }

  // Instant admin email alert to mythicalxenon12@gmail.com with 1-click link to /admin!
  const ch = QR_CHANNEL_MAP[channel];
  const adminLink = `${SITE_URL}/admin`;
  const sentDisplay = order.amountSentDisplay || order.amountDisplay;
  const exactMatch = order.amountSentCentavos === order.expectedCentavos;
  const prettyWhen = formatTransferDateTime(order.transferDateTime) || order.transferDateTime || "";
  await sendNotificationMail(
    adminEmail(),
    `💳 New QR Receipt: ${sentDisplay} (${ch.shortLabel}) · Ref ${order.referenceNumber}`,
    [
      `New Direct QR payment submitted on ${SITE_NAME}:`,
      "",
      `Order ID: ${order.orderId}`,
      `Amount Sent: ${sentDisplay}${exactMatch ? " (Exact match)" : ` (Expected ${order.amountDisplay})`}`,
      `Date & Time on Receipt: ${prettyWhen}`,
      `Channel: ${ch.label}`,
      `Pass: ${PLANS[plan].label}`,
      `Sender Name: ${order.senderName}`,
      `Reference No.: ${order.referenceNumber}`,
      `Buyer Account: ${order.buyerEmail || order.uid}`,
      "",
      `Verify & Approve in Admin: ${adminLink}`,
    ].join("\n"),
    `<!doctype html><html><body style="margin:0;padding:24px;background:#f3f6fb;font-family:Arial,sans-serif;color:#0e1a2e">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:26px;border:1px solid #dfe7f3">
<p style="margin:0 0 6px;font-size:12px;color:#5a6b86;text-transform:uppercase;letter-spacing:0.8px">${escapeHtml(SITE_NAME)} · Direct QR Verification</p>
<h1 style="margin:0 0 14px;font-size:22px;color:#132a52">${escapeHtml(sentDisplay)} via ${escapeHtml(ch.label)}</h1>
<table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px">
<tr><td style="padding:6px 0;color:#637189">Order ID</td><td style="padding:6px 0;font-weight:bold;text-align:right">${escapeHtml(order.orderId)}</td></tr>
<tr><td style="padding:6px 0;color:#637189">Amount Sent</td><td style="padding:6px 0;font-weight:bold;text-align:right">${escapeHtml(sentDisplay)} ${exactMatch ? "✅ Exact match" : `⚠️ Expected ${escapeHtml(order.amountDisplay)}`}</td></tr>
<tr><td style="padding:6px 0;color:#637189">Date &amp; Time</td><td style="padding:6px 0;font-weight:bold;text-align:right">${escapeHtml(prettyWhen)}</td></tr>
<tr><td style="padding:6px 0;color:#637189">Pass</td><td style="padding:6px 0;font-weight:bold;text-align:right">${escapeHtml(PLANS[plan].label)}</td></tr>
<tr><td style="padding:6px 0;color:#637189">Sender Name</td><td style="padding:6px 0;font-weight:bold;text-align:right">${escapeHtml(order.senderName)}</td></tr>
<tr><td style="padding:6px 0;color:#637189">Reference No.</td><td style="padding:6px 0;font-weight:bold;font-family:monospace;text-align:right">${escapeHtml(order.referenceNumber)}</td></tr>
<tr><td style="padding:6px 0;color:#637189">Buyer Email</td><td style="padding:6px 0;text-align:right">${escapeHtml(order.buyerEmail || order.uid)}</td></tr>
</table>
<p style="margin:0"><a href="${escapeHtml(adminLink)}" style="display:inline-block;background:#177844;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold">Open Admin Verification</a></p>
</div></body></html>`,
  );

  return order;
}

/** Lists the signed-in buyer's own Manual QR orders (newest first). */
export async function listUserManualQrOrders(uid: string): Promise<ManualQrOrder[]> {
  const { value: index } = await readDb<Record<string, number>>(`manualQrByUser/${encodeURIComponent(cleanGiftId(uid))}`);
  if (!index) return [];
  const ids = Object.entries(index)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10)
    .map(([id]) => id);
  const loaded = await Promise.all(ids.map(id => readDb<ManualQrOrder>(`manualQrOrders/${encodeURIComponent(id)}`).then(r => r.value)));
  return loaded.filter((o): o is ManualQrOrder => Boolean(o && o.uid === uid));
}

/** Admin only: lists all Direct QR receipts newest-first along with status counts. */
export async function listAllManualQrOrders(): Promise<{
  orders: ManualQrOrder[];
  counts: { pending: number; approved: number; rejected: number; total: number };
}> {
  const { value } = await readDb<Record<string, ManualQrOrder>>("manualQrOrders");
  const orders = Object.values(value ?? {})
    .filter((o): o is ManualQrOrder => Boolean(o && o.orderId))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const counts = {
    pending: orders.filter(o => o.status === "pending_verification").length,
    approved: orders.filter(o => o.status === "approved").length,
    rejected: orders.filter(o => o.status === "rejected").length,
    total: orders.length,
  };
  return { orders, counts };
}

/** Admin only: atomically approves a pending receipt, activates the buyer's pass once, and notifies the buyer by email. */
export async function approveManualQrOrder(
  orderId: string,
  reviewerEmail: string,
): Promise<{ order: ManualQrOrder; account: AccountStatus | null }> {
  const cleanId = cleanGiftId(orderId);
  const path = `manualQrOrders/${encodeURIComponent(cleanId)}`;

  let approvedOrder: ManualQrOrder | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const { value, etag } = await readDb<ManualQrOrder>(path);
    if (!value) throw new ValidationError("Receipt order not found.");
    if (value.status === "rejected") throw new ConflictError("This receipt was already rejected.");
    if (value.status === "approved") {
      approvedOrder = value;
      break;
    }
    const next: ManualQrOrder = {
      ...value,
      status: "approved",
      reviewedAt: Date.now(),
      reviewedBy: reviewerEmail,
    };
    if (await writeDbIf(path, etag, next)) {
      approvedOrder = next;
      break;
    }
  }
  if (!approvedOrder) throw new Error("Could not approve this receipt right now. Please try again.");

  // Idempotent pass grant: `grantPass` records `manual_qr:{orderId}` atomically so the pass is granted exactly once!
  const account = await grantPass({
    uid: approvedOrder.uid,
    plan: approvedOrder.plan,
    provider: "manual_qr",
    ref: approvedOrder.orderId,
    amount: approvedOrder.amountDisplay,
  });

  if (approvedOrder.buyerEmail) {
    const planLabel = PLANS[approvedOrder.plan].label;
    await sendNotificationMail(
      approvedOrder.buyerEmail,
      `💐 Your Aphrodite ${planLabel} pass is now active!`,
      [
        `Hi ${approvedOrder.senderName},`,
        "",
        `We verified your Direct QR payment (${approvedOrder.amountDisplay}, Ref ${approvedOrder.referenceNumber}).`,
        `Your Aphrodite ${planLabel} pass is now active on ${approvedOrder.buyerEmail}!`,
        "",
        `Send your 3D flower gift now: ${SITE_URL}`,
        "",
        `— ${SITE_NAME}`,
      ].join("\n"),
      `<!doctype html><html><body style="margin:0;padding:24px;background:#f3f6fb;font-family:Arial,sans-serif;color:#0e1a2e">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:28px;border:1px solid #dfe7f3">
<p style="margin:0 0 6px;font-size:13px;color:#637189">${escapeHtml(SITE_NAME)}</p>
<h1 style="margin:0 0 12px;font-size:23px;color:#132a52">Your ${escapeHtml(planLabel)} pass is active! 💐</h1>
<p style="margin:0 0 12px;font-size:15px;line-height:1.6">We verified your Direct QR payment of <b>${escapeHtml(approvedOrder.amountDisplay)}</b> (Ref: <code>${escapeHtml(approvedOrder.referenceNumber)}</code>).</p>
<p style="margin:0 0 24px;font-size:15px;line-height:1.6">Your pass is now ready on your account — open Aphrodite anytime to create and send your 3D flower gifts.</p>
<p style="margin:0"><a href="${escapeHtml(SITE_URL)}" style="display:inline-block;background:#1d3a6e;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:bold">Open Aphrodite</a></p>
</div></body></html>`,
    );
  }

  return { order: approvedOrder, account };
}

/** Admin only: rejects a pending receipt and releases its reference lock so a buyer who mistyped can resubmit. */
export async function rejectManualQrOrder(orderId: string, reviewerEmail: string, note?: string): Promise<ManualQrOrder> {
  const cleanId = cleanGiftId(orderId);
  const path = `manualQrOrders/${encodeURIComponent(cleanId)}`;
  const cleanNote = String(note || "").trim().slice(0, 180) || "Payment could not be matched. Please double-check your amount and reference number.";

  for (let attempt = 0; attempt < 4; attempt++) {
    const { value, etag } = await readDb<ManualQrOrder>(path);
    if (!value) throw new ValidationError("Receipt order not found.");
    if (value.status === "approved") throw new ConflictError("This receipt was already approved.");
    if (value.status === "rejected") return value;
    const next: ManualQrOrder = {
      ...value,
      status: "rejected",
      reviewedAt: Date.now(),
      reviewedBy: reviewerEmail,
      reviewNote: cleanNote,
    };
    if (await writeDbIf(path, etag, next)) {
      // Release the reference lock ONLY if it still points to this rejected order.
      const refPath = `manualQrRefs/${encodeURIComponent(value.normalizedRef)}`;
      const { value: refRec } = await readDb<{ orderId?: string }>(refPath);
      if (refRec?.orderId === value.orderId) await removeDb(refPath).catch(() => {});
      return next;
    }
  }
  throw new Error("Could not reject this receipt right now. Please try again.");
}

export { AuthError };
