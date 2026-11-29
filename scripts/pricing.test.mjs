// Prices by country: high-income countries pay a little more in dollars, the Philippines can pay in pesos, and the
// price the server quotes is the least a PayPal payment must be.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANS, planForPayment, planIds } from '../lib/plans.ts';
import { HIGH_USD, pesoFor, priceLine, pricingFor, regionOf, usdFor } from '../lib/pricing.ts';
import { passMinimum, passQuote, readPassOrder } from '../lib/server/price-quote.ts';

test('high-income countries pay the higher dollar price; the Philippines and everyone else the usual one', () => {
  for (const c of ['US', 'us', 'AU', 'SG', 'GB', 'DE', 'JP', 'AE', 'CA', 'NZ']) assert.equal(regionOf(c), 'high', c);
  for (const c of ['PH', 'IN', 'ID', 'VN', 'BR', 'MX', 'TH', null, undefined, '', 'XX', 'USA']) assert.equal(regionOf(c), 'standard', String(c));
  assert.equal(usdFor('month', 'high'), '2.99');
  assert.equal(usdFor('month', 'standard'), PLANS.month.usd);
  for (const id of planIds) assert.ok(Number(HIGH_USD[id]) > Number(PLANS[id].usd), id);
});

test('pesos only in the Philippines (or when the country is unknown)', () => {
  assert.equal(pesoFor('PH'), true);
  assert.equal(pesoFor(null), true);
  assert.equal(pesoFor('US'), false);
  assert.equal(pesoFor('IN'), false);
  assert.equal(priceLine(pricingFor('PH'), 'month'), `$${PLANS.month.usd} · ${PLANS.month.php}`);
  assert.equal(priceLine(pricingFor('US'), 'month'), '$2.99');
  assert.equal(priceLine(pricingFor('IN'), 'month'), `$${PLANS.month.usd}`);
});

test('a higher price never turns a timed pass into the lifetime one', () => {
  for (const id of ['month', 'quarter', 'year']) assert.equal(planForPayment(id, { usd: Number(HIGH_USD[id]) }), id);
  assert.equal(planForPayment('lifetime', { usd: Number(HIGH_USD.lifetime) }), 'lifetime');
});

test('a quote is signed for one buyer, one pass and one price', async t => {
  const was = process.env.PRICE_SECRET;
  process.env.PRICE_SECRET = 'test-secret';
  t.after(() => { process.env.PRICE_SECRET = was ?? ''; });
  const quote = await passQuote('year', 'uid-1', 'AU');
  assert.equal(quote.value, '19.99');
  const order = readPassOrder(quote.customId);
  assert.deepEqual({ plan: order.plan, uid: order.uid, usd: order.usd }, { plan: 'year', uid: 'uid-1', usd: '19.99' });
  assert.equal(await passMinimum(order), '19.99');
  assert.equal(await passMinimum({ ...order, usd: '12.99' }), null); // changed by hand
  assert.equal(await passMinimum({ ...order, uid: 'uid-2' }), null); // someone else's
  // Orders from before quotes: the buyer's country, or (no buyer asking) the high price.
  assert.equal(await passMinimum({ plan: 'year', uid: 'uid-1' }, 'PH'), PLANS.year.usd);
  assert.equal(await passMinimum({ plan: 'year', uid: 'uid-1' }, 'US'), '19.99');
  assert.equal(await passMinimum({ plan: 'year', uid: 'uid-1' }), '19.99');
  assert.equal(readPassOrder('PASS:year:uid-1:19.99'), null);
  assert.equal(readPassOrder('GIFT:APH-1'), null);
});
