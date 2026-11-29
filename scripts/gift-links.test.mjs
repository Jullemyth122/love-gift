import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRecipientUrl } from '../lib/payment.ts';
import { confirmGiftSaved } from '../lib/gift-persistence.ts';
import { decodeGift, encodeGift } from '../lib/gift.ts';
import { createEmailDraft, createGmailDraft } from '../lib/bouquet.ts';

const gift = { version: 1, gift: 'roses', mood: 'Just because', to: 'Fleur', from: 'Sender', message: 'A personal note 🌸', flowers: 'Blue lotuses', bouquet: 'azure' };
const shortUrl = 'https://aphrodite-gift.vercel.app/?tx=APH-JUPRKUXH';

test('share links contain only the gift ID, clearing payloads and checkout state', () => {
  for (const source of [
    'https://aphrodite-gift.vercel.app/',
    `https://aphrodite-gift.vercel.app/?tx=OLD#gift=${encodeGift(gift)}`,
    'https://aphrodite-gift.vercel.app/?paymongo_tx=OLD&dev=code#create',
    'https://aphrodite-gift.vercel.app/old-path?other=value#gift=payload',
  ]) assert.equal(buildRecipientUrl(source, 'APH-JUPRKUXH'), shortUrl);
  assert.ok(shortUrl.length < 60);
});

test('email and Gmail drafts contain the same short recipient URL', () => {
  const params = { gift, link: shortUrl, senderEmail: 'sender@example.com', recipientEmail: 'recipient@example.com' };
  const mail = new URL(createEmailDraft(params));
  const gmail = new URL(createGmailDraft(params));
  assert.ok(mail.searchParams.get('body').includes(shortUrl));
  assert.ok(gmail.searchParams.get('body').includes(shortUrl));
  assert.equal(mail.searchParams.get('body').includes('#gift='), false);
  assert.equal(gmail.searchParams.get('body').includes('#gift='), false);
});

test('legacy self-contained gift links still decode with the full note and scene', () => {
  const legacy = new URL(`${shortUrl}#gift=${encodeGift(gift)}`);
  assert.deepEqual(decodeGift(legacy.hash.slice(6)), gift);
});

test('a successful backup save allows sharing when the primary store fails', async () => {
  await confirmGiftSaved([Promise.reject(new Error('primary unavailable')), Promise.resolve()], 100);
});

test('one acknowledged save is enough even if the other store stalls', async () => {
  await confirmGiftSaved([new Promise(() => {}), Promise.resolve()], 100);
});

test('sharing fails when both persistent saves fail', async () => {
  await assert.rejects(confirmGiftSaved([Promise.reject(new Error('offline')), Promise.reject(new Error('denied'))], 100), /couldn’t save your gift/);
});

test('offline saves time out instead of publishing an unusable short link', async () => {
  await assert.rejects(confirmGiftSaved([new Promise(() => {})], 10), /couldn’t save your gift/);
});
