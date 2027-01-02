"use client";
import { useEffect, useRef, useState } from "react";
import { BookOpen, Check, ChevronLeft, ChevronRight, Flower2, Gift, LocateFixed, Minus, Plus, RotateCcw, SlidersHorizontal, Stars, Undo2 } from "lucide-react";
import type { GiftData } from "@/lib/gift";
import type { FlowerSpec } from "@/lib/flower-spec";
import type { CollageInput, GiftWorld, Stage } from "@/components/three/gift-world";
import type { MeadowHudState } from "@/components/three/flower-text-world";
import type { MeadowMixId } from "@/components/three/flower-text-ground";
import type { BouquetPhysicsState } from "@/components/three/bouquet-physics";
import { getQualityPreset, QUALITY_CHANGE_EVENT, setQualityPreset, type QualityPreset } from "@/components/three/device-profile";

const MEADOW_MIX_IDS: MeadowMixId[] = ["wild", "clover", "blueFescue", "foxtail", "autumnSedge"];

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
  carvedLabel,
  active = true,
  onFailed,
  onMeadowMixChange,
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
  /** Optional initials carved inside a heart on the Hero Oak bark (derived from sender/recipient names). */
  carvedLabel?: string;
  /** When false (e.g. offscreen or covered by a modal), releases the WebGL context so the active stage gets full GPU memory. */
  active?: boolean;
  /** Called if WebGL permanently falls back so a boxed reveal still lets the recipient read their love note. */
  onFailed?: () => void;
  /** Syncs the meadow grass mix back to the prompt so shared links & downloaded keepsakes preserve the user's pick. */
  onMeadowMixChange?: (mixId: MeadowMixId) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<(GiftWorld & { setMeadowMix?: (i: number) => void; toggleMeadowTurn?: () => void }) | null>(null);
  const latest = useRef(spec);
  const isMeadowText = spec.setting === "meadowtext";
  const opened = useRef(onOpened);
  useEffect(() => { opened.current = onOpened; }, [onOpened]);
  const failedCb = useRef(onFailed);
  useEffect(() => { failedCb.current = onFailed; }, [onFailed]);
  const tapped = useRef(onPhoto);
  useEffect(() => { tapped.current = onPhoto; }, [onPhoto]);
  const inset = useRef(insetRight);
  useEffect(() => { inset.current = insetRight; world.current?.setInsetRight(insetRight); }, [insetRight]);
  const carved = useRef(carvedLabel);
  useEffect(() => { carved.current = carvedLabel; world.current?.setCarvedLabel(carvedLabel); }, [carvedLabel]);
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
  const [retryNonce, setRetryNonce] = useState(0);
  const [qualityPreset, setQualityState] = useState<QualityPreset>("auto");
  const [qualityOpen, setQualityOpen] = useState(false);
  const qualityMenuRef = useRef<HTMLDivElement>(null);
  const autoRetriesRef = useRef(0);

  useEffect(() => {
    setQualityState(getQualityPreset());
    const onQualityChange = (ev: Event) => {
      const next = (ev as CustomEvent<{ preset?: QualityPreset }>).detail?.preset ?? getQualityPreset();
      setQualityState(next);
      setQualityOpen(false);
    };
    window.addEventListener(QUALITY_CHANGE_EVENT, onQualityChange);
    return () => window.removeEventListener(QUALITY_CHANGE_EVENT, onQualityChange);
  }, []);

  useEffect(() => {
    if (!qualityOpen) return;
    const onDocDown = (e: PointerEvent) => {
      if (qualityMenuRef.current && !qualityMenuRef.current.contains(e.target as Node)) {
        setQualityOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setQualityOpen(false);
    };
    document.addEventListener("pointerdown", onDocDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onDocDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [qualityOpen]);
  // An open pop-up book of several rooms: how many, and which one faces the viewer.
  const [pages, setPages] = useState<{ count: number; at: number } | null>(null);
  // Wrapped-bouquet Rapier3D physics state ("tied" | "pulling" | "untied" | "retying" | null).
  const [bouquetState, setBouquetState] = useState<BouquetPhysicsState | null>(null);
  const [holdingFlower, setHoldingFlower] = useState(false);
  const [hasPluckedPetals, setHasPluckedPetals] = useState(false);
  const [meadowHud, setMeadowHud] = useState<MeadowHudState | null>(null);

  // Declared first so the newest recipe is in place before the world is created; later changes regrow the scene.
  useEffect(() => {
    latest.current = spec;
    world.current?.setSpec(spec);
  }, [spec]);

  useEffect(() => {
    const element = host.current;
    if (!element || !active) {
      setReady(false);
      setSwitching(false);
      return;
    }
    let disposed = false;
    let recoverTimer: number | null = null;
    let visibilityListener: (() => void) | null = null;
    setFailed(false);
    setReady(false);
    setSwitching(false);
    setPages(null);
    setBouquetState(null);
    setHoldingFlower(false);
    setHasPluckedPetals(false);
    setMeadowHud(null);

    const scheduleRecovery = (delayMs: number) => {
      if (disposed) return;
      if (autoRetriesRef.current >= 3) {
        setFailed(true);
        failedCb.current?.();
        return;
      }
      autoRetriesRef.current += 1;
      const runRetry = () => {
        if (disposed) return;
        recoverTimer = window.setTimeout(() => {
          if (!disposed) setRetryNonce(n => n + 1);
        }, delayMs);
      };
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        visibilityListener = () => {
          if (document.visibilityState === "visible") {
            document.removeEventListener("visibilitychange", visibilityListener!);
            visibilityListener = null;
            runRetry();
          }
        };
        document.addEventListener("visibilitychange", visibilityListener);
      } else {
        runRetry();
      }
    };

    const loader = isMeadowText
      ? import("@/components/three/flower-text-world").then(({ createFlowerTextWorld }) => {
          if (disposed) return;
          world.current = createFlowerTextWorld(element, {
            spec: latest.current,
            stage,
            motion,
            collage: latestCollage.current,
            onPhoto: tapped.current ? (i: number) => tapped.current?.(i) : undefined,
            onOpened: () => opened.current?.(),
            onShown: () => {
              if (!disposed) {
                autoRetriesRef.current = 0;
                setFailed(false);
                setReady(true);
                setSwitching(false);
              }
            },
            onSwitching: next => { if (!disposed) setSwitching(next); },
            onMeadowHud: next => { if (!disposed) setMeadowHud(next); },
          });
          world.current.setInsetRight(inset.current);
        })
      : import("@/components/three/gift-world").then(({ createGiftWorld }) => {
          if (disposed) return;
          world.current = createGiftWorld(element, {
            gift, spec: latest.current, stage, motion, opening, onOpened: () => opened.current?.(),
            collage: latestCollage.current, onPhoto: tapped.current ? (i: number) => tapped.current?.(i) : undefined,
            // (The loading message stays until the first picture is drawn, once its shaders have compiled.)
            onShown: () => {
              if (!disposed) {
                autoRetriesRef.current = 0;
                setFailed(false);
                setReady(true);
                setSwitching(false);
              }
            },
            onSwitching: next => { if (!disposed) setSwitching(next); },
            onPages: next => { if (!disposed) setPages(next); },
            onBouquetState: next => { if (!disposed) setBouquetState(next); },
            onHoldingFlower: next => { if (!disposed) setHoldingFlower(next); },
            onPluckedPetals: next => { if (!disposed) setHasPluckedPetals(next); },
          });
          world.current.setInsetRight(inset.current);
          world.current.setCarvedLabel(carved.current);
        });

    loader
      .then(() => {
        if (disposed) return;
        const canvas = element.querySelector("canvas");
        canvas?.addEventListener("webglcontextlost", e => {
          e.preventDefault();
          if (disposed) return;
          // Auto-recover from browser tab-switch / mobile GPU context eviction instead of sticking in still mode!
          world.current?.dispose();
          world.current = null;
          setReady(false);
          scheduleRecovery(450);
        });
        canvas?.addEventListener("webglcontextrestored", () => {
          if (disposed) return;
          autoRetriesRef.current = 0;
          setFailed(false);
          setRetryNonce(n => n + 1);
        });
      })
      .catch(err => {
        console.error("[GiftScene] world init failed:", err);
        if (!disposed) scheduleRecovery(380);
      });
    return () => {
      disposed = true;
      if (recoverTimer !== null) window.clearTimeout(recoverTimer);
      if (visibilityListener) document.removeEventListener("visibilitychange", visibilityListener);
      world.current?.dispose();
      world.current = null;
    };
  }, [gift, motion, stage, opening, active, retryNonce, qualityPreset, isMeadowText]);

  useEffect(() => { if (openRequest) world.current?.open(); }, [openRequest]);
  useEffect(() => { if (replayRequest) world.current?.replay(); }, [replayRequest]);

  const showLoader = active && (!ready || switching) && !failed;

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
      {ready && !switching && !failed && (bouquetState === "untied" || (bouquetState === "tied" && holdingFlower) || hasPluckedPetals) && (
        <div
          className="scene-bouquet-actions"
          role="toolbar"
          aria-label="Bouquet actions"
          style={insetRight ? { left: `calc(50% - ${Math.round(insetRight / 2)}px)` } : undefined}
        >
          {bouquetState === "untied" && (
            <button
              type="button"
              className="scene-retie-btn"
              onClick={() => world.current?.retieBouquet()}
              aria-label="Re-tie bouquet"
              title="Re-tie bouquet"
            >
              <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
              <span>Re-tie bouquet</span>
            </button>
          )}
          {bouquetState === "tied" && holdingFlower && (
            <button
              type="button"
              className="scene-icon-pill"
              onClick={() => world.current?.returnBouquetFlower()}
              aria-label="Return flower to bouquet"
              title="Return flower"
            >
              <Undo2 size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
          {hasPluckedPetals && (
            <button
              type="button"
              className="scene-icon-pill"
              onClick={() => world.current?.restoreBouquetPetals()}
              aria-label="Return plucked petals"
              title="Return petals"
            >
              <Flower2 size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      {ready && !switching && !failed && isMeadowText && meadowHud && (
        <>
          {meadowHud.hoveredFlower && (
            <div
              className="meadow-flower-tag"
              style={{ transform: `translate(${Math.max(8, meadowHud.hoveredFlower.x + 16)}px, ${Math.max(8, meadowHud.hoveredFlower.y - 34)}px)` }}
              aria-hidden="true"
            >
              <strong>{meadowHud.hoveredFlower.name}</strong>
              <em>{meadowHud.hoveredFlower.latin}</em>
            </div>
          )}
          <div className="meadow-hud">
            <div className="meadow-mix-bar" role="group" aria-label="Meadow grass style">
              {meadowHud.mixNames.map((name, idx) => (
                <button
                  key={name}
                  type="button"
                  className={`meadow-mix-btn${meadowHud.mixIndex === idx ? " is-active" : ""}`}
                  aria-pressed={meadowHud.mixIndex === idx}
                  onClick={() => {
                    world.current?.setMeadowMix?.(idx);
                    const id = MEADOW_MIX_IDS[idx];
                    if (id) onMeadowMixChange?.(id);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        </>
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
          <div className="scene-quality-wrap" ref={qualityMenuRef}>
            <button
              type="button"
              className={`scene-quality-btn${qualityOpen ? " is-open" : ""}${qualityPreset !== "auto" ? " is-forced" : ""}`}
              aria-label={`3D quality (${qualityPreset})`}
              title={`3D Quality: ${qualityPreset[0].toUpperCase()}${qualityPreset.slice(1)}`}
              aria-haspopup="menu"
              aria-expanded={qualityOpen}
              onClick={() => setQualityOpen(v => !v)}
            >
              <SlidersHorizontal size={14} strokeWidth={1.9} aria-hidden="true" />
              {qualityPreset !== "auto" && <span className="scene-quality-dot" aria-hidden="true" />}
            </button>
            {qualityOpen && (
              <div className="scene-quality-menu" role="menu" aria-label="3D render quality">
                <p className="scene-quality-title">3D Quality</p>
                {([
                  ["auto", "Auto", "Device default"],
                  ["high", "High", "Max detail"],
                  ["medium", "Medium", "Balanced"],
                  ["low", "Low", "Fast & cool"],
                ] as const).map(([key, label, hint]) => {
                  const activeOpt = qualityPreset === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="menuitemradio"
                      aria-checked={activeOpt}
                      className={`scene-quality-opt${activeOpt ? " is-active" : ""}`}
                      onClick={() => {
                        setQualityOpen(false);
                        if (key !== qualityPreset) {
                          setQualityPreset(key);
                        } else {
                          setRetryNonce(n => n + 1);
                        }
                      }}
                    >
                      <span className="scene-quality-opt-copy">
                        <strong>{label}</strong>
                        <small>{hint}</small>
                      </span>
                      {activeOpt && <Check size={13} strokeWidth={2.2} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
      {failed && (
        <div className="scene-fallback">
          {gift === "roses" ? <Flower2 size={120} strokeWidth={0.8} /> : gift === "stars" ? <Stars size={120} /> : <Gift size={120} />}
          <p>3D preview paused on this device</p>
          <button
            type="button"
            className="secondary-button"
            style={{ marginTop: 8 }}
            onClick={() => {
              autoRetriesRef.current = 0;
              setFailed(false);
              setRetryNonce(n => n + 1);
            }}
          >
            <RotateCcw size={14} aria-hidden="true" /> Reload 3D view
          </button>
        </div>
      )}
    </div>
  );
}
