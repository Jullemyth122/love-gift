import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, createHash } from 'node:crypto';
import { GET, POST } from '../app/api/account/route.ts';
import { POST as paymongoPOST } from '../app/api/paymongo/route.ts';
import { POST as paypalWebhook } from '../app/api/paypal/route.ts';
import { FREE_GIFT_ENABLED, PLANS, TRIAL, TRIAL_MS, describeLimits, passOrderId, planForWords, planIds } from '../lib/plans.ts';
import { encodeGift, MESSAGE_WORDS_MAX } from '../lib/gift.ts';
import { passQuote } from '../lib/server/price-quote.ts';

const DAY = 24 * 60 * 60 * 1000;
const PROJECT = 'aphrodite-test';
// These run again as soon as the free gift is turned back on.
const whileFreeGiftOn = { skip: !FREE_GIFT_ENABLED && 'the free gift is turned off' };
const whileFreeGiftOff = { skip: FREE_GIFT_ENABLED && 'the free gift is turned on' };
// A signed-in account holding a month pass, with this many sends already used in the current stretch.
const monthPass = (sendsUsed = 0) => ({
  'accounts/user-1': { email: 'mika@example.com', createdAt: 1, trialEndsAt: 2, passUntil: Date.now() + 30 * DAY, passes: [{ plan: 'month', until: Date.now() + 30 * DAY }] },
  ...(sendsUsed ? { 'accounts/user-1/usage': { since: Date.now(), count: sendsUsed } } : {}),
});

function setEnv(t, name, value) {
  const previous = process.env[name];
  process.env[name] = value;
  t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
}

// Firebase signs sign-in tokens with keys Google publishes; these stand in for them.
const firebaseKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicJwk = { ...firebaseKeys.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const strangerKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64 = value => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
function idToken({ uid = 'user-1', email = 'mika@example.com', aud = PROJECT, exp = Date.now() / 1000 + 3600, key = firebaseKeys.privateKey } = {}) {
  const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
  const body = b64({ aud, iss: `https://securetoken.google.com/${aud}`, sub: uid, email, iat: Math.floor(Date.now() / 1000) - 10, exp: Math.floor(exp) });
  return `${head}.${body}.${sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key).toString('base64url')}`;
}

const serviceKey = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } }).privateKey;

function configure(t) {
  setEnv(t, 'FIREBASE_SERVICE_ACCOUNT', JSON.stringify({ client_email: 'server@aphrodite-test.iam.gserviceaccount.com', private_key: serviceKey, project_id: PROJECT }));
  setEnv(t, 'NEXT_PUBLIC_FIREBASE_PROJECT_ID', PROJECT);
  setEnv(t, 'NEXT_PUBLIC_FIREBASE_DATABASE_URL', 'https://db.example');
  setEnv(t, 'PAYPAL_CLIENT_ID', 'client');
  setEnv(t, 'PAYPAL_CLIENT_SECRET', 'secret');
  setEnv(t, 'PAYMONGO_SECRET_KEY', 'sk_test_x');
  setEnv(t, 'PAYMONGO_WEBHOOK_SECRET', '');
}

