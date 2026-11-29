import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createHash } from 'node:crypto';
import { migrateTrialGifts, threeDayTrialExpiry } from '../lib/server/trial-migration.ts';
import { DAY } from '../lib/plans.ts';

const oldGift = (sentAt = Date.now() - 2 * DAY) => ({ status: 'unlocked', paymentMethod: 'pass', accessSource: 'trial', tier: 'trial', unlockedAt: sentAt + 20, expiresAt: sentAt + DAY });
const privateKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
const tag = value => createHash('sha1').update(JSON.stringify(value)).digest('hex');
const fields = gift => Object.fromEntries(Object.entries(gift).map(([key, value]) => [key, typeof value === 'number' ? { integerValue: String(value) } : { stringValue: value }]));

function services(t, realtime, firestore = structuredClone(realtime), conflict) {
  for (const [key, value] of Object.entries({
    FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'migration@example.com', private_key: privateKey, project_id: 'migration-test' }),
    NEXT_PUBLIC_FIREBASE_DATABASE_URL: 'https://db.example',
  })) {
    const previous = process.env[key]; process.env[key] = value;
    t.after(() => previous === undefined ? delete process.env[key] : process.env[key] = previous);
  }
  let conflictApplied = false;
  const mutations = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const u = new URL(url), method = options.method ?? 'GET';
    if (u.host === 'oauth2.googleapis.com') return Response.json({ access_token: 'test', expires_in: 3600 });
    if (u.host === 'db.example') {
      if (u.pathname === '/gifts.json') return Response.json(realtime);
      const id = decodeURIComponent(u.pathname.split('/').pop().replace(/\.json$/, ''));
      if (method === 'GET') return Response.json(realtime[id] ?? null, { headers: { etag: tag(realtime[id] ?? null) } });
      if (conflict && !conflictApplied) { conflictApplied = true; conflict(realtime, id); }
      if (options.headers['if-match'] !== tag(realtime[id] ?? null)) return new Response('{}', { status: 412 });
      assert.equal(method, 'PUT');
      realtime[id] = JSON.parse(options.body); mutations.push(['realtime', id]);
      return Response.json(realtime[id]);
    }
    if (u.host === 'firestore.googleapis.com') {
      const doc = (id, gift) => ({ name: `projects/migration-test/databases/(default)/documents/gifts/${id}`, fields: fields(gift), updateTime: tag(gift) });
      if (u.pathname.endsWith('/gifts')) return Response.json({ documents: Object.entries(firestore).map(([id, gift]) => doc(id, gift)) });
      const id = decodeURIComponent(u.pathname.split('/').pop());
      if (!firestore[id]) return new Response('{}', { status: 404 });
      if (method === 'GET') return Response.json(doc(id, firestore[id]));
      assert.equal(method, 'PATCH');
      assert.equal(u.searchParams.get('updateMask.fieldPaths'), 'expiresAt');
      assert.equal(u.searchParams.get('currentDocument.updateTime'), tag(firestore[id]));
      firestore[id].expiresAt = Number(JSON.parse(options.body).fields.expiresAt.integerValue);
      mutations.push(['firestore', id]);
      return Response.json(doc(id, firestore[id]));
    }
    throw new Error('Unexpected service');
  });
  return { realtime, firestore, mutations };
}

test('only one-day free gifts qualify, including expired gifts still present', () => {
  const gift = oldGift();
  assert.equal(threeDayTrialExpiry(gift), gift.expiresAt + 2 * DAY);
  for (const patch of [
    { status: 'pending' }, { paymentMethod: 'paypal_sdk' }, { tier: 'month' }, { accessSource: 'pass' },
    { expiresAt: null }, { unlockedAt: undefined }, { expiresAt: gift.expiresAt + 2 * DAY },
    { expiresAt: gift.expiresAt + 29 * DAY },
  ]) assert.equal(threeDayTrialExpiry({ ...gift, ...patch }), null);
  assert.equal(threeDayTrialExpiry(null), null);
});

test('dry runs write nothing; applying updates both stores once without changing paid gifts or other fields', async t => {
  const original = { free: { ...oldGift(), openCount: 7, note: 'preserve' }, paid: { ...oldGift(), tier: 'month', accessSource: 'pass' } };
  const { realtime, firestore, mutations } = services(t, structuredClone(original));
  const preview = await migrateTrialGifts();
  assert.equal(preview.realtime.eligible, 1); assert.equal(preview.firestore.eligible, 1);
  assert.equal(mutations.length, 0);
  const applied = await migrateTrialGifts(true);
  assert.equal(applied.realtime.updated, 1); assert.equal(applied.firestore.updated, 1);
  for (const database of [realtime, firestore]) {
    assert.deepEqual(database.paid, original.paid);
    assert.deepEqual(database.free, { ...original.free, expiresAt: original.free.expiresAt + 2 * DAY });
  }
  const again = await migrateTrialGifts(true);
  assert.equal(again.realtime.updated + again.firestore.updated, 0);
  assert.equal(mutations.length, 2);
});

test('a concurrent paid extension is preserved instead of overwritten', async t => {
  const original = oldGift();
  const { realtime } = services(t, { gift: original }, {}, db => { db.gift = { ...original, expiresAt: original.expiresAt + 29 * DAY }; });
  const result = await migrateTrialGifts(true);
  assert.equal(result.realtime.updated, 0);
  assert.equal(result.realtime.skipped, 1);
  assert.equal(realtime.gift.expiresAt, original.expiresAt + 29 * DAY);
});

test('a concurrently deleted gift is never recreated', async t => {
  const { realtime } = services(t, { gift: oldGift() }, {}, db => { delete db.gift; });
  const result = await migrateTrialGifts(true);
  assert.equal(result.realtime.updated, 0);
  assert.equal(result.realtime.skipped, 1);
  assert.deepEqual(realtime, {});
});

test('a backup-only surviving free gift is migrated too', async t => {
  const { firestore } = services(t, {}, { gift: oldGift() });
  const before = firestore.gift.expiresAt;
  const result = await migrateTrialGifts(true);
  assert.equal(result.realtime.updated, 0);
  assert.equal(result.firestore.updated, 1);
  assert.equal(firestore.gift.expiresAt, before + 2 * DAY);
});
