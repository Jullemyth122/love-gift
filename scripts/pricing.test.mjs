// Prices by country: high-income countries pay a little more in dollars, the Philippines can pay in pesos, and the
// price the server quotes is the least a PayPal payment must be.
import test from 'node:test';
import assert from 'node:assert/strict';
import { activePlanCentavos, activePlanPhp, activePlanUsd, CHRISTMAS_SALE_ENDS_AT, isChristmasSaleActive, PLANS, planCompareUsd, planForPayment, planIds, planMonthlyUsd, planSalePct, planSaleSavingsUsd, planSavingsPct } from '../lib/plans.ts';
import { HIGH_USD, REGULAR_USD, isAsiaCountry, pesoFor, priceLine, pricingFor, recommendPaymentMethod, regionOf, usdFor } from '../lib/pricing.ts';
import { passMinimum, passQuote, readPassOrder } from '../lib/server/price-quote.ts';

test('every country pays the exact same uniform Christmas Sale dollar price with regular strikethrough prices', () => {
  for (const c of ['US', 'us', 'AU', 'SG', 'GB', 'DE', 'JP', 'AE', 'CA', 'NZ']) assert.equal(regionOf(c), 'high', c);
  for (const c of ['PH', 'IN', 'ID', 'VN', 'BR', 'MX', 'TH', null, undefined, '', 'XX', 'USA']) assert.equal(regionOf(c), 'standard', String(c));
  assert.equal(usdFor('month', 'high'), '2.99');
  assert.equal(usdFor('month', 'standard'), '2.99');
  assert.equal(usdFor('quarter', 'high'), '6.99');
  assert.equal(usdFor('year', 'high'), '14.99');
  assert.equal(usdFor('lifetime', 'high'), '34.99');
  for (const id of planIds) {
    assert.equal(HIGH_USD[id], PLANS[id].usd, id);
    assert.equal(REGULAR_USD[id], PLANS[id].regularUsd, id);
  }
  for (const id of ['month', 'quarter']) {
    assert.ok(Number(PLANS[id].usd) < Number(PLANS[id].regularUsd), `${id} should be discounted`);
  }
  assert.equal(PLANS.year.usd, PLANS.year.regularUsd); // 1-year excluded from Christmas Sale
  assert.equal(PLANS.lifetime.usd, PLANS.lifetime.regularUsd); // Lifetime excluded from Christmas Sale
  // Christmas Sale discount percentages & dollar savings vs regular prices (1-month & 3-month only).
  assert.equal(planSalePct('month'), 12);
  assert.equal(planSalePct('quarter'), 5);
  assert.equal(planSalePct('year'), 0);
  assert.equal(planSalePct('lifetime'), 0);
  assert.equal(planSaleSavingsUsd('month'), '0.40');
  assert.equal(planSaleSavingsUsd('quarter'), '0.40');
  assert.equal(planSaleSavingsUsd('year'), '0.00');
  assert.equal(planSaleSavingsUsd('lifetime'), '0.00');
  // Multi-month savings match the visible percentage badges.
  assert.equal(planSavingsPct('month'), 0);
  assert.equal(planSavingsPct('quarter'), 22);
  assert.equal(planSavingsPct('year'), 58);
  assert.equal(planMonthlyUsd('quarter', pricingFor('PH').usd), '2.33');
  assert.equal(planMonthlyUsd('year', pricingFor('PH').usd), '1.25');
  assert.equal(planCompareUsd('quarter', pricingFor('PH').usd), '8.97');
  assert.equal(planCompareUsd('year', pricingFor('PH').usd), '35.88');
  assert.equal(planSavingsPct('quarter', pricingFor('US').usd), 22);
  assert.equal(planSavingsPct('year', pricingFor('US').usd), 58);
});

test('Christmas Sale stays on through Dec 31, 2026 and turns off automatically on Jan 1, 2027', () => {
  const dec31 = Date.parse('2026-12-31T23:59:59+08:00');
  const jan1 = Date.parse('2027-01-01T00:00:00+08:00');
  assert.equal(CHRISTMAS_SALE_ENDS_AT, jan1);
  assert.equal(isChristmasSaleActive(dec31), true);
  assert.equal(isChristmasSaleActive(jan1), false);

  const onDec31 = pricingFor('PH', undefined, dec31);
  assert.equal(onDec31.sale.active, true);
  assert.equal(onDec31.usd.month, '2.99');
  assert.equal(onDec31.usd.quarter, '6.99');
  assert.equal(onDec31.local.prices.month, '₱192');
  assert.equal(activePlanCentavos('month', dec31), 19200);

  const onJan1 = pricingFor('PH', undefined, jan1);
  assert.equal(onJan1.sale.active, false);
  assert.equal(onJan1.usd.month, '3.39');
  assert.equal(onJan1.usd.quarter, '7.39');
  assert.equal(onJan1.usd.year, '14.99');
  assert.equal(onJan1.usd.lifetime, '34.99');
  assert.equal(onJan1.local.prices.month, '₱217');
  assert.equal(onJan1.local.prices.quarter, '₱474');
  assert.equal(activePlanUsd('month', jan1), '3.39');
  assert.equal(activePlanPhp('month', jan1), '₱217');
  assert.equal(activePlanCentavos('month', jan1), 21700);
  assert.equal(planSalePct('month', onJan1.usd, onJan1.regularUsd), 0);
  assert.equal(planSalePct('quarter', onJan1.usd, onJan1.regularUsd), 0);
});

