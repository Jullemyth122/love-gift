"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Wraps one sideways-scrolling element (a row of chips, a photo strip, or a one-line text box)
 * and marks which side still hides something (`data-left` / `data-right`), so CSS can fade that
 * edge and show a small chevron. Nothing shows when everything already fits.
 * `watch` re-checks after a change React makes without an event (a chip filling the prompt).
 */
export function ScrollHint({ children, className, watch }: { children: ReactNode; className?: string; watch?: unknown }) {
  const box = useRef<HTMLDivElement>(null);
  const recheck = useRef<() => void>(() => {});

  useEffect(() => {
    const wrap = box.current;
    const el = wrap?.firstElementChild as HTMLElement | null;
    if (!wrap || !el) return;
    let frame = 0;
    const check = () => {
      frame = 0;
      const spare = el.scrollWidth - el.clientWidth;
      // An empty text box only overflows by its placeholder, which can't be scrolled.
      const scrolls = spare > 2 && !(el instanceof HTMLInputElement && !el.value);
      const rtl = getComputedStyle(el).direction === "rtl";
      const moved = Math.abs(el.scrollLeft); // distance from the start edge, either direction
      const atStart = moved <= 2, atEnd = moved >= spare - 2;
      wrap.toggleAttribute("data-left", scrolls && (rtl ? !atEnd : !atStart));
      wrap.toggleAttribute("data-right", scrolls && (rtl ? !atStart : !atEnd));
    };
    const soon = () => { if (!frame) frame = requestAnimationFrame(check); };
    const caret = () => { if (document.activeElement === el) soon(); };
    recheck.current = soon;

    const events = ["scroll", "input", "focus", "blur", "keyup", "pointerup", "touchend", "select"] as const;
    events.forEach(type => el.addEventListener(type, soon, { passive: true }));
    document.addEventListener("selectionchange", caret);
    const resized = new ResizeObserver(soon);
    resized.observe(el);
    const changed = new MutationObserver(soon);
    changed.observe(el, { childList: true, subtree: true, characterData: true });
    soon();
    return () => {
      events.forEach(type => el.removeEventListener(type, soon));
      document.removeEventListener("selectionchange", caret);
      resized.disconnect();
      changed.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => { recheck.current(); }, [watch]);

  return <div ref={box} className={className ? `scroll-hint ${className}` : "scroll-hint"}>{children}</div>;
}
