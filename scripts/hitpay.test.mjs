import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { generateKeyPairSync, sign, createHash } from 'node:crypto';
import { GET as hitpayGET, POST as hitpayPOST } from '../app/api/hitpay/route.ts';
import { POST as accountPOST } from '../app/api/account/route.ts';

const PROJECT = 'aphrodite-test';
const firebaseKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicJwk = { ...firebaseKeys.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const serviceKey = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } }).privateKey;
const b64 = value => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

function idToken({ uid = 'user-1', email = 'mika@example.com' } = {}) {
  const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
  const body = b64({ aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, sub: uid, email, iat: Math.floor(Date.now() / 1000) - 10, exp: Math.floor(Date.now() / 1000) + 3600 });
  return `${head}.${body}.${sign('RSA-SHA256', Buffer.from(`${head}.${body}`), firebaseKeys.privateKey).toString('base64url')}`;
}

function setEnv(t, name, value) {
  const previous = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
  t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
}

function configure(t, { nodeEnv = 'development', hitpayEnv = 'sandbox', liveEnabled = undefined } = {}) {
  setEnv(t, 'NODE_ENV', nodeEnv);
  setEnv(t, 'FIREBASE_SERVICE_ACCOUNT', JSON.stringify({ client_email: 'server@aphrodite-test.iam.gserviceaccount.com', private_key: serviceKey, project_id: PROJECT }));
  setEnv(t, 'NEXT_PUBLIC_FIREBASE_PROJECT_ID', PROJECT);
  setEnv(t, 'NEXT_PUBLIC_FIREBASE_DATABASE_URL', 'https://db.example');
  setEnv(t, 'HITPAY_API_KEY', 'hp_test_key_secret');
  setEnv(t, 'HITPAY_SALT', 'hp_test_salt_secret');
  setEnv(t, 'HITPAY_ENV', hitpayEnv);
  setEnv(t, 'HITPAY_LIVE_ENABLED', liveEnabled);
}

function mockServices(t, { store = {}, requests = {}, rejectCurrencies = [] } = {}) {
  const tag = value => createHash('sha1').update(JSON.stringify(value ?? null)).digest('hex');
  const writes = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const u = String(url), method = options.method ?? 'GET', headers = options.headers ?? {};
    if (u.includes('/service_accounts/v1/jwk/securetoken')) return Response.json({ keys: [publicJwk] }, { headers: { 'cache-control': 'max-age=60' } });
    if (u === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'google-token', expires_in: 3600 });
    if (u.endsWith('/v1/payment-requests') && method === 'POST') {
      const body = JSON.parse(options.body);
      writes.push({ url: u, method, body });
      if (rejectCurrencies.includes(body.currency)) {
        return Response.json({ message: `Currency ${body.currency} not enabled` }, { status: 422 });
      }
      return Response.json({ id: 'pr_new', url: 'https://checkout.hit-pay.com/payment-requests/pr_new', status: 'pending', currency: body.currency, amount: body.amount }, { status: 201 });
    }
    if (u.includes('/v1/payment-requests/')) {
      const id = decodeURIComponent(u.split('/').pop());
      return Response.json(requests[id] ?? { message: 'Not found' }, { status: requests[id] ? 200 : 404 });
    }
    if (u.startsWith('https://db.example/')) {
      const path = decodeURIComponent(u.slice('https://db.example/'.length).replace(/\.json$/, ''));
      if (method === 'GET') {
        return Response.json(store[path] ?? null, { headers: { etag: store[path] === undefined ? 'null_etag' : tag(store[path]) } });
      }
      const match = headers['if-match'];
      if (match && match !== (store[path] === undefined ? 'null_etag' : tag(store[path]))) return new Response('{}', { status: 412 });
      const body = JSON.parse(options.body ?? 'null');
      writes.push({ path, method, body });
      if (method === 'PUT') store[path] = body;
      if (method === 'PATCH') store[path] = { ...(store[path] ?? {}), ...body };
      if (method === 'DELETE') delete store[path];
      return Response.json(body);
    }
    throw new Error(`unexpected fetch ${u}`);
  });
  return { store, writes };
}

