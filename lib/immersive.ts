/**
 * True full screen for the 3D view on phones and tablets, where the browser's own bars otherwise eat a third of the
 * screen. Desktop keeps its in-page full screen (the window is already big, and the browser's full screen would make
 * the expand animation jump). Where the browser can't (an iPhone), nothing happens and the in-page view still fills it.
 */
const touchFirst = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

export function enterImmersive() {
  if (!touchFirst() || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => { /* refused: the in-page view still fills the window */ });
}

export function leaveImmersive() {
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
}

/** Calls back when the browser leaves its full screen by itself (the back gesture, or the system's own exit). */
export function onImmersiveExit(callback: () => void) {
  const changed = () => { if (!document.fullscreenElement) callback(); };
  document.addEventListener("fullscreenchange", changed);
  return () => document.removeEventListener("fullscreenchange", changed);
}
