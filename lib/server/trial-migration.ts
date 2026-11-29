import { DAY } from "../plans.ts";
import { getGoogleAccessToken, readServiceAccount } from "./google-auth.ts";

type LegacyGift = {
  status?: string;
  paymentMethod?: string;
  accessSource?: string;
  tier?: string;
  unlockedAt?: number;
  expiresAt?: number;
};

/** Only the old one-day free gifts qualify. Reruns, paid gifts and longer extensions are untouched. */
export function threeDayTrialExpiry(gift: LegacyGift | null): number | null {
  if (!gift || gift.status !== "unlocked" || gift.paymentMethod !== "pass"
    || gift.accessSource !== "trial" || gift.tier !== "trial"
    || !Number.isFinite(gift.unlockedAt) || !Number.isFinite(gift.expiresAt)) return null;
  const duration = gift.expiresAt! - gift.unlockedAt!;
  // The send reserves the expiry just before unlockGift records unlockedAt.
  if (duration < DAY - 60_000 || duration > DAY) return null;
  return gift.expiresAt! + 2 * DAY;
}

type Field = { stringValue?: string; integerValue?: string; doubleValue?: number };
type Document = { name: string; fields?: Record<string, Field>; updateTime: string };
const decode = (doc: Document): LegacyGift => Object.fromEntries(Object.entries(doc.fields ?? {}).map(([key, value]) =>
  [key, value.stringValue ?? (value.integerValue !== undefined ? Number(value.integerValue) : value.doubleValue)]));

/** Administrative, explicit migration; never called by public routes. Dry run is the default. */
export async function migrateTrialGifts(apply = false) {
  const account = readServiceAccount();
  const project = account.project_id || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const database = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL?.replace(/\/$/, "");
  if (!project || !database) throw new Error("Set the Firebase project and database URL before migrating.");
  const firestore = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
  const request = async (url: string, init: RequestInit = {}) => fetch(url, {
    ...init, headers: { Authorization: `Bearer ${await getGoogleAccessToken()}`, "Content-Type": "application/json", ...init.headers },
  });
  const checked = async (res: Response) => {
    if (!res.ok) throw new Error(`Trial migration request failed (${res.status}); rerun to finish safely.`);
    return res.json();
  };
  const result = {
    mode: apply ? "apply" : "dry-run", project,
    realtime: { scanned: 0, eligible: 0, updated: 0, skipped: 0 },
    firestore: { scanned: 0, eligible: 0, updated: 0, skipped: 0 },
  };
  const gifts = await checked(await request(`${database}/gifts.json`)) as Record<string, LegacyGift> | null;
  for (const [id, gift] of Object.entries(gifts ?? {})) {
    result.realtime.scanned++;
    if (threeDayTrialExpiry(gift) === null) continue;
    result.realtime.eligible++;
    if (!apply) continue;
    const url = `${database}/gifts/${encodeURIComponent(id)}.json`;
    let done = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      const res = await request(url, { headers: { "X-Firebase-ETag": "true" } });
      const current = await checked(res) as (LegacyGift & Record<string, unknown>) | null;
      const expiresAt = threeDayTrialExpiry(current);
      if (expiresAt === null) { result.realtime.skipped++; done = true; break; }
      const etag = res.headers.get("etag");
      if (!etag) throw new Error("Missing Firebase ETag; no unconditional writes allowed.");
      // Compare-and-set preserves concurrent opens/upgrades and never recreates a deleted gift.
      const saved = await request(url, { method: "PUT", headers: { "if-match": etag }, body: JSON.stringify({ ...current, expiresAt }) });
      if (saved.status === 412) continue;
      await checked(saved);
      result.realtime.updated++; done = true; break;
    }
    if (!done) throw new Error("Gift changed repeatedly during migration; rerun to finish safely.");
  }
  let pageToken = "";
  do {
    const query = new URLSearchParams({ pageSize: "300" });
    for (const field of ["status", "paymentMethod", "accessSource", "tier", "unlockedAt", "expiresAt"]) query.append("mask.fieldPaths", field);
    if (pageToken) query.set("pageToken", pageToken);
    const page = await checked(await request(`${firestore}/gifts?${query}`)) as { documents?: Document[]; nextPageToken?: string };
    for (const doc of page.documents ?? []) {
      result.firestore.scanned++;
      if (threeDayTrialExpiry(decode(doc)) === null) continue;
      result.firestore.eligible++;
      if (!apply) continue;
      // Only patch documents that still exist, using their version as a precondition.
      const url = `https://firestore.googleapis.com/v1/${doc.name}`;
      let done = false;
      for (let attempt = 0; attempt < 5; attempt++) {
        const res = await request(url);
        if (res.status === 404) { result.firestore.skipped++; done = true; break; }
        const current = await checked(res) as Document;
        const expiresAt = threeDayTrialExpiry(decode(current));
        if (expiresAt === null) { result.firestore.skipped++; done = true; break; }
        if (!current.updateTime) throw new Error("Missing Firestore version; no unconditional writes allowed.");
        const mask = new URLSearchParams({ "updateMask.fieldPaths": "expiresAt", "currentDocument.updateTime": current.updateTime });
        const saved = await request(`${url}?${mask}`, { method: "PATCH", body: JSON.stringify({ fields: { expiresAt: { integerValue: String(expiresAt) } } }) });
        if (saved.status === 409 || saved.status === 412) continue;
        if (saved.status === 404) { result.firestore.skipped++; done = true; break; }
        await checked(saved);
        result.firestore.updated++; done = true; break;
      }
      if (!done) throw new Error("Gift backup changed repeatedly during migration; rerun to finish safely.");
    }
    pageToken = page.nextPageToken ?? "";
  } while (pageToken);
  return result;
}
