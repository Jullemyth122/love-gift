"use client";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { ArrowLeft, ArrowRight, Check, CloudUpload, Flame, Flower2, Heart, ImagePlus, Images, LayoutGrid, Loader2, Lock, Orbit, Play, Sparkles, StickyNote, X } from "lucide-react";
import { CAPTION_MAX, collageLabels, collageLayouts, VIDEOS_MAX, type CollageLayout } from "@/lib/collage";
import { isVideoFile, preparePhoto, prepareVideo, releasePhoto, sampleLocalPhotos, type LocalPhoto } from "@/lib/photos";
import { connectDrive, driveAvailable, driveConnected, preloadDrive } from "@/lib/drive";
import { openPlans, openSignIn } from "@/lib/account-store";
import { CreatorCode } from "@/components/creator-code";
import { ComposerSection } from "@/components/composer-section";

import { t, useLanguage } from "@/lib/i18n";
const layoutIcons: Record<CollageLayout, typeof Heart> = { tucked: Flower2, halo: Orbit, lanterns: Flame, lights: Sparkles, heart: Heart, scrapbook: StickyNote };

/**
 * The studio's photo step: choose photos (they stay on this device until the gift is sent), arrange them, caption
 * them, and connect Google Drive, where they're saved when it's sent. Photos come with a pass.
 */
