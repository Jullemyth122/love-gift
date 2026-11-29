// node scripts/i18n-collect.mjs — finds every t("…") line the site shows and adds any new ones to the END of
// lib/i18n/strings.ts (the order never shifts, so the language files stay line for line). Lines no longer used are
// listed, not removed (removing one would shift every translation after it).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ts = createRequire(path.join(ROOT, "package.json"))("typescript");
const SOURCES = ["app", "components", "lib"].flatMap(dir => walk(path.join(ROOT, dir))).filter(f => /\.(tsx?|ts)$/.test(f) && !f.includes(`${path.sep}i18n${path.sep}`));

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
}

const used = [];
for (const file of SOURCES) {
  const text = fs.readFileSync(file, "utf8");
  if (!/\btr?\(/.test(text)) continue;
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = node => {
    // t("…"), or tr("…") where lib code is handed the translator (lib/plans.ts).
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && (node.expression.text === "t" || node.expression.text === "tr") && node.arguments[0] && (ts.isStringLiteral(node.arguments[0]) || ts.isNoSubstitutionTemplateLiteral(node.arguments[0])))
      used.push(node.arguments[0].text);
    ts.forEachChild(node, visit);
  };
  visit(src);
}

const file = path.join(ROOT, "lib", "i18n", "strings.ts");
const existing = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8").split("= ")[1].replace(/;\s*$/, "")) : [];
const known = new Set(existing);
const added = [...new Set(used)].filter(s => !known.has(s));
const all = [...existing, ...added];
fs.writeFileSync(file, `// Every English line the site shows, in a fixed order: each language file (lib/i18n/<code>.ts) translates them line for
// line. Made by scripts/i18n-collect.mjs, which adds new lines at the END so the order never shifts.
export const STRINGS: readonly string[] = ${JSON.stringify(all, null, 2)};
`);
const unused = existing.filter(s => !used.includes(s));
console.log(`${all.length} lines (${added.length} new)${unused.length ? `; no longer used: ${unused.length}` : ""}`);
