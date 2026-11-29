// Saving a gift's photos to the sender's own Google Drive, straight from their browser. Aphrodite asks only for the
// "drive.file" permission: it can see and change the files it creates itself, never anything else in their Drive.
// Each gift's photos go into "Aphrodite gifts / For <name> · <date>", shared "anyone with the link can view", so the
// recipient's browser can show them without signing in. Nothing passes through Aphrodite's servers or databases.

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const DRIVE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
/** Whether this site has been set up to save to Google Drive. */
export const driveAvailable = () => Boolean(DRIVE_CLIENT_ID);
const ROOT_FOLDER = "Aphrodite gifts";
const FOLDER = "application/vnd.google-apps.folder";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id";
const RESUMABLE = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id";

/** Something went wrong with Drive, in words the sender can act on. `reconnect`: their permission ran out. */
export class DriveError extends Error {
  reconnect: boolean;
  constructor(message: string, reconnect = false) { super(message); this.reconnect = reconnect; }
}

type TokenClient = { requestAccessToken(o?: { prompt?: string }): void };
type Google = { accounts: { oauth2: {
  initTokenClient(o: { client_id: string; scope: string; callback: (r: { access_token?: string; expires_in?: number; error?: string }) => void; error_callback?: (e: { type?: string }) => void }): TokenClient;
  revoke(token: string, done?: () => void): void;
} } };
const google = () => (window as unknown as { google?: Google }).google;

let token: { value: string; until: number } | null = null;
let script: Promise<void> | null = null;

/** Loads Google's sign-in script ahead of time, so "Connect Google Drive" can open its window straight from the tap. */
export function preloadDrive() {
  if (typeof window === "undefined" || !driveAvailable()) return Promise.resolve();
  if (google()?.accounts?.oauth2) return Promise.resolve();
  script ??= new Promise<void>((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = "https://accounts.google.com/gsi/client";
    tag.async = true;
    tag.onload = () => resolve();
    tag.onerror = () => { script = null; reject(new DriveError("Google’s sign-in couldn’t load. Check your connection and try again.")); };
    document.head.appendChild(tag);
  });
  return script;
}

/** Whether Drive is connected for at least the next few minutes. */
export const driveConnected = () => Boolean(token && token.until > Date.now() + 2 * 60_000);

/**
 * Asks the sender (in Google's own window) to let Aphrodite save files to their Drive. Call it straight from a tap:
 * browsers block windows opened later. The permission lasts about an hour; asking again is quick.
 */
export async function connectDrive(): Promise<void> {
  if (!driveAvailable()) throw new DriveError("Saving to Google Drive isn’t switched on for this site yet.");
  if (driveConnected()) return;
  await preloadDrive();
  const g = google();
  if (!g) throw new DriveError("Google’s sign-in couldn’t load. Check your connection and try again.");
  await new Promise<void>((resolve, reject) => {
    const client = g.accounts.oauth2.initTokenClient({
      client_id: DRIVE_CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: r => {
        if (!r.access_token) { reject(new DriveError(r.error === "access_denied" ? "Google Drive wasn’t connected. Your photos need it to reach them." : "Google Drive couldn’t be connected. Please try again.")); return; }
        token = { value: r.access_token, until: Date.now() + (r.expires_in ?? 3600) * 1000 };
        resolve();
      },
      error_callback: e => reject(new DriveError(e.type === "popup_closed" ? "The Google window was closed before Drive was connected." : e.type === "popup_failed_to_open" ? "Your browser blocked Google’s window. Allow pop-ups for this site and try again." : "Google Drive couldn’t be connected. Please try again.")),
    });
    client.requestAccessToken({ prompt: "" });
  });
}

/** Forgets the Drive permission on this device (and asks Google to drop it). Saved photos stay in their Drive. */
export function disconnectDrive() {
  if (token) google()?.accounts.oauth2.revoke(token.value);
  token = null;
}

type Fetch = typeof fetch;

/** Turns a failed Drive response into something the sender can act on. */
async function failed(res: Response, step: "folder" | "upload" | "share"): Promise<never> {
  const body = (await res.json().catch(() => ({}))) as { error?: { errors?: { reason?: string }[]; message?: string } };
  const reason = body.error?.errors?.[0]?.reason ?? "";
  if (res.status === 401) { token = null; throw new DriveError("Your Google Drive connection ran out. Connect it again to save your photos.", true); }
  if (reason === "storageQuotaExceeded") throw new DriveError("Your Google Drive is full. Free up some space, or use fewer photos.");
  if (step === "share" && res.status === 403) {
    throw new DriveError("This Google account isn’t allowed to share files by link (school and work accounts often aren’t). Connect a personal Google account instead.", true);
  }
  if (res.status === 403 && /rate|limit/i.test(reason)) throw new DriveError("Google Drive is busy right now. Wait a moment and try again.");
  throw new DriveError("Your photos couldn’t be saved to Google Drive. Please try again.");
}