// A fake Google, realtime database (with ETag compare-and-set), PayPal, and PayMongo.
function mockServices(t, { store = {}, orders = {}, sessions = {} } = {}) {
  const tag = value => createHash('sha1').update(JSON.stringify(value ?? null)).digest('hex');
  const writes = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const u = String(url), method = options.method ?? 'GET', headers = options.headers ?? {};
    if (u.includes('/service_accounts/v1/jwk/securetoken')) return Response.json({ keys: [publicJwk] }, { headers: { 'cache-control': 'max-age=60' } });
    if (u === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'google-token', expires_in: 3600 });
    if (u.endsWith('/v1/oauth2/token')) return Response.json({ access_token: 'paypal-token' });
    if (u.includes('/v2/checkout/orders/')) return Response.json(orders[decodeURIComponent(u.split('/').pop())] ?? {}, { status: orders[decodeURIComponent(u.split('/').pop())] ? 200 : 404 });
    if (u.includes('api.paymongo.com/v1/checkout_sessions/')) return Response.json({ data: sessions[decodeURIComponent(u.split('/').pop())] });
    if (u.includes('api.paymongo.com/v1/checkout_sessions')) { writes.push({ url: u, method, body: JSON.parse(options.body) }); return Response.json({ data: { id: 'cs_new', attributes: { checkout_url: 'https://pay.example/cs_new' } } }); }
    if (u.startsWith('https://firestore.googleapis.com/')) return Response.json({});
    if (u.startsWith('https://db.example/')) {
      const path = decodeURIComponent(u.slice('https://db.example/'.length).replace(/\.json$/, ''));
      if (method === 'GET') {
        const value = store[path] && path.startsWith('accounts/') && path.split('/').length === 2
          ? { ...store[path], ...(store[`${path}/usage`] ? { usage: store[`${path}/usage`] } : {}) }
          : store[path];
        return Response.json(value ?? null, { headers: { etag: store[path] === undefined ? 'null_etag' : tag(store[path]) } });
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

const call = (handler, { token = idToken(), body, method = 'POST', headers = {} } = {}) => handler(new Request('https://gift.example/api/account', {
  method,
  headers: { ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}),
}));

test('only a real, current Firebase sign-in for this project is accepted', async t => {
  configure(t); mockServices(t);
  assert.equal((await call(GET, { token: '', method: 'GET' })).status, 401);
  assert.equal((await call(GET, { token: idToken({ key: strangerKeys.privateKey }), method: 'GET' })).status, 401);
  assert.equal((await call(GET, { token: idToken({ aud: 'someone-else' }), method: 'GET' })).status, 401);
  assert.equal((await call(GET, { token: idToken({ exp: Date.now() / 1000 - 60 }), method: 'GET' })).status, 401);
  assert.equal((await call(GET, { method: 'GET' })).status, 200);
});

test('signing in alone sends nothing: a new account needs a pass', whileFreeGiftOff, async t => {
  configure(t);
  const { store, writes } = mockServices(t, { store: { 'gifts/APH-T/status': 'pending' } });
  const account = await (await call(GET, { method: 'GET' })).json();
  assert.equal(account.active, false);
  assert.equal(account.source, 'none');
  assert.equal(account.tier, null);
  assert.equal(account.canSend, false);
  assert.equal(account.sendsLeft, 0);
  assert.equal(account.giftDays, 0);

  const refused = await send('APH-T');
  assert.equal(refused.status, 402);
  assert.match((await refused.json()).error, /Choose a pass/);
  assert.equal(unlockOf(writes, 'APH-T'), undefined);
  assert.equal(store['gifts/APH-T/status'], 'pending');
  assert.equal(store['accounts/user-1/usage'], undefined);
});

test('an account that never used its free gift can’t claim it now', whileFreeGiftOff, async t => {
  configure(t);
  const { writes } = mockServices(t, { store: {
    'accounts/user-1': { email: 'mika@example.com', createdAt: Date.now(), trialEndsAt: Date.now() + 14 * DAY, passUntil: 0 },
    'gifts/APH-T/status': 'pending',
  } });
  assert.equal((await send('APH-T')).status, 402);
  assert.equal(unlockOf(writes, 'APH-T'), undefined);
});

test('a pass bought after being refused sends the gift that was waiting', whileFreeGiftOff, async t => {
  configure(t);
  const { writes } = mockServices(t, {
    store: { 'gifts/APH-T/status': 'pending' },
    orders: { 'O-M': paypalOrder(passOrderId('month', 'user-1'), PLANS.month.usd) },
  });
  assert.equal((await send('APH-T')).status, 402);
  await call(POST, { body: { action: 'paypal', plan: 'month', orderId: 'O-M' } });
  const sent = await send('APH-T');
  assert.equal(sent.status, 200);
  assert.equal(unlockOf(writes, 'APH-T').body.status, 'unlocked');
  assert.equal(unlockOf(writes, 'APH-T').body.tier, 'month');
});

test('two simultaneous sends can’t spend a pass’s last send twice', async t => {
  configure(t);
  const { writes } = mockServices(t, { store: {
    ...monthPass(PLANS.month.sends - 1),
    'gifts/APH-RACE-A/status': 'pending', 'gifts/APH-RACE-B/status': 'pending',
  } });
  const responses = await Promise.all([send('APH-RACE-A'), send('APH-RACE-B')]);
  assert.deepEqual(responses.map(res => res.status).sort(), [200, 429]);
  assert.equal(writes.filter(w => w.path?.startsWith('gifts/') && w.body?.status === 'unlocked').length, 1);
});

test('one free gift belongs to the account, even after the legacy trial deadline', whileFreeGiftOn, async t => {
  configure(t); const { store } = mockServices(t);
  const first = await (await call(GET, { method: 'GET' })).json();
  assert.equal(first.active, true);
  assert.equal(first.source, 'trial');
  assert.ok(Math.abs(first.trialEndsAt - (Date.now() + TRIAL_MS)) < 5000);
  store['accounts/user-1'].trialEndsAt = Date.now() - DAY; // two weeks later
  const later = await (await call(GET, { method: 'GET' })).json();
  assert.equal(later.active, true);
  assert.equal(later.source, 'trial');
  assert.equal(later.canSend, true);
  assert.equal(later.sendsLeft, 1);
  assert.equal(later.sendsResetAt, 0);
});

test('sending uses the account’s free gift and another sign-in never grants a second', whileFreeGiftOn, async t => {
  configure(t);
  const { store, writes } = mockServices(t, { store: { 'gifts/APH-T/status': 'pending' } });
  const sent = await call(POST, { body: { action: 'send', txId: 'APH-T' } });
  assert.equal(sent.status, 200);
  const unlock = writes.find(w => w.path === 'gifts/APH-T' && w.method === 'PATCH');
  assert.equal(unlock.body.status, 'unlocked');
  assert.equal(unlock.body.paymentMethod, 'pass');
  assert.ok(store['accounts/user-1/gifts/APH-T']); // filed under the sender

  store['accounts/user-1'].trialEndsAt = Date.now() - DAY;
  store['accounts/user-1/usage'].since -= 365 * DAY;
  const signedInAgain = await (await call(GET, { method: 'GET' })).json();
  assert.equal(signedInAgain.canSend, false);
  assert.equal(signedInAgain.sendsLeft, 0);
  assert.equal(signedInAgain.sendsResetAt, 0);
  store['gifts/APH-U/status'] = 'pending';
  const refused = await call(POST, { body: { action: 'send', txId: 'APH-U' } });
  assert.equal(refused.status, 429);
  assert.equal(writes.some(w => w.path === 'gifts/APH-U'), false);
});

const paypalOrder = (customId, value) => ({
  status: 'COMPLETED',
  purchase_units: [{ custom_id: customId, payments: { captures: [{ id: `CAP-${customId}-${value}`, status: 'COMPLETED', amount: { currency_code: 'USD', value } }] } }],
});

test('a PayPal pass adds its time once, after the free trial, and only for whoever paid', async t => {
  configure(t);
  const { store } = mockServices(t, { orders: {
    'O-1': paypalOrder(passOrderId('quarter', 'user-1'), PLANS.quarter.usd),
    'O-2': paypalOrder(passOrderId('quarter', 'someone-else'), PLANS.quarter.usd),
    'O-3': paypalOrder(passOrderId('year', 'user-1'), '1.99'),
  } });
  const start = await (await call(GET, { method: 'GET' })).json();
  const paid = await (await call(POST, { body: { action: 'paypal', plan: 'quarter', orderId: 'O-1' } })).json();
  assert.equal(paid.account.passUntil, start.trialEndsAt + PLANS.quarter.days * DAY); // the free trial isn't lost
  assert.equal(paid.account.source, 'pass');
  // Checking the same payment again adds nothing.
  const again = await (await call(POST, { body: { action: 'paypal', plan: 'quarter', orderId: 'O-1' } })).json();
  assert.equal(again.account.passUntil, paid.account.passUntil);
  // Someone else's payment, or too little for the plan, adds nothing.
  assert.equal((await call(POST, { body: { action: 'paypal', plan: 'quarter', orderId: 'O-2' } })).status, 402);
  assert.equal((await call(POST, { body: { action: 'paypal', plan: 'year', orderId: 'O-3' } })).status, 402);
  assert.equal(store['accounts/user-1'].passUntil, paid.account.passUntil);
});

const paymongoSession = (id, { uid = 'user-1', plan = 'month', paid = true, amount = PLANS[plan].centavos } = {}) => ({
  id,
  attributes: {
    checkout_url: '', status: 'active', livemode: false, metadata: { kind: 'pass', uid, plan },
    payments: paid ? [{ id: `pay_${id}`, attributes: { amount, currency: 'PHP', status: 'paid', livemode: false } }] : [],
  },
});

test('a PayMongo pass is added once whether the webhook or the return page sees it first', async t => {
  configure(t);
  const { store } = mockServices(t, { sessions: {
    cs_1: paymongoSession('cs_1', { plan: 'year' }),
    cs_2: paymongoSession('cs_2', { uid: 'someone-else' }),
    cs_3: paymongoSession('cs_3', { paid: false }),
  } });
  await call(GET, { method: 'GET' });
  const trialEnds = store['accounts/user-1'].trialEndsAt;
  const hook = await paymongoPOST(new Request('https://gift.example/api/paymongo?action=webhook', { method: 'POST', body: JSON.stringify({ data: { attributes: { data: { id: 'cs_1' } } } }) }));
  assert.equal(hook.status, 200);
  assert.equal(store['accounts/user-1'].passUntil, trialEnds + PLANS.year.days * DAY);
  const back = await (await call(POST, { body: { action: 'paymongo-verify', sessionId: 'cs_1' } })).json();
  assert.equal(back.status, 'paid');
  assert.equal(store['accounts/user-1'].passUntil, trialEnds + PLANS.year.days * DAY); // not twice
  assert.equal((await call(POST, { body: { action: 'paymongo-verify', sessionId: 'cs_2' } })).status, 403);
  assert.equal((await (await call(POST, { body: { action: 'paymongo-verify', sessionId: 'cs_3' } })).json()).status, 'unpaid');
});

test('a PayMongo pass checkout charges the plan’s price and remembers who and which plan', async t => {
  configure(t);
  const { writes } = mockServices(t);
  const res = await (await call(POST, { body: { action: 'paymongo-checkout', plan: 'year', origin: 'https://aphrodite-gift.vercel.app' } })).json();
  assert.equal(res.checkoutUrl, 'https://pay.example/cs_new');
  const created = writes.find(w => w.url?.includes('checkout_sessions')).body.data.attributes;
  assert.equal(created.line_items[0].amount, 96000);
  assert.deepEqual(created.metadata, { kind: 'pass', uid: 'user-1', plan: 'year' });
  assert.equal(created.success_url, 'https://aphrodite-gift.vercel.app/?paymongo_pass=year');
});

const send = txId => call(POST, { body: { action: 'send', txId } });
const unlockOf = (writes, txId) => writes.find(w => w.path === `gifts/${txId}` && w.method === 'PATCH');

test('two simultaneous free sends unlock only one gift', whileFreeGiftOn, async t => {
  configure(t);
  const { writes } = mockServices(t, { store: {
    'gifts/APH-RACE-A/status': 'pending', 'gifts/APH-RACE-B/status': 'pending',
  } });
  const responses = await Promise.all([send('APH-RACE-A'), send('APH-RACE-B')]);
  assert.deepEqual(responses.map(res => res.status).sort(), [200, 429]);
  assert.equal(writes.filter(w => w.path?.startsWith('gifts/') && w.body?.status === 'unlocked').length, 1);
});

test('legacy usage blocks another free gift even when the original gift has been deleted', whileFreeGiftOn, async t => {
  configure(t);
  mockServices(t, { store: {
    'accounts/user-1': { email: 'mika@example.com', createdAt: 1, trialEndsAt: 2, passUntil: 0 },
    'accounts/user-1/usage': { since: 1, count: 1 },
    'gifts/APH-NEW/status': 'pending',
  } });
  assert.equal((await send('APH-NEW')).status, 429);
});

const wordsOf = n => Array(n).fill('love').join(' ');

test('each pass holds its own length of note', async t => {
  configure(t);
  const { statusOf } = await import('../lib/server/accounts.ts');
  const expected = { month: 2000, quarter: 5000, year: 7500, lifetime: 7500 };
  const now = Date.now();
  for (const [id, words] of Object.entries(expected)) {
    assert.equal(PLANS[id].words, words);
    assert.equal(statusOf({ email: '', createdAt: 1, trialEndsAt: 2, passUntil: now + DAY, passes: [{ plan: id, until: now + DAY }] }, now).wordLimit, words);
  }
  assert.equal(Math.max(...planIds.map(id => PLANS[id].words)), MESSAGE_WORDS_MAX); // no pass promises more than a gift can carry
  assert.equal(statusOf({ email: '', createdAt: 1, trialEndsAt: 2, passUntil: 0 }, now).wordLimit, 0);
  assert.match(describeLimits(PLANS.month), /^3 gifts every 14 days · each open 14 days · notes up to 2,000 words$/);
  assert.deepEqual([1, 2000, 2001, 5001, 7500].map(planForWords), ['month', 'month', 'quarter', 'year', 'year']);
});

test('a note longer than the pass isn’t sent, and doesn’t cost a send', async t => {
  configure(t);
  const { store, writes } = mockServices(t, { store: { ...monthPass(), 'gifts/APH-L/status': 'pending', 'gifts/APH-L/gift/message': wordsOf(2001) } });
  const refused = await send('APH-L');
  assert.equal(refused.status, 413);
  assert.match((await refused.json()).error, /2,001 words and your pass holds 2,000.*3 months pass/);
  assert.equal(unlockOf(writes, 'APH-L'), undefined);
  assert.equal(store['accounts/user-1/usage'], undefined);
});

test('a note right at the limit sends', async t => {
  configure(t);
  const { writes } = mockServices(t, { store: { ...monthPass(), 'gifts/APH-L/status': 'pending', 'gifts/APH-L/gift/message': wordsOf(2000) } });
  assert.equal((await send('APH-L')).status, 200);
  assert.ok(unlockOf(writes, 'APH-L'));
});

test('a bigger pass carries the longer note the smaller one refused', async t => {
  configure(t);
  const { writes } = mockServices(t, { store: {
    'accounts/user-1': { email: 'mika@example.com', createdAt: 1, trialEndsAt: 2, passUntil: Date.now() + 90 * DAY, passes: [{ plan: 'month', until: Date.now() + 30 * DAY }, { plan: 'quarter', until: Date.now() + 90 * DAY }] },
    'gifts/APH-L/status': 'pending', 'gifts/APH-L/gift/message': wordsOf(5000),
  } });
  assert.equal((await send('APH-L')).status, 200);
  assert.ok(unlockOf(writes, 'APH-L'));
});

test('a gift saved only in its encoded form is still measured', async t => {
  configure(t);
  const encoded = encodeGift({ version: 1, gift: 'roses', mood: 'Just because', to: 'Mika', from: 'Sam', message: wordsOf(2001) });
  const { writes } = mockServices(t, { store: { ...monthPass(), 'gifts/APH-L/status': 'pending', 'gifts/APH-L/encodedGift': encoded } });
  assert.equal((await send('APH-L')).status, 413);
  assert.equal(unlockOf(writes, 'APH-L'), undefined);
});

test('each pass: its price, how long it lasts, how many gifts it sends and how often they refill', async t => {
  configure(t);
  const { statusOf } = await import('../lib/server/accounts.ts');
  const expected = {
    month: ['2.99', 19200, 30, 3, 14, 14], quarter: ['6.99', 44800, 90, 6, 30, 30],
    year: ['14.99', 96000, 365, 12, 60, 60], lifetime: ['34.99', 224200, 36500, 20, 90, 90],
  };
  const now = Date.now();
  for (const [id, [usd, centavos, days, sends, perDays, giftDays]] of Object.entries(expected)) {
    assert.deepEqual([PLANS[id].usd, PLANS[id].centavos, PLANS[id].days, PLANS[id].sends, PLANS[id].perDays, PLANS[id].giftDays], [usd, centavos, days, sends, perDays, giftDays]);
    const account = { email: '', createdAt: 1, trialEndsAt: 2, passUntil: now + 400 * DAY, passes: [{ plan: id, until: now + 400 * DAY }], usage: { since: now, count: sends } };
    assert.equal(statusOf(account, now).canSend, false);
    assert.equal(statusOf(account, now + perDays * DAY).sendsLeft, sends);
    assert.equal(statusOf(account, now + 401 * DAY).canSend, false);
  }
  const { writes } = mockServices(t);
  await call(POST, { body: { action: 'paymongo-checkout', plan: 'month' } });
  assert.equal(writes.find(w => w.url?.includes('checkout_sessions')).body.data.attributes.line_items[0].amount, 19200);
});

test('the free gift opens for exactly three days and never refills', whileFreeGiftOn, async t => {
  configure(t);
  const store = Object.fromEntries(['A', 'B'].map(id => [`gifts/APH-${id}/status`, 'pending']));
  const { writes } = mockServices(t, { store });
  assert.equal((await send('APH-A')).status, 200);
  const unlock = unlockOf(writes, 'APH-A');
  assert.equal(TRIAL.giftDays, 3);
  assert.ok(Math.abs(unlock.body.expiresAt - (Date.now() + 3 * DAY)) < 5000);
  assert.equal(unlock.body.tier, 'trial');

  store['accounts/user-1/usage'].since -= 365 * DAY;
  const refused = await send('APH-B');
  assert.equal(refused.status, 429);
  const body = await refused.json();
  assert.equal(body.account.sendsLeft, 0);
  assert.equal(body.account.canSend, false);
  assert.match(body.error, /free gift/);
  assert.equal(unlockOf(writes, 'APH-B'), undefined);
});

test('the lifetime pass never ends, and sends the most gifts, open the longest', async t => {
  configure(t);
  const { store } = mockServices(t, { orders: { 'O-L': paypalOrder(passOrderId('lifetime', 'user-1'), PLANS.lifetime.usd) } });
  const { account } = await (await call(POST, { body: { action: 'paypal', plan: 'lifetime', orderId: 'O-L' } })).json();
  assert.equal(account.tier, 'lifetime');
  assert.equal(account.sendLimit, 20);
  assert.equal(account.wordLimit, PLANS.year.words);
  assert.equal(account.perDays, 90);
  assert.equal(account.giftDays, 90);
  assert.ok(account.passUntil > Date.now() + 99 * 365 * DAY);
  assert.equal(store['accounts/user-1'].passes[0].plan, 'lifetime');
});

test('a pass raises the limits and keeps gifts open longer; the best pass held wins', async t => {
  configure(t);
  const { store, writes } = mockServices(t, {
    store: { 'gifts/APH-M/status': 'pending', 'gifts/APH-Y/status': 'pending' },
    orders: { 'O-M': paypalOrder(passOrderId('month', 'user-1'), PLANS.month.usd), 'O-Y': paypalOrder(passOrderId('year', 'user-1'), PLANS.year.usd) },
  });
  const month = (await (await call(POST, { body: { action: 'paypal', plan: 'month', orderId: 'O-M' } })).json()).account;
  assert.equal(month.tier, 'month');
  assert.equal(month.sendLimit, 3);
  assert.equal(month.perDays, 14);
  const sent = await (await send('APH-M')).json();
  assert.ok(Math.abs(sent.expiresAt - (Date.now() + 14 * DAY)) < 5000);
  assert.equal(sent.account.sendsLeft, 2);

  const year = (await (await call(POST, { body: { action: 'paypal', plan: 'year', orderId: 'O-Y' } })).json()).account;
  assert.equal(year.tier, 'year'); // starts counting now, though its time is added after the month
  assert.equal(store['accounts/user-1'].passes.length, 2);
  await send('APH-Y');
  assert.ok(Math.abs(unlockOf(writes, 'APH-Y').body.expiresAt - (Date.now() + PLANS.year.giftDays * DAY)) < 5000);
});

test('buying a pass keeps gifts already sent open longer, but never reopens a closed one', async t => {
  configure(t);
  const now = Date.now();
  const { store, writes } = mockServices(t, {
    store: {
      'accounts/user-1/gifts': { 'APH-OPEN': now - 2 * 60 * 60 * 1000, 'APH-SHUT': now - 2 * DAY },
      'gifts/APH-OPEN/expiresAt': now + 22 * 60 * 60 * 1000,
      'gifts/APH-SHUT/expiresAt': now - DAY,
    },
    orders: { 'O-Y': paypalOrder(passOrderId('year', 'user-1'), PLANS.year.usd) },
  });
  await call(POST, { body: { action: 'paypal', plan: 'year', orderId: 'O-Y' } });
  const extended = writes.find(w => w.path === 'gifts/APH-OPEN' && w.method === 'PATCH');
  assert.equal(extended.body.expiresAt, store['accounts/user-1/gifts']['APH-OPEN'] + PLANS.year.giftDays * DAY);
  assert.equal(writes.some(w => w.path === 'gifts/APH-SHUT'), false);
});

test('the lifetime pass holds its open gifts to 300,000 words together, and a closed gift frees its words', async t => {
  configure(t);
  const now = Date.now();
  const lifetime = { 'accounts/user-1': { email: 'mika@example.com', createdAt: 1, trialEndsAt: 2, passUntil: now + 36500 * DAY, passes: [{ plan: 'lifetime', until: now + 36500 * DAY }] } };
  const open = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`APH-O${i}`, { until: now + (i + 1) * DAY, words: 7400 }]));
  const { store, writes } = mockServices(t, { store: { ...lifetime, 'accounts/user-1/open': open, 'gifts/APH-L/status': 'pending', 'gifts/APH-L/gift/message': wordsOf(7500) } });
  const refused = await send('APH-L');
  assert.equal(refused.status, 413);
  assert.match((await refused.json()).error, /already hold 296,000 words.*300,000 words open at once.*7,500-word note can go out when an older gift closes, in (24 hours|1 day)/);
  assert.equal(unlockOf(writes, 'APH-L'), undefined);
  assert.equal(store['accounts/user-1/usage'], undefined); // refusing costs no send

  store['accounts/user-1/open']['APH-O0'].until = now - 1; // the oldest closes
  assert.equal((await send('APH-L')).status, 200);
  const filed = writes.find(w => w.path === 'accounts/user-1/open' && w.method === 'PATCH');
  assert.equal(filed.body['APH-L'].words, 7500);
  assert.equal(filed.body['APH-O0'], null); // closed gifts are dropped from the tally
});

