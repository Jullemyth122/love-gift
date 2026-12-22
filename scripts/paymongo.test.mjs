import test from 'node:test';
import assert from 'node:assert/strict';
import { GET, POST } from '../app/api/paymongo/route.ts';
function setEnv(t, name, value) {
  const previous = process.env[name];
  process.env[name] = value;
  t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
}

test('PayMongo configuration exposes mode without exposing its key', async t => {
  setEnv(t, 'PAYMONGO_SECRET_KEY', 'sk_test_private');
  t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [] }));
  const response = await GET(new Request('https://gift.example/api/paymongo'));
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { configured: true, mode: 'test', amountPhp: '192.00' });
  setEnv(t, 'PAYMONGO_SECRET_KEY', 'sk_live_private');
  assert.equal((await (await GET(new Request('https://gift.example/api/paymongo'))).json()).mode, 'live');
});

test('missing server key stays unavailable even with a public secret variable', async t => {
  setEnv(t, 'PAYMONGO_SECRET_KEY', '');
  setEnv(t, 'NEXT_PUBLIC_PAYMONGO_SECRET_KEY', 'sk_test_do_not_use');
  const result = await (await GET(new Request('https://gift.example/api/paymongo'))).json();
  assert.equal(result.configured, false);
});

test('checkout uses server price, supported methods, and gift return URLs', async t => {
  setEnv(t, 'PAYMONGO_SECRET_KEY', 'sk_test_private');
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.paymongo.com/v1/checkout_sessions');
    const attributes = JSON.parse(options.body).data.attributes;
    assert.equal(attributes.line_items[0].amount, 19200);
    assert.equal(attributes.line_items[0].currency, 'PHP');
    assert.deepEqual(attributes.payment_method_types, ['qrph', 'gcash', 'paymaya']);
    assert.equal(attributes.success_url, 'https://gift.example/?paymongo_tx=APH-TEST');
    assert.equal(attributes.cancel_url, 'https://gift.example/?paymongo_cancel=APH-TEST');
    return Response.json({ data: { id: 'cs_test', attributes: { checkout_url: 'https://checkout.paymongo.com/test' } } });
  });
  const response = await POST(new Request('https://gift.example/api/paymongo', {
    method: 'POST', body: JSON.stringify({ txId: 'APH-TEST', amount: 1 }),
  }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).sessionId, 'cs_test');
});

test('a paid session cannot unlock another gift', async t => {
  setEnv(t, 'PAYMONGO_SECRET_KEY', 'sk_test_private');
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({
    data: { id: 'cs_test', attributes: { metadata: { txId: 'APH-ORIGINAL' }, payments: [] } },
  }));
  const response = await GET(new Request('https://gift.example/api/paymongo?sessionId=cs_test&txId=APH-OTHER'));
  assert.equal(response.status, 400);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test('unpaid or underpaid sessions never unlock a gift', async t => {
  setEnv(t, 'PAYMONGO_SECRET_KEY', 'sk_test_private');
  for (const payment of [
    { status: 'pending', amount: 19200, currency: 'PHP' },
    { status: 'paid', amount: 100, currency: 'PHP' },
    { status: 'paid', amount: 19200, currency: 'USD' },
  ]) {
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({
      data: { id: 'cs_test', attributes: { metadata: { txId: 'APH-TEST' }, payments: [{ id: 'pay_test', attributes: payment }] } },
    }));
    const response = await GET(new Request('https://gift.example/api/paymongo?sessionId=cs_test&txId=APH-TEST'));
    assert.equal((await response.json()).status, 'unpaid');
    assert.equal(fetchMock.mock.callCount(), 1);
    fetchMock.mock.restore();
  }
});
