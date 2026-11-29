// The site's languages. English is the source: every visible line is written in English in the code and passed through
// t(), which looks it up in the visitor's language (lib/i18n/strings.ts lists every line; lib/i18n/<code>.ts holds each
// translation, line for line). A line with no translation stays English. Typed flower descriptions are never touched.
import { useSyncExternalStore } from "react";
import { STRINGS } from "./i18n/strings";

export type Lang = "en" | "fil" | "es" | "pt" | "fr" | "de" | "id" | "vi" | "th" | "ja" | "ko" | "zh" | "ar";

/** Each language by its own name, and which way it reads. */
export const LANGUAGES: { code: Lang; name: string; english: string; rtl?: true }[] = [
  { code: "en", name: "English", english: "English" },
  { code: "fil", name: "Filipino", english: "Filipino" },
  { code: "es", name: "Español", english: "Spanish" },
  { code: "pt", name: "Português", english: "Portuguese" },
  { code: "fr", name: "Français", english: "French" },
  { code: "de", name: "Deutsch", english: "German" },
  { code: "id", name: "Bahasa Indonesia", english: "Indonesian" },
  { code: "vi", name: "Tiếng Việt", english: "Vietnamese" },
  { code: "th", name: "ไทย", english: "Thai" },
  { code: "ja", name: "日本語", english: "Japanese" },
  { code: "ko", name: "한국어", english: "Korean" },
  { code: "zh", name: "简体中文", english: "Chinese (Simplified)" },
  { code: "ar", name: "العربية", english: "Arabic", rtl: true },
];

const STORE_KEY = "aphrodite-language";
type Table = readonly string[];
/** Each language's lines, in the same order as STRINGS; loaded when first chosen. */
const loaded = new Map<Lang, Map<string, string>>();
const loaders: Record<Exclude<Lang, "en">, () => Promise<{ default: Table }>> = {
  fil: () => import("./i18n/fil"), es: () => import("./i18n/es"), pt: () => import("./i18n/pt"), fr: () => import("./i18n/fr"),
  de: () => import("./i18n/de"), id: () => import("./i18n/id"), vi: () => import("./i18n/vi"), th: () => import("./i18n/th"),
  ja: () => import("./i18n/ja"), ko: () => import("./i18n/ko"), zh: () => import("./i18n/zh"), ar: () => import("./i18n/ar"),
};

let current: Lang = "en";
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

/** A line in the visitor's language (English if it has no translation). `{name}` placeholders are filled from `vars`. */
export function t(english: string, vars?: Record<string, string | number>) {
  let out = current === "en" ? english : loaded.get(current)?.get(english) ?? english;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

export const getLanguage = () => current;

/** Switches the whole site to a language (and remembers it). */
export async function setLanguage(lang: Lang) {
  if (lang !== "en" && !loaded.has(lang)) {
    const table = (await loaders[lang]()).default;
    loaded.set(lang, new Map(STRINGS.map((s, i) => [s, table[i] || s])));
  }
  current = lang;
  try { localStorage.setItem(STORE_KEY, lang); } catch { /* optional */ }
  if (typeof document !== "undefined") {
    document.documentElement.lang = lang;
    document.documentElement.dir = LANGUAGES.find(l => l.code === lang)?.rtl ? "rtl" : "ltr";
  }
  notify();
}

/** The language a visitor would want: the one they chose before, else their browser's (their country's) language. */
export function preferredLanguage(): Lang {
  try {
    const saved = localStorage.getItem(STORE_KEY) as Lang | null;
    if (saved && LANGUAGES.some(l => l.code === saved)) return saved;
  } catch { /* optional */ }
  const wanted = typeof navigator === "undefined" ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of wanted) {
    const base = tag.toLowerCase().split("-")[0];
    const code = base === "tl" ? "fil" : base;
    if (LANGUAGES.some(l => l.code === code)) return code as Lang;
  }
  return "en";
}

/** Re-renders a component when the language changes (call it at the top of any component that shows text). */
export function useLanguage() {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, () => current, () => "en" as Lang);
}
