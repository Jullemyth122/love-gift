import test from 'node:test';
import assert from 'node:assert/strict';
import { FREE_EVERY, PAID_EVERY, isDue, nextSpecialDay, withMissingAnswers, ANNOUNCEMENT, reminderEmail, christmasEmail, collectBroadcastRecipients, unsubscribe, unsubscribeToken } from '../lib/server/reminders.ts';

const DAY = 24 * 60 * 60 * 1000;
const at = (iso) => Date.parse(iso);

test('the next special day is always ahead, and rolls into next year', () => {
  assert.deepEqual([nextSpecialDay(at('2026-11-12T08:00:00Z')).name, nextSpecialDay(at('2026-11-12T08:00:00Z')).inDays], ['Christmas', 43]);
  assert.equal(nextSpecialDay(at('2026-12-25T10:00:00Z')).name, 'New Year');
  assert.equal(nextSpecialDay(at('2026-12-25T10:00:00Z')).inDays, 7);
  assert.equal(nextSpecialDay(at('2027-01-01T00:00:00Z')).name, 'Valentine’s Day');
  // Mother's Day 2027 is Sunday May 9, Father's Day Sunday June 20.
  assert.equal(nextSpecialDay(at('2027-05-01T00:00:00Z')).inDays, 8);
  assert.equal(nextSpecialDay(at('2027-06-01T00:00:00Z')).inDays, 19);
});

test('free people hear from us every 2 weeks, people with a pass monthly, counted from their last answer or email', () => {
  const now = at('2026-11-12T01:00:00Z');
  const r = (ago, sentAgo) => ({ on: true, email: 'a@b.co', at: now - ago, ...(sentAgo === undefined ? {} : { sentAt: now - sentAgo }) });
  assert.equal(isDue(r(FREE_EVERY), false, now), true);
  assert.equal(isDue(r(FREE_EVERY - DAY), false, now), false);
  assert.equal(isDue(r(FREE_EVERY), true, now), false);
  assert.equal(isDue(r(PAID_EVERY), true, now), true);
  assert.equal(isDue(r(90 * DAY, 3 * DAY), false, now), false); // emailed 3 days ago
  assert.equal(isDue({ ...r(90 * DAY), on: false }, false, now), false);
  assert.equal(isDue({ ...r(90 * DAY), email: 'not-an-email' }, false, now), false);
});

test('each email names the day, says to check spam, and carries its unsubscribe link', () => {
  const mail = reminderEmail({ paid: false, now: at('2027-02-01T01:00:00Z'), unsubscribe: 'https://x.test/u?a=1&b=2' });
  assert.equal(mail.subject, '💐 Valentine’s Day is in 13 days');
  assert.match(mail.text, /Not spam/);
  assert.match(mail.text, /https:\/\/x\.test\/u\?a=1&b=2/);
  assert.match(mail.html, /https:\/\/x\.test\/u\?a=1&amp;b=2/);
  assert.match(reminderEmail({ paid: true, now: at('2027-02-13T01:00:00Z'), unsubscribe: 'u' }).subject, /tomorrow$/);
});

test('unsubscribe links only work for the person they were made for', async () => {
  process.env.CRON_SECRET = 'test-secret';
  const token = await unsubscribeToken('alice');
  assert.match(token, /^[0-9a-f]{32}$/);
  assert.notEqual(token, await unsubscribeToken('bob'));
  assert.equal(await unsubscribe('bob', token), false);
  assert.equal(await unsubscribe('', token), false);
});

test('the one-time hello says what Aphrodite is, names the next special day, and can be turned off', async () => {
  const { announcementEmail, ANNOUNCEMENT } = await import('../lib/server/reminders.ts');
  const mail = announcementEmail({ now: at('2026-11-13T01:00:00Z'), unsubscribe: 'https://x.test/off' });
  assert.equal(mail.subject, '🌹 Aphrodite, the 3D gift app: Christmas is in 42 days');
  assert.match(mail.text, /Aphrodite, the 3D Gift App on the web/);
  assert.match(mail.text, /Not spam/);
  assert.match(mail.html, /https:\/\/x\.test\/off/);
  assert.ok(ANNOUNCEMENT.signedInBefore < ANNOUNCEMENT.endsAt);
});

