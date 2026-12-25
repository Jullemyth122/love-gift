// Server only. The one place a gift becomes "unlocked", and the one place expired gifts are deleted. Browsers can
// create pending gifts, but the database rules only let this service account mark one as paid.
import { getGoogleAccessToken, readServiceAccount } from "./google-auth.ts";
import { countWords, decodeGift, type GiftData } from "../gift.ts";
import type { SentGiftSummary } from "../plans.ts";

type Scalar = string | number;
type Value = Scalar | null;

const dbUrl = () =>
  (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "https://aphrodite-fafe0-default-rtdb.firebaseio.com").replace(/\/$/, "");
const projectId = () =>
  readServiceAccount().project_id || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "aphrodite-fafe0";

export const cleanGiftId = (raw: string) => raw.trim().replace(/[.#$/[\]\s]+/g, "_").slice(0, 96);

async function rtdb(path: string, method: "GET" | "PATCH" | "PUT", body?: unknown, query = "") {
  const res = await fetch(`${dbUrl()}/${path}.json${query}`, {
    method,
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!res.ok) throw new Error(`Gift database request failed (${res.status})`);
  return res.json();
}

// Firestore keeps a backup copy of each gift; it needs typed values for the fields it updates.
const firestoreDoc = (path: string) => `https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents/${path}`;

async function firestorePatch(path: string, fields: Record<string, Value>) {
  const mask = Object.keys(fields).map(f => `updateMask.fieldPaths=${encodeURIComponent(f)}`).join("&");
  const typed = Object.fromEntries(Object.entries(fields).map(([k, v]) =>
    [k, v === null ? { nullValue: null } : typeof v === "number" ? { integerValue: String(Math.round(v)) } : { stringValue: v }]));
  const res = await fetch(
    `${firestoreDoc(path)}?${mask}`,
    {
      method: "PATCH",
      headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ fields: typed }),
    },
  );
  if (!res.ok) throw new Error(`Gift backup request failed (${res.status})`);
}

export async function readGiftStatus(txId: string): Promise<string | null> {
  const status = await rtdb(`gifts/${encodeURIComponent(cleanGiftId(txId))}/status`, "GET");
  return typeof status === "string" ? status : null;
}

/** How many words the recipient would read: the same copy of the note, in the same order, that the gift page opens. */
export async function readGiftWords(txId: string): Promise<number> {
  const id = encodeURIComponent(cleanGiftId(txId));
  const message = await rtdb(`gifts/${id}/gift/message`, "GET");
  if (typeof message === "string") return countWords(message);
  const encoded = await rtdb(`gifts/${id}/encodedGift`, "GET");
  return typeof encoded === "string" ? countWords(decodeGift(encoded).message) : 0;
}

/** How many photos the gift's collage holds (0 without one), from the same copy the gift page opens. */
export async function readGiftPhotos(txId: string): Promise<number> {
  const id = encodeURIComponent(cleanGiftId(txId));
  const photos = await rtdb(`gifts/${id}/gift/collage/photos`, "GET");
  if (Array.isArray(photos)) return photos.length;
  if (photos && typeof photos === "object") return Object.keys(photos).length;
  const message = await rtdb(`gifts/${id}/gift/message`, "GET");
  if (typeof message === "string") return 0;
  const encoded = await rtdb(`gifts/${id}/encodedGift`, "GET");
  return typeof encoded === "string" ? decodeGift(encoded).collage?.photos.length ?? 0 : 0;
}

export async function unlockGift(params: {
  txId: string;
  paymentMethod: "paypal_sdk" | "paymongo" | "dev_vip" | "pass";
  paymentRef: string;
  amount: string;
  /** When the gift closes and is deleted; null keeps it open. */
  expiresAt: number | null;
  details?: Record<string, Scalar>;
}): Promise<void> {
  const id = cleanGiftId(params.txId);
  // Only gifts the sender actually wrapped can be unlocked.
  if (!id || (await readGiftStatus(id)) === null) throw new Error("This gift could not be found. Please wrap it again.");

  const now = Date.now();
  const unlocked: Record<string, Value> = {
    status: "unlocked",
    paymentMethod: params.paymentMethod,
    paymentRef: params.paymentRef,
    unlockedAt: now,
    expiresAt: params.expiresAt,
    ...(params.paymentMethod === "paypal_sdk" ? { amountUsd: params.amount } : {}),
    ...params.details,
  };
  const claimId = cleanGiftId(`${params.paymentMethod}_${params.paymentRef}`);
  const claim = { txId: id, provider: params.paymentMethod, orderId: params.paymentRef, amount: params.amount, status: "unlocked", createdAt: now };

  // The realtime database is what recipients read, so it must succeed; the Firestore copy is best-effort.
  await rtdb(`gifts/${encodeURIComponent(id)}`, "PATCH", unlocked);
  // A payment record is kept only for money actually paid (PayPal, PayMongo). Sending on a pass or a creator code
  // costs nothing, so it leaves no record: the gift itself says how it was sent.
  const paid = params.paymentMethod === "paypal_sdk" || params.paymentMethod === "paymongo";
  await Promise.allSettled([
    firestorePatch(`gifts/${encodeURIComponent(id)}`, unlocked),
    ...(paid ? [rtdb(`transactions/${encodeURIComponent(claimId)}`, "PUT", claim), firestorePatch(`paymentClaims/${encodeURIComponent(claimId)}`, claim)] : []),
  ]);
}

/**
 * Compact summary of one gift for the sender's account dropdown (name + expiration only, no images).
 * Returns null if the gift does not exist or has already expired.
 */
export async function readGiftSummary(txId: string, now = Date.now()): Promise<SentGiftSummary | null> {
  const id = cleanGiftId(txId);
  if (!id) return null;
  const raw = (await rtdb(`gifts/${encodeURIComponent(id)}`, "GET")) as {
    status?: string;
    createdAt?: number;
    unlockedAt?: number;
    expiresAt?: number | null;
    gift?: Partial<GiftData>;
    encodedGift?: string;
  } | null;
  if (!raw || typeof raw !== "object") return null;
  const status: "unlocked" | "pending" = raw.status === "unlocked" ? "unlocked" : "pending";
  const createdAt = typeof raw.createdAt === "number" && raw.createdAt > 0
    ? raw.createdAt
    : typeof raw.unlockedAt === "number" && raw.unlockedAt > 0
      ? raw.unlockedAt
      : now;
  const expiresAt: number | null = status === "unlocked"
    ? (raw.expiresAt === null ? null : typeof raw.expiresAt === "number" ? raw.expiresAt : null)
    : createdAt + UNSENT_MS;
  if (typeof expiresAt === "number" && expiresAt <= now) return null;

  let gift: Partial<GiftData> | undefined = raw.gift;
  if (!gift && typeof raw.encodedGift === "string") {
    try { gift = decodeGift(raw.encodedGift); } catch { /* ignore */ }
  }
  const to = String(gift?.to || "").trim();
  const flowers = String(gift?.flowers || "").trim().replace(/\s+/g, " ");
  const shortFlowers = flowers.length > 36 ? `${flowers.slice(0, 35).trimEnd()}…` : flowers;
  const name = to && shortFlowers
    ? `For ${to} · ${shortFlowers}`
    : to
      ? `For ${to}`
      : shortFlowers || id;

  return { txId: id, name, to, status, createdAt, expiresAt };
}

/** Updates an existing gift's flowers/note/photos in-place without changing its payment status or expiration. */
export async function updateGiftContent(txId: string, gift: GiftData, encodedGift: string): Promise<void> {
  const id = cleanGiftId(txId);
  if (!id || (await readGiftStatus(id)) === null) throw new Error("This gift could not be found.");
  const updatedAt = Date.now();
  await rtdb(`gifts/${encodeURIComponent(id)}`, "PATCH", { gift, encodedGift, updatedAt });
  await firestorePatch(`gifts/${encodeURIComponent(id)}`, { encodedGift, updatedAt }).catch(() => {});
}

/**
 * Keeps a sent gift open until `expiresAt`, if it's still open and would otherwise close sooner. A closed gift stays
 * closed, and no gift is ever shortened. True if it was extended.
 */
export async function extendGift(txId: string, expiresAt: number, now = Date.now()) {
  const id = encodeURIComponent(cleanGiftId(txId));
  const current = await rtdb(`gifts/${id}/expiresAt`, "GET");
  if (typeof current !== "number" || current <= now || current >= expiresAt) return false;
  await rtdb(`gifts/${id}`, "PATCH", { expiresAt });
  await firestorePatch(`gifts/${id}`, { expiresAt }).catch(() => {});
  return true;
}

/** The IDs of up to `limit` Firestore gifts that closed by `now`. */
async function expiredFirestoreIds(now: number, limit: number): Promise<string[]> {
  const res = await fetch(`${firestoreDoc("").replace(/\/$/, "")}:runQuery`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId: "gifts" }],
      where: { fieldFilter: { field: { fieldPath: "expiresAt" }, op: "LESS_THAN_OR_EQUAL", value: { integerValue: String(now) } } },
      select: { fields: [{ fieldPath: "__name__" }] },
      limit,
    } }),
  });
  if (!res.ok) throw new Error(`Gift backup request failed (${res.status})`);
  const rows = (await res.json()) as Array<{ document?: { name: string } }>;
  return Array.isArray(rows) ? rows.flatMap(r => (r.document ? [decodeURIComponent(r.document.name.split("/").pop()!)] : [])) : [];
}

