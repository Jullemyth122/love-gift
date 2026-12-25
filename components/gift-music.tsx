"use client";
// The gift's song: it starts the moment the gift is opened (that tap is what lets a browser play sound), loops softly
// while they look around, and steps aside while one of the sender's video clips plays. A song file plays in the
// browser's own player, with a small button on the 3D view to pause it; a YouTube song plays in YouTube's player, shown
// as a small card beside the note, as YouTube asks (its player has to stay visible), and the same button drives it.
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Disc3, Music2, Pause, Play } from "lucide-react";
import { MEDIA_EVENT, youtubeEmbedUrl, type ShownMusic } from "@/lib/music";
import { t } from "@/lib/i18n";

const YOUTUBE_ORIGIN = /^https:\/\/www\.youtube(-nocookie)?\.com$/;

export function useGiftMusic(music: ShownMusic | null, from: string) {
  const audio = useRef<HTMLAudioElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  // Keep YouTube video collapsed into a sleek mini-bar by default so the letter and photos take center stage.
  const [videoOpen, setVideoOpen] = useState(false);
  // A song file this browser can't play straight is played in Google Drive's own player instead.
  const [drivePlayer, setDrivePlayer] = useState(false);
  const stepAside = useRef(false);
  const kind = music?.kind ?? null;

  const youtube = useCallback((func: "playVideo" | "pauseVideo") => {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args: [] }), "*");
  }, []);
  const play = useCallback(() => {
    if (kind === "file") audio.current?.play().catch(() => setPlaying(false));
    else if (kind === "youtube") youtube("playVideo");
  }, [kind, youtube]);
  const pause = useCallback(() => {
    if (kind === "file") audio.current?.pause();
    else if (kind === "youtube") youtube("pauseVideo");
  }, [kind, youtube]);

  /** Call straight from the tap that opens the gift: browsers only let sound start from a tap. */
  const start = useCallback(() => {
    if (!music) return;
    setStarted(true);
    if (music.kind === "file" && audio.current) { audio.current.volume = 0.85; audio.current.play().catch(() => setPlaying(false)); }
  }, [music]);
  /** The gift closed again ("experience it again"): the song stops and starts over next time. */
  const stop = useCallback(() => {
    if (audio.current) { audio.current.pause(); audio.current.currentTime = 0; }
    setStarted(false); setPlaying(false);
  }, []);

  // A video clip playing: the song pauses, and comes back when the clip stops.
  useEffect(() => {
    const onMedia = (e: Event) => {
      const busy = Boolean((e as CustomEvent<{ playing: boolean }>).detail?.playing);
      if (busy && playing) { stepAside.current = true; pause(); }
      else if (!busy && stepAside.current) { stepAside.current = false; play(); }
    };
    window.addEventListener(MEDIA_EVENT, onMedia);
    return () => window.removeEventListener(MEDIA_EVENT, onMedia);
  }, [playing, pause, play]);

  // YouTube's player tells us when it plays or pauses, once asked to.
  useEffect(() => {
    if (kind !== "youtube") return;
    const onMessage = (e: MessageEvent) => {
      if (!YOUTUBE_ORIGIN.test(e.origin) || typeof e.data !== "string") return;
      try {
        const data = JSON.parse(e.data) as { event?: string; info?: { playerState?: number } | number };
        const state = data.event === "onStateChange" ? data.info : typeof data.info === "object" ? data.info?.playerState : undefined;
        if (state === 1) setPlaying(true); else if (state === 0 || state === 2) setPlaying(false);
      } catch { /* not the player's */ }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [kind]);
  const listen = () => {
    const win = frame.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");
    win.postMessage(JSON.stringify({ event: "command", func: "addEventListener", args: ["onStateChange"] }), "*");
  };

  const label = music ? (music.kind === "file" ? music.name : music.title) : "";
  const toggle = () => (playing ? pause() : play());

  /** The small round button on the 3D view: a turning record while it plays. */
  const button = music && started && !(kind === "file" && drivePlayer) ? (
    <button type="button" className={`song-button${playing ? " is-playing" : ""}`} onClick={toggle}
      aria-label={playing ? t("Pause the song") : t("Play the song")} title={label || undefined}>
      <Disc3 size={16} strokeWidth={1.7} aria-hidden="true" className="song-disc" />
      {playing ? <Pause size={12} fill="currentColor" aria-hidden="true" /> : <Play size={12} fill="currentColor" aria-hidden="true" />}
      <span className="song-button-name">{label || t("Your song")}</span>
    </button>
  ) : null;

  /** The song's discreet mini-bar below the note & photos. Always keeps the YouTube iframe mounted so audio never stops. */
  const card = music ? (
    <div className={`reveal-song is-${music.kind}${started ? " is-started" : ""}${playing ? " is-playing" : ""}${videoOpen ? " is-video-open" : ""}`}>
      {music.kind === "youtube" ? (
        <>
          <div className="reveal-song-mini">
            <button
              type="button"
              className="reveal-song-play"
              onClick={() => (started ? toggle() : start())}
              aria-label={playing ? t("Pause the song") : t("Play the song")}
            >
              {playing ? <Pause size={13} fill="currentColor" aria-hidden="true" /> : <Play size={13} fill="currentColor" aria-hidden="true" />}
            </button>
            <div className="reveal-song-meta">
              <span className="reveal-song-kicker"><Music2 size={11} strokeWidth={1.8} aria-hidden="true" /> {t("A song from {0}", { 0: from })}</span>
              <span className="reveal-song-name">{music.title || t("Your song")}</span>
            </div>
            <span className="reveal-song-bars" aria-hidden="true"><i /><i /><i /><i /></span>
            {started && (
              <button
                type="button"
                className="reveal-song-toggle"
                onClick={() => setVideoOpen(v => !v)}
                aria-expanded={videoOpen}
              >
                {videoOpen ? <><ChevronUp size={13} /> {t("Hide")}</> : <><ChevronDown size={13} /> {t("Video")}</>}
              </button>
            )}
          </div>
          {started ? (
            <div className={`reveal-song-video-wrap${videoOpen ? " is-open" : " is-collapsed"}`}>
              <iframe
                ref={frame}
                className="reveal-song-youtube"
                src={youtubeEmbedUrl(music.id, { start: music.start, autoplay: true, origin: typeof window !== "undefined" ? window.location.origin : undefined })}
                title={music.title || t("Your song")}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={listen}
              />
            </div>
          ) : <p className="reveal-song-wait">{t("It plays when you open your gift.")}</p>}
        </>
      ) : drivePlayer && music.backup ? (
        <>
          <p className="eyebrow"><Music2 size={12} strokeWidth={1.8} aria-hidden="true" /> {t("A song from {0}", { 0: from }).toUpperCase()}</p>
          <iframe className="reveal-song-drive" src={music.backup} title={music.name || t("Your song")} allow="autoplay" />
        </>
      ) : (
        <div className="reveal-song-mini">
          <button type="button" className="reveal-song-play" onClick={() => (started ? toggle() : start())} aria-label={playing ? t("Pause the song") : t("Play the song")}>
            {playing ? <Pause size={13} fill="currentColor" aria-hidden="true" /> : <Play size={13} fill="currentColor" aria-hidden="true" />}
          </button>
          <div className="reveal-song-meta">
            <span className="reveal-song-kicker"><Music2 size={11} strokeWidth={1.8} aria-hidden="true" /> {t("A song from {0}", { 0: from })}</span>
            <span className="reveal-song-name">{music.name || t("Your song")}</span>
          </div>
          <span className="reveal-song-bars" aria-hidden="true"><i /><i /><i /><i /></span>
        </div>
      )}
    </div>
  ) : null;

  /** The song file's own player: on the page from the start (before the gift opens), so the opening tap can start it. */
  const player = music?.kind === "file" && !drivePlayer ? (
    <audio ref={audio} src={music.url} preload="auto" loop hidden
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onError={() => { setPlaying(false); if (music.backup) setDrivePlayer(true); }} />
  ) : null;

  return { start, stop, button, card, player, playing };
}