/** One Drive request, with its failures turned into something the sender can act on. */
async function call(fetcher: Fetch, url: string, init: RequestInit, step: "folder" | "upload" | "share"): Promise<Record<string, unknown>> {
  if (!driveConnected() || !token) throw new DriveError("Your Google Drive connection ran out. Connect it again to save your photos.", true);
  const res = await fetcher(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token.value}` } });
  if (res.ok) return res.status === 204 ? {} : (await res.json()) as Record<string, unknown>;
  return failed(res, step);
}

async function folder(fetcher: Fetch, name: string, parent?: string): Promise<string> {
  // With drive.file, Aphrodite only ever sees folders it made itself.
  if (!parent) {
    const q = encodeURIComponent(`name='${ROOT_FOLDER}' and mimeType='${FOLDER}' and trashed=false`);
    const found = await call(fetcher, `${API}/files?q=${q}&fields=files(id)&pageSize=1&spaces=drive`, { method: "GET" }, "folder");
    const id = (found.files as { id: string }[] | undefined)?.[0]?.id;
    if (id) return id;
  }
  const made = await call(fetcher, `${API}/files?fields=id`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER, ...(parent ? { parents: [parent] } : {}), description: "Photos for gifts sent with Aphrodite. Deleting them takes them out of those gifts." }),
  }, "folder");
  return made.id as string;
}

/** Files up to this size go up in one request; larger ones (songs, videos) in Google's resumable way. */
const ONE_REQUEST_MAX = 4 * 1024 * 1024;

async function upload(fetcher: Fetch, blob: Blob, name: string, parent: string, mime = "image/jpeg"): Promise<string> {
  let id: string;
  if (blob.size <= ONE_REQUEST_MAX) {
    const boundary = `aphrodite${Math.random().toString(36).slice(2)}`;
    const meta = JSON.stringify({ name, parents: [parent], mimeType: mime });
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n`,
      `--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`, blob, `\r\n--${boundary}--`,
    ]);
    const made = await call(fetcher, UPLOAD, { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body }, "upload");
    id = made.id as string;
  } else {
    // A session first (its address comes back in Location), then the file itself, in one go.
    if (!driveConnected() || !token) throw new DriveError("Your Google Drive connection ran out. Connect it again to save your photos.", true);
    const session = await fetcher(RESUMABLE, {
      method: "POST",
      headers: { Authorization: `Bearer ${token.value}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": mime, "X-Upload-Content-Length": String(blob.size) },
      body: JSON.stringify({ name, parents: [parent], mimeType: mime }),
    });
    if (!session.ok) await failed(session, "upload");
    const where = session.headers.get("Location");
    if (!where) throw new DriveError("Your files couldn’t be saved to Google Drive. Please try again.");
    const sent = await fetcher(where, { method: "PUT", headers: { "Content-Type": mime }, body: blob });
    if (!sent.ok) await failed(sent, "upload");
    id = ((await sent.json()) as { id: string }).id;
  }
  await call(fetcher, `${API}/files/${id}/permissions?fields=id`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "anyone", role: "reader", allowFileDiscovery: false }),
  }, "share");
  return id;
}

/** Each gift's folder, once made (by connection and gift), so its photos, videos and song all go in the same one. */
const giftFolders = new Map<string, Promise<string>>();
function giftFolder(fetcher: Fetch, title: string) {
  const key = `${token?.value ?? ""}|${title}`;
  let made = giftFolders.get(key);
  if (!made) {
    made = folder(fetcher, ROOT_FOLDER).then(root => folder(fetcher, title.slice(0, 120), root));
    made.catch(() => giftFolders.delete(key));
    giftFolders.set(key, made);
  }
  return made;
}

/**
 * Saves the photos (and video clips) that aren't saved yet to "Aphrodite gifts / <title>" in the sender's Drive, a few
 * at a time, and tells `onSaved` each one's IDs as it lands (so a retry after a failure only uploads what's left).
 */
export async function saveToDrive(
  photos: { key: string; scene: Blob; full: Blob; video?: Blob }[],
  o: { title: string; onSaved: (key: string, ids: { src: string; full: string; video?: string }) => void; onProgress?: (done: number, total: number) => void },
  fetcher: Fetch = (...args) => fetch(...args),
) {
  if (!photos.length) return;
  const gift = await giftFolder(fetcher, o.title);
  let done = 0, next = 0;
  o.onProgress?.(0, photos.length);
  const worker = async () => {
    while (next < photos.length) {
      const k = next++, p = photos[k];
      const n = String(k + 1).padStart(2, "0");
      const [src, full, video] = await Promise.all([
        upload(fetcher, p.scene, `${n}-small.jpg`, gift), upload(fetcher, p.full, `${n}.jpg`, gift),
        p.video ? upload(fetcher, p.video, `${n}-video.${videoExtension(p.video.type)}`, gift, p.video.type || "video/mp4") : Promise.resolve(undefined),
      ]);
      o.onSaved(p.key, { src, full, ...(video ? { video } : {}) });
      o.onProgress?.(++done, photos.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}

const videoExtension = (type: string) => (/webm/.test(type) ? "webm" : /quicktime/.test(type) ? "mov" : "mp4");

/** Saves the gift's song file to the same "Aphrodite gifts / <title>" folder; its Drive file ID. */
export async function saveSongToDrive(song: Blob, o: { title: string; fileName: string }, fetcher: Fetch = (...args) => fetch(...args)) {
  const gift = await giftFolder(fetcher, o.title);
  const name = o.fileName.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 120) || "song.mp3";
  return upload(fetcher, song, name, gift, song.type || "audio/mpeg");
}

/** For tests: a connection that lasts an hour. */
export const __setDriveToken = (value: string | null) => { token = value ? { value, until: Date.now() + 3600_000 } : null; giftFolders.clear(); };