test('every pass files what it sends, so the words-at-once is known', async t => {
  configure(t);
  const { writes } = mockServices(t, { store: { ...monthPass(), 'gifts/APH-L/status': 'pending', 'gifts/APH-L/gift/message': wordsOf(120) } });
  const sent = await (await send('APH-L')).json();
  const filed = writes.find(w => w.path === 'accounts/user-1/open' && w.method === 'PATCH');
  assert.deepEqual(filed.body['APH-L'], { until: sent.expiresAt, words: 120 });
});

test('a pass bought before there were tiers gets the most generous limits', async t => {
  configure(t);
  mockServices(t, { store: { 'accounts/user-1': { email: 'mika@example.com', createdAt: 1, trialEndsAt: 2, passUntil: Date.now() + DAY } } });
  const status = await (await call(GET, { method: 'GET' })).json();
  assert.equal(status.tier, 'year');
});

test('sending a gift that already went out costs nothing, and a failed send is given back', async t => {
  configure(t);
  const { store } = mockServices(t, { store: { ...monthPass(), 'gifts/APH-T/status': 'pending' } });
  assert.equal((await send('APH-NEVER-WRAPPED')).status, 500);
  assert.equal(store['accounts/user-1/usage'].count, 0);

  await send('APH-T');
  store['gifts/APH-T/status'] = 'unlocked';
  assert.equal((await send('APH-T')).status, 200);
  assert.equal(store['accounts/user-1/usage'].count, 1);
});