/** A wrapped gift nobody paid to send is deleted this long after it was wrapped, whatever its own record says. */
export const UNSENT_MS = 6 * 60 * 60 * 1000;

/**
 * Wrapped gifts still unpaid `UNSENT_MS` after wrapping (up to `limit`). Firestore can find them by status alone; the
 * realtime database, which is what a send unlocks, has the last word, so a sent gift is never among them.
 */
async function staleUnsentIds(now: number, limit: number): Promise<string[]> {
  const res = await fetch(`${firestoreDoc("").replace(/\/$/, "")}:runQuery`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId: "gifts" }],
      where: { fieldFilter: { field: { fieldPath: "status" }, op: "EQUAL", value: { stringValue: "pending" } } },
      select: { fields: [{ fieldPath: "createdAt" }] },
      limit,
    } }),
  });
  if (!res.ok) throw new Error(`Gift backup request failed (${res.status})`);
  const rows = (await res.json()) as Array<{ document?: { name: string; fields?: { createdAt?: { integerValue?: string; doubleValue?: number } } } }>;
  const old = (Array.isArray(rows) ? rows : []).flatMap(r => {
    if (!r.document) return [];
    const at = Number(r.document.fields?.createdAt?.integerValue ?? r.document.fields?.createdAt?.doubleValue ?? 0);
    return at && at <= now - UNSENT_MS ? [decodeURIComponent(r.document.name.split("/").pop()!)] : [];
  });
  const statuses = await Promise.all(old.map(id => readGiftStatus(id).catch(() => "unknown")));
  return old.filter((_, i) => statuses[i] === "pending" || statuses[i] === null);
}