test('local currency shows per country except USD countries (no duplicate dollar), and supports live FX rates', () => {
  assert.equal(pesoFor('PH'), true);
  assert.equal(pesoFor(null), true);
  assert.equal(pesoFor('US'), false);
  assert.equal(pesoFor('IN'), false);
  assert.equal(priceLine(pricingFor('PH'), 'month'), `$${PLANS.month.usd} · ${PLANS.month.php}`);
  assert.equal(pricingFor('PH').local.regularPrices.month, PLANS.month.regularPhp);
  assert.equal(priceLine(pricingFor('US'), 'month'), '$2.99');
  assert.equal(pricingFor('US').local, null);
  assert.equal(priceLine(pricingFor('JP'), 'month'), '$2.99 · ¥483');
  assert.equal(priceLine(pricingFor('KR'), 'month'), '$2.99 · ₩3,960');
  assert.equal(priceLine(pricingFor('DE'), 'month'), '$2.99 · €2.77');
  assert.equal(priceLine(pricingFor('GB'), 'month'), '$2.99 · £2.31');
  assert.equal(priceLine(pricingFor('SG'), 'month'), '$2.99 · S$3.88');
  assert.equal(priceLine(pricingFor('IN'), 'month'), '$2.99 · ₹277');
  assert.equal(priceLine(pricingFor('CN'), 'month'), '$2.99 · ¥20.00');
  assert.equal(priceLine(pricingFor('TH'), 'month'), '$2.99 · ฿102');
  assert.equal(priceLine(pricingFor('MY'), 'month'), '$2.99 · RM12.48');
  assert.equal(priceLine(pricingFor('VN'), 'month'), '$2.99 · ₫78,000');
  assert.equal(priceLine(pricingFor('ID'), 'month'), '$2.99 · Rp55,100');
  assert.equal(priceLine(pricingFor('BR'), 'month'), '$2.99 · R$17.17');
  // Real-time FX rate override updates both discounted and regular local prices dynamically.
  assert.equal(priceLine(pricingFor('JP', { JPY: 150 }), 'month'), '$2.99 · ¥449');
  assert.equal(pricingFor('JP', { JPY: 150 }).local.regularPrices.month, '¥509');
  assert.equal(priceLine(pricingFor('SG', { SGD: 1.50 }), 'month'), '$2.99 · S$4.49');
});

test('a timed pass price never turns a timed pass into the lifetime one', () => {
  for (const id of ['month', 'quarter', 'year']) assert.equal(planForPayment(id, { usd: Number(HIGH_USD[id]) }), id);
  assert.equal(planForPayment('lifetime', { usd: Number(HIGH_USD.lifetime) }), 'lifetime');
});

test('a quote is signed for one buyer, one pass and one price', async t => {
  const was = process.env.PRICE_SECRET;
  process.env.PRICE_SECRET = 'test-secret';
  t.after(() => { process.env.PRICE_SECRET = was ?? ''; });
  const quote = await passQuote('year', 'uid-1', 'AU');
  assert.equal(quote.value, '14.99');
  const order = readPassOrder(quote.customId);
  assert.deepEqual({ plan: order.plan, uid: order.uid, usd: order.usd }, { plan: 'year', uid: 'uid-1', usd: '14.99' });
  assert.equal(await passMinimum(order), '14.99');
  assert.equal(await passMinimum({ ...order, usd: '9.99' }), null); // changed by hand
  assert.equal(await passMinimum({ ...order, uid: 'uid-2' }), null); // someone else's
  // Orders from before quotes: uniform global price regardless of country.
  assert.equal(await passMinimum({ plan: 'year', uid: 'uid-1' }, 'PH'), PLANS.year.usd);
  assert.equal(await passMinimum({ plan: 'year', uid: 'uid-1' }, 'US'), '14.99');
  assert.equal(await passMinimum({ plan: 'year', uid: 'uid-1' }), '14.99');
  assert.equal(readPassOrder('PASS:year:uid-1:14.99'), null);
  assert.equal(readPassOrder('GIFT:APH-1'), null);
});

