// A photo collage that goes with the flowers: the sender's own photos, kept in their own Google Drive (never in
// Aphrodite's databases), shown with the flowers in the 3D scene and opened large when tapped. The gift itself only
// carries each photo's Drive file IDs, its shape and a short caption.
import { driveMediaUrl, drivePlayerUrl } from "./music.ts";

/** How the photos are arranged with the flowers: tucked into them, floating around them, or beside them. */
export const collageLayouts = ["tucked", "halo", "lanterns", "lights", "heart", "scrapbook"] as const;
export type CollageLayout = typeof collageLayouts[number];
export const collageLabels: Record<CollageLayout, { name: string; line: string }> = {
  tucked: { name: "Tucked in the flowers", line: "Polaroids on florist picks, rising out of the bouquet" },
  halo: { name: "Botanical arch", line: "Keepsake prints hanging from a grounded floral brass moon-gate" },
  lanterns: { name: "Wish lanterns", line: "Glowing New Year memory lanterns drifting gently around the flowers" },
  lights: { name: "Fairy-light string", line: "Polaroids hanging from glowing string lights" },
  heart: { name: "Heart of photos", line: "Your photos fly in and form a heart" },
  scrapbook: { name: "Scrapbook board", line: "Scattered on a board with washi tape and doodles" },
};
/** Layouts no longer offered, and what gifts made with them show instead. */
const retiredLayouts: Record<string, CollageLayout> = { carousel: "halo" };
/** A layout as saved in a gift or draft, as it's shown today (or null when it isn't one). */
export function collageLayoutOf(value: unknown): CollageLayout | null {
  if (typeof value !== "string") return null;
  if (collageLayouts.includes(value as CollageLayout)) return value as CollageLayout;
  return retiredLayouts[value] ?? null;
}

/**
 * One photo. `src` is the small copy the 3D scene draws (about 640 px), `full` the large one opened when it's tapped
 * (about 1600 px): Google Drive file IDs, or `sample-N` for the site's own sample photos. `ratio` is width / height,
 * so each frame can crop it before it loads.
 */
export type CollagePhoto = { src: string; full?: string; ratio?: number; caption?: string;
  /** A video clip: its Google Drive file ID. The photo is then its first frame, and the clip plays when it's tapped. */
  video?: string };
export type Collage = { layout: CollageLayout; photos: CollagePhoto[] };

/** The most photos any pass holds; each pass's own limit is in plans.ts. */
export const COLLAGE_MAX = 24;
export const CAPTION_MAX = 60;
/** The most video clips a gift holds (each counts as one of its photos). */
export const VIDEOS_MAX = 3;
/** The site's own sample photos, for trying a collage (and sending one) without uploading anything. */
export const SAMPLE_PHOTOS = 4;
export const sampleCaptions = ["Us", "Me and U", "Flowers for you", "Upside world"];

const driveId = /^[A-Za-z0-9_-]{10,120}$/;
const sampleId = /^sample-([1-9])$/;
export const isSamplePhoto = (id: string) => sampleId.test(id);
const validId = (id: unknown): id is string => typeof id === "string" && (driveId.test(id) || (sampleId.test(id) && Number(sampleId.exec(id)![1]) <= SAMPLE_PHOTOS));