const paypalEvent = body => paypalWebhook(new Request('https://gift.example/api/paypal', { method: 'POST', body: JSON.stringify(body) }));

test('the PayPal webhook adds a paid pass even if the buyer closed the page, once', async t => {
  configure(t);
  const quote = await passQuote('lifetime', 'user-1', 'PH');
  const { store } = mockServices(t, { orders: { 'O-L': paypalOrder(quote.customId, PLANS.lifetime.usd), 'O-OLD': paypalOrder(passOrderId('lifetime', 'user-1'), '19.99') } });
  // (An unquoted order paying less than the uniform price is rejected by the webhook.)
  const old = { event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { id: 'CAP0', supplementary_data: { related_ids: { order_id: 'O-OLD' } } } };
  assert.deepEqual(await (await paypalEvent(old)).json(), { received: true, granted: false });
  const event = { event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { id: 'CAP', supplementary_data: { related_ids: { order_id: 'O-L' } } } };
  assert.deepEqual(await (await paypalEvent(event)).json(), { received: true, granted: true });
  assert.equal(store['accounts/user-1'].passes[0].plan, 'lifetime');
  await paypalEvent(event); // PayPal resends
  const back = await (await call(POST, { body: { action: 'paypal', plan: 'lifetime', orderId: 'O-L' } })).json(); // and the page reports in late
  assert.equal(back.account.tier, 'lifetime');
  assert.equal(store['accounts/user-1'].passes.length, 1);

  assert.equal((await paypalEvent({ event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { supplementary_data: { related_ids: { order_id: 'FORGED' } } } })).status, 500);
  assert.equal((await paypalEvent({ event_type: 'BILLING.SOMETHING' })).status, 200);
});

