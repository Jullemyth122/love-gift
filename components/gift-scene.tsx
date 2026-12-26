"use client";
import { useEffect, useRef, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, CloudRain, Droplets, Flame, Flower2, Gift, LocateFixed, Mic, Minus, Plus, Snowflake, Sparkles, Stars, Sun } from "lucide-react";
import type { GiftData } from "@/lib/gift";
import type { FlowerSpec } from "@/lib/flower-spec";
import type { CollageInput, GiftWorld, InteractiveHUDState, MicroWeatherMode, Stage } from "@/components/three/gift-world";

export default function GiftScene({
  gift,
  motion = true,
  spec,
  stage = "studio",
  opening = "auto",
  onOpened,
  openRequest = 0,
  replayRequest = 0,
  collage = null,
  onPhoto,
  insetRight = 0,
  controls = true,
  typing = false,
  sceneTitle,
}: {
  gift: GiftData["gift"];
  motion?: boolean;
  spec: FlowerSpec;
  stage?: Stage;
  /** A gift box (when the description asks for one) opens when tapped, or by itself right after it lands. */
  opening?: "tap" | "auto";
  onOpened?: () => void;
  /** Raised to open a waiting box from outside the scene (a button), or to play the gift's arrival again. */
  openRequest?: number;
  replayRequest?: number;
  /** Photos shown beside the flowers. */
  collage?: CollageInput | null;
  /** Told which photo was tapped; photos can't be opened without it. */
  onPhoto?: (index: number) => void;
  /** How much of the right side a panel covers (px), so the gift is framed in what's left. */
  insetRight?: number;
  /** On-screen buttons to turn, zoom and reset the view (for anyone who can't, or would rather not, drag). */
  controls?: boolean;
  /** True while the user is actively typing a new prompt before the settle timer triggers the 3D rebuild. */
  typing?: boolean;
  /** Human-readable title of the current/incoming scene shown on the loading veil. */
  sceneTitle?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<GiftWorld | null>(null);
  const latest = useRef(spec);
  const opened = useRef(onOpened);
  useEffect(() => { opened.current = onOpened; }, [onOpened]);
  const tapped = useRef(onPhoto);
  useEffect(() => { tapped.current = onPhoto; }, [onPhoto]);
  const inset = useRef(insetRight);
  useEffect(() => { inset.current = insetRight; world.current?.setInsetRight(insetRight); }, [insetRight]);
  // The photos, by value: a new array with the same photos changes nothing.
  const collageKey = collage && collage.photos.length ? JSON.stringify(collage) : "";
  const latestCollage = useRef(collage);
  useEffect(() => {
    latestCollage.current = collageKey ? collage : null;
    world.current?.setCollage(latestCollage.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key stands for the collage's contents
  }, [collageKey]);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [switching, setSwitching] = useState(false);
  // An open pop-up book of several rooms: how many, and which one faces the viewer.
  const [pages, setPages] = useState<{ count: number; at: number } | null>(null);
  // Live HUD for modular interactive 3D gift layers (secret notes, weather dome, watering can, wish mic, wax envelope).
  const [hud, setHud] = useState<InteractiveHUDState | null>(null);

  // Declared first so the newest recipe is in place before the world is created; later changes regrow the scene.
  useEffect(() => {
    latest.current = spec;
    world.current?.setSpec(spec);
  }, [spec]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let disposed = false;
    setFailed(false);
    setReady(false);
    setSwitching(false);
    setPages(null);
    setHud(null);
    import("@/components/three/gift-world")
      .then(({ createGiftWorld }) => {
        if (disposed) return;
        try {
          world.current = createGiftWorld(element, {
            gift, spec: latest.current, stage, motion, opening, onOpened: () => opened.current?.(),
            collage: latestCollage.current, onPhoto: tapped.current ? (i: number) => tapped.current?.(i) : undefined,
            // (The loading message stays until the first picture is drawn, once its shaders have compiled.)
            onShown: () => { if (!disposed) { setReady(true); setSwitching(false); } },
            onSwitching: next => { if (!disposed) setSwitching(next); },
            onPages: next => { if (!disposed) setPages(next); },
            onInteractiveHUD: next => { if (!disposed) setHud(next); },
          });
          world.current.setInsetRight(inset.current);
        } catch {
          setFailed(true);
          return;
        }
        element.querySelector("canvas")?.addEventListener("webglcontextlost", e => {
          e.preventDefault();
          setFailed(true);
        });
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });
    return () => {
      disposed = true;
      world.current?.dispose();
      world.current = null;
    };
  }, [gift, motion, stage, opening]);

  useEffect(() => { if (openRequest) world.current?.open(); }, [openRequest]);
  useEffect(() => { if (replayRequest) world.current?.replay(); }, [replayRequest]);

  const showLoader = (!ready || switching) && !failed;

  return (
    <div className="scene-wrap">
      <div className={`three-host${ready ? " is-ready" : ""}${switching ? " is-switching" : ""}`} ref={host} hidden={failed} />
      {showLoader && (
        <div className={`scene-loading${switching && ready ? " is-switching" : ""}`} role="status" aria-live="polite">
          <div className="scene-loading-card">
            <span className="scene-loading-bloom" aria-hidden="true">
              <span className="scene-loading-ring" />
              <Flower2 size={30} strokeWidth={1.35} />
            </span>
            <p className="scene-loading-label">{switching && ready ? "Preparing your 3D scene…" : "Growing your flowers…"}</p>
            {sceneTitle && <span className="scene-loading-title">{sceneTitle}</span>}
            <span className="scene-loading-bar" aria-hidden="true"><span className="scene-loading-bar-fill" /></span>
          </div>
        </div>
      )}
      {ready && !switching && typing && !failed && (
        <div className="scene-typing-pill" role="status" aria-live="polite">
          <span className="scene-typing-dot" aria-hidden="true" />
          <span>Ready to grow your new scene…</span>
        </div>
      )}
      {ready && !switching && !failed && hud && (
        <div className="interactive-hud" style={insetRight ? { right: insetRight + 16 } : undefined}>
          {hud.toast && (
            <div key={hud.toast.id} className="interactive-toast" role="status" aria-live="polite">
              <span>{hud.toast.text}</span>
            </div>
          )}
          {hud.envelope?.open && (
            <div className="interactive-envelope-card" role="note">
              {hud.envelope.lines.map((line, i) => <p key={i}>{line}</p>)}
            </div>
          )}
          <div className="interactive-hud-dock">
            {hud.weatherMode && (
              <div className="interactive-pill-group" role="group" aria-label="Micro-weather dome">
                {([
                  ["blossoms", "Blossoms", Flower2],
                  ["rain", "Rain", CloudRain],
                  ["snow", "Snow", Snowflake],
                  ["aurora", "Aurora", Sparkles],
                  ["clear", "Clear", Sun],
                ] as const).map(([mode, label, Icon]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`interactive-pill${hud.weatherMode === mode ? " is-active" : ""}`}
                    onClick={() => world.current?.setWeatherMode?.(mode as MicroWeatherMode)}
                  >
                    <Icon size={13} strokeWidth={2} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
            {hud.wish && (
              <div className="interactive-pill-group">
                <button type="button" className="interactive-pill" onClick={() => world.current?.triggerBlowWish?.()}>
                  <Flame size={13} strokeWidth={2} aria-hidden="true" />
                  <span>{hud.wish.active ? "Blow to wish" : "Relight"}</span>
                </button>
                {hud.wish.active && (
                  <button
                    type="button"
                    className={`interactive-pill${hud.wish.micListening ? " is-active" : ""}`}
                    onClick={() => world.current?.toggleMicWish?.()}
                  >
                    <Mic size={13} strokeWidth={2} aria-hidden="true" />
                    <span>{hud.wish.micListening ? "Listening… blow!" : "Use mic"}</span>
                  </button>
                )}
              </div>
            )}
            {hud.water && (
              <div className="interactive-pill-group">
                <button
                  type="button"
                  className={`interactive-pill${hud.water.pouring ? " is-active" : ""}`}
                  onPointerDown={() => world.current?.setWatering?.(true)}
                  onPointerUp={() => world.current?.setWatering?.(false)}
                  onPointerLeave={() => world.current?.setWatering?.(false)}
                  onPointerCancel={() => world.current?.setWatering?.(false)}
                >
                  <Droplets size={13} strokeWidth={2} aria-hidden="true" />
                  <span>
                    {hud.water.progress >= 0.99
                      ? "Water again"
                      : `Hold to water (${Math.round(hud.water.progress * 100)}%)`}
                  </span>
                </button>
              </div>
            )}
            {hud.hints.length > 0 && !hud.weatherMode && !hud.wish && !hud.water && (
              <div className="interactive-hint-pill">
                <Sparkles size={12} strokeWidth={2} aria-hidden="true" />
                <span>{hud.hints[0]}</span>
              </div>
            )}
          </div>
        </div>
      )}
      {ready && !switching && !failed && controls && (
        <div className="scene-controls" role="toolbar" aria-label="Move the 3D view" style={insetRight ? { right: insetRight + 12 } : undefined}>
          <button type="button" aria-label="Turn left" title="Turn left" onClick={() => world.current?.look(-12, 0)}><ChevronLeft size={16} strokeWidth={2} aria-hidden="true" /></button>
          <button type="button" aria-label="Turn right" title="Turn right" onClick={() => world.current?.look(12, 0)}><ChevronRight size={16} strokeWidth={2} aria-hidden="true" /></button>
          <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => world.current?.zoomBy(0.8)}><Plus size={16} strokeWidth={2} aria-hidden="true" /></button>
          <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => world.current?.zoomBy(1.25)}><Minus size={16} strokeWidth={2} aria-hidden="true" /></button>
          {pages && (
            <button type="button" className="scene-page" aria-label={`Turn the page (room ${pages.at + 1} of ${pages.count})`} title="Turn the page (or tap the book)" onClick={() => world.current?.turnPage()}>
              <BookOpen size={16} strokeWidth={2} aria-hidden="true" />
              <span aria-hidden="true">{pages.at + 1}/{pages.count}</span>
            </button>
          )}
          <button type="button" aria-label="Reset the view" title="Reset view (double-tap)" onClick={() => world.current?.resetView()}><LocateFixed size={15} strokeWidth={1.9} aria-hidden="true" /></button>
        </div>
      )}
      {failed && (
        <div className="scene-fallback">
          {gift === "roses" ? <Flower2 size={120} strokeWidth={0.8} /> : gift === "stars" ? <Stars size={120} /> : <Gift size={120} />}
          <p>Your gift, in still mode</p>
        </div>
      )}
    </div>
  );
}
