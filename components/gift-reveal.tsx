"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Camera, Check, ChevronDown, ChevronUp, Download, Eye, EyeOff, FileText, Flower2, Gift, Heart, Images, Maximize2, Minimize2, Orbit, Play, Rotate3D, RotateCcw, Sparkles, Volume2, VolumeX } from "lucide-react";
import { downloadGiftKeepsakeHtml, downloadGiftKeepsakePng } from "@/lib/keepsake";
import { ambienceForSpec, playCountdownChime, SceneAmbience } from "@/lib/ambient-audio";
import GiftScene from "@/components/gift-scene";
import { enterImmersive, leaveImmersive, onImmersiveExit } from "@/lib/immersive";
import LoveNote from "@/components/love-note";
import NoteReader from "@/components/note-reader";
import PhotoViewer from "@/components/photo-viewer";
import { ScrollHint } from "@/components/scroll-hint";
import { useGiftMusic } from "@/components/gift-music";
import { shownMusic, type ShownMusic } from "@/lib/music";
import { shownPhotos, type CollageLayout, type ShownPhoto } from "@/lib/collage";
import { countWords, giftWords, LONG_NOTE, noteExcerpt, noteGreeting, noteSignoff, readingTime, type GiftData } from "@/lib/gift";
import { describeSpec, specForGift } from "@/lib/flower-spec";
import { wrappedPresents } from "@/lib/lexicon";
import { formatWords } from "@/lib/plans";

