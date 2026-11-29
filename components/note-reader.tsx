"use client";
import { useEffect, useRef, type UIEvent } from "react";
import { X } from "lucide-react";
import LoveNote from "@/components/love-note";
import type { NoteStyle } from "@/lib/gift";

import { t, useLanguage } from "@/lib/i18n";
// A long note, read on its own: the sender's paper fills the screen, set to a comfortable size. A native <dialog>, because
// it alone sits above the transformed dialog the sender previews their gift in.
export default function NoteReader({ greeting, message, signoff, style, summary, onClose }: {
  greeting: string;
  message: string;
  signoff: string;
  style?: NoteStyle;
  /** "2,431 words · 11 min read". */
  summary: string;
  onClose: () => void;
}) {
  useLanguage();
  const sheet = useRef<HTMLDialogElement>(null);
  const progress = useRef<HTMLElement>(null);

  useEffect(() => {
    const dialog = sheet.current!;
    dialog.showModal();
    // Caught on the way down, or the dialog around the preview would close too.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      dialog.close();
    };
  }, [onClose]);

  // Written straight to the bar, so scrolling never re-renders the whole note.
  const onScroll = (e: UIEvent<HTMLDialogElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    const room = scrollHeight - clientHeight;
    if (progress.current) progress.current.style.transform = `scaleX(${room > 0 ? scrollTop / room : 1})`;
  };

  return (
    <dialog ref={sheet} className="note-reader" aria-label={t("Your love note, {0}", { 0: summary })} onScroll={onScroll}>
      <div className="note-reader-bar">
        <span>{summary}</span>
        <button type="button" onClick={onClose}><X size={15} strokeWidth={1.8} /> {t("Close")}</button>
        <span className="note-reader-progress" aria-hidden="true"><i ref={progress} /></span>
      </div>
      <LoveNote greeting={greeting} message={message} signoff={signoff} style={style} className="is-reader">
        <button type="button" className="secondary-button note-reader-done" onClick={onClose}>{t("Back to the flowers")}</button>
      </LoveNote>
    </dialog>
  );
}