test('HitPay is disabled for production users unless live mode AND HITPAY_LIVE_ENABLED=true, but enabled in dev mode', async t => {
  configure(t, { nodeEnv: 'development', hitpayEnv: 'sandbox' });
  assert.deepEqual(await (await hitpayGET()).json(), { configured: true, mode: 'sandbox', devOnly: true });

  // Production + sandbox -> disabled!
  setEnv(t, 'NODE_ENV', 'production');
  setEnv(t, 'HITPAY_ENV', 'sandbox');
  setEnv(t, 'HITPAY_LIVE_ENABLED', 'true');
  assert.deepEqual(await (await hitpayGET()).json(), { configured: false, mode: 'sandbox' });

  // Production + live key WITHOUT HITPAY_LIVE_ENABLED=true -> disabled!
  setEnv(t, 'HITPAY_ENV', 'live');
  setEnv(t, 'HITPAY_LIVE_ENABLED', undefined);
  assert.deepEqual(await (await hitpayGET()).json(), { configured: false, mode: 'live' });

  // Production + live key WITH HITPAY_LIVE_ENABLED=true -> enabled!
  setEnv(t, 'HITPAY_LIVE_ENABLED', 'true');
  assert.deepEqual(await (await hitpayGET()).json(), { configured: true, mode: 'live' });
});