/** The no-cost send records older versions kept for a gift (sent on a pass or the old free gift). */
const freeClaimIds = (id: string) => [`pass_pass-${id}`, `pass_trial-${id}`];

/** Deletes these gifts from both databases, with any no-cost send records left from older versions. */
async function deleteGifts(ids: string[]) {
  await rtdb("", "PATCH", Object.fromEntries(ids.flatMap(id => [[`gifts/${id}`, null], ...freeClaimIds(id).map(c => [`transactions/${c}`, null])])));
  const token = await getGoogleAccessToken();
  const remove = (path: string) => fetch(firestoreDoc(path), { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  await Promise.allSettled(ids.flatMap(id => [remove(`gifts/${encodeURIComponent(id)}`), ...freeClaimIds(id).map(c => remove(`paymentClaims/${encodeURIComponent(c)}`))]));
}

/**
 * Deletes gifts whose links have closed (sent gifts past their time, and wrapped gifts never sent), from the realtime
 * database and the Firestore copy. Each database is searched on its own, so a gift left in only one of them (or a
 * Firestore delete that failed last time) still goes. Wrapped gifts nobody paid for go 6 hours after wrapping, even
 * ones saved with a longer time. Run hourly; returns how many went.
 */
export async function deleteExpiredGifts(now = Date.now(), batch = 500, maxBatches = 20) {
  let deleted = 0;
  for (let round = 0; round < maxBatches; round++) {
    const query = `?orderBy=${encodeURIComponent('"expiresAt"')}&startAt=1&endAt=${now}&limitToFirst=${batch}`;
    const ids = Object.keys(((await rtdb("gifts", "GET", undefined, query)) as Record<string, unknown> | null) ?? {});
    if (!ids.length) break;
    await deleteGifts(ids);
    deleted += ids.length;
    if (ids.length < batch) break;
  }
  // A Firestore delete that keeps failing would come back every round; it's tried again tomorrow instead.
  const tried = new Set<string>();
  for (let round = 0; round < maxBatches; round++) {
    const ids = await expiredFirestoreIds(now, batch);
    if (!ids.length || ids.some(id => tried.has(id))) break;
    ids.forEach(id => tried.add(id));
    await deleteGifts(ids);
    deleted += ids.length;
    if (ids.length < batch) break;
  }
  const unsent = await staleUnsentIds(now, batch).catch(() => []);
  if (unsent.length) {
    await deleteGifts(unsent);
    deleted += unsent.length;
  }
  return deleted;
}