test('paying the lifetime price is a lifetime pass, whichever plan it was paid for', async t => {
  configure(t);
  mockServices(t, {
    orders: { 'O-BIG': paypalOrder(passOrderId('month', 'user-1'), PLANS.lifetime.usd) },
    sessions: { cs_big: paymongoSession('cs_big', { uid: 'user-2', plan: 'month', amount: PLANS.lifetime.centavos }) },
  });
  const paypal = await (await call(POST, { body: { action: 'paypal', plan: 'month', orderId: 'O-BIG' } })).json();
  assert.equal(paypal.account.tier, 'lifetime');
  const paymongo = await (await call(POST, { token: idToken({ uid: 'user-2' }), body: { action: 'paymongo-verify', sessionId: 'cs_big' } })).json();
  assert.equal(paymongo.account.tier, 'lifetime');
});

test('a pass costs the same uniform price worldwide: the price is the server\'s, signed into the order, and paying under it adds nothing', async t => {
  configure(t);
  const quote = await passQuote('month', 'user-1', 'US');
  assert.equal(quote.value, '2.99');
  const forged = quote.customId.replace(':2.99:', ':1.99:');
  const { store } = mockServices(t, { orders: {
    'O-LOW': paypalOrder(quote.customId, '1.99'), 'O-FORGED': paypalOrder(forged, '1.99'),
    'O-OLD': paypalOrder(passOrderId('month', 'user-1'), '1.99'), 'O-OK': paypalOrder(quote.customId, '2.99'),
  } });
  const us = { 'x-vercel-ip-country': 'US' }, ph = { 'x-vercel-ip-country': 'PH' };
  // The quote comes from the server uniformly across every country.
  assert.deepEqual(await (await call(POST, { body: { action: 'paypal-quote', plan: 'month' }, headers: us })).json(), quote);
  assert.equal((await (await call(POST, { body: { action: 'paypal-quote', plan: 'month' }, headers: ph })).json()).value, PLANS.month.usd);
  // Under the quote (from anywhere), or a quote changed by hand: nothing.
  assert.equal((await call(POST, { body: { action: 'paypal', plan: 'month', orderId: 'O-LOW' }, headers: ph })).status, 402);
  assert.equal((await call(POST, { body: { action: 'paypal', plan: 'month', orderId: 'O-FORGED' }, headers: ph })).status, 402);
  // An order from before quotes paid below the uniform price: rejected.
  assert.equal((await call(POST, { body: { action: 'paypal', plan: 'month', orderId: 'O-OLD' }, headers: us })).status, 402);
  assert.equal(store['accounts/user-1']?.passes, undefined);
  const paid = await (await call(POST, { body: { action: 'paypal', plan: 'month', orderId: 'O-OK' }, headers: us })).json();
  assert.equal(paid.account.tier, 'month');
  assert.equal(paid.account.priceNotice, false); // new buyers at the updated prices never see the legacy notice
});

