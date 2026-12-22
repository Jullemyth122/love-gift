// Deterministic filename slug for every prompt idea so 100% of Prompt Ideas cards map 1:1 to their own 3D capture.
// Zero external imports so both browser bundles and Node capture scripts share the exact same mapping.

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/** Stable, filesystem-safe unique slug for any prompt string. */
export function ideaSlug(prompt: string): string {
  const clean = prompt
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 44)
    .replace(/-+$/, "");
  return `${clean || "scene"}-${fnv1aHex(prompt)}`;
}

/** Public URL path for a prompt's 1:1 3D-rendered preview thumbnail. */
export function ideaPreviewPath(prompt: string): string {
  return `/samples/ideas/${ideaSlug(prompt)}.webp`;
}
