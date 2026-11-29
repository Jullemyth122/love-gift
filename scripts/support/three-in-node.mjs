// Lets the scene builders run in Node for tests: registers the module hooks, and gives them canvases whose drawing
// calls do nothing (textures are irrelevant here: only geometry and placement are measured).
import { register } from "node:module";

register("./resolve.mjs", import.meta.url);
const noop = () => {};
const gradient = { addColorStop: noop };
const context = new Proxy({}, {
  get: (_, key) => key === "createLinearGradient" || key === "createRadialGradient" || key === "createPattern" ? () => gradient
    : key === "getImageData" || key === "createImageData" ? (_x, _y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h })
    : key === "measureText" ? () => ({ width: 10 }) : noop,
  set: () => true,
});
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => context, addEventListener: noop }) };