test('HitPay checkout uses local APAC currency and automatically falls back to PHP if unsupported', async t => {
  configure(t, { nodeEnv: 'development', hitpayEnv: 'sandbox' });
  const { writes } = mockServices(t, { rejectCurrencies: ['VND'] });

  const call = (plan, country) => accountPOST(new Request('https://aphrodite-gift.vercel.app/api/account', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken()}`, 'Content-Type': 'application/json', 'x-vercel-ip-country': country },
    body: JSON.stringify({ action: 'hitpay-checkout', plan, origin: 'https://aphrodite-gift.vercel.app' }),
  }));

  const sgRes = await (await call('month', 'SG')).json();
  assert.equal(sgRes.checkoutUrl, 'https://checkout.hit-pay.com/payment-requests/pr_new');
  const sgReq = writes.find(w => w.url?.includes('/payment-requests'));
  assert.ok(sgReq.url.startsWith('https://api.sandbox.hit-pay.com/v1/'));
  assert.equal(sgReq.body.currency, 'SGD');
  assert.equal(sgReq.body.amount, '3.88');
  assert.equal(sgReq.body.webhook, 'https://aphrodite-gift.vercel.app/api/hitpay');

  // VND rejected -> retries automatically in PHP!
  const vnRes = await (await call('year', 'VN')).json();
  assert.equal(vnRes.requestId, 'pr_new');
  const postCalls = writes.filter(w => w.url?.includes('/payment-requests'));
  assert.equal(postCalls[1].body.currency, 'VND');
  assert.equal(postCalls[2].body.currency, 'PHP');
  assert.equal(postCalls[2].body.amount, '960.00');
});

test('HitPay webhook (JSON header & legacy form HMAC) and return verification grant the pass once and block forgeries', async t => {
  configure(t, { nodeEnv: 'production', hitpayEnv: 'live', liveEnabled: 'true' });
  const { store } = mockServices(t, {
    requests: {
      pr_ok: { id: 'pr_ok', status: 'completed', amount: '3.88', currency: 'SGD', reference_number: 'PASS:month:user-1:abc' },
      pr_other: { id: 'pr_other', status: 'completed', amount: '3.88', currency: 'SGD', reference_number: 'PASS:month:someone-else:abc' },
      pr_pending: { id: 'pr_pending', status: 'pending', amount: '3.88', currency: 'SGD', reference_number: 'PASS:month:user-1:abc' },
    },
  });

  // Forged JSON signature rejected
  const jsonPayload = JSON.stringify({ payment_request_id: 'pr_ok', status: 'completed' });
  const bad = await hitpayPOST(new Request('https://aphrodite-gift.vercel.app/api/hitpay', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'hitpay-signature': 'deadbeef' },
    body: jsonPayload,
  }));
  assert.equal(bad.status, 400);

  // Valid JSON Hitpay-Signature grants pass once
  const sig = crypto.createHmac('sha256', 'hp_test_salt_secret').update(jsonPayload).digest('hex');
  const good = await hitpayPOST(new Request('https://aphrodite-gift.vercel.app/api/hitpay', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'hitpay-signature': sig },
    body: jsonPayload,
  }));
  assert.deepEqual(await good.json(), { received: true, granted: true });
  assert.equal(store['accounts/user-1'].passes.length, 1);
  assert.equal(store['accounts/user-1'].passes[0].plan, 'month');

  // Legacy form-urlencoded HMAC also works and is idempotent (no double-grant!)
  const formFields = { amount: '3.88', currency: 'SGD', payment_request_id: 'pr_ok', reference_number: 'PASS:month:user-1:abc', status: 'completed' };
  const concat = Object.keys(formFields).sort().map(k => `${k}${formFields[k]}`).join('');
  const formHmac = crypto.createHmac('sha256', 'hp_test_salt_secret').update(concat).digest('hex');
  const formRes = await hitpayPOST(new Request('https://aphrodite-gift.vercel.app/api/hitpay', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...formFields, hmac: formHmac }).toString(),
  }));
  assert.equal(formRes.status, 200);
  assert.equal(store['accounts/user-1'].passes.length, 1);

  // Return verification blocks another user's checkout & reports pending cleanly
  const verify = requestId => accountPOST(new Request('https://aphrodite-gift.vercel.app/api/account', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'hitpay-verify', requestId }),
  }));
  assert.equal((await verify('pr_other')).status, 403);
  assert.deepEqual(await (await verify('pr_pending')).json(), { status: 'pending' });
  const okReturn = await (await verify('pr_ok')).json();
  assert.equal(okReturn.status, 'paid');
  assert.equal(store['accounts/user-1'].passes.length, 1);
});

test('attackers cannot bypass disabled HitPay via direct API calls, webhooks, or underpaid requests', async t => {
  // 1. Disabled in production -> raw POSTs to checkout, verify, and webhook all return 503 with zero DB writes!
  configure(t, { nodeEnv: 'production', hitpayEnv: 'live', liveEnabled: undefined });
  const { store } = mockServices(t, {
    requests: {
      pr_ok: { id: 'pr_ok', status: 'completed', amount: '4.79', currency: 'SGD', reference_number: 'PASS:lifetime:user-1:abc' },
    },
  });
  const postAccount = body => accountPOST(new Request('https://aphrodite-gift.vercel.app/api/account', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));
  assert.equal((await postAccount({ action: 'hitpay-checkout', plan: 'lifetime', origin: 'https://aphrodite-gift.vercel.app' })).status, 503);
  assert.equal((await postAccount({ action: 'hitpay-verify', requestId: 'pr_ok' })).status, 503);
  const rawPayload = JSON.stringify({ payment_request_id: 'pr_ok', status: 'completed' });
  const validSig = crypto.createHmac('sha256', 'hp_test_salt_secret').update(rawPayload).digest('hex');
  assert.equal((await hitpayPOST(new Request('https://aphrodite-gift.vercel.app/api/hitpay', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'hitpay-signature': validSig },
    body: rawPayload,
  }))).status, 503);
  assert.equal(store['accounts/user-1'], undefined);

  // 2. Even when live-enabled, an underpaid request (e.g. $0.50 for a Lifetime pass) NEVER grants a pass!
  setEnv(t, 'HITPAY_LIVE_ENABLED', 'true');
  const { store: store2 } = mockServices(t, {
    requests: {
      pr_cheap: { id: 'pr_cheap', status: 'completed', amount: '0.50', currency: 'SGD', reference_number: 'PASS:lifetime:user-1:abc' },
    },
  });
  const cheapRes = await (await postAccount({ action: 'hitpay-verify', requestId: 'pr_cheap' })).json();
  assert.equal(cheapRes.status, 'unpaid');
  assert.equal(store2['accounts/user-1'], undefined);

  // 3. Missing HITPAY_SALT in production rejects webhooks (no unsigned bypass!)
  setEnv(t, 'HITPAY_SALT', '');
  const unsigned = await hitpayPOST(new Request('https://aphrodite-gift.vercel.app/api/hitpay', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: rawPayload,
  }));
  assert.equal(unsigned.status, 400);
});
