import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { generateKeyPairSync, sign, createHash } from 'node:crypto';
import { GET as polarGET, POST as polarPOST } from '../app/api/polar/route.ts';
import { POST as accountPOST } from '../app/api/account/route.ts';
import { PLANS } from '../lib/plans.ts';
import { HIGH_USD } from '../lib/pricing.ts';

const DAY = 24 * 60 * 60 * 1000;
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
  process.env[name] = value;
  t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
}

function configure(t) {
  setEnv(t, 'FIREBASE_SERVICE_ACCOUNT', JSON.stringify({ client_email: 'server@aphrodite-test.iam.gserviceaccount.com', private_key: serviceKey, project_id: PROJECT }));
  setEnv(t, 'NEXT_PUBLIC_FIREBASE_PROJECT_ID', PROJECT);
  setEnv(t, 'NEXT_PUBLIC_FIREBASE_DATABASE_URL', 'https://db.example');
  setEnv(t, 'POLAR_ACCESS_TOKEN', 'polar_oat_test_secret');
  setEnv(t, 'POLAR_WEBHOOK_SECRET', 'whsec_' + Buffer.from('polar-webhook-test-key').toString('base64'));
  setEnv(t, 'POLAR_PRODUCT_MONTH', 'prod-month');
  setEnv(t, 'POLAR_PRODUCT_QUARTER', 'prod-quarter');
  setEnv(t, 'POLAR_PRODUCT_YEAR', 'prod-year');
  setEnv(t, 'POLAR_PRODUCT_LIFETIME', 'prod-lifetime');
}

