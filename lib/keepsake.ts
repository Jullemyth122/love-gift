// Client only. Exports any Aphrodite 3D gift + personal love note as:
//  1) A high-resolution keepsake card PNG (1200x1600) with the live 3D bouquet snapshot + styled love note
//  2) A full-immersive downloadable 3D HTML gift that opens the complete interactive 3D scene, love note,
//     music, and photos directly in any browser with ZERO navbar/chrome and ZERO expiry (plus offline fallback).
import { defaultNoteStyle, encodeGift, noteGreeting, noteSignoff, type GiftData, type NoteStyle } from "./gift";
import type { CollageLayout, ShownPhoto } from "./collage";

type PaperPalette = {
  bg: string;
  card: string;
  border: string;
  ink: string;
  muted: string;
  accent: string;
  ruled?: string;
};

const PAPER_PALETTES: Record<NoteStyle["paper"], PaperPalette> = {
  classic: { bg: "#edf2fa", card: "#ffffff", border: "#d6e0f0", ink: "#13223b", muted: "#586b8a", accent: "#1d3a6e" },
  cream: { bg: "#f4ede0", card: "#fcf7ec", border: "#e4d6bc", ink: "#2a2015", muted: "#72614a", accent: "#6d4d25" },
  blush: { bg: "#f9ecef", card: "#fff7f9", border: "#eccfd8", ink: "#351a24", muted: "#845565", accent: "#9e3e5b" },
  kraft: { bg: "#e8dac6", card: "#f3e7d5", border: "#cfb99b", ink: "#2d2115", muted: "#6f583f", accent: "#5a3d20" },
  lined: { bg: "#eef3fb", card: "#fbfdff", border: "#d1dff2", ink: "#132544", muted: "#556c91", accent: "#1d3a6e", ruled: "rgba(79,124,196,0.16)" },
  midnight: { bg: "#091026", card: "#121d3d", border: "rgba(255,255,255,0.16)", ink: "#f3f6ff", muted: "#b7c5e8", accent: "#ffd98a" },
};

const INK_OVERRIDES: Partial<Record<NoteStyle["ink"], string>> = {
  navy: "#132a52",
  black: "#14161a",
  rose: "#8e2d4d",
  sepia: "#5b3b1e",
  gold: "#e8be59",
};

const FONT_FAMILIES: Record<NoteStyle["font"], string> = {
  serif: 'Georgia, "Times New Roman", serif',
  script: '"Brush Script MT", "Segoe Script", Georgia, cursive',
  hand: '"Segoe Print", "Comic Sans MS", Georgia, cursive',
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  type: '"Courier New", Courier, monospace',
};

function safeSlug(text: string): string {
  return (text || "love-gift")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "love-gift";
}

