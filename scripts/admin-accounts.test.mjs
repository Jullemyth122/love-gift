import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, createHash } from 'node:crypto';
import { GET, POST } from '../app/api/admin/accounts/route.ts';
import { PLANS } from '../lib/plans.ts';

const DAY = 24 * 60 * 60 * 1000;
const PROJECT = 'aphrodite-test';

const firebaseKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicJwk = { ...firebaseKeys.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const serviceKey = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
}).privateKey;

const b64 = v => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
function idToken({ uid = 'admin-1', email = 'mythicalxenon12@gmail.com', email_verified = true } = {}) {
  const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const body = b64({
    aud: PROJECT,
    iss: `https://securetoken.google.com/${PROJECT}`,
    sub: uid,
    email,
    email_verified,
    iat: now - 10,
    exp: now + 3600,
  });
  return `${head}.${body}.${sign('RSA-SHA256', Buffer.from(`${head}.${body}`), firebaseKeys.privateKey).toString('base64url')}`;
}

function setEnv(t, name, value) {
  const prev = process.env[name];
  process.env[name] = value;
  t.after(() => { if (prev === undefined) delete process.env[name]; else process.env[name] = prev; });
}

function configure(t) {
  setEnv(t, 'FIREBASE_SERVICE_ACCOUNT', JSON.stringify({ client_email: 'server@aphrodite-test.iam.gserviceaccount.com', private_key: serviceKey, project_id: PROJECT }));
  setEnv(t, 'NEXT_PUBLIC_FIREBASE_PROJECT_ID', PROJECT);
  setEnv(t, 'NEXT_PUBLIC_FIREBASE_DATABASE_URL', 'https://db.example');
}

function mockDb(t, initial = {}) {
  const store = structuredClone(initial);
  const tag = v => createHash('sha1').update(JSON.stringify(v ?? null)).digest('hex');

  function getPath(path) {
    const parts = path.split('/').filter(Boolean);
    let cur = store;
    for (const part of parts) {
      if (cur == null || typeof cur !== 'object') return undefined;
      cur = cur[part];
    }
    return cur;
  }

  function setPath(path, value) {
    const parts = path.split('/').filter(Boolean);
    let cur = store;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }

  function deletePath(path) {
    const parts = path.split('/').filter(Boolean);
    let cur = store;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') return;
      cur = cur[parts[i]];
    }
    delete cur[parts[parts.length - 1]];
  }

  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const u = String(url), method = options.method ?? 'GET', headers = options.headers ?? {};
    if (u.includes('/service_accounts/v1/jwk/securetoken')) return Response.json({ keys: [publicJwk] }, { headers: { 'cache-control': 'max-age=60' } });
    if (u === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'google-token', expires_in: 3600 });
    if (u.startsWith('https://db.example/')) {
      const path = decodeURIComponent(u.slice('https://db.example/'.length).replace(/\.json$/, ''));
      const current = getPath(path);
      if (method === 'GET') {
        return Response.json(current ?? null, { headers: { etag: current === undefined ? 'null_etag' : tag(current) } });
      }
      const match = headers['if-match'];
      if (match && match !== (current === undefined ? 'null_etag' : tag(current))) return new Response('{}', { status: 412 });
      const body = JSON.parse(options.body ?? 'null');
      if (method === 'PUT') setPath(path, body);
      if (method === 'PATCH') setPath(path, { ...(current ?? {}), ...body });
      if (method === 'DELETE') deletePath(path);
      return Response.json(body);
    }
    throw new Error(`unexpected fetch ${u}`);
  });

  return store;
}

const req = (method, { token = idToken(), body } = {}) => new Request('https://gift.example/api/admin/accounts', {
  method,
  headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}),
});

test('admin accounts API strictly requires verified mythicalxenon12@gmail.com', async t => {
  configure(t);
  mockDb(t, { accounts: {} });
  assert.equal((await GET(req('GET', { token: '' }))).status, 401);
  assert.equal((await GET(req('GET', { token: idToken({ email: 'stranger@gmail.com' }) }))).status, 403);
  assert.equal((await GET(req('GET', { token: idToken({ email: 'mythicalxenon12@gmail.com', email_verified: false }) }))).status, 403);
  assert.equal((await GET(req('GET'))).status, 200);
});

