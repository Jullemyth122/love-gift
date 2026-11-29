// Lets the 3D models load under plain Node for tests: "/models/…" is served from public/, as the site serves it.
// Textures are skipped (only the shapes are measured), and the loader's progress events have something to be.
import "./three-in-node.mjs";
import { readFileSync } from "node:fs";

const PUBLIC = new URL("../../public/", import.meta.url);

globalThis.ProgressEvent ??= class ProgressEvent { constructor(type, init = {}) { Object.assign(this, { type }, init); } };
globalThis.self ??= { URL: { createObjectURL: () => "blob:skipped", revokeObjectURL() {} } };
// The loader asks for "/models/snowman.v1.glb" the way a browser would, relative to the site.
globalThis.Request = class Request { constructor(url, init = {}) { this.url = String(url); Object.assign(this, init); } };
const served = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.startsWith("/")) return new Response(readFileSync(new URL(url.slice(1), PUBLIC)));
  return served(input, init);
};
// (Skipped textures are reported by the loader one by one; they're expected here.)
const report = console.error;
console.error = (...args) => { if (!String(args[0]).includes("Couldn't load texture")) report(...args); };
