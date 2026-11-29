// Usage: node scripts/push-env-to-vercel.cjs
// Copies every non-empty variable in .env to Vercel's Production environment, overwriting what's there. Values go in
// through stdin (never on the command line) and are never printed. Server-only keys are stored as sensitive.
// Redeploy afterwards: Vercel only applies changed variables to new deployments.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.join(__dirname, "..");
const text = fs.readFileSync(path.join(root, ".env"), "utf8");
const vars = [];
for (const line of text.split(/\r?\n/)) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
  if (!m) continue;
  let value = m[2].trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
  vars.push([m[1], value]);
}
for (const [name, value] of vars) {
  if (!value) { console.log(`skip  ${name} (empty)`); continue; }
  const secret = !name.startsWith("NEXT_PUBLIC_");
  const r = spawnSync("npx", ["--no-install", "vercel", "env", "add", name, "production", "--force", secret ? "--sensitive" : "--no-sensitive"],
    { input: value, encoding: "utf8", shell: true, cwd: root });
  const out = `${r.stdout}\n${r.stderr}`;
  const ok = r.status === 0 && !/Error/i.test(out);
  console.log(`${ok ? "ok   " : "FAIL "} ${name}${secret ? " (sensitive)" : ""}${ok ? "" : " :: " + out.replace(/\s+/g, " ").slice(-200)}`);
}