test('existing paid users see the price-update thank-you notice once, keep their pass untouched, and never see it again after dismissing', async t => {
  configure(t);
  const now = Date.now();
  const { store } = mockServices(t, { store: {
    ...monthPass(),
    'accounts/lifetime-1': { email: 'vip@example.com', createdAt: 1, trialEndsAt: 2, passUntil: now + 36500 * DAY, passes: [{ plan: 'lifetime', until: now + 36500 * DAY }] },
    'accounts/free-1': { email: 'new@example.com', createdAt: now, trialEndsAt: now + 14 * DAY, passUntil: 0 },
  } });
  // Existing timed-pass member sees the notice on first open, with their active pass untouched.
  const first = await (await call(GET, { method: 'GET' })).json();
  assert.equal(first.active, true);
  assert.equal(first.tier, 'month');
  assert.equal(first.priceNotice, true);

  // Dismissing records it permanently on the account.
  const dismissed = await (await call(POST, { body: { action: 'dismiss-price-notice' } })).json();
  assert.equal(dismissed.status, 'dismissed');
  assert.equal(dismissed.account.priceNotice, false);
  assert.ok(store['accounts/user-1'].priceNoticeSeenAt > 0);

  // Next open: notice stays off forever, pass still active.
  const second = await (await call(GET, { method: 'GET' })).json();
  assert.equal(second.active, true);
  assert.equal(second.priceNotice, false);

  // Lifetime supporters and unpaid accounts never see the notice.
  const life = await (await call(GET, { token: idToken({ uid: 'lifetime-1' }), method: 'GET' })).json();
  assert.equal(life.priceNotice, false);
  const unpaid = await (await call(GET, { token: idToken({ uid: 'free-1' }), method: 'GET' })).json();
  assert.equal(unpaid.priceNotice, false);
});