test('country-aware gateway recommendation avoids high checkout taxes for Asia and international visitors', () => {
  // International (US, GB, DE, CA, AU, unknown): ALWAYS recommend PayPal over Polar.sh when PayPal is available.
  for (const country of ['US', 'GB', 'DE', 'FR', 'CA', 'AU', 'BR', null]) {
    const rec = recommendPaymentMethod({
      country,
      paypalReady: true,
      polarReady: true,
      paymongo: { configured: true, mode: 'live' },
      hitpay: { configured: true, mode: 'live' },
    });
    assert.equal(rec.method, 'paypal', `international ${country} should recommend PayPal`);
    assert.equal(rec.reason, 'intl-paypal');
    assert.equal(rec.isAsia, false);
  }
  // International fallback to Polar only when PayPal is explicitly unavailable.
  assert.equal(
    recommendPaymentMethod({ country: 'US', paypalReady: false, polarReady: true }).method,
    'polar',
  );

  // Philippines (PH): PayMongo if live/approved -> HitPay if live/approved -> PayPal (avoiding Polar tax) when neither is live.
  assert.equal(isAsiaCountry('PH'), true);
  assert.equal(
    recommendPaymentMethod({
      country: 'PH',
      paypalReady: true,
      polarReady: true,
      paymongo: { configured: true, mode: 'live' },
      hitpay: { configured: true, mode: 'live' },
    }).method,
    'paymongo',
  );
  assert.equal(
    recommendPaymentMethod({
      country: 'PH',
      paypalReady: true,
      polarReady: true,
      paymongo: { configured: true, mode: 'test' }, // test mode is NOT approved for live users!
      hitpay: { configured: true, mode: 'live' },
    }).method,
    'hitpay',
  );
  {
    const rec = recommendPaymentMethod({
      country: 'PH',
      paypalReady: true,
      polarReady: true,
      paymongo: { configured: true, mode: 'test' },
      hitpay: { configured: true, mode: 'live', devOnly: true },
    });
    assert.equal(rec.method, 'paypal');
    assert.equal(rec.reason, 'asia-paypal');
  }
  // When manualQrReady is enabled in PH and neither PayMongo nor HitPay is live yet, recommend Direct QR (0% gateway fee!).
  {
    const rec = recommendPaymentMethod({
      country: 'PH',
      paypalReady: true,
      polarReady: true,
      manualQrReady: true,
      paymongo: { configured: true, mode: 'test' },
      hitpay: { configured: true, mode: 'live', devOnly: true },
    });
    assert.equal(rec.method, 'manual_qr');
    assert.equal(rec.reason, 'ph-manual-qr');
  }
  // Once PayMongo goes live in PH, it takes priority over Manual QR automatically; international visitors stay on PayPal.
  assert.equal(
    recommendPaymentMethod({
      country: 'PH',
      paypalReady: true,
      polarReady: true,
      manualQrReady: true,
      paymongo: { configured: true, mode: 'live' },
    }).method,
    'paymongo',
  );
  assert.equal(
    recommendPaymentMethod({
      country: 'US',
      paypalReady: true,
      polarReady: true,
      manualQrReady: true,
    }).method,
    'paypal',
  );

  // Asia APAC (SG, MY, TH, VN, ID, KR, IN, CN, BN): HitPay when live & approved, otherwise PayPal (never Polar first!).
  for (const country of ['SG', 'MY', 'TH', 'VN', 'ID', 'KR', 'IN', 'CN', 'BN']) {
    assert.equal(isAsiaCountry(country), true, country);
    const liveRec = recommendPaymentMethod({
      country,
      paypalReady: true,
      polarReady: true,
      hitpay: { configured: true, mode: 'live' },
    });
    assert.equal(liveRec.method, 'hitpay', `${country} with live HitPay`);
    assert.equal(liveRec.reason, 'asia-hitpay');

    const pendingRec = recommendPaymentMethod({
      country,
      paypalReady: true,
      polarReady: true,
      hitpay: { configured: true, mode: 'sandbox' },
    });
    assert.equal(pendingRec.method, 'paypal', `${country} before HitPay approval falls back to PayPal`);
    assert.equal(pendingRec.reason, 'asia-paypal');
  }

  // Non-HitPay Asia (JP, HK, TW): recommend PayPal with Asia tax-saving guidance.
  for (const country of ['JP', 'HK', 'TW']) {
    const rec = recommendPaymentMethod({
      country,
      paypalReady: true,
      polarReady: true,
      hitpay: { configured: true, mode: 'live' },
    });
    assert.equal(rec.method, 'paypal', country);
    assert.equal(rec.reason, 'asia-paypal');
    assert.equal(rec.isAsia, true);
  }
});