function mockServices(t, { store = {}, checkouts = {}, orders = {} } = {}) {
  const tag = value => createHash('sha1').update(JSON.stringify(value ?? null)).digest('hex');
  const writes = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const u = String(url), method = options.method ?? 'GET', headers = options.headers ?? {};
    if (u.includes('/service_accounts/v1/jwk/securetoken')) return Response.json({ keys: [publicJwk] }, { headers: { 'cache-control': 'max-age=60' } });
    if (u === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'google-token', expires_in: 3600 });
    if (u === 'https://api.polar.sh/v1/checkouts/' && method === 'POST') {
      const body = JSON.parse(options.body);
      writes.push({ url: u, method, body });
      return Response.json({ id: 'chk_new', url: 'https://buy.polar.sh/chk_new', status: 'open' }, { status: 201 });
    }
    if (u.startsWith('https://api.polar.sh/v1/checkouts/')) {
      const id = decodeURIComponent(u.split('/').pop());
      return Response.json(checkouts[id] ?? { error: 'Not found' }, { status: checkouts[id] ? 200 : 404 });
    }
    if (u.startsWith('https://api.polar.sh/v1/orders/')) {
      const id = decodeURIComponent(u.split('/').pop());
      return Response.json(orders[id] ?? { error: 'Not found' }, { status: orders[id] ? 200 : 404 });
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

function signWebhook(body, secret, id = 'msg_1', ts = String(Math.floor(Date.now() / 1000))) {
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const sig = crypto.createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64');
  return { 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': `v1,${sig}` };
}

test('Polar status exposes readiness without leaking the access token', async t => {
  configure(t);
  const res = await polarGET();
  assert.deepEqual(await res.json(), { configured: true });
  setEnv(t, 'POLAR_ACCESS_TOKEN', '');
  assert.deepEqual(await (await polarGET()).json(), { configured: false });
});

test('Polar checkout uses uniform global prices across all countries while unlocking local currencies', async t => {
  configure(t);
  const { writes } = mockServices(t);

  const call = (plan, country) => accountPOST(new Request('https://aphrodite-gift.vercel.app/api/account', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken()}`, 'Content-Type': 'application/json', 'x-vercel-ip-country': country },
    body: JSON.stringify({ action: 'polar-checkout', plan, origin: 'https://aphrodite-gift.vercel.app' }),
  }));

  const idRes = await (await call('year', 'ID')).json();
  assert.equal(idRes.checkoutUrl, 'https://buy.polar.sh/chk_new');
  const idBody = writes.find(w => w.url?.includes('/checkouts/')).body;
  assert.deepEqual(idBody.products, ['prod-year']);
  assert.equal(idBody.currency, 'idr');
  assert.ok(idBody.prices['prod-year'].some(p => p.price_currency === 'php'));
  assert.ok(idBody.prices['prod-year'].some(p => p.price_currency === 'usd' && p.price_amount === 1499));
  assert.ok(idBody.prices['prod-year'].some(p => p.price_currency === 'idr'));
  assert.deepEqual(idBody.metadata, { kind: 'pass', uid: 'user-1', plan: 'year', region: 'standard' });

  await call('quarter', 'US');
  const usBody = writes.filter(w => w.url?.includes('/checkouts/'))[1].body;
  assert.deepEqual(usBody.products, ['prod-quarter']);
  assert.equal(usBody.currency, 'usd');
  assert.ok(usBody.prices['prod-quarter'].some(p => p.price_currency === 'php')); // org default currency required by Polar
  assert.ok(usBody.prices['prod-quarter'].some(p => p.price_currency === 'usd' && p.price_amount === Math.round(Number(HIGH_USD.quarter) * 100)));

  await call('month', 'KR');
  const krBody = writes.filter(w => w.url?.includes('/checkouts/'))[2].body;
  assert.equal(krBody.currency, 'krw');
  assert.ok(krBody.prices['prod-month'].some(p => p.price_currency === 'krw' && p.price_amount === 3960));
  assert.ok(krBody.prices['prod-month'].some(p => p.price_currency === 'usd' && p.price_amount === 299));
  assert.ok(krBody.prices['prod-month'].some(p => p.price_currency === 'php'));
});

test('Polar webhook and return verification grant the pass exactly once and reject forged signatures or mismatched users', async t => {
  configure(t);
  const { store } = mockServices(t, {
    checkouts: {
      chk_ok: { id: 'chk_ok', status: 'succeeded', total_amount: 1500, currency: 'usd', metadata: { kind: 'pass', uid: 'user-1', plan: 'year' } },
      chk_other: { id: 'chk_other', status: 'succeeded', total_amount: 1500, currency: 'usd', metadata: { kind: 'pass', uid: 'someone-else', plan: 'year' } },
      chk_open: { id: 'chk_open', status: 'open', total_amount: 1500, currency: 'usd', metadata: { kind: 'pass', uid: 'user-1', plan: 'year' } },
      chk_confirmed: { id: 'chk_confirmed', status: 'confirmed', total_amount: 1500, currency: 'usd', metadata: { kind: 'pass', uid: 'user-1', plan: 'year' } },
    },
    orders: {
      ord_ok: { id: 'ord_ok', status: 'paid', paid: true, checkout_id: 'chk_ok', total_amount: 1500, currency: 'usd', metadata: { kind: 'pass', uid: 'user-1', plan: 'year' } },
      ord_fallback: { id: 'ord_fallback', status: 'paid', paid: true, checkout_id: 'chk_fb', product_id: 'prod-month', total_amount: 22500, currency: 'php', customer: { external_id: 'user-2' }, metadata: {} },
    },
  });

  // Forged signature rejected
  const raw = JSON.stringify({ type: 'order.paid', data: { id: 'ord_ok' } });
  const bad = await polarPOST(new Request('https://aphrodite-gift.vercel.app/api/polar?action=webhook', {
    method: 'POST',
    headers: { 'webhook-id': 'msg_1', 'webhook-timestamp': String(Math.floor(Date.now() / 1000)), 'webhook-signature': 'v1,invalid' },
    body: raw,
  }));
  assert.equal(bad.status, 400);

  // Valid webhook grants pass once
  const good = await polarPOST(new Request('https://aphrodite-gift.vercel.app/api/polar?action=webhook', {
    method: 'POST',
    headers: signWebhook(raw, process.env.POLAR_WEBHOOK_SECRET),
    body: raw,
  }));
  assert.equal(good.status, 200);
  assert.deepEqual(await good.json(), { received: true, granted: true });
  const firstUntil = store['accounts/user-1'].passUntil;
  assert.ok(firstUntil > Date.now() + (PLANS.year.days - 1) * DAY);

  // Browser return for the same checkout does NOT double-add time
  const back = await (await accountPOST(new Request('https://aphrodite-gift.vercel.app/api/account', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'polar-verify', checkoutId: 'chk_ok' }),
  }))).json();
  assert.equal(back.status, 'paid');
  assert.equal(store['accounts/user-1'].passUntil, firstUntil);
  assert.equal(store['accounts/user-1'].passes.length, 1);

  // Someone else's checkout is rejected (403) and unpaid stays unpaid
  const stolen = await accountPOST(new Request('https://aphrodite-gift.vercel.app/api/account', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'polar-verify', checkoutId: 'chk_other' }),
  }));
  assert.equal(stolen.status, 403);

  const openRes = await (await accountPOST(new Request('https://aphrodite-gift.vercel.app/api/account', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'polar-verify', checkoutId: 'chk_open' }),
  }))).json();
  assert.equal(openRes.status, 'unpaid');

  // Settling checkout ("confirmed") reports pending so client polls smoothly instead of showing an error
  const pendingRes = await (await accountPOST(new Request('https://aphrodite-gift.vercel.app/api/account', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'polar-verify', checkoutId: 'chk_confirmed' }),
  }))).json();
  assert.equal(pendingRes.status, 'pending');

  // Order webhook with empty metadata still credits Firebase via customer.external_id + product_id fallback
  const fbRaw = JSON.stringify({ type: 'order.paid', data: { id: 'ord_fallback' } });
  const fbRes = await polarPOST(new Request('https://aphrodite-gift.vercel.app/api/polar?action=webhook', {
    method: 'POST',
    headers: signWebhook(fbRaw, process.env.POLAR_WEBHOOK_SECRET, 'msg_fb'),
    body: fbRaw,
  }));
  assert.equal(fbRes.status, 200);
  assert.deepEqual(await fbRes.json(), { received: true, granted: true });
  assert.ok(store['accounts/user-2'].passUntil > Date.now() + (PLANS.month.days - 1) * DAY);
});
