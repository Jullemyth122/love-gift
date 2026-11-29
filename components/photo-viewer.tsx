"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff, X } from "lucide-react";
import type { ShownPhoto } from "@/lib/collage";
import { announceSound } from "@/lib/music";

import { t, useLanguage } from "@/lib/i18n";
/** A photo from the collage, large: swipe or use the arrows for the next one, Esc or ✕ to close. */
export default function PhotoViewer({ photos, start, onClose }: { photos: ShownPhoto[]; start: number; onClose: () => void }) {
  useLanguage();
  const [index, setIndex] = useState(start);
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const [loaded, setLoaded] = useState<Record<number, boolean>>({});
  // A clip this browser can't play straight is played in Google Drive's own player instead.
  const [drivePlayer, setDrivePlayer] = useState<Record<number, boolean>>({});
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const count = photos.length;
  const go = useCallback((step: number) => setIndex(i => (i + step + count) % count), [count]);
  const photo = photos[index];

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); }
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("keydown", onKey, true); document.body.style.overflow = prevOverflow; before?.focus?.(); };
  }, [go, onClose]);

  // While a clip plays, the gift's song steps aside; it comes back when the clip stops or the viewer closes.
  useEffect(() => () => announceSound(false), []);
  useEffect(() => { announceSound(false); }, [index]);

  // The next and previous photos load in the background, so swiping is instant.
  useEffect(() => {
    for (const k of [index + 1, index - 1]) { const p = photos[(k + count) % count]; if (p) { const img = new Image(); img.src = p.full; } }
  }, [index, photos, count]);

  if (!photo) return null;
  return (
    <div className="photo-viewer" role="dialog" aria-modal="true" aria-label={t("Photo {0} of {1}", { 0: index + 1, 1: count })}
      onPointerDown={e => { swipe.current = (e.target as HTMLElement).closest("video, iframe") ? null : { x: e.clientX, y: e.clientY }; }}
      onPointerUp={e => {
        const s = swipe.current; swipe.current = null;
        if (s && Math.abs(e.clientX - s.x) > 50 && Math.abs(e.clientX - s.x) > Math.abs(e.clientY - s.y)) go(e.clientX < s.x ? 1 : -1);
      }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <button type="button" ref={closeButton} className="photo-viewer-close" onClick={onClose} aria-label={t("Close photo")}><X size={20} /></button>
      <figure className="photo-viewer-figure">
        <div className={`photo-viewer-print${loaded[index] ? " is-loaded" : ""}`}>
          {photo.video && !failed[index] ? (
            drivePlayer[index] && photo.videoBackup ? (
              <iframe key={photo.videoBackup} className="photo-viewer-video is-drive" src={photo.videoBackup} title={photo.caption || t("Video {0}", { 0: index + 1 })} allow="autoplay; fullscreen" allowFullScreen onLoad={() => { setLoaded(l => ({ ...l, [index]: true })); announceSound(true); }} />
            ) : (
              <video key={photo.video} className="photo-viewer-video" src={photo.video} poster={photo.full} controls autoPlay playsInline preload="auto"
                aria-label={photo.caption || t("Video {0}", { 0: index + 1 })}
                onLoadedData={() => setLoaded(l => ({ ...l, [index]: true }))}
                onPlay={() => announceSound(true)} onPause={() => announceSound(false)} onEnded={() => announceSound(false)}
                onError={() => { if (photo.videoBackup) setDrivePlayer(d => ({ ...d, [index]: true })); else setFailed(f => ({ ...f, [index]: true })); }} />
            )
          ) : failed[index] ? (
            <div className="photo-viewer-missing"><ImageOff size={34} strokeWidth={1.4} /><p>{t("This photo is no longer available.")}</p></div>
          ) : (
            // A plain <img>: the photo comes from the sender's Google Drive (or the site's samples) as it is.
            // eslint-disable-next-line @next/next/no-img-element
            <img key={photo.full} src={photo.full} alt={photo.caption || t("Photo {0}", { 0: index + 1 })} draggable={false}
              onLoad={() => setLoaded(l => ({ ...l, [index]: true }))}
              onError={e => {
                // Try the backup address once before giving up on the photo.
                const img = e.currentTarget;
                if (photo.fullBackup && img.src !== photo.fullBackup) { img.src = photo.fullBackup; return; }
                setFailed(f => ({ ...f, [index]: true }));
              }} />
          )}
          {photo.caption && <figcaption>{photo.caption}</figcaption>}
        </div>
      </figure>
      {count > 1 && <>
        <button type="button" className="photo-viewer-nav is-prev" onClick={() => go(-1)} aria-label={t("Previous photo")}><ChevronLeft size={24} /></button>
        <button type="button" className="photo-viewer-nav is-next" onClick={() => go(1)} aria-label={t("Next photo")}><ChevronRight size={24} /></button>
        <p className="photo-viewer-count">{index + 1} / {count}</p>
      </>}
    </div>
  );
}