test('buying another pass after exhausting all sends immediately refills the send quota across payment methods', async t => {
  configure(t);
  const { grantPass, statusOf } = await import('../lib/server/accounts.ts');
  const now = Date.now();
  const threeDaysAgo = now - 3 * DAY;
  const { store, writes } = mockServices(t, {
    store: {
      'accounts/user-1': {
        email: 'sai@example.com',
        createdAt: threeDaysAgo,
        trialEndsAt: threeDaysAgo + 14 * DAY,
        passUntil: threeDaysAgo + 30 * DAY,
        passes: [{ plan: 'month', until: threeDaysAgo + 30 * DAY }],
      },
      'accounts/user-1/usage': { since: threeDaysAgo, count: PLANS.month.sends },
      'gifts/APH-NEXT/status': 'pending',
      'gifts/APH-NEXT-2/status': 'pending',
      'gifts/APH-UPGRADE/status': 'pending',
    },
    orders: {
      'O-RENEW': paypalOrder(passOrderId('month', 'user-1'), PLANS.month.usd),
      'O-UP': paypalOrder(passOrderId('quarter', 'user-1'), PLANS.quarter.usd),
    },
  });

  // Before renewing: account is active, but 0 sends left and blocked for 11 more days.
  const blocked = await (await call(GET, { method: 'GET' })).json();
  assert.equal(blocked.active, true);
  assert.equal(blocked.sendsLeft, 0);
  assert.equal(blocked.canSend, false);
  assert.equal((await send('APH-NEXT')).status, 429);

  // Admin approves a 2nd 1-month Manual QR pass -> quota immediately refills to 3/3 and unlocks!
  const refilledQr = await grantPass({ uid: 'user-1', plan: 'month', provider: 'manual_qr', ref: 'MQR-9GMBS', amount: '192 PHP' });
  assert.equal(refilledQr.active, true);
  assert.equal(refilledQr.sendsLeft, PLANS.month.sends);
  assert.equal(refilledQr.canSend, true);
  assert.equal(refilledQr.sendsResetAt, 0);
  assert.equal(store['accounts/user-1/usage'], undefined);
  assert.ok(store['accounts/user-1'].lastPassGrantedAt > threeDaysAgo);

  // Sending the waiting gift immediately succeeds and decrements to 2 left.
  const sent1 = await send('APH-NEXT');
  assert.equal(sent1.status, 200);
  assert.equal((await sent1.json()).account.sendsLeft, PLANS.month.sends - 1);
  assert.ok(unlockOf(writes, 'APH-NEXT'));

  // Exhausting all 3 sends again and buying via PayPal also immediately refills to 3/3.
  store['accounts/user-1/usage'] = { since: Date.now(), count: PLANS.month.sends };
  assert.equal((await send('APH-NEXT-2')).status, 429);
  const refilledPaypal = (await (await call(POST, { body: { action: 'paypal', plan: 'month', orderId: 'O-RENEW' } })).json()).account;
  assert.equal(refilledPaypal.sendsLeft, PLANS.month.sends);
  assert.equal(refilledPaypal.canSend, true);
  assert.equal((await send('APH-NEXT-2')).status, 200);

  // Exhausting month pass and upgrading to quarter gives the full 6 sends (not 6 - 3 = 3).
  store['accounts/user-1/usage'] = { since: Date.now(), count: PLANS.month.sends };
  const upgraded = (await (await call(POST, { body: { action: 'paypal', plan: 'quarter', orderId: 'O-UP' } })).json()).account;
  assert.equal(upgraded.tier, 'quarter');
  assert.equal(upgraded.sendsLeft, PLANS.quarter.sends);
  assert.equal(upgraded.canSend, true);
  assert.equal((await send('APH-UPGRADE')).status, 200);

  // Even if a legacy usage object still lingers with since < lastPassGrantedAt, statusOf ignores it.
  const staleStatus = statusOf({
    email: 'sai@example.com',
    createdAt: threeDaysAgo,
    trialEndsAt: threeDaysAgo + 14 * DAY,
    passUntil: now + 30 * DAY,
    lastPassGrantedAt: now,
    passes: [{ plan: 'month', until: now + 30 * DAY }],
    usage: { since: threeDaysAgo, count: 3 },
  }, now);
  assert.equal(staleStatus.sendsLeft, PLANS.month.sends);
  assert.equal(staleStatus.canSend, true);
});

