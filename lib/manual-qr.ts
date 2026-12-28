// Shared client + server definitions for Direct QR (GCash / GoTyme Bank / MariBank InstaPay)
// manual receipt verification — zero image uploads needed (unique centavo tagging + duplicate-checked reference numbers).
import { activePlanCentavos, PLANS, type PlanId } from "./plans.ts";

export const ADMIN_EMAIL = "mythicalxenon12@gmail.com";

export type ManualQrChannel = "gcash" | "gotyme" | "maribank";
export type ManualQrStatus = "pending_verification" | "approved" | "rejected";

export interface QrChannelInfo {
  id: ManualQrChannel;
  label: string;
  shortLabel: string;
  qrPath: string;
  accountName: string;
  accountHint: string;
  network: string;
}

export const QR_CHANNELS: readonly QrChannelInfo[] = [
  {
    id: "gcash",
    label: "GCash",
    shortLabel: "GCash",
    qrPath: "/qr/gcash.png",
    accountName: "JU**E MY*H V.",
    accountHint: "+63 985 304 ••••",
    network: "GCash · InstaPay / QR Ph",
  },
  {
    id: "gotyme",
    label: "GoTyme Bank",
    shortLabel: "GoTyme",
    qrPath: "/qr/gotyme.png",
    accountName: "JULLE MYTH VICENTILLO",
    accountHint: "GoTyme · ••••••••9647",
    network: "GoTyme · InstaPay / QR Ph (any PH bank/e-wallet)",
  },
  {
    id: "maribank",
    label: "MariBank",
    shortLabel: "MariBank",
    qrPath: "/qr/maribank.png",
    accountName: "JULLE MYTH VICENTILLO",
    accountHint: "MariBank (SeaBank) · ****1461",
    network: "MariBank · InstaPay / QR Ph (any PH bank/e-wallet)",
  },
] as const;

export const QR_CHANNEL_MAP: Readonly<Record<ManualQrChannel, QrChannelInfo>> = {
  gcash: QR_CHANNELS[0],
  gotyme: QR_CHANNELS[1],
  maribank: QR_CHANNELS[2],
};

export function isManualQrChannel(v: unknown): v is ManualQrChannel {
  return v === "gcash" || v === "gotyme" || v === "maribank";
}

export interface ManualQrOrder {
  orderId: string;
  uid: string;
  buyerEmail: string;
  plan: PlanId;
  channel: ManualQrChannel;
  expectedCentavos: number;
  amountDisplay: string;
  /** Exact amount the buyer reported sending on their GCash / GoTyme / MariBank receipt. */
  amountSentCentavos?: number;
  amountSentDisplay?: string;
  /** Date & time shown on the buyer's bank/e-wallet receipt (YYYY-MM-DDTHH:mm or readable local timestamp). */
  transferDateTime?: string;
  senderName: string;
  referenceNumber: string;
  normalizedRef: string;
  status: ManualQrStatus;
  createdAt: number;
  reviewedAt?: number;
  reviewedBy?: string;
  reviewNote?: string;
}

/** Strips spaces, dashes & punctuation so duplicate receipt references are always caught regardless of formatting. */
export function normalizeReferenceNumber(input: string): string {
  return String(input || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/** Generates a clean 1..99 centavo tag so every QR transfer has a unique amount (e.g. ₱192.47) for instant bank-app matching. */
export function centavoTagFromSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 1 + ((h >>> 0) % 99);
}

/** Base whole-peso amount in centavos for a pass (sale price through Dec 31, 2026; regular price from Jan 1, 2027). */
export function basePhpCentavosFor(plan: PlanId, displayedPhpPrice?: string | null): number {
  if (displayedPhpPrice) {
    const digits = Number(String(displayedPhpPrice).replace(/[^0-9.]/g, ""));
    if (Number.isFinite(digits) && digits >= 50) return Math.round(digits) * 100;
  }
  return activePlanCentavos(plan);
}

/** Formats centavos cleanly in Philippine Pesos with exact centavos shown (e.g. 19247 -> "₱192.47"). */
export function formatPhpCentavos(centavos: number): string {
  const pesos = centavos / 100;
  return `₱${pesos.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Parses a buyer-entered peso amount (e.g. "₱192.94", "192.94", "1,025.50") into integer centavos. */
export function parsePhpToCentavos(input: unknown): number | null {
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input <= 0) return null;
    return Math.round(input * 100);
  }
  const cleaned = String(input ?? "").replace(/[₱,\s]/g, "").trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val <= 0) return null;
  return Math.round(val * 100);
}

/** Formats a receipt `datetime-local` value (e.g. "2026-12-24T17:12") into readable PH date & time ("Dec 24, 2026 · 5:12 PM"). */
export function formatTransferDateTime(raw?: string | null): string {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) return s;
  const [, yr, mo, dy, hh, mm] = m;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthName = months[Number(mo) - 1] || mo;
  const h24 = Number(hh);
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${monthName} ${Number(dy)}, ${yr} · ${h12}:${mm} ${suffix}`;
}

/** Returns current local date/time formatted for `<input type="datetime-local">` ("YYYY-MM-DDTHH:mm"). */
export function nowLocalDateTimeInput(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