test('admin accounts lists stacked passes, refills sends, stacks new passes, and edits tier/expiry', async t => {
  configure(t);
  const now = Date.now();
  const store = mockDb(t, {
    accounts: {
      'user-stacked': {
        email: 'sai@example.com',
        createdAt: now - 4 * DAY,
        trialEndsAt: now + 10 * DAY,
        passUntil: now + 70 * DAY,
        passes: [
          { plan: 'month', until: now + 40 * DAY },
          { plan: 'month', until: now + 70 * DAY },
        ],
        usage: { since: now - 2 * DAY, count: 3 },
        gifts: { 'APH-1': now - 3 * DAY, 'APH-2': now - 2 * DAY, 'APH-3': now - DAY },
      },
      'user-single': {
        email: 'other@example.com',
        createdAt: now - DAY,
        trialEndsAt: now + 13 * DAY,
        passUntil: 0,
      },
    },
    passClaims: {
      'polar_1': { uid: 'user-stacked', plan: 'month', provider: 'polar', ref: '1', amount: '192.00 PHP', createdAt: now - 4 * DAY },
      'manual_qr_MQR1': { uid: 'user-stacked', plan: 'month', provider: 'manual_qr', ref: 'MQR1', amount: '₱192.16', createdAt: now - DAY },
    },
  });

  // 1) GET lists accounts with stacked detection, paidEver/expired counts, and Direct Payments ledger
  const listRes = await (await GET(req('GET'))).json();
  assert.equal(listRes.counts.total, 2);
  assert.equal(listRes.counts.paidActive, 1);
  assert.equal(listRes.counts.paidEver, 1);
  assert.equal(listRes.counts.paidExpired, 0);
  assert.equal(listRes.counts.stacked, 1);
  assert.equal(listRes.counts.quotaExhausted, 1);
  assert.equal(listRes.paymentCounts.all, 2);
  assert.equal(listRes.paymentCounts.integrated, 1);
  assert.equal(listRes.paymentCounts.polar, 1);
  assert.equal(listRes.paymentCounts.manualQr, 1);
  assert.equal(listRes.payments.length, 2);
  assert.equal(listRes.accounts[0].uid, 'user-stacked');
  assert.equal(listRes.accounts[0].stacked, true);
  assert.equal(listRes.accounts[0].passCount, 2);
  assert.equal(listRes.accounts[0].claims.length, 2);
  assert.equal(listRes.accounts[0].sendsLeft, 0);
  assert.equal(listRes.accounts[0].giftsSent, 3);

  // 2) Refill sends immediately resets usage to full quota
  const refillRes = await (await POST(req('POST', { body: { action: 'refill', uid: 'user-stacked' } }))).json();
  assert.equal(refillRes.account.sendsLeft, PLANS.month.sends);
  assert.equal(refillRes.account.canSend, true);
  assert.equal(store.accounts['user-stacked'].usage, undefined);

  // 3) Stack a quarter pass onto user-single -> activates pass & creates admin claim
  const stackRes = await (await POST(req('POST', { body: { action: 'stack_pass', uid: 'user-single', plan: 'quarter' } }))).json();
  assert.equal(stackRes.account.tier, 'quarter');
  assert.equal(stackRes.account.sendsLeft, PLANS.quarter.sends);
  assert.equal(stackRes.account.claims.length, 1);
  assert.equal(stackRes.account.claims[0].provider, 'admin');

  // 4) Direct edit tier + custom expiry date
  const customUntil = now + 120 * DAY;
  const editRes = await (await POST(req('POST', { body: { action: 'edit_pass', uid: 'user-single', tier: 'year', passUntil: customUntil, refillSends: true } }))).json();
  assert.equal(editRes.account.tier, 'year');
  assert.equal(editRes.account.passUntil, customUntil);
  assert.equal(editRes.account.sendsLeft, PLANS.year.sends);

  // 5) Direct edit tier="none" revokes the pass cleanly
  const revokeRes = await (await POST(req('POST', { body: { action: 'edit_pass', uid: 'user-single', tier: 'none' } }))).json();
  assert.equal(revokeRes.account.active, false);
  assert.equal(revokeRes.account.passUntil, 0);
});
