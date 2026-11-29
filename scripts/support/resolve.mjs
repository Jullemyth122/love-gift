// Module hooks that let the 3D scene code run under plain Node for tests: "@/..." is the project root, and relative
// imports without an extension ("./flora") find their .ts file.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../../", import.meta.url).href;

export async function resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) specifier = ROOT + specifier.slice(2);
  if ((specifier.startsWith(".") || specifier.startsWith("file:")) && !/\.[cm]?[jt]sx?$/.test(specifier)) {
    const base = specifier.startsWith("file:") ? specifier : new URL(specifier, context.parentURL).href;
    for (const ext of [".ts", ".tsx"]) if (existsSync(fileURLToPath(base + ext))) return next(base + ext, context);
  }
  // JSON (a font for the 3D letters) loads as the app's bundler loads it.
  if (specifier.endsWith(".json")) return { ...(await next(specifier, context)), importAttributes: { type: "json" } };
  return next(specifier, context);
}
