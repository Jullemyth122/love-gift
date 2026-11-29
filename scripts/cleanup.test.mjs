import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { GET } from '../app/api/cleanup/route.ts';

function setEnv(t, name, value) {
  const previous = process.env[name];
  process.env[name] = value;
  t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
}

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });

function configure(t) {
  setEnv(t, 'FIREBASE_SERVICE_ACCOUNT', JSON.stringify({ client_email: 'server@aphrodite-test.iam.gserviceaccount.com', private_key: privateKey, project_id: 'aphrodite-test' }));
  setEnv(t, 'NEXT_PUBLIC_FIREBASE_DATABASE_URL', 'https://gifts.example');
  setEnv(t, 'CRON_SECRET', 'cron-secret');
}

// A fake Google, realtime database, and Firestore that answer the "expiresAt up to now" query from `gifts`.
function mockServices(t, gifts, firestore = structuredClone(gifts)) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const u = new URL(String(url)), method = options.method ?? 'GET';
    if (u.href === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'google-token', expires_in: 3600 });
    calls.push({ url: u, method, body: JSON.parse(options.body ?? 'null') });
    if (u.host === 'gifts.example' && method === 'GET' && u.pathname.endsWith('/status.json')) {
      return Response.json(gifts[decodeURIComponent(u.pathname.split('/').at(-2))]?.status ?? null);
    }
    if (u.host === 'gifts.example' && method === 'GET') {
      assert.equal(u.searchParams.get('orderBy'), '"expiresAt"');
      const end = Number(u.searchParams.get('endAt'));
      return Response.json(Object.fromEntries(Object.entries(gifts).filter(([, g]) => g.expiresAt && g.expiresAt <= end)));
    }
    if (u.host === 'gifts.example' && method === 'PATCH') { for (const key of Object.keys(calls.at(-1).body)) delete gifts[key.replace('gifts/', '')]; }
    if (u.pathname.endsWith('/documents:runQuery') && calls.at(-1).body.structuredQuery.where.fieldFilter.op === 'EQUAL') {
      const hits = Object.entries(firestore).filter(([, g]) => g.status === 'pending');
      return Response.json(hits.length ? hits.map(([id, g]) => ({ document: { name: `projects/p/databases/(default)/documents/gifts/${id}`, fields: { createdAt: { integerValue: String(g.createdAt) } } } })) : [{ readTime: 'now' }]);
    }
    if (u.pathname.endsWith('/documents:runQuery')) {
      const { where } = calls.at(-1).body.structuredQuery;
      assert.equal(where.fieldFilter.op, 'LESS_THAN_OR_EQUAL');
      const end = Number(where.fieldFilter.value.integerValue);
      const hits = Object.entries(firestore).filter(([, g]) => g.expiresAt && g.expiresAt <= end);
      return Response.json(hits.length ? hits.map(([id]) => ({ document: { name: `projects/p/databases/(default)/documents/gifts/${id}` } })) : [{ readTime: 'now' }]);
    }
    if (method === 'DELETE') delete firestore[decodeURIComponent(u.pathname.split('/').pop())];
    return Response.json({});
  });
  return calls;
}

const cron = secret => GET(new Request('https://gift.example/api/cleanup', { headers: secret ? { Authorization: `Bearer ${secret}` } : {} }));

test('only Vercel Cron, with the secret, can run the cleanup', async t => {
  configure(t);
  const calls = mockServices(t, {});
  assert.equal((await cron('')).status, 401);
  assert.equal((await cron('wrong')).status, 401);
  setEnv(t, 'CRON_SECRET', '');
  assert.equal((await cron('')).status, 401);
  assert.equal(calls.length, 0);
});

test('expired gifts are deleted from both databases; open and never-expiring gifts stay', async t => {
  configure(t);
  const gifts = {
    'APH-OLD': { expiresAt: Date.now() - 1000 },
    'APH-OPEN': { expiresAt: Date.now() + 60_000 },
    'APH-VIP': { status: 'unlocked' },
  };
  const calls = mockServices(t, gifts);
  const res = await cron('cron-secret');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { deleted: 1, guessTalliesCleared: 0 });
  assert.deepEqual(Object.keys(gifts).sort(), ['APH-OPEN', 'APH-VIP']);
  assert.ok(calls.some(c => c.method === 'DELETE' && c.url.pathname.endsWith('/documents/gifts/APH-OLD')));
});

test('an expired gift left only in Firestore is deleted too', async t => {
  configure(t);
  const firestore = { 'APH-STRAY': { expiresAt: Date.now() - 1000 }, 'APH-OPEN': { expiresAt: Date.now() + 60_000 } };
  const calls = mockServices(t, {}, firestore);
  const res = await cron('cron-secret');
  assert.deepEqual(await res.json(), { deleted: 1, guessTalliesCleared: 0 });
  assert.deepEqual(Object.keys(firestore), ['APH-OPEN']);
  assert.ok(calls.some(c => c.method === 'DELETE' && c.url.pathname.endsWith('/documents/gifts/APH-STRAY')));
});

test('a Firestore gift that won’t delete is retried tomorrow, not over and over', async t => {
  configure(t);
  const stuck = Object.fromEntries(Array.from({ length: 3 }, (_, i) => [`APH-STUCK${i}`, { expiresAt: Date.now() - 1000 }]));
  const calls = mockServices(t, {}, new Proxy(stuck, { deleteProperty: () => true }));
  const { deleteExpiredGifts } = await import('../lib/server/gift-store.ts');
  await deleteExpiredGifts(Date.now(), 3);
  assert.equal(calls.filter(c => c.url.pathname.endsWith(':runQuery') && c.body.structuredQuery.where.fieldFilter.op !== 'EQUAL').length, 2);
});

test('a wrapped gift nobody paid for goes 6 hours after wrapping, even with a longer time; a sent one never does', async t => {
  configure(t);
  const now = Date.now(), hour = 60 * 60 * 1000;
  const gifts = {
    'APH-OLD': { status: 'pending', createdAt: now - 7 * hour, expiresAt: now + 17 * hour },  // wrapped under the old 1 day
    'APH-NEW': { status: 'pending', createdAt: now - 2 * hour, expiresAt: now + 4 * hour },
    'APH-PAID': { status: 'unlocked', createdAt: now - 9 * hour, expiresAt: now + 13 * DAYS },
  };
  // Firestore missed the unlock of APH-PAID (its copy is best-effort), so it still says pending there.
  const firestore = { ...structuredClone(gifts), 'APH-PAID': { ...gifts['APH-PAID'], status: 'pending' } };
  mockServices(t, gifts, firestore);
  const { deleteExpiredGifts } = await import('../lib/server/gift-store.ts');
  assert.equal(await deleteExpiredGifts(now), 1);
  assert.deepEqual(Object.keys(gifts).sort(), ['APH-NEW', 'APH-PAID']);
  assert.deepEqual(Object.keys(firestore).sort(), ['APH-NEW', 'APH-PAID']);
});
const DAYS = 24 * 60 * 60 * 1000;