test('hourly cleanupStaleAccountData prunes orphan gift pointers, expired open records, and stale usage without touching active passes', async t => {
  configure(t);
  const { cleanupStaleAccountData } = await import('../lib/server/accounts.ts');
  const now = Date.now();
  const { writes } = mockServices(t, {
    store: {
      gifts: { 'APH-LIVE': true },
      accounts: {
        'user-expired': {
          email: 'old@example.com',
          createdAt: now - 40 * DAY,
          trialEndsAt: now - 26 * DAY,
          passUntil: now - 10 * DAY,
          passes: [{ plan: 'month', until: now - 10 * DAY }],
          usage: { since: now - 20 * DAY, count: 3 },
          gifts: { 'APH-DEAD': now - 20 * DAY },
          open: { 'APH-DEAD': { until: now - 6 * DAY, words: 500 } },
        },
        'user-active': {
          email: 'active@example.com',
          createdAt: now - 5 * DAY,
          trialEndsAt: now + 9 * DAY,
          passUntil: now + 25 * DAY,
          passes: [{ plan: 'month', until: now + 25 * DAY }],
          usage: { since: now - DAY, count: 1 },
          gifts: { 'APH-LIVE': now - DAY, 'APH-OLD-GONE': now - 20 * DAY },
          open: { 'APH-LIVE': { until: now + 13 * DAY, words: 200 } },
        },
      },
    },
  });

  const res = await cleanupStaleAccountData(now);
  assert.equal(res.accountsCleaned, 2);
  assert.equal(res.orphanGiftsRemoved, 2);
  assert.equal(res.expiredOpenRemoved, 1);
  assert.equal(res.staleUsageCleared, 1);

  const patch = writes.find(w => w.method === 'PATCH' && w.path === '');
  assert.ok(patch);
  assert.equal(patch.body['accounts/user-expired/usage'], null);
  assert.equal(patch.body['accounts/user-expired/gifts/APH-DEAD'], null);
  assert.equal(patch.body['accounts/user-expired/open/APH-DEAD'], null);
  assert.equal(patch.body['accounts/user-active/gifts/APH-OLD-GONE'], null);
  assert.equal(patch.body['accounts/user-active/usage'], undefined);
  assert.equal(patch.body['accounts/user-active/gifts/APH-LIVE'], undefined);
});
