import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { POST } from '../app/api/unlock/route.ts';
import { isVipCode } from '../lib/server/vip.ts';

function setEnv(t, name, value) {
  const previous = process.env[name];
  process.env[name] = value;
  t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
}

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const serviceAccount = JSON.stringify({ client_email: 'server@aphrodite-test.iam.gserviceaccount.com', private_key: privateKey, project_id: 'aphrodite-test' });

function configure(t) {
  setEnv(t, 'FIREBASE_SERVICE_ACCOUNT', serviceAccount);
  setEnv(t, 'NEXT_PUBLIC_FIREBASE_DATABASE_URL', 'https://gifts.example');
  setEnv(t, 'DEV_VIP_CODES', 'rose-garden-7421, Second Code');
  setEnv(t, 'PAYPAL_CLIENT_ID', 'client');
  setEnv(t, 'PAYPAL_CLIENT_SECRET', 'secret');
}

// A fake Google, Firebase, and PayPal. Records every database write so tests can assert on them.
function mockServices(t, { giftStatus = 'pending', order } = {}) {
  const writes = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const u = String(url);
    if (u === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'google-token', expires_in: 3600 });
    if (u.endsWith('/v1/oauth2/token')) return Response.json({ access_token: 'paypal-token' });
    if (u.includes('/v2/checkout/orders/')) return Response.json(order);
    if (u.startsWith('https://gifts.example/') && (options.method ?? 'GET') === 'GET') return Response.json(giftStatus);
    writes.push({ url: u, method: options.method, body: JSON.parse(options.body ?? 'null'), auth: options.headers?.Authorization });
    return Response.json({});
  });
  return writes;
}

const unlock = body => POST(new Request('https://gift.example/api/unlock', { method: 'POST', body: JSON.stringify(body) }));
const giftPatch = writes => writes.find(w => w.url === 'https://gifts.example/gifts/APH-TEST.json');
const paidOrder = (overrides = {}) => ({
  status: 'COMPLETED',
  payer: { email_address: 'payer@example.com' },
  purchase_units: [{ custom_id: 'APH-TEST', payments: { captures: [{ id: 'CAP-1', status: 'COMPLETED', amount: { currency_code: 'USD', value: '1.99' } }] } }],
  ...overrides,
});

test('VIP codes come only from the server variable and ignore case and spaces', t => {
  setEnv(t, 'DEV_VIP_CODES', 'rose-garden-7421, Second Code');
  setEnv(t, 'NEXT_PUBLIC_DEV_VIP_CODES', 'PUBLIC-CODE');
  assert.equal(isVipCode('ROSE-GARDEN-7421'), true);
  assert.equal(isVipCode(' secondcode '), true);
  assert.equal(isVipCode('PUBLIC-CODE'), false);
  assert.equal(isVipCode('MYTHMYTH'), false);
  assert.equal(isVipCode(''), false);
  setEnv(t, 'DEV_VIP_CODES', '');
  assert.equal(isVipCode('ROSE-GARDEN-7421'), false);
});

test('a wrong VIP code never touches a gift (it only counts toward the hourly guess limit)', async t => {
  configure(t);
  const writes = mockServices(t);
  const res = await unlock({ action: 'vip', txId: 'APH-TEST', code: 'guess' });
  assert.equal(res.status, 403);
  assert.match((await res.json()).error, /tries left this hour/);
  assert.equal(giftPatch(writes), undefined, 'no gift is unlocked');
  assert.ok(writes.length > 0 && writes.every(w => w.url.includes('/vipGuesses/')), 'the only writes are the guess tallies');
});

test('a real VIP code unlocks the gift as the server account', async t => {
  configure(t);
  const writes = mockServices(t);
  const res = await unlock({ action: 'vip', txId: 'APH-TEST', code: 'rose-garden-7421' });
  assert.equal(res.status, 200);
  const patch = giftPatch(writes);
  assert.equal(patch.method, 'PATCH');
  assert.equal(patch.auth, 'Bearer google-token');
  assert.equal(patch.body.status, 'unlocked');
  assert.equal(patch.body.paymentMethod, 'dev_vip');
});

test('a gift that was never wrapped cannot be unlocked', async t => {
  configure(t);
  const writes = mockServices(t, { giftStatus: null });
  const res = await unlock({ action: 'vip', txId: 'APH-TEST', code: 'rose-garden-7421' });
  assert.equal(res.status, 500);
  assert.equal(giftPatch(writes), undefined);
});

test('PayPal unlocks only a completed, full-price payment for this exact gift', async t => {
  configure(t);
  for (const order of [
    paidOrder({ status: 'APPROVED' }),
    paidOrder({ purchase_units: [{ custom_id: 'APH-OTHER', payments: { captures: [{ id: 'CAP-1', status: 'COMPLETED', amount: { currency_code: 'USD', value: '1.99' } }] } }] }),
    paidOrder({ purchase_units: [{ custom_id: 'APH-TEST', payments: { captures: [{ id: 'CAP-1', status: 'COMPLETED', amount: { currency_code: 'USD', value: '0.01' } }] } }] }),
    paidOrder({ purchase_units: [{ custom_id: 'APH-TEST', payments: { captures: [{ id: 'CAP-1', status: 'PENDING', amount: { currency_code: 'USD', value: '1.99' } }] } }] }),
  ]) {
    const writes = mockServices(t, { order });
    const res = await unlock({ action: 'paypal', txId: 'APH-TEST', orderId: 'ORDER-1' });
    assert.equal(res.status, 402);
    assert.equal(writes.length, 0);
    globalThis.fetch.mock.restore();
  }
  const writes = mockServices(t, { order: paidOrder() });
  const res = await unlock({ action: 'paypal', txId: 'APH-TEST', orderId: 'ORDER-1' });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ref, 'CAP-1');
  assert.equal(giftPatch(writes).body.status, 'unlocked');
  assert.equal(giftPatch(writes).body.paymentRef, 'CAP-1');
});

test('without the service account key, nothing unlocks', async t => {
  configure(t);
  setEnv(t, 'FIREBASE_SERVICE_ACCOUNT', '');
  const writes = mockServices(t);
  const res = await unlock({ action: 'vip', txId: 'APH-TEST', code: 'rose-garden-7421' });
  assert.equal(res.status, 500);
  assert.equal(writes.length, 0);
});