function triggerDownload(blobOrUrl: Blob | string, filename: string) {
  const a = document.createElement("a");
  const isBlob = typeof blobOrUrl !== "string";
  const url = isBlob ? URL.createObjectURL(blobOrUrl) : blobOrUrl;
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (isBlob) window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Captures the active 3D Three.js WebGL canvas frame as a crisp PNG data URL. */
export async function captureLiveGiftFrame(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const fromEvent = await new Promise<string | null>(resolve => {
    let settled = false;
    const done = (val: string | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    window.dispatchEvent(new CustomEvent("aphrodite:capture", { detail: { resolve: (u: string) => done(u) } }));
    window.setTimeout(() => done(null), 260);
  });
  if (fromEvent) return fromEvent;

  // Fallback: read the largest visible WebGL canvas on the page.
  const canvases = [...document.querySelectorAll<HTMLCanvasElement>(".three-host canvas")];
  let best: HTMLCanvasElement | null = null;
  let bestArea = 0;
  for (const c of canvases) {
    const r = c.getBoundingClientRect();
    const area = r.width * r.height;
    if (area > bestArea && c.width > 0 && c.height > 0) {
      best = c;
      bestArea = area;
    }
  }
  if (!best) return null;
  try {
    return best.toDataURL("image/png");
  } catch {
    return null;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.replace(/\r\n/g, "\n").split("\n");
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        // Break any extra-long single word cleanly.
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = "";
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Downloads a 1200x1600 high-resolution Keepsake Card PNG combining the 3D bouquet & love note. */
export async function downloadGiftKeepsakePng(data: GiftData, sceneTitle: string): Promise<void> {
  const style: NoteStyle = { ...defaultNoteStyle, ...(data.note || {}) };
  const palette = PAPER_PALETTES[style.paper] || PAPER_PALETTES.classic;
  const inkColor =
    style.ink !== "auto" && INK_OVERRIDES[style.ink]
      ? (style.paper === "midnight" && (style.ink === "navy" || style.ink === "black") ? palette.ink : INK_OVERRIDES[style.ink]!)
      : palette.ink;
  const fontFamily = FONT_FAMILIES[style.font] || FONT_FAMILIES.serif;

  const W = 1200;
  const H = 1600;
  const PAD = 56;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable.");

  // Outer editorial backdrop
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  // Main keepsake card frame
  const cardX = PAD;
  const cardY = PAD;
  const cardW = W - PAD * 2;
  const cardH = H - PAD * 2;
  ctx.save();
  ctx.shadowColor = "rgba(15, 28, 54, 0.18)";
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fillStyle = palette.card;
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top artwork frame (live 3D bouquet snapshot)
  const artX = cardX + 24;
  const artY = cardY + 24;
  const artW = cardW - 48;
  const artH = 820;
  ctx.save();
  drawRoundedRect(ctx, artX, artY, artW, artH, 26);
  ctx.clip();

  const frameUrl = await captureLiveGiftFrame();
  if (frameUrl) {
    try {
      const img = await loadImage(frameUrl);
      const scale = Math.max(artW / img.width, artH / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, artX + (artW - dw) / 2, artY + (artH - dh) / 2, dw, dh);
    } catch {
      const grad = ctx.createLinearGradient(artX, artY, artX, artY + artH);
      grad.addColorStop(0, "#1d3a6e");
      grad.addColorStop(1, "#3b65a3");
      ctx.fillStyle = grad;
      ctx.fillRect(artX, artY, artW, artH);
    }
  } else {
    const grad = ctx.createLinearGradient(artX, artY, artX, artY + artH);
    grad.addColorStop(0, "#1d3a6e");
    grad.addColorStop(1, "#4f7cc4");
    ctx.fillStyle = grad;
    ctx.fillRect(artX, artY, artW, artH);
  }

  // Soft bottom gradient over artwork for readable scene title
  const shade = ctx.createLinearGradient(artX, artY + artH - 180, artX, artY + artH);
  shade.addColorStop(0, "rgba(10, 18, 38, 0)");
  shade.addColorStop(1, "rgba(10, 18, 38, 0.62)");
  ctx.fillStyle = shade;
  ctx.fillRect(artX, artY + artH - 180, artW, 180);

  // Scene title & occasion badge on artwork
  ctx.fillStyle = "rgba(255, 252, 246, 0.94)";
  ctx.font = 'italic 500 32px Georgia, "Times New Roman", serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText(sceneTitle || "Aphrodite 3D Bloom", artX + 28, artY + artH - 26, artW - 220);

  ctx.textAlign = "right";
  ctx.font = 'italic 500 28px Georgia, "Times New Roman", serif';
  ctx.fillStyle = "rgba(255, 252, 246, 0.88)";
  ctx.fillText("aphrodite.", artX + artW - 26, artY + artH - 26);
  ctx.restore();

  // Love note section below artwork
  const noteX = cardX + 58;
  const noteW = cardW - 116;
  let cursorY = artY + artH + 54;

  // Optional lined-paper rules
  if (palette.ruled) {
    ctx.save();
    ctx.strokeStyle = palette.ruled;
    ctx.lineWidth = 1.5;
    for (let y = cursorY + 70; y < cardY + cardH - 90; y += 44) {
      ctx.beginPath();
      ctx.moveTo(noteX, y);
      ctx.lineTo(noteX + noteW, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  const align = style.align === "center" ? "center" : style.align === "right" ? "right" : "left";
  const anchorX = align === "center" ? noteX + noteW / 2 : align === "right" ? noteX + noteW : noteX;

  // Occasion eyebrow
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  ctx.fillStyle = palette.accent;
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText((data.mood || "JUST BECAUSE").toUpperCase(), anchorX, cursorY);
  cursorY += 36;

  // Greeting
  const greeting = noteGreeting(data);
  if (greeting) {
    ctx.fillStyle = inkColor;
    ctx.font = `italic 500 38px ${fontFamily}`;
    ctx.fillText(greeting, anchorX, cursorY, noteW);
    cursorY += 56;
  }

  // Message body with adaptive font sizing so short and medium notes both look balanced
  const footerReserve = 128;
  const maxBodyY = cardY + cardH - footerReserve;
  const availableH = Math.max(120, maxBodyY - cursorY);
  const rawMessage = (data.message || "").trim();

  let fontSize = style.size === "l" ? 32 : style.size === "s" ? 24 : 28;
  let lineHeight = Math.round(fontSize * 1.48);
  let lines: string[] = [];

  for (const trySize of [fontSize, Math.max(20, fontSize - 4), 19, 17]) {
    fontSize = trySize;
    lineHeight = Math.round(fontSize * 1.46);
    ctx.font = `${style.font === "sans" || style.font === "type" ? "400" : "italic 400"} ${fontSize}px ${fontFamily}`;
    lines = wrapLines(ctx, rawMessage, noteW);
    if (lines.length * lineHeight <= availableH) break;
  }

  const maxLines = Math.max(1, Math.floor(availableH / lineHeight));
  const truncated = lines.length > maxLines;
  const shownLines = truncated ? lines.slice(0, maxLines) : lines;
  if (truncated && shownLines.length > 0) {
    const last = shownLines[shownLines.length - 1].replace(/[.,;:\s]+$/, "");
    shownLines[shownLines.length - 1] = `${last.slice(0, Math.max(0, last.length - 3))}…`;
  }

  ctx.fillStyle = inkColor;
  for (const line of shownLines) {
    ctx.fillText(line, anchorX, cursorY);
    cursorY += lineHeight;
  }

  // Signoff + date footer
  const signoff = noteSignoff(data);
  const footerY = cardY + cardH - 96;
  if (signoff) {
    ctx.textAlign = align === "left" ? "right" : align;
    const signX = align === "center" ? noteX + noteW / 2 : noteX + noteW;
    ctx.fillStyle = palette.accent;
    ctx.font = `italic 500 30px ${fontFamily}`;
    ctx.fillText(signoff, signX, footerY - 8, noteW);
  }

  ctx.textAlign = "left";
  ctx.fillStyle = palette.muted;
  ctx.font = '500 17px system-ui, -apple-system, sans-serif';
  const dateLabel = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  ctx.fillText(
    truncated ? `${dateLabel} · Saved with Aphrodite (use Offline Letter for full text)` : `${dateLabel} · Kept forever from Aphrodite`,
    noteX,
    cardY + cardH - 46,
    noteW,
  );

  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  const filename = `aphrodite-gift-${safeSlug(data.to || sceneTitle)}.png`;
  if (blob) triggerDownload(blob, filename);
  else triggerDownload(canvas.toDataURL("image/png"), filename);
}

const esc = (s: string) =>
  String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const safeJsonForScript = (value: unknown) =>
  JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

/** Best-effort inline image snapshot so downloaded HTML keepsakes preserve user photos even after link/Drive expiry. */
async function tryInlinePhotoUrl(url: string): Promise<string> {
  if (!url || url.startsWith("data:")) return url;
  try {
    const img = await new Promise<HTMLImageElement | null>(resolve => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      const timer = window.setTimeout(() => resolve(null), 3500);
      el.onload = () => { window.clearTimeout(timer); resolve(el); };
      el.onerror = () => { window.clearTimeout(timer); resolve(null); };
      el.src = url;
    });
    if (!img || !img.naturalWidth || !img.naturalHeight) return url;
    const maxEdge = 960;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return url;
    ctx.drawImage(img, 0, 0, w, h);
    return c.toDataURL("image/jpeg", 0.84);
  } catch {
    return url;
  }
}

/**
 * Downloads a full-immersive interactive 3D HTML gift file:
 *  - Double-clicking it in any browser opens the FULL interactive 3D Aphrodite scene (orbit, zoom, gift box reveal,
 *    interactive flowers/characters/trees, love note, music & photos) with ZERO navbar, ZERO chrome, and ZERO expiry.
 *  - Also embeds the captured 3D artwork + full styled love note + inlined photos as a graceful offline fallback.
 */
export async function downloadGiftKeepsakeHtml(
  data: GiftData,
  sceneTitle: string,
  collage?: { layout: CollageLayout; photos: ShownPhoto[] },
): Promise<void> {
  const style: NoteStyle = { ...defaultNoteStyle, ...(data.note || {}) };
  const palette = PAPER_PALETTES[style.paper] || PAPER_PALETTES.classic;
  const inkColor =
    style.ink !== "auto" && INK_OVERRIDES[style.ink]
      ? (style.paper === "midnight" && (style.ink === "navy" || style.ink === "black") ? palette.ink : INK_OVERRIDES[style.ink]!)
      : palette.ink;
  const fontFamily = FONT_FAMILIES[style.font] || FONT_FAMILIES.serif;
  const frameUrl = await captureLiveGiftFrame();

  // Best-effort inline up to 8 non-video photos so they never break after link expiry.
  let embeddedPhotos: { layout: CollageLayout; photos: ShownPhoto[] } | null = null;
  if (collage && collage.photos.length) {
    const inlined = await Promise.all(
      collage.photos.map(async (p, idx) => {
        if (p.video || idx >= 8) return p;
        const dataUrl = await tryInlinePhotoUrl(p.url);
        return dataUrl !== p.url ? { ...p, url: dataUrl, backup: p.url } : p;
      }),
    );
    embeddedPhotos = { layout: collage.layout, photos: inlined };
  }

  const greeting = noteGreeting(data);
  const signoff = noteSignoff(data);
  const dateLabel = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const ytMusic = data.music && "youtube" in data.music ? data.music : null;
  const ytLink = ytMusic ? `https://www.youtube.com/watch?v=${encodeURIComponent(ytMusic.youtube)}` : "";

  const liveOrigin =
    typeof window !== "undefined" &&
    window.location.protocol.startsWith("http") &&
    !/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)
      ? window.location.origin
      : "https://aphrodite-gift.vercel.app";

  let encoded = "";
  try {
    encoded = encodeGift(data);
  } catch { /* fallback to postMessage-only for huge/custom gifts */ }

  // Pass compact hash #g=... directly on the viewer URL so even strict file:// sandboxes boot instantaneously,
  // AND hand the complete GiftData + inlined base64 photos over postMessage (supports unlimited length & photos!).
  const hashPart = encoded && encoded.length <= 12000 ? `#g=${encoded}` : "";
  const viewerUrl = `${liveOrigin}/keepsake${hashPart}`;

  const payloadJson = safeJsonForScript({
    gift: data,
    encoded,
    photos: embeddedPhotos,
  });

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${data.to ? `Aphrodite 3D Gift — For ${esc(data.to)}` : "Aphrodite 3D Gift"}</title>
<script>document.documentElement.classList.add("has-js");</script>
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    background: ${palette.bg};
    color: ${inkColor};
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  #live-stage {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100dvh;
    border: 0;
    display: none;
    background: transparent;
    opacity: 0;
    transition: opacity 0.35s ease;
    z-index: 5;
  }
  html.has-js #live-stage { display: block; }
  #live-stage.is-ready { opacity: 1; }
  #boot-veil {
    position: fixed;
    inset: 0;
    z-index: 6;
    display: none;
    place-items: center;
    padding: 24px;
    background: ${palette.bg};
    transition: opacity 0.35s ease;
  }
  html.has-js #boot-veil { display: grid; }
  #boot-veil.is-hidden { opacity: 0; pointer-events: none; }
  .boot-card {
    text-align: center;
    max-width: 360px;
  }
  .boot-card h1 {
    margin: 0 0 8px;
    font: italic 500 28px/1.2 Georgia, "Times New Roman", serif;
    color: ${palette.accent};
  }
  .boot-card p {
    margin: 0;
    font-size: 13.5px;
    color: ${palette.muted};
  }
  /* Visible by default when JS/iframes are blocked (e.g. iPhone Files QuickLook or Android HTML Viewer),
     so phone users IMMEDIATELY see their keepsake card + a 1-tap "Open interactive 3D" button! */
  #offline-fallback {
    display: grid;
    min-height: 100vh;
    padding: clamp(16px, 4vw, 44px) 16px 56px;
    place-items: start center;
  }
  html.has-js #offline-fallback { display: none; }
  html.has-js #offline-fallback.is-visible { display: grid; }
  .keepsake {
    width: 100%;
    max-width: 760px;
    background: ${palette.card};
    border: 1px solid ${palette.border};
    border-radius: 28px;
    overflow: hidden;
    box-shadow: 0 28px 64px -32px rgba(14, 26, 46, 0.28);
  }
  .art { position: relative; background: #13223b; }
  .art img { display: block; width: 100%; max-height: 520px; object-fit: cover; }
  .art-caption {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    padding: 14px 20px;
    background: rgba(12, 20, 44, 0.92);
    color: #f4f7ff;
  }
  .art-caption strong { font: italic 500 20px/1.25 Georgia, "Times New Roman", serif; }
  .open-3d-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 14px;
    border-radius: 999px;
    background: #ffffff;
    color: #13223b;
    font: 600 12px system-ui, sans-serif;
    text-decoration: none;
  }
  .letter { padding: clamp(24px, 5vw, 46px); text-align: ${style.align}; }
  .eyebrow {
    margin: 0 0 12px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: ${palette.accent};
  }
  .letter h2 {
    margin: 0 0 18px;
    font: italic 500 clamp(28px, 4.5vw, 40px)/1.2 ${fontFamily};
    color: ${inkColor};
  }
  .message {
    margin: 0;
    white-space: pre-wrap;
    font: ${style.font === "sans" || style.font === "type" ? "400" : "italic 400"} ${style.size === "l" ? "21px" : style.size === "s" ? "16px" : "18.5px"}/1.72 ${fontFamily};
    color: ${inkColor};
  }
  .signoff {
    margin: 28px 0 0;
    font: italic 500 24px/1.3 ${fontFamily};
    color: ${palette.accent};
  }
  .photos {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    gap: 10px;
    margin-top: 24px;
  }
  .photos img {
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: 12px;
    border: 1px solid ${palette.border};
  }
  .song {
    margin-top: 22px;
    padding: 12px 16px;
    border-radius: 14px;
    border: 1px solid ${palette.border};
    font-size: 13.5px;
    color: ${palette.muted};
  }
  .song a { color: ${palette.accent}; font-weight: 600; }
  .footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 28px;
    padding-top: 18px;
    border-top: 1px solid ${palette.border};
    font-size: 12.5px;
    color: ${palette.muted};
  }
  .btn-row { display: flex; flex-wrap: wrap; gap: 8px; }
  .action-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 8px 14px;
    border-radius: 999px;
    border: 1px solid ${palette.border};
    background: transparent;
    color: ${palette.accent};
    font: 600 12px system-ui, sans-serif;
    text-decoration: none;
    cursor: pointer;
  }
  @media print {
    #live-stage, #boot-veil { display: none !important; }
    #offline-fallback { display: grid !important; padding: 0; background: #fff; }
    .keepsake { box-shadow: none; border: 0; }
    .btn-row { display: none; }
  }
</style>
</head>
<body>
  <iframe
    id="live-stage"
    src="${esc(viewerUrl)}"
    title="Aphrodite Interactive 3D Gift"
    allow="autoplay; fullscreen; accelerometer; gyroscope"
    allowfullscreen
  ></iframe>

  <div id="boot-veil" role="status" aria-live="polite">
    <div class="boot-card">
      <h1>Opening your 3D gift…</h1>
      <p>Preparing your interactive flowers and love note.</p>
    </div>
  </div>

  <div id="offline-fallback">
    <article class="keepsake">
      ${frameUrl ? `<div class="art"><img src="${frameUrl}" alt="${esc(sceneTitle)}" /><div class="art-caption"><strong>${esc(sceneTitle)}</strong><a class="open-3d-pill" href="${esc(viewerUrl)}" target="_blank" rel="noopener noreferrer">Open interactive 3D →</a></div></div>` : ""}
      <div class="letter">
        <p class="eyebrow">${esc(data.mood || "Just because")}</p>
        ${greeting ? `<h2>${esc(greeting)}</h2>` : ""}
        <p class="message">${esc(data.message)}</p>
        ${signoff ? `<p class="signoff">${esc(signoff)}</p>` : ""}
        ${embeddedPhotos && embeddedPhotos.photos.length ? `<div class="photos">${embeddedPhotos.photos.filter(p => !p.video).map(p => `<img src="${esc(p.url)}" alt="${esc(p.caption || "Gift photo")}" />`).join("")}</div>` : ""}
        ${ytLink ? `<p class="song">Attached song: <a href="${ytLink}" target="_blank" rel="noopener noreferrer">${esc(ytMusic?.title || "Listen on YouTube")}</a></p>` : ""}
        <div class="footer">
          <span>Saved ${esc(dateLabel)} · Permanent Aphrodite Keepsake</span>
          <div class="btn-row">
            <a class="action-btn" href="${esc(viewerUrl)}" target="_blank" rel="noopener noreferrer">Open interactive 3D</a>
            <button class="action-btn" onclick="window.print()">Print / Save PDF</button>
          </div>
        </div>
      </div>
    </article>
  </div>

  <script>
    (function () {
      var PAYLOAD = ${payloadJson};
      var frame = document.getElementById("live-stage");
      var veil = document.getElementById("boot-veil");
      var fallback = document.getElementById("offline-fallback");
      var mounted = false;

      function sendGift() {
        try {
          if (frame && frame.contentWindow) {
            frame.contentWindow.postMessage({
              type: "aphrodite:keepsake-data",
              gift: PAYLOAD.gift,
              encoded: PAYLOAD.encoded,
              photos: PAYLOAD.photos
            }, "*");
          }
        } catch (e) {}
      }

      function reveal3D() {
        if (mounted) return;
        mounted = true;
        if (frame) frame.classList.add("is-ready");
        if (veil) veil.classList.add("is-hidden");
        if (fallback) fallback.classList.remove("is-visible");
      }

      function showOffline() {
        if (mounted) return;
        if (frame) frame.style.display = "none";
        if (veil) veil.classList.add("is-hidden");
        if (fallback) fallback.classList.add("is-visible");
      }

      window.addEventListener("message", function (ev) {
        if (!ev || !ev.data || !ev.data.type) return;
        if (ev.data.type === "aphrodite:keepsake-ready") {
          sendGift();
        } else if (ev.data.type === "aphrodite:keepsake-mounted") {
          reveal3D();
        }
      });

      if (frame) {
        frame.addEventListener("load", function () {
          sendGift();
          setTimeout(sendGift, 250);
          setTimeout(sendGift, 700);
        });
      }

      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        showOffline();
      } else {
        setTimeout(function () {
          if (!mounted) showOffline();
        }, 7500);
      }
    })();
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  triggerDownload(blob, `aphrodite-3d-gift-${safeSlug(data.to || sceneTitle)}.html`);
}
