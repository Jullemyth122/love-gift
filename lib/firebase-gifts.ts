import { get, onValue, ref, set, update } from "firebase/database";
import { doc, getDoc, onSnapshot, setDoc } from "firebase/firestore";
import { db, rtdb } from "../config/firebase.js";
import type { GiftData } from "./gift";
import type { PaymentMethodId } from "./payment";
import { confirmGiftSaved } from "./gift-persistence";

/** A wrapped gift that's never sent closes after this long, and the hourly cleanup deletes it (server UNSENT_MS). */
const UNSENT_MS = 6 * 60 * 60 * 1000;
/** The longest notes run to half a megabyte, which takes a while on a slow phone connection. */
const LONG_SAVE_MS = 30000;

export interface RealtimeGiftRecord {
  txId: string;
  status: "pending" | "unlocked";
  paymentMethod: PaymentMethodId | "paypal_sdk" | "dev_vip" | "pass";
  paymentRef: string;
  payerEmail?: string;
  amountUsd: string;
  recipientUrl: string;
  encodedGift: string;
  /** Gifts saved before 2026-11-24 also kept the note unencoded here; newer ones keep only `encodedGift`. */
  gift?: GiftData;
  senderEmail?: string;
  recipientEmail?: string;
  createdAt: number;
  unlockedAt?: number | null;
  /** When the link closes and the gift is deleted; none (or null) means it stays open. */
  expiresAt?: number | null;
  openedAt?: number | null;
  openCount?: number;
  recipientStatus?: "waiting" | "opened";
}

function sanitizeKey(raw: string): string {
  return raw.trim().replace(/[.#$/[\]\s]+/g, "_").slice(0, 96) || "tx";
}

async function withTimeout<T>(promise: Promise<T>, ms = 4000): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<null>(resolve => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Creates or updates the gift record in Firebase Realtime Database (and Firestore backup)
 * as soon as the user wraps their gift.
 */
export async function saveGiftRecordRealtime(record: RealtimeGiftRecord): Promise<void> {
  const cleanId = sanitizeKey(record.txId);
  const { gift: _plain, ...rest } = record;
  const payload: RealtimeGiftRecord = {
    ...rest,
    txId: cleanId,
    unlockedAt: record.unlockedAt ?? null,
    expiresAt: record.expiresAt ?? Date.now() + UNSENT_MS,
    openedAt: record.openedAt ?? null,
    openCount: record.openCount ?? 0,
    recipientStatus: record.recipientStatus ?? "waiting",
  };

  // Do not publish an ID-only link until either persistent store confirms the save.
  await confirmGiftSaved([
    set(ref(rtdb, `gifts/${cleanId}`), payload),
    setDoc(doc(db, "gifts", cleanId), payload, { merge: true }),
  ], LONG_SAVE_MS);
}

/**
 * Real-time listener on Firebase Realtime Database (and Firestore) for a specific gift/transaction ID.
 * Fires immediately when payment is unlocked or when the recipient opens the gift URL.
 */
export function subscribeToGiftRealtime(
  txId: string,
  onRecord: (record: RealtimeGiftRecord) => void
): () => void {
  if (!txId || typeof window === "undefined") return () => {};
  const cleanId = sanitizeKey(txId);
  const unsubs: Array<() => void> = [];

  try {
    const giftRef = ref(rtdb, `gifts/${cleanId}`);
    const unsubRtdb = onValue(
      giftRef,
      snapshot => {
        if (snapshot.exists()) {
          const val = snapshot.val() as RealtimeGiftRecord;
          if (val && val.txId) onRecord(val);
        }
      },
      () => {
        /* ignore permission or offline errors silently */
      }
    );
    unsubs.push(unsubRtdb);
  } catch {
    /* ignore */
  }

  try {
    const docRef = doc(db, "gifts", cleanId);
    const unsubFs = onSnapshot(
      docRef,
      snap => {
        if (snap.exists()) {
          const val = snap.data() as RealtimeGiftRecord;
          if (val && val.txId) onRecord(val);
        }
      },
      () => {
        /* ignore permission or offline errors silently */
      }
    );
    unsubs.push(unsubFs);
  } catch {
    /* ignore */
  }

  return () => {
    for (const u of unsubs) {
      try {
        u();
      } catch {
        /* ignore */
      }
    }
  };
}

/**
 * Read-only fetch of a gift record for the sender's studio edit flow (never increments openCount).
 */
export async function fetchGiftRecordRealtime(txId: string): Promise<RealtimeGiftRecord | null> {
  if (!txId || typeof window === "undefined") return null;
  const cleanId = sanitizeKey(txId);
  try {
    const rtdbSnap = await withTimeout(get(ref(rtdb, `gifts/${cleanId}`)), 3500);
    if (rtdbSnap && rtdbSnap.exists()) return rtdbSnap.val() as RealtimeGiftRecord;
  } catch { /* ignore */ }
  try {
    const fsSnap = await withTimeout(getDoc(doc(db, "gifts", cleanId)), 3500);
    if (fsSnap && fsSnap.exists()) return fsSnap.data() as RealtimeGiftRecord;
  } catch { /* ignore */ }
  return null;
}

/**
 * Called when the recipient opens a gift URL containing ?tx=<txId>.
 * Marks the gift as opened in real time so the sender knows their recipient opened it,
 * and returns the stored gift record if available.
 */
export async function trackRecipientOpenRealtime(txId: string): Promise<RealtimeGiftRecord | null> {
  if (!txId || typeof window === "undefined") return null;
  const cleanId = sanitizeKey(txId);
  const now = Date.now();

  let found: RealtimeGiftRecord | null = null;

  // 1. Try Firebase Realtime Database first
  try {
    const rtdbSnap = await withTimeout(get(ref(rtdb, `gifts/${cleanId}`)), 3500);
    if (rtdbSnap && rtdbSnap.exists()) {
      found = rtdbSnap.val() as RealtimeGiftRecord;
    }
  } catch {
    /* ignore */
  }

  // 2. Fallback to Firestore if not found in RTDB
  if (!found) {
    try {
      const fsSnap = await withTimeout(getDoc(doc(db, "gifts", cleanId)), 3500);
      if (fsSnap && fsSnap.exists()) {
        found = fsSnap.data() as RealtimeGiftRecord;
      }
    } catch {
      /* ignore */
    }
  }

  // A closed gift isn't shown, so it isn't "opened" either.
  if (found?.expiresAt && found.expiresAt <= now) return found;
  // A missing link must not create an empty "opened" gift record.
  if (!found?.gift && !found?.encodedGift) return null;
  // An unpaid gift isn't shown to the recipient, so it isn't "opened" either.
  if (found.status !== "unlocked") return found;

  const nextCount = (found.openCount ?? 0) + 1;
  const openPatch = {
    openedAt: found?.openedAt || now,
    lastOpenedAt: now,
    openCount: nextCount,
    recipientStatus: "opened" as const,
  };

  // Update real-time open status in background
  Promise.allSettled([
    withTimeout(update(ref(rtdb, `gifts/${cleanId}`), openPatch)),
    withTimeout(setDoc(doc(db, "gifts", cleanId), openPatch, { merge: true })),
  ]).catch(() => {});

  return found ? { ...found, ...openPatch } : null;
}