import { t, useLanguage } from "@/lib/i18n";
export default function GiftReveal({ data, motion, photos: preview, music: previewMusic, onExpandedChange, keepsakeMode = false, allowDownload = true }: {
  data: GiftData; motion: boolean;
  /** Photos to show instead of the gift's own (the studio's preview, before they're saved to Drive). */
  photos?: { layout: CollageLayout; photos: ShownPhoto[] };
  /** The song to play instead of the gift's own (the studio's preview, before it's saved to Drive). */
  music?: ShownMusic;
  /** Told when the full-screen 3D view opens or closes, so a dialog holding the reveal can stop centering itself. */
  onExpandedChange?: (expanded: boolean) => void;
  /** True when rendered inside the chromeless downloaded 3D keepsake viewer (`/keepsake`). */
  keepsakeMode?: boolean;
  /** False in unpaid studio/example previews so gifts cannot be downloaded or snapshotted before unlocking. */
  allowDownload?: boolean;
}) {
  useLanguage();
  const [opened, setOpened] = useState(false);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { onExpandedChange?.(expanded); }, [expanded, onExpandedChange]);
  useEffect(() => () => onExpandedChange?.(false), [onExpandedChange]);
  const [noteMinimized, setNoteMinimized] = useState(false);
  const [cleanView, setCleanView] = useState(false);
  const [snapDone, setSnapDone] = useState(false);
  const [savingKeepsake, setSavingKeepsake] = useState<"png" | "html" | null>(null);
  const [keepsakeSaved, setKeepsakeSaved] = useState<"png" | "html" | null>(null);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [ambienceOn, setAmbienceOn] = useState(false);
  const ambienceRef = useRef<SceneAmbience | null>(null);
  const [countdownStep, setCountdownStep] = useState<3 | 2 | 1 | 0 | null>(null);
  const [reading, setReading] = useState(false);
  const closeReader = useCallback(() => setReading(false), []);
  const longNote = data.message.length > LONG_NOTE;
  const noteSummary = useMemo(() => {
    const words = countWords(data.message);
    return `${formatWords(words)} word${words === 1 ? "" : "s"} · ${readingTime(words)}`;
  }, [data.message]);
  const spec = useMemo(() => specForGift(data), [data]);
  const scene = useMemo(() => describeSpec(spec), [spec]);
  const ambienceKind = useMemo(() => ambienceForSpec(spec), [spec]);
  const isNewYearReveal = useMemo(() => (
    data.mood === "Happy New Year" ||
    spec.effects.includes("fireworks") ||
    spec.effects.includes("skylanterns") ||
    spec.effects.includes("sparkler") ||
    spec.effects.includes("shootingstars")
  ), [data.mood, spec]);

  useEffect(() => {
    const onCinemaState = (ev: Event) => {
      setCinemaMode(Boolean((ev as CustomEvent<{ enabled?: boolean }>).detail?.enabled));
    };
    window.addEventListener("aphrodite:cinema-state", onCinemaState);
    return () => window.removeEventListener("aphrodite:cinema-state", onCinemaState);
  }, []);

  useEffect(() => {
    if (!opened || !ambienceOn) {
      ambienceRef.current?.stop();
      return;
    }
    if (!ambienceRef.current) ambienceRef.current = new SceneAmbience();
    ambienceRef.current.start(ambienceKind);
  }, [opened, ambienceOn, ambienceKind]);

  useEffect(() => () => { ambienceRef.current?.dispose(); ambienceRef.current = null; }, []);

  useEffect(() => {
    if (!opened || countdownStep === null) return;
    playCountdownChime(countdownStep);
    const delay = countdownStep === 0 ? 1400 : 780;
    const id = window.setTimeout(() => {
      if (countdownStep === 3) setCountdownStep(2);
      else if (countdownStep === 2) setCountdownStep(1);
      else if (countdownStep === 1) setCountdownStep(0);
      else setCountdownStep(null);
    }, delay);
    return () => window.clearTimeout(id);
  }, [opened, countdownStep]);
  const backdrop = spec.sky !== "day" ? spec.sky : spec.weather.some(w => w !== "mist") ? "overcast" : spec.mood;
  const words = giftWords(data.recipient);
  // A gift that asked to arrive in a box waits, closed, until it's tapped open; its note waits inside it. The moonlit
  // pond's flower waits the same way, as a glowing bud, and so does a wrapped Christmas gift box, its flowers inside.
  const bud = spec.setting === "moonpond" && !spec.unbox;
  const christmasBox = spec.setting === "christmas" && wrappedPresents.includes(spec.present ?? "snowflake") && !spec.unbox;
  // (And so does a pop-up paper book, tied shut with its ribbon.)
  const book = Boolean(spec.popup) && !spec.unbox;
  const boxed = (Boolean(spec.unbox) || bud || christmasBox || book) && data.gift === "roses" && motion;
  const [boxOpen, setBoxOpen] = useState(false);
  const [openRequest, setOpenRequest] = useState(0);
  const onBoxOpened = useCallback(() => setBoxOpen(true), []);
  const waiting = boxed && !boxOpen;
  // The sender's photos, read from their Google Drive (or the studio's own copies in a preview).
  const collage = useMemo(() => preview ?? (data.collage ? { layout: data.collage.layout, photos: shownPhotos(data.collage) } : null), [preview, data.collage]);
  const [viewing, setViewing] = useState<number | null>(null);
  // The sender's song: it starts with the tap that opens the gift.
  const song = useMemo(() => previewMusic ?? (data.music ? shownMusic(data.music) : null), [previewMusic, data.music]);
  const music = useGiftMusic(song, data.from);
  const viewPhoto = useCallback((index: number) => setViewing(index), []);
  const closePhoto = useCallback(() => setViewing(null), []);
  const handleDownloadKeepsake = useCallback(async (kind: "png" | "html") => {
    if (!allowDownload || savingKeepsake) return;
    setSavingKeepsake(kind);
    try {
      if (kind === "png") await downloadGiftKeepsakePng(data, scene.title);
      else await downloadGiftKeepsakeHtml(data, scene.title, collage ?? undefined);
      setKeepsakeSaved(kind);
      window.setTimeout(() => setKeepsakeSaved(cur => (cur === kind ? null : cur)), 2200);
    } catch { /* ignore download errors */ }
    finally { setSavingKeepsake(null); }
  }, [allowDownload, data, scene.title, collage, savingKeepsake]);
  // In full screen, the note docks on the right over the 3D view: the gift is framed in the space beside it.
  const letter = useRef<HTMLDivElement>(null);
  const [insetRight, setInsetRight] = useState(0);
  useEffect(() => {
    const el = letter.current;
    if (!expanded || noteMinimized || cleanView || !el) { setInsetRight(0); return; }
    const measure = () => {
      const r = el.getBoundingClientRect();
      // Only a panel standing on the right (on a phone the note sits below the scene instead).
      setInsetRight(r.left > window.innerWidth * 0.45 ? window.innerWidth - r.left + 16 : 0);
    };
    measure();
    // The panel slides into place (and the window around it becomes the screen) after this runs, and moving doesn't
    // trigger a ResizeObserver, so it's measured again on each frame for a moment, when its slide ends, and on resize.
    let frame = 0;
    const until = performance.now() + 900;
    const follow = () => { measure(); if (performance.now() < until) frame = requestAnimationFrame(follow); };
    frame = requestAnimationFrame(follow);
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    el.addEventListener("transitionend", measure);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame); watch.disconnect();
      el.removeEventListener("transitionend", measure); window.removeEventListener("resize", measure);
    };
  }, [expanded, noteMinimized, cleanView, opened]);

  // On a phone the browser's bars hide while the 3D view is full screen; leaving either way leaves both.
  useEffect(() => {
    if (!expanded) { leaveImmersive(); return; }
    return onImmersiveExit(() => setExpanded(false));
  }, [expanded]);

  useEffect(() => {
    if (!opened || reading || viewing !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "h" || e.key === "H") {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") {
          e.preventDefault();
          setCleanView(v => !v);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [opened, reading, viewing]);

  useEffect(() => {
    if (!expanded || reading) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setCleanView(false);
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey, true);
    };
  }, [expanded, reading]);

  return (
    <div
      className={`reveal mood-${backdrop} ${opened ? "is-open" : "is-sealed"}${expanded ? " is-stage-expanded is-fullscreen" : ""}${noteMinimized ? " is-note-minimized" : ""}${cleanView ? " is-clean-view" : ""}`}
      data-mood={backdrop}
    >
      {music.player}
      {!opened ? (
        <div className="sealed-gift">
          <p className="eyebrow"><Sparkles size={13} strokeWidth={1.6} aria-hidden="true" /> {(spec.unbox ? t("A surprise for you") : t(words.eyebrow)).toUpperCase()}</p>
          <div className={`seal-icon${spec.unbox ? " is-box" : ""}`} aria-hidden="true">{spec.unbox ? <Gift size={44} strokeWidth={1.1} /> : <Heart size={44} strokeWidth={1.1} />}</div>
          <h2>{data.to}{t(", this is for you.")}</h2>
          <p>{spec.unbox ? t("A surprise box of flowers{0} and a personal note", { 0: collage ? t(", photos") : "" }) : t("Flowers{0} and a personal note", { 0: collage ? t(", photos") : "" })}, {t(words.wrapped)} <strong>{data.from}</strong>.</p>
          <button type="button" className="primary-button" onClick={() => { setBoxOpen(false); setOpened(true); if (motion && isNewYearReveal) setCountdownStep(3); music.start(); }}>
            {spec.unbox ? <>{t("Open your surprise")}{" "}<Gift size={16} /></> : <>{t("Open your flowers & note")}{" "}<Heart size={16} /></>}
          </button>
          <span className="fine-print">{t("Take a breath. This moment is yours.")}</span>
        </div>
      ) : (
        <div className="revealed-gift">
          <div className="reveal-scene-frame">
            <div className="reveal-top-bar">
              <div className="reveal-top-left">
                <button
                  type="button"
                  className="reveal-expand-btn"
                  onClick={() => {
                    if (expanded) leaveImmersive(); else enterImmersive();
                    setExpanded(!expanded);
                    // On a phone the full-screen view is the flowers': the note waits folded at the bottom, a tap away.
                    setNoteMinimized(!expanded && window.matchMedia("(max-width: 760px), (orientation: landscape) and (max-height: 560px)").matches);
                  }}
                  aria-label={expanded ? t("Exit fullscreen 3D view") : t("Fullscreen 3D view")}
                >
                  {expanded ? (
                    <><Minimize2 size={14} strokeWidth={1.8} /><span>{t("Exit fullscreen 3D")}</span><kbd>{t("Esc")}</kbd></>
                  ) : (
                    <><Maximize2 size={14} strokeWidth={1.8} /><span>{t("Fullscreen 3D view")}</span></>
                  )}
                </button>
              </div>
              <div className="reveal-top-right">
                {expanded && (
                  <button
                    type="button"
                    className="reveal-note-toggle-btn"
                    onClick={() => setNoteMinimized(v => !v)}
                  >
                    {noteMinimized ? (
                      <><ChevronUp size={14} strokeWidth={1.8} /><span>{t("Show love note")}</span></>
                    ) : (
                      <><ChevronDown size={14} strokeWidth={1.8} /><span>{t("Minimize note")}</span></>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  className={`reveal-eye-btn${cinemaMode ? " is-active" : ""}`}
                  onClick={() => {
                    const next = !cinemaMode;
                    setCinemaMode(next);
                    window.dispatchEvent(new CustomEvent("aphrodite:cinema", { detail: { enabled: next } }));
                  }}
                  aria-pressed={cinemaMode}
                  aria-label={cinemaMode ? t("Stop cinema orbit") : t("Cinema auto-orbit")}
                  title={cinemaMode ? t("Stop cinema orbit") : t("Cinema auto-orbit")}
                >
                  <Orbit size={15} strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  className={`reveal-eye-btn${ambienceOn ? " is-active" : ""}`}
                  onClick={() => setAmbienceOn(v => !v)}
                  aria-pressed={ambienceOn}
                  aria-label={ambienceOn ? t("Mute scene ambience") : t("Play scene ambience")}
                  title={ambienceOn ? t("Mute scene ambience") : t("Play scene ambience")}
                >
                  {ambienceOn ? <Volume2 size={15} strokeWidth={1.8} /> : <VolumeX size={15} strokeWidth={1.8} />}
                </button>
                {allowDownload && (
                  <>
                <button
                  type="button"
                  className="reveal-eye-btn"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent("aphrodite:snapshot", { detail: { title: scene.title } }));
                    setSnapDone(true);
                    window.setTimeout(() => setSnapDone(false), 1800);
                  }}
                  aria-label={t("Save postcard snapshot")}
                  title={t("Save postcard snapshot")}
                >
                  {snapDone ? <Check size={15} strokeWidth={2} /> : <Camera size={15} strokeWidth={1.8} />}
                </button>
                <button
                  type="button"
                  className="reveal-eye-btn"
                  disabled={savingKeepsake !== null}
                  onClick={() => handleDownloadKeepsake("png")}
                  aria-label={t("Download gift keepsake card (PNG)")}
                  title={t("Download keepsake card (PNG)")}
                >
                  {keepsakeSaved === "png" ? <Check size={15} strokeWidth={2} /> : <Download size={15} strokeWidth={1.8} />}
                </button>
                  </>
                )}
                <button
                  type="button"
                  className={`reveal-eye-btn${cleanView ? " is-active" : ""}`}
                  onClick={() => setCleanView(v => !v)}
                  aria-pressed={cleanView}
                  aria-label={cleanView ? t("Show controls") : t("Hide controls")}
                  title={cleanView ? t("Show controls") : t("Hide controls")}
                >
                  {cleanView ? <EyeOff size={15} strokeWidth={1.8} /> : <Eye size={15} strokeWidth={1.8} />}
                </button>
              </div>
            </div>
            <div className="reveal-scene">
              <GiftScene gift={data.gift} motion={motion} spec={spec} stage="reveal" opening="tap" onOpened={onBoxOpened} onFailed={onBoxOpened} openRequest={openRequest} collage={collage} onPhoto={viewPhoto} insetRight={insetRight} carvedLabel={data.to.trim() && data.from.trim() ? `${data.to.trim()[0].toUpperCase()} ♥ ${data.from.trim()[0].toUpperCase()}` : undefined} />
              {countdownStep !== null && (
                <div className={`ny-countdown${countdownStep === 0 ? " is-celebrate" : ""}`} role="status" aria-live="polite">
                  <div className="ny-countdown-card" key={countdownStep}>
                    <span className="ny-countdown-eyebrow">
                      <Sparkles size={12} aria-hidden="true" /> {countdownStep === 0 ? t("MAKE A WISH") : t("COUNTING DOWN")}
                    </span>
                    <strong className="ny-countdown-num">
                      {countdownStep === 0 ? t("Happy New Year 2027!") : countdownStep}
                    </strong>
                    <button type="button" className="ny-countdown-skip" onClick={() => setCountdownStep(null)}>
                      {t("Skip")}
                    </button>
                  </div>
                </div>
              )}
              {waiting && (
                <button type="button" className="tap-box-hint" onClick={() => setOpenRequest(n => n + 1)}>
                  {bud ? <><Flower2 size={15} strokeWidth={1.8} aria-hidden="true" /> {t("Tap the flower to open it")}</>
                    : book ? <><BookOpen size={15} strokeWidth={1.8} aria-hidden="true" /> {t("Tap the book to open it")}</>
                    : <><Gift size={15} strokeWidth={1.8} aria-hidden="true" /> {t("Tap the box to open it")}</>}
                </button>
              )}
            </div>
            <div className="reveal-scene-bar">
              <span className="reveal-scene-badge">
                {data.gift === "roses" ? scene.title : t("A little surprise")}
              </span>
              <span className="reveal-drag-hint">
                <Rotate3D size={14} strokeWidth={1.6} aria-hidden="true" /> <span><span className="hint-mouse">{t("Drag to orbit · Scroll to zoom · Double-click to reset")}</span><span className="hint-touch">{t("Drag to orbit · Pinch to zoom · Double-tap to reset")}</span></span>
              </span>
            </div>
          </div>
          <div ref={letter} className={`reveal-letter${expanded ? " is-docked-side" : ""}${expanded && noteMinimized ? " is-minimized" : ""}${waiting ? " is-waiting" : ""}`}>
            {waiting ? (
              <div className="letter-waiting" role="status">
                <span className="letter-waiting-icon" aria-hidden="true">{bud ? <Flower2 size={26} strokeWidth={1.3} /> : book ? <BookOpen size={26} strokeWidth={1.3} /> : <Gift size={26} strokeWidth={1.3} />}</span>
                <p>{bud ? t("Your {0} is waiting inside the flower.", { 0: t(words.note) }) : book ? t("Your {0} is waiting inside the book.", { 0: t(words.note) }) : t("Your {0} is waiting inside the box.", { 0: t(words.note) })}</p>
                <span className="fine-print">{t("Open it to read what")}{" "}{data.from} {t("wrote.")}</span>
              </div>
            ) : expanded && noteMinimized ? (
              <button
                type="button"
                className="reveal-letter-pill"
                onClick={() => setNoteMinimized(false)}
              >
                <Heart size={13} strokeWidth={1.8} />
                <span>{data.note ? `${noteGreeting(data)} ${noteExcerpt(data.message, 120)}` : <>{t("Dear")}{" "}{data.to} {t("— “")}{noteExcerpt(data.message, 120)}{t("”")}</>}</span>
                <strong>{t("Read full note")}</strong>
              </button>
            ) : (
              <>
                <div className="reveal-letter-inner">
                  <p className="eyebrow"><Heart size={12} strokeWidth={1.8} /> {t(data.mood).toUpperCase()}{expanded && longNote && <span className="note-side-summary">{noteSummary}</span>}</p>
                  {expanded && (data.note || longNote) ? (
                    // Beside the flowers, the whole note scrolls in its panel, however long it is.
                    <LoveNote greeting={noteGreeting(data)} message={data.message} signoff={noteSignoff(data)} style={data.note} className="is-reveal" />
                  ) : longNote ? (
                    <>
                      <LoveNote greeting={noteGreeting(data)} message={noteExcerpt(data.message, 520)} signoff="" style={data.note} className="is-reveal is-excerpt" />
                      <button type="button" className="primary-button note-read-button" onClick={() => setReading(true)}>
                        <BookOpen size={16} strokeWidth={1.8} /> {t("Read the whole note")}
                      </button>
                      <p className="note-read-summary">{noteSummary}</p>
                    </>
                  ) : data.note ? (
                    <LoveNote greeting={noteGreeting(data)} message={data.message} signoff={noteSignoff(data)} style={data.note} className="is-reveal" />
                  ) : (
                    <>
                      <h2>{t("Dear")}{" "}{data.to},</h2>
                      <p className="revealed-message">{t("“")}{data.message}{t("”")}</p>
                      <p className="signature">{noteSignoff(data)} <Heart size={18} /></p>
                    </>
                  )}
                </div>
                {collage && (
                  <div className="photo-strip" aria-label={t("Photos")}>
                    <p className="eyebrow"><Images size={12} strokeWidth={1.8} /> {collage.photos.length === 1 ? t("1 PHOTO FROM {0}", { 0: data.from.toUpperCase() }) : t("{0} PHOTOS FROM {1}", { 0: collage.photos.length, 1: data.from.toUpperCase() })}</p>
                    <ScrollHint><div className="photo-strip-row">
                      {collage.photos.map((p, i) => (
                        <button type="button" key={`${p.url}-${i}`} onClick={() => setViewing(i)} aria-label={p.caption ? t("Open photo: {0}", { 0: p.caption }) : t("Open photo {0}", { 0: i + 1 })}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt="" loading="lazy" onError={e => { const img = e.currentTarget as HTMLImageElement; if (p.backup && img.src !== p.backup) img.src = p.backup; else img.style.visibility = "hidden"; }} />
                          {p.video && <span className="photo-strip-video" aria-hidden="true"><Play size={11} fill="currentColor" /></span>}
                        </button>
                      ))}
                    </div></ScrollHint>
                  </div>
                )}
                <div className="reveal-footer-actions">
                  <button
                    type="button"
                    className="text-button reveal-replay-btn"
                    onClick={() => { setExpanded(false); setNoteMinimized(false); setCleanView(false); setReading(false); setCountdownStep(null); setAmbienceOn(false); setCinemaMode(false); window.dispatchEvent(new CustomEvent("aphrodite:cinema", { detail: { enabled: false } })); setOpened(false); music.stop(); }}
                  >
                    <RotateCcw size={12} /> {t("Experience the reveal again")}
                  </button>
                  {allowDownload && (
                    <>
                      <span className="reveal-footer-sep" aria-hidden="true">·</span>
                      <button
                        type="button"
                        className="text-button reveal-keepsake-link"
                        disabled={savingKeepsake !== null}
                        onClick={() => handleDownloadKeepsake("png")}
                        title={t("Download keepsake card (PNG)")}
                      >
                        {keepsakeSaved === "png" ? <Check size={12} /> : <Download size={12} />}
                        <span>{savingKeepsake === "png" ? t("Saving…") : keepsakeSaved === "png" ? t("Saved!") : t("Save PNG")}</span>
                      </button>
                      {!keepsakeMode && (
                        <>
                          <span className="reveal-footer-sep" aria-hidden="true">·</span>
                          <button
                            type="button"
                            className="text-button reveal-keepsake-link"
                            disabled={savingKeepsake !== null}
                            onClick={() => handleDownloadKeepsake("html")}
                            title={t("Download interactive 3D gift (.html)")}
                          >
                            {keepsakeSaved === "html" ? <Check size={12} /> : <FileText size={12} />}
                            <span>{savingKeepsake === "html" ? t("Saving…") : keepsakeSaved === "html" ? t("Saved!") : t("Save 3D (.html)")}</span>
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </>
            )}
            {music.card}
          </div>
          {viewing !== null && collage && <PhotoViewer photos={collage.photos} start={viewing} onClose={closePhoto} />}
          {reading && <NoteReader greeting={noteGreeting(data)} message={data.message} signoff={noteSignoff(data)} style={data.note} summary={noteSummary} onClose={closeReader} />}
        </div>
      )}
    </div>
  );
}
