import type { ReactNode } from "react";
import { defaultNoteStyle, type NoteStyle } from "@/lib/gift";

export function noteClassName(style: NoteStyle = defaultNoteStyle) {
  return `note-paper paper-${style.paper} font-${style.font} ink-${style.ink} align-${style.align} size-${style.size}`;
}

// The note exactly as the sender designed it: their own opening, words, closing, paper and handwriting.
export default function LoveNote({ greeting, message, signoff, style, placeholder = "Your words will appear here.", className = "", children }: {
  greeting: string;
  message: string;
  signoff: string;
  style?: NoteStyle;
  placeholder?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={`${noteClassName(style)} ${className}`.trim()}>
      {greeting && <p className="note-paper-greeting">{greeting}</p>}
      <p className={`note-paper-body${message ? "" : " is-placeholder"}`}>{message || placeholder}</p>
      {signoff && <p className="note-paper-signoff">{signoff}</p>}
      {children}
    </div>
  );
}