export function validateCollage(input: unknown): Collage {
  const fail = () => { throw new Error("This photo collage is not supported."); };
  if (!input || typeof input !== "object") fail();
  const c = input as Record<string, unknown>;
  const layout = collageLayoutOf(c.layout);
  if (!layout || !Array.isArray(c.photos) || !c.photos.length) fail();
  const photos = c.photos as unknown[];
  if (photos.length > COLLAGE_MAX) throw new Error(`A collage holds up to ${COLLAGE_MAX} photos.`);
  if (photos.filter(p => p && typeof p === "object" && (p as Record<string, unknown>).video !== undefined).length > VIDEOS_MAX) throw new Error(`A gift holds up to ${VIDEOS_MAX} videos.`);
  return {
    layout: layout!,
    photos: photos.map(raw => {
      if (!raw || typeof raw !== "object") fail();
      const p = raw as Record<string, unknown>;
      if (!validId(p.src) || (p.full !== undefined && !validId(p.full))) fail();
      if (p.video !== undefined && (typeof p.video !== "string" || !driveId.test(p.video))) fail();
      if (p.ratio !== undefined && (typeof p.ratio !== "number" || !Number.isFinite(p.ratio) || p.ratio < 0.2 || p.ratio > 5)) fail();
      if (p.caption !== undefined && (typeof p.caption !== "string" || p.caption.length > CAPTION_MAX)) throw new Error(`Keep each caption to ${CAPTION_MAX} characters.`);
      const caption = typeof p.caption === "string" ? p.caption.trim() : "";
      return {
        src: p.src as string,
        ...(p.full !== undefined ? { full: p.full as string } : {}),
        ...(p.ratio !== undefined ? { ratio: Math.round((p.ratio as number) * 1000) / 1000 } : {}),
        ...(caption ? { caption } : {}),
        ...(p.video !== undefined ? { video: p.video as string } : {}),
      };
    }),
  };
}

/**
 * The key that lets a browser read photos shared from Google Drive ("anyone with the link can view"). It only reads
 * public files, and Google limits it to this site. The Firebase web key works once the Drive API is on.
 */
export const DRIVE_READ_KEY = process.env.NEXT_PUBLIC_GOOGLE_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyBXI6eH9cnC_zBSBhhoHjpBMJVNYVuUyfg";

/**
 * Where a photo is read from: the site's samples, or the sender's Google Drive. Drive photos shared "anyone with the
 * link" are served by Google's own image host, which needs no key and lets the 3D scene use them.
 */
export function photoUrl(id: string, size: "scene" | "full" = "scene") {
  const sample = sampleId.exec(id);
  if (sample) return `/samples/collage/${sample[1]}-${size === "full" ? "full" : "scene"}.jpg`;
  // Request crisp 1024 px scene textures (up from 640 px) so 3D polaroids stay razor-sharp on phones & Retina screens.
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w${size === "full" ? 1600 : 1024}`;
}
/** A second way to read a Drive photo, if the first ever fails: Drive's own API, with the site's key. */
export function photoBackup(id: string) {
  return sampleId.test(id) ? undefined : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media&key=${DRIVE_READ_KEY}`;
}

/** A photo ready to show: where its small and large copies are (and a backup for each), its shape, and its caption. */
export type ShownPhoto = { url: string; full: string; ratio: number; caption: string; backup?: string; fullBackup?: string;
  /** A video clip's own address, and Google Drive's player for it if the browser can't play it straight. */
  video?: string; videoBackup?: string };
export const shownPhotos = (collage: Collage): ShownPhoto[] => collage.photos.map(p => {
  // Prefer the 1600 px `full` Drive file at w1024 when available so even older sent gifts render sharp HD polaroids!
  const sceneId = p.full ?? p.src;
  const fullId = p.full ?? p.src;
  return {
    url: photoUrl(sceneId, "scene"),
    full: photoUrl(fullId, p.full ? "full" : "scene"),
    ratio: p.ratio ?? 1,
    caption: p.caption ?? "",
    ...(photoBackup(p.src) ? { backup: photoBackup(p.src), fullBackup: photoBackup(fullId) } : {}),
    ...(p.video ? { video: driveMediaUrl(p.video), videoBackup: drivePlayerUrl(p.video) } : {}),
  };
});
export const samplePhotos = (count = SAMPLE_PHOTOS): CollagePhoto[] =>
  Array.from({ length: Math.min(count, SAMPLE_PHOTOS) }, (_, i) => ({ src: `sample-${i + 1}`, full: `sample-${i + 1}`, ratio: [0.56, 1, 1.9, 1.78][i], caption: sampleCaptions[i] }));
