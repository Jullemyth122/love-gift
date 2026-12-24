import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import robots from '../app/robots.ts';
import {
  ADMIN_EMAIL,
  QR_CHANNELS,
  basePhpCentavosFor,
  centavoTagFromSeed,
  formatPhpCentavos,
  formatTransferDateTime,
  isManualQrChannel,
  normalizeReferenceNumber,
  nowLocalDateTimeInput,
  parsePhpToCentavos,
} from '../lib/manual-qr.ts';
import { PLANS } from '../lib/plans.ts';
import {
  ValidationError,
  isAdminIdentity,
  submitManualQrOrder,
} from '../lib/server/manual-qr.ts';

test('all 3 cropped Direct QR card PNGs exist in public/qr', () => {
  assert.equal(QR_CHANNELS.length, 3);
  for (const ch of QR_CHANNELS) {
    assert.equal(isManualQrChannel(ch.id), true, ch.id);
    const url = new URL(`../public${ch.qrPath}`, import.meta.url);
    assert.ok(existsSync(url), `${ch.qrPath} is missing`);
    assert.ok(statSync(url).size > 5000, `${ch.qrPath} looks unexpectedly tiny`);
  }
  assert.equal(isManualQrChannel('paypal'), false);
});

test('reference normalization strips spaces, dashes and punctuation so duplicate receipts are always caught', () => {
  assert.equal(normalizeReferenceNumber('  9012-3456 7890  '), '901234567890');
  assert.equal(normalizeReferenceNumber('instapay#ab-cd_99'), 'INSTAPAYABCD99');
  assert.equal(normalizeReferenceNumber(''), '');
});

test('unique centavo tagging is deterministic and always between 1 and 99 centavos', () => {
  const seen = new Set();
  for (let i = 0; i < 400; i++) {
    const tag = centavoTagFromSeed(`user-${i}:month:${i * 7}`);
    assert.ok(Number.isInteger(tag) && tag >= 1 && tag <= 99, `out of range: ${tag}`);
    seen.add(tag);
  }
  assert.ok(seen.size >= 85, `expected good spread across 1..99, got ${seen.size}`);
  assert.equal(centavoTagFromSeed('same-seed'), centavoTagFromSeed('same-seed'));
});

test('base PHP centavos and peso formatting handle exact centavo amounts cleanly', () => {
  assert.equal(basePhpCentavosFor('month'), PLANS.month.centavos);
  assert.equal(basePhpCentavosFor('month', '₱192'), 19200);
  assert.equal(basePhpCentavosFor('lifetime', '₱1,999'), 199900);
  assert.equal(basePhpCentavosFor('month', 'bad'), PLANS.month.centavos);
  assert.equal(formatPhpCentavos(19247), '₱192.47');
  assert.equal(formatPhpCentavos(102509), '₱1,025.09');
});

test('admin identity strictly locks /admin to verified mythicalxenon12@gmail.com only', () => {
  assert.equal(ADMIN_EMAIL, 'mythicalxenon12@gmail.com');
  assert.equal(isAdminIdentity({ email: 'mythicalxenon12@gmail.com', emailVerified: true }), true);
  assert.equal(isAdminIdentity({ email: 'MYTHICALXENON12@GMAIL.COM', emailVerified: true }), true);
  assert.equal(isAdminIdentity({ email: 'mythicalxenon12@gmail.com', emailVerified: false }), false);
  assert.equal(isAdminIdentity({ email: 'mythicalxenon12@gmail.com' }), false);
  assert.equal(isAdminIdentity({ email: 'someoneelse@gmail.com', emailVerified: true }), false);
  assert.equal(isAdminIdentity({ email: 'mythicalxenon12@gmail.com.evil.com', emailVerified: true }), false);
  assert.equal(isAdminIdentity({ email: '', emailVerified: true }), false);
});

test('amount parsing and receipt date/time formatting match GCash / GoTyme / MariBank receipts', () => {
  assert.equal(parsePhpToCentavos('192.94'), 19294);
  assert.equal(parsePhpToCentavos('₱1,025.50'), 102550);
  assert.equal(parsePhpToCentavos('192'), 19200);
  assert.equal(parsePhpToCentavos(192.47), 19247);
  assert.equal(parsePhpToCentavos('0'), null);
  assert.equal(parsePhpToCentavos('-10'), null);
  assert.equal(parsePhpToCentavos('abc'), null);
  assert.equal(formatTransferDateTime('2026-12-24T17:12'), 'Dec 24, 2026 · 5:12 PM');
  assert.equal(formatTransferDateTime('2026-12-24T00:05'), 'Dec 24, 2026 · 12:05 AM');
  assert.match(nowLocalDateTimeInput(new Date(2026, 11, 24, 9, 7)), /^2026-12-24T09:07$/);
});

test('text-only receipt validation rejects bad plan, channel, sender name, reference number, amount sent, or date/time before touching DB', async () => {
  const valid = {
    uid: 'u1',
    email: 'a@b.com',
    plan: 'month',
    channel: 'gcash',
    senderName: 'Juan Dela Cruz',
    referenceNumber: '1234567890',
    amountSent: '192.94',
    transferDateTime: '2026-12-24T17:12',
  };
  await assert.rejects(submitManualQrOrder({ ...valid, plan: 'invalid' }), ValidationError);
  await assert.rejects(submitManualQrOrder({ ...valid, channel: 'maya' }), ValidationError);
  await assert.rejects(submitManualQrOrder({ ...valid, senderName: 'J' }), ValidationError);
  await assert.rejects(submitManualQrOrder({ ...valid, referenceNumber: '123' }), ValidationError);
  await assert.rejects(submitManualQrOrder({ ...valid, amountSent: '' }), ValidationError);
  await assert.rejects(submitManualQrOrder({ ...valid, amountSent: '0' }), ValidationError);
  await assert.rejects(submitManualQrOrder({ ...valid, transferDateTime: '' }), ValidationError);
});

test('robots.txt keeps search engines and AI crawlers out of /admin', () => {
  const { rules } = robots();
  for (const rule of rules) {
    assert.ok(rule.disallow.includes('/admin'), `missing /admin disallow for ${String(rule.userAgent)}`);
  }
});