test('the daily cap follows how many people we remind, between 150 and the Gmail-safe 400', async () => {
  const { dailyCap, GMAIL_SAFE_MAX, DAILY_FLOOR } = await import('../lib/server/reminders.ts');
  assert.equal(GMAIL_SAFE_MAX, 400);
  assert.equal(dailyCap(124, 0), DAILY_FLOOR);   // small list: all in one go
  assert.equal(dailyCap(600, 0), 150);           // 43/day steady, 64 with catch-up → floor
  assert.equal(dailyCap(2100, 0), 225);          // 150/day steady × 1.5
  assert.equal(dailyCap(2000, 600), 245);        // 142.9 + 20 = 162.9 × 1.5
  assert.equal(dailyCap(4000, 0), 400);          // 286/day × 1.5 = 429 → Gmail-safe max
  assert.equal(dailyCap(10000, 2000), 400);      // never more than Gmail allows
  assert.equal(dailyCap(4000, 0, 300), 300);     // REMINDER_DAILY_LIMIT can lower it…
  assert.equal(dailyCap(4000, 0, 9999), 400);    // …but never raise it past 400
});

test('anyone who signed up since the box but whose answer never arrived counts as ticked; earlier sign-ups do not', () => {
  const after = ANNOUNCEMENT.signedInBefore + DAY, before = ANNOUNCEMENT.signedInBefore - DAY;
  const all = withMissingAnswers(
    { kept: { on: false, email: 'k@b.co', at: after } },
    { lost: { email: 'l@b.co', createdAt: after }, old: { email: 'o@b.co', createdAt: before }, kept: { email: 'k@b.co', createdAt: after }, nomail: { createdAt: after } },
  );
  assert.deepEqual(all.lost, { on: true, email: 'l@b.co', at: after });
  assert.equal(all.old, undefined);
  assert.equal(all.nomail, undefined);
  assert.equal(all.kept.on, false); // a real answer always wins
  assert.equal(isDue(all.lost, false, after + FREE_EVERY), true);
  assert.equal(isDue(all.lost, false, after + FREE_EVERY - DAY), false);
});

test('Christmas broadcast email celebrates Christmas, includes unsubscribe link, and strictly skips unsubscribed/duplicate/already-sent users', () => {
  const mail = christmasEmail({ paid: false, unsubscribe: 'https://x.test/off?u=1&t=2' });
  assert.match(mail.subject, /Merry Christmas/i);
  assert.match(mail.text, /3D Christmas/i);
  assert.match(mail.text, /https:\/\/x\.test\/off\?u=1&t=2/);
  assert.match(mail.html, /https:\/\/x\.test\/off\?u=1&amp;t=2/);
  assert.match(christmasEmail({ paid: true, unsubscribe: 'u' }).text, /Your pass is active/);

  const recipients = collectBroadcastRecipients(
    {
      unsub: { on: false, email: 'no@example.com', at: 100 },
      sub1: { on: true, email: 'alice@example.com', at: 200 },
      remOnly: { on: true, email: 'rem@example.com', at: 300 },
    },
    {
      unsub: { email: 'no@example.com', createdAt: 100 },
      sub1: { email: 'alice@example.com', createdAt: 200 },
      dupAlice: { email: 'ALICE@example.com', createdAt: 250 },
      oldUser: { email: 'bob@example.com', createdAt: 50 },
      already: { email: 'done@example.com', createdAt: 60 },
      bad: { email: 'not-valid', createdAt: 70 },
    },
    { already: 999 },
  );
  assert.deepEqual(
    recipients.map(r => r.email),
    ['bob@example.com', 'alice@example.com', 'rem@example.com'],
  );
});
