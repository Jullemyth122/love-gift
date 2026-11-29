// Creator / VIP passcodes: wrong guesses are limited, so a code can't be found by guessing.
import test from "node:test";
import assert from "node:assert/strict";

process.env.DEV_VIP_CODES = "Real-Creator-Code-42";
const { checkVipCode, visitorKey, GUESSES_PER_VISITOR, GUESSES_SITE_WIDE } = await import("../lib/server/vip.ts");
const HOUR = 3600000;

/** A stand-in for the database the tallies live in. */
const memory = () => {
  const data = new Map();
  return { data, get: async k => data.get(k) ?? null, set: async (k, v) => { data.set(k, v); } };
};

test("the right code works; a wrong one says how many tries are left", async () => {
  const store = memory(), t = 1_000_000;
  assert.deepEqual(await checkVipCode("real-creator-code-42", "1.2.3.4", store, t), { ok: true }, "case and spaces don't matter");
  const wrong = await checkVipCode("guess", "1.2.3.4", store, t);
  assert.equal(wrong.ok, false);
  assert.equal(wrong.triesLeft, GUESSES_PER_VISITOR - 1);
  assert.match(wrong.message, /isn’t valid\. 4 tries left this hour/);
});

test("after 5 wrong guesses a visitor is locked out for the hour, even with the right code, then let back in", async () => {
  const store = memory(), t = 5_000_000, ip = "9.9.9.9";
  for (let k = 0; k < GUESSES_PER_VISITOR; k++) assert.equal((await checkVipCode(`guess${k}`, ip, store, t + k)).ok, false);
  const locked = await checkVipCode("Real-Creator-Code-42", ip, store, t + 10 * 60000);
  assert.equal(locked.ok, false, "the right code is refused while locked out");
  assert.equal(locked.locked, true);
  assert.match(locked.message, /paused here for 50 minutes/);
  // Someone else (another address) isn't affected.
  assert.deepEqual(await checkVipCode("Real-Creator-Code-42", "8.8.8.8", store, t + 60000), { ok: true });
  // An hour after the first wrong guess, it works again.
  assert.deepEqual(await checkVipCode("Real-Creator-Code-42", ip, store, t + HOUR + 1), { ok: true });
});

test("guessing from many addresses is capped for the whole site", async () => {
  const store = memory(), t = 9_000_000;
  for (let k = 0; k < GUESSES_SITE_WIDE; k++) await checkVipCode("guess", `10.0.${Math.floor(k / 4)}.${k % 4}`, store, t);
  const r = await checkVipCode("another guess", "172.16.0.1", store, t + 1000);
  assert.equal(r.ok, false);
  assert.equal(r.locked, true, "a fresh address is refused too once the site has seen 100 wrong guesses this hour");
  assert.deepEqual(await checkVipCode("Real-Creator-Code-42", "172.16.0.1", store, t + HOUR + 1), { ok: true }, "and it clears after the hour");
});

test("addresses are never stored, only a one-way fingerprint", async () => {
  const store = memory();
  await checkVipCode("guess", "203.0.113.7", store, 1);
  const keys = [...store.data.keys()];
  assert.ok(keys.every(k => !k.includes("203.0.113.7")));
  assert.ok(keys.includes(visitorKey("203.0.113.7")));
  assert.match(visitorKey("203.0.113.7"), /^v[0-9a-f]{32}$/);
});
