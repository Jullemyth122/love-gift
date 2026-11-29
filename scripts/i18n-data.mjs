// node --experimental-strip-types scripts/i18n-data.mjs
// Adds the text that the site shows from its data (occasions, who it's for, note styles, plans, photo layouts, FAQ,
// prompt guide tabs, ready-made scene names, step names) to the END of lib/i18n/strings.ts, like i18n-collect.mjs.
import fs from "node:fs";
import path from "node:path";
import { createRequire, register } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ts = createRequire(path.join(ROOT, "package.json"))("typescript");
// ("@/..." is the project root, as in the app.)
register("./support/resolve.mjs", import.meta.url);
const { moods, recipientLabels, giftWords } = await import("@/lib/gift");
const { PLANS } = await import("@/lib/plans");
const { collageLabels } = await import("@/lib/collage");
const { faqs } = await import("@/lib/site");
const { sampleGroups, guideGroups } = await import("@/lib/samples");

const data = [
  ...moods, ...Object.values(recipientLabels),
  ...["love note", "note"].flatMap(n => [n, `Your ${n}`]),
  "The flowers", "Photos", "Wrap & unlock", "Themes", "Occasions", "Favorites", "All",
  ...["partner", "friend", "coworker"].flatMap(r => { const w = giftWords(r); return [w.eyebrow, w.wrapped]; }),
  ...Object.values(PLANS).flatMap(p => [p.label, p.note]),
  ...Object.values(collageLabels).flatMap(l => [l.name, l.line]),
  ...faqs.flatMap(f => [f.question, f.answer]),
  ...sampleGroups.map(g => g.title), ...guideGroups.map(g => g.title),
];

// From the page itself: the note style names, the prompt guide's tabs and hints, the ready-made scenes' names.
const page = fs.readFileSync(path.join(ROOT, "app", "page.tsx"), "utf8");
const src = ts.createSourceFile("page.tsx", page, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const WANT = new Set(["paperLabels", "fontLabels", "inkLabels", "sizeLabels", "promptGuide", "starterRecipes"]);
const KEYS = new Set(["label", "hint"]);
const visit = n => {
  if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && WANT.has(n.name.text) && n.initializer) {
    const labels = /Labels$/.test(n.name.text);
    const walk = m => {
      if (ts.isPropertyAssignment(m) && ts.isStringLiteral(m.initializer) && (labels || KEYS.has(m.name.getText(src)))) data.push(m.initializer.text);
      ts.forEachChild(m, walk);
    };
    walk(n.initializer);
  }
  ts.forEachChild(n, visit);
};
visit(src);

const file = path.join(ROOT, "lib", "i18n", "strings.ts");
const text = fs.readFileSync(file, "utf8");
const existing = JSON.parse(text.split("= ")[1].replace(/;\s*$/, ""));
const known = new Set(existing);
const added = [...new Set(data)].filter(s => s && !known.has(s));
fs.writeFileSync(file, text.split("= ")[0] + "= " + JSON.stringify([...existing, ...added], null, 2) + ";\n");
console.log(`${existing.length + added.length} lines (${added.length} from data)`);
