// Getting a photo ready on the sender's own device, before anything is uploaded: turned the right way up, made
// smaller (a 640 px copy for the 3D scene, a 1600 px one for viewing it large), and saved again as a plain JPEG, which
// leaves behind everything else the camera stored in the file, such as where it was taken.
import { samplePhotos, photoUrl, type CollagePhoto } from "./collage";

/** A photo in the studio: shown from this device until it's sent, then kept in the sender's Google Drive. */
export type LocalPhoto = {
  key: string;
  /** Where the studio shows it from: this device (blob:) or the site's samples. */
  sceneUrl: string;
  fullUrl: string;
  ratio: number;
  caption: string;
  scene?: Blob;
  full?: Blob;
  /** A video clip: the file itself, and where the studio plays it from. The photo is then its first frame. */
  video?: Blob;
  videoUrl?: string;
  /** Its IDs once it's in Drive (or a sample's own), so it's never uploaded twice. */
  saved?: { src: string; full: string; video?: string };
};

export const SCENE_SIZE = 1024;
export const FULL_SIZE = 1600;
/** Bigger than any phone photo; anything larger is likely not a photo. */
const MAX_FILE = 40 * 1024 * 1024;

let made = 0;
const newKey = () => `p${Date.now().toString(36)}${(made++).toString(36)}`;

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  // Turned upright from the camera's own orientation tag.
  if ("createImageBitmap" in window) {
    try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { /* try an <img> below */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}

function shrink(image: ImageBitmap | HTMLImageElement, longest: number, quality: number): Promise<Blob> {
  const w0 = "naturalWidth" in image ? image.naturalWidth : image.width, h0 = "naturalHeight" in image ? image.naturalHeight : image.height;
  const scale = Math.min(1, longest / Math.max(w0, h0));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w0 * scale)); canvas.height = Math.max(1, Math.round(h0 * scale));
  const g = canvas.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, canvas.width, canvas.height); // transparent PNGs land on white, not black
  g.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error("This photo could not be prepared."))), "image/jpeg", quality));
}

/** One chosen file, made ready: a small and a large copy, its shape, and where the studio shows it from. */
export async function preparePhoto(file: File): Promise<LocalPhoto> {
  if (file.size > MAX_FILE) throw new Error(`“${file.name}” is too large. Choose a photo under 40 MB.`);
  let image: ImageBitmap | HTMLImageElement;
  try { image = await decode(file); }
  catch {
    const heic = /\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type);
    throw new Error(heic
      ? `“${file.name}” is an iPhone HEIC photo this browser can’t open. Choose it again from Photos (it’s usually converted), or set Camera → Formats → Most Compatible.`
      : `“${file.name}” isn’t a photo this browser can open. Choose a JPG, PNG or WebP.`);
  }
  const w = "naturalWidth" in image ? image.naturalWidth : image.width, h = "naturalHeight" in image ? image.naturalHeight : image.height;
  const [scene, full] = await Promise.all([shrink(image, SCENE_SIZE, 0.88), shrink(image, FULL_SIZE, 0.90)]);
  if ("close" in image) image.close();
  return { key: newKey(), scene, full, sceneUrl: URL.createObjectURL(scene), fullUrl: URL.createObjectURL(full), ratio: Math.round((w / h) * 1000) / 1000, caption: "" };
}

/** The largest video clip a gift takes, and the longest. */
export const VIDEO_MAX_BYTES = 90 * 1024 * 1024;
export const VIDEO_MAX_SECONDS = 3 * 60;
export const isVideoFile = (file: { name: string; type: string }) => file.type.startsWith("video/") || /\.(mp4|m4v|mov|webm)$/i.test(file.name);

/**
 * One chosen video clip, made ready: checked (size, length, that this browser can play it), its first frame taken as
 * the photo the 3D scene shows (a small and a large copy), and the clip itself kept as it is for Drive.
 */
export async function prepareVideo(file: File): Promise<LocalPhoto> {
  if (file.size > VIDEO_MAX_BYTES) throw new Error(`“${file.name}” is too large. Choose a video under 90 MB (a short clip, or a smaller export).`);
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true; video.playsInline = true; video.preload = "auto"; video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error(`“${file.name}” isn’t a video this browser can play. Choose an MP4 or WebM.`));
      setTimeout(() => reject(new Error(`“${file.name}” took too long to open. Try a shorter clip.`)), 20000);
    });
    if (Number.isFinite(video.duration) && video.duration > VIDEO_MAX_SECONDS + 0.5) throw new Error(`“${file.name}” is longer than 3 minutes. Choose a shorter clip.`);
    // A frame a moment in, past any black first frame.
    const at = Math.min(0.6, Number.isFinite(video.duration) ? video.duration / 3 : 0);
    if (at > 0) await new Promise<void>(resolve => { video.onseeked = () => resolve(); video.currentTime = at; setTimeout(resolve, 3000); });
    const w = video.videoWidth || 640, h = video.videoHeight || 360;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d")!.drawImage(video, 0, 0, w, h);
    const frame = await createImageBitmap(canvas);
    const [scene, full] = await Promise.all([shrink(frame, SCENE_SIZE, 0.88), shrink(frame, FULL_SIZE, 0.90)]);
    frame.close();
    return { key: newKey(), scene, full, sceneUrl: URL.createObjectURL(scene), fullUrl: URL.createObjectURL(full), ratio: Math.round((w / h) * 1000) / 1000, caption: "", video: file, videoUrl: url };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  } finally {
    video.removeAttribute("src"); video.load();
  }
}

/** The site's sample photos, ready to try (and to send: they need no upload). */
export const sampleLocalPhotos = (count?: number): LocalPhoto[] => samplePhotos(count).map(p => ({
  key: newKey(), sceneUrl: photoUrl(p.src), fullUrl: photoUrl(p.full ?? p.src, "full"), ratio: p.ratio ?? 1, caption: p.caption ?? "",
  saved: { src: p.src, full: p.full ?? p.src },
}));

/** Lets go of a photo's copies on this device. */
export function releasePhoto(photo: LocalPhoto) {
  for (const url of [photo.sceneUrl, photo.fullUrl, photo.videoUrl ?? ""]) if (url.startsWith("blob:")) URL.revokeObjectURL(url);
}

/** The gift's own record of its photos, once every one is saved. */
export function collagePhotos(photos: LocalPhoto[]): CollagePhoto[] {
  return photos.map(p => {
    if (!p.saved) throw new Error("Some photos aren’t saved yet.");
    const caption = p.caption.trim();
    return { src: p.saved.src, full: p.saved.full, ratio: p.ratio, ...(caption ? { caption } : {}), ...(p.saved.video ? { video: p.saved.video } : {}) };
  });
}
