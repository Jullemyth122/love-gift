// Every language translates every line, in the same order as the English, keeping each line's placeholders ({0}, {1})
// and anything that must stay exact (prices, brand and payment names).
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./support/resolve.mjs", import.meta.url);
const { STRINGS } = await import("../lib/i18n/strings.ts");
const { LANGUAGES } = await import("../lib/i18n.ts");

const KEEP = ["PayPal", "PayMongo", "GCash", "Maya", "QR Ph", "WALL-E", "EVE", "₱115", "₱345", "₱749", "$1.99", "$5.99", "$12.99"];
/** A whole word ("EVE" isn't in "EVERY"), or an exact price. */
const has = (s, w) => /^[A-Z]/.test(w) ? new RegExp(`(^|[^A-Za-z])${w.replace(/[.*+?^${}()|[]\]/g, "\const holes = s =>")}([^A-Za-z]|$)`).test(s) : s.includes(w);
const holes = s => (s.match(/\{\d+\}/g) ?? []).sort().join(",");

for (const { code } of LANGUAGES.filter(l => l.code !== "en")) {
  test(`${code}: every line, in order, with its placeholders`, async () => {
    const lines = (await import(`../lib/i18n/${code}.ts`)).default;
    assert.equal(lines.length, STRINGS.length, `${code} has ${lines.length} lines, English has ${STRINGS.length}`);
    const problems = [];
    STRINGS.forEach((english, i) => {
      const line = lines[i];
      if (typeof line !== "string" || (!line.trim() && english.trim())) problems.push(`${i}: empty`);
      else if (holes(line) !== holes(english)) problems.push(`${i}: placeholders ${holes(line)} vs ${holes(english)} (${english})`);
      else for (const word of KEEP) if (has(english, word) && !has(line, word)) problems.push(`${i}: lost "${word}" (${english})`);
    });
    assert.deepEqual(problems.slice(0, 15), []);
  });
}