export default function CollageStep({
  photos, setPhotos, layout, setLayout, wordsLayout, limit, signedIn, hasPass, onView, driveReady, setDriveReady, stepLabel, headingRef,
}: {
  photos: LocalPhoto[];
  setPhotos: (update: (current: LocalPhoto[]) => LocalPhoto[]) => void;
  layout: CollageLayout;
  setLayout: (layout: CollageLayout) => void;
  /** A layout the description itself asks for ("a heart of our photos"), which wins. */
  wordsLayout?: CollageLayout;
  limit: number;
  signedIn: boolean;
  hasPass: boolean;
  onView: (index: number) => void;
  driveReady: boolean;
  setDriveReady: (ready: boolean) => void;
  stepLabel: string;
  headingRef: React.Ref<HTMLHeadingElement>;
}) {
  useLanguage();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [problem, setProblem] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const chosen = wordsLayout ?? layout;
  const own = photos.some(p => !p.saved);
  const full = photos.length >= limit;

  useEffect(() => { preloadDrive().catch(() => {}); }, []);

  async function add(files: FileList | File[]) {
    setProblem("");
    const all = [...files].filter(f => f.type.startsWith("image/") || isVideoFile(f) || /\.(heic|heif|jpe?g|png|webp|gif|avif)$/i.test(f.name));
    // Up to VIDEOS_MAX of them can be video clips.
    let videoRoom = VIDEOS_MAX - photos.filter(p => p.video || p.saved?.video).length;
    const list = all.filter(f => !isVideoFile(f) || videoRoom-- > 0);
    if (list.length < all.length) setProblem(t("A gift holds up to {0} videos, so the others weren’t added.", { 0: VIDEOS_MAX }));
    const room = Math.max(0, limit - photos.length);
    if (!list.length) return;
    if (list.length > room) setProblem(room ? (hasPass ? (room === 1 ? t("Only 1 more photo fits on your pass, so the first one was added.") : t("Only {0} more photos fit on your pass, so the first {0} were added.", { 0: room })) : (room === 1 ? t("Only 1 more photo fits, so the first one was added.") : t("Only {0} more photos fit, so the first {0} were added.", { 0: room }))) : t("This collage holds {0} photos.", { 0: limit }));
    setBusy(n => n + Math.min(room, list.length));
    for (const file of list.slice(0, room)) {
      try {
        const photo = isVideoFile(file) ? await prepareVideo(file) : await preparePhoto(file);
        setPhotos(current => (current.length < limit ? [...current, photo] : (releasePhoto(photo), current)));
      } catch (e) { setProblem((e as Error).message); }
      finally { setBusy(n => n - 1); }
    }
  }

  const move = (from: number, to: number) => setPhotos(current => {
    if (to < 0 || to >= current.length || from === to) return current;
    const next = [...current];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
  });
  const remove = (key: string) => setPhotos(current => current.filter(p => (p.key === key ? (releasePhoto(p), false) : true)));
  const caption = (key: string, text: string) => setPhotos(current => current.map(p => (p.key === key ? { ...p, caption: text } : p)));

  async function connect() {
    if (!signedIn) { openSignIn("Sign in to add your photos with a pass."); return; }
    if (!hasPass) { openPlans(); return; }
    setProblem(""); setConnecting(true);
    try { await connectDrive(); setDriveReady(true); }
    catch (e) { setProblem((e as Error).message); setDriveReady(false); }
    finally { setConnecting(false); }
  }

  const onDrop = (e: DragEvent, target: number) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length) { add(e.dataTransfer.files); return; }
    const from = photos.findIndex(p => p.key === dragKey);
    if (from >= 0) move(from, target);
    setDragKey(null);
  };

  return (
    <div className="form-step collage-step">
      <p className="step-kicker">{t(stepLabel)} {t("· PHOTOS")}</p>
      <h3 ref={headingRef} tabIndex={-1}>{t("Add the photos you love.")}</h3>
      <p className="step-description">{t("They appear with the flowers in 3D, and open large when tapped. They stay on this device until you send, then go to your own Google Drive, never to our servers.")}{" "}{t("Video clips work too: up to {0}, each under 3 minutes. They play with sound when tapped.", { 0: VIDEOS_MAX })}</p>

      <div className={`photo-drop${full ? " is-full" : ""}`} onDragOver={e => e.preventDefault()} onDrop={e => onDrop(e, photos.length)}>
        <input ref={input} type="file" accept="image/*,.heic,.heif,video/mp4,video/webm,video/quicktime,.mp4,.m4v,.mov,.webm" multiple hidden onChange={e => { if (e.target.files) add(e.target.files); e.target.value = ""; }} />
        <ImagePlus size={24} strokeWidth={1.3} aria-hidden="true" />
        <p><strong>{photos.length ? t("Add more photos") : t("Choose your photos")}</strong><span>{photos.length} {t("of")}{" "}{limit}{hasPass ? "" : t(" (with a pass)")} {t("· drop them here, or")}</span></p>
        <div className="photo-drop-actions">
          <button type="button" className="secondary-button" onClick={() => input.current?.click()} disabled={full}><Images size={15} /> {t("Choose photos or videos")}</button>
          {!photos.length && <button type="button" className="text-button" onClick={() => setPhotos(() => sampleLocalPhotos(6))}><Sparkles size={13} /> {t("Try sample photos")}</button>}
        </div>
        {busy > 0 && <p className="photo-busy" role="status"><Loader2 size={14} className="spin" /> {t("Getting")}{" "}{busy} {t("photo")}{busy === 1 ? "" : "s"} {t("ready…")}</p>}
      </div>

      {photos.length > 0 && (
        <ol className="photo-tiles" aria-label={t("Your photos, in order")}>
          {photos.map((p, i) => (
            <li key={p.key} className={`photo-tile${dragKey === p.key ? " is-dragging" : ""}`} draggable
              onDragStart={e => { setDragKey(p.key); e.dataTransfer.effectAllowed = "move"; }}
              onDragEnd={() => setDragKey(null)} onDragOver={e => e.preventDefault()} onDrop={e => onDrop(e, i)}>
              <button type="button" className="photo-tile-image" onClick={() => onView(i)} aria-label={t("View photo {0}", { 0: i + 1 })}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.sceneUrl} alt="" draggable={false} />
                <span className="photo-tile-number">{i + 1}</span>
                {(p.video || p.saved?.video) && <span className="photo-tile-video" aria-label={t("Video")}><Play size={12} fill="currentColor" aria-hidden="true" /></span>}
              </button>
              <input className="photo-caption" maxLength={CAPTION_MAX} value={p.caption} placeholder={t("Caption (optional)")} aria-label={t("Caption for photo {0}", { 0: i + 1 })}
                onChange={e => caption(p.key, e.target.value)} />
              <div className="photo-tile-actions">
                <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={t("Move photo {0} earlier", { 0: i + 1 })}><ArrowLeft size={13} /></button>
                <button type="button" onClick={() => move(i, i + 1)} disabled={i === photos.length - 1} aria-label={t("Move photo {0} later", { 0: i + 1 })}><ArrowRight size={13} /></button>
                <button type="button" onClick={() => remove(p.key)} aria-label={t("Remove photo {0}", { 0: i + 1 })}><X size={13} /></button>
              </div>
            </li>
          ))}
        </ol>
      )}

      {problem && <p className="form-error" role="alert">{problem}</p>}

      <div className="composer-accordions">
        <ComposerSection
          title={t("Photo arrangement")}
          icon={<LayoutGrid size={14} strokeWidth={1.8} />}
          summary={wordsLayout ? `${t(collageLabels[chosen].name)} · ${t("from description")}` : t(collageLabels[chosen].name)}
          hasValue
        >
          <div className="collage-layouts" role="radiogroup" aria-label={t("How the photos are arranged")}>
            {collageLayouts.map(id => {
              const Icon = layoutIcons[id];
              return (
                <button type="button" key={id} role="radio" aria-checked={chosen === id} className={`collage-layout${chosen === id ? " is-active" : ""}`}
                  onClick={() => setLayout(id)} disabled={Boolean(wordsLayout) && wordsLayout !== id} title={wordsLayout && wordsLayout !== id ? t("Your description picks the layout") : undefined}>
                  <Icon size={16} strokeWidth={1.7} aria-hidden="true" />
                  <strong>{t(collageLabels[id].name)}</strong>
                  <span>{t(collageLabels[id].line)}</span>
                </button>
              );
            })}
          </div>
        </ComposerSection>
      </div>

      <div className={`drive-panel${driveReady ? " is-connected" : ""}`}>
        <CloudUpload size={20} strokeWidth={1.4} aria-hidden="true" />
        <div>
          {!own ? (
            <p><strong>{photos.length ? t("Sample photos need no upload.") : t("Your photos, your Google Drive.")}</strong>
              <span>{photos.length ? t("They’re part of Aphrodite, so they send as they are.") : t("When you send, your photos are saved to a folder called “Aphrodite gifts” in your own Drive and shared only through your gift’s link.")}</span></p>
          ) : !driveAvailable() ? (
            <p><strong>{t("Saving to Google Drive isn’t switched on yet.")}</strong><span>{t("You can arrange your photos and preview them now; sending them needs Drive.")}</span></p>
          ) : driveReady && driveConnected() ? (
            <p><strong><Check size={14} /> {t("Google Drive is connected.")}</strong><span>{t("Your photos are saved to “Aphrodite gifts” in your Drive when you send. Aphrodite can only see the files it saves there.")}</span></p>
          ) : (
            <p><strong>{hasPass ? t("Connect Google Drive to send your photos.") : t("Photo collages come with a pass.")}</strong>
              <span>{hasPass ? t("Aphrodite can only see the files it saves for you, in a folder called “Aphrodite gifts”. You can delete them anytime.") : t("Any pass lets you add up to {0} photos to a gift. Your photos are kept in your own Google Drive.", { 0: limit })}</span></p>
          )}
        </div>
        {own && driveAvailable() && !(driveReady && driveConnected()) && (
          <button type="button" className="secondary-button" onClick={connect} disabled={connecting}>
            {connecting ? <Loader2 size={15} className="spin" /> : hasPass ? <CloudUpload size={15} /> : <Lock size={15} />}
            {!signedIn ? t("Sign in") : hasPass ? t("Connect Google Drive") : t("Choose a pass")}
          </button>
        )}
      </div>
      {!hasPass && <CreatorCode className="collage-code" />}
    </div>
  );
}
