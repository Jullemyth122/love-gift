// A song that plays with the gift: a YouTube video's music, or the sender's own song file, kept in their own Google
// Drive (never on Aphrodite's servers), like their photos. The gift itself only carries the YouTube video's ID or the
// Drive file's ID, and a short name to show while it plays.

/** A YouTube song (its video ID, where to start, and its title), or a song file in the sender's Google Drive. */
export type GiftMusic = { youtube: string; start?: number; title?: string } | { drive: string; name?: string };

/** The largest song file a gift takes (a long song as a good MP3 is about 10 MB). */
export const SONG_MAX_BYTES = 25 * 1024 * 1024;
/** The song files a browser can play everywhere. */
export const SONG_TYPES = ["audio/mpeg", "audio/mp3", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/ogg", "audio/wav", "audio/x-wav", "audio/webm"];
export const SONG_ACCEPT = ".mp3,.m4a,.aac,.ogg,.oga,.wav,.webm,audio/*";
export const SONG_NAME_MAX = 100;

const youtubeIdPattern = /^[A-Za-z0-9_-]{11}$/;
const driveIdPattern = /^[A-Za-z0-9_-]{10,120}$/;
const START_MAX = 6 * 60 * 60;

/** "90", "1m30s", "1h2m3s", "01:30" → seconds. */
function seconds(value: string | null): number {
  if (!value) return 0;
  const v = value.trim();
  if (/^\d+$/.test(v)) return Number(v);
  if (/^\d{1,2}(:\d{1,2}){1,2}$/.test(v)) return v.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(v);
  return m && (m[1] || m[2] || m[3]) ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

/**
 * The YouTube video in a link the sender pastes: youtube.com/watch?v=…, youtu.be/…, /shorts/…, /embed/…, /live/…,
 * music.youtube.com, m.youtube.com, with or without "https://", and where it starts (t= or start=). Null when it isn't one.
 */
export function readYoutubeLink(link: string): { id: string; start: number } | null {
  const text = link.trim();
  if (!text) return null;
  if (youtubeIdPattern.test(text) && !/^[a-z]+$/i.test(text)) return { id: text, start: 0 };
  let url: URL;
  try { url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`); } catch { return null; }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const [, kind, value] = url.pathname.split("/");
      if (["shorts", "embed", "live", "v", "e"].includes(kind)) id = value ?? null;
    }
  }
  if (!id || !youtubeIdPattern.test(id)) return null;
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  const start = Math.min(START_MAX, seconds(url.searchParams.get("t") ?? url.searchParams.get("start") ?? hash.get("t")));
  return { id, start };
}

export function validateMusic(input: unknown): GiftMusic {
  const fail = (): never => { throw new Error("This song is not supported."); };
  if (!input || typeof input !== "object") fail();
  const m = input as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, SONG_NAME_MAX) : "");
  if (m.youtube !== undefined) {
    if (typeof m.youtube !== "string" || !youtubeIdPattern.test(m.youtube) || m.drive !== undefined) fail();
    if (m.start !== undefined && (typeof m.start !== "number" || !Number.isInteger(m.start) || m.start < 0 || m.start > START_MAX)) fail();
    const title = text(m.title);
    return { youtube: m.youtube as string, ...(m.start ? { start: m.start as number } : {}), ...(title ? { title } : {}) };
  }
  if (typeof m.drive !== "string" || !driveIdPattern.test(m.drive)) fail();
  const name = text(m.name);
  return { drive: m.drive as string, ...(name ? { name } : {}) };
}

/**
 * A file shared from Google Drive "anyone with the link", as its own bytes, for the browser's own player. (Google's
 * image host only serves pictures, and Drive's API needs a key this site doesn't have for it.)
 */
export const driveMediaUrl = (id: string) => `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download`;
/** Google Drive's own player for the same file: the fallback when the browser can't play it straight. */
export const drivePlayerUrl = (id: string) => `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview`;

/** YouTube's player for the song, without YouTube's tracking cookies until it's played. */
export function youtubeEmbedUrl(id: string, o: { start?: number; autoplay?: boolean; origin?: string } = {}) {
  const params = new URLSearchParams({ enablejsapi: "1", playsinline: "1", rel: "0", modestbranding: "1", loop: "1", playlist: id });
  if (o.start) params.set("start", String(o.start));
  if (o.autoplay) params.set("autoplay", "1");
  if (o.origin) params.set("origin", o.origin);
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?${params}`;
}
export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`;

/** A song ready to play: a file (from Drive, or this device in the studio), or a YouTube video. */
export type ShownMusic = { kind: "file"; url: string; backup?: string; name: string } | { kind: "youtube"; id: string; start: number; title: string };
export function shownMusic(music: GiftMusic): ShownMusic {
  return "youtube" in music
    ? { kind: "youtube", id: music.youtube, start: music.start ?? 0, title: music.title ?? "" }
    : { kind: "file", url: driveMediaUrl(music.drive), backup: drivePlayerUrl(music.drive), name: music.name ?? "" };
}

/** A song file's name as the gift shows it: without its extension, its separators turned to spaces. */
export const songName = (fileName: string) => fileName.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, SONG_NAME_MAX);

/** Checks a chosen song file before it's used: its type and size. */
export function checkSongFile(file: { name: string; type: string; size: number }) {
  const known = SONG_TYPES.includes(file.type) || /\.(mp3|m4a|aac|ogg|oga|wav|webm)$/i.test(file.name);
  if (!known) throw new Error(`“${file.name}” isn’t a song file this site can play. Choose an MP3, M4A, AAC, OGG or WAV.`);
  if (file.size > SONG_MAX_BYTES) throw new Error(`“${file.name}” is too large. Choose a song under 25 MB.`);
}

/** Tells the gift's song to step aside while something else plays sound (a video), and to come back after. */
export const MEDIA_EVENT = "aphrodite:media";
export const announceSound = (playing: boolean) => { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(MEDIA_EVENT, { detail: { playing } })); };
