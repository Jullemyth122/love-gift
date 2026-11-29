"use client";

// The globe in the top bar: the site in the visitor's language. It starts in the language they chose before, or their
// browser's (their country's) language. The main languages are translated by hand (lib/i18n); every other language
// goes through Google's translator, loaded only for someone who picks one.
import { useEffect, useState, useSyncExternalStore } from "react";
import { Check, Globe } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LANGUAGES, preferredLanguage, setLanguage, t, useLanguage, type Lang } from "@/lib/i18n";

declare global {
  interface Window { googleTranslateElementInit?: () => void; google?: { translate?: { TranslateElement: new (options: Record<string, unknown>, id: string) => unknown } } }
}

/** Every other language Google translates into, by its own name (code as Google knows it). */
const OTHER_LANGUAGES: [string, string][] = [
  ["af", "Afrikaans"], ["sq", "Shqip"], ["am", "አማርኛ"], ["hy", "Հայերեն"], ["az", "Azərbaycan"], ["eu", "Euskara"], ["be", "Беларуская"],
  ["bn", "বাংলা"], ["bs", "Bosanski"], ["bg", "Български"], ["my", "မြန်မာ"], ["ca", "Català"], ["ceb", "Cebuano"], ["zh-TW", "繁體中文"],
  ["hr", "Hrvatski"], ["cs", "Čeština"], ["da", "Dansk"], ["nl", "Nederlands"], ["et", "Eesti"], ["fi", "Suomi"], ["ka", "ქართული"],
  ["el", "Ελληνικά"], ["gu", "ગુજરાતી"], ["ht", "Kreyòl ayisyen"], ["ha", "Hausa"], ["haw", "ʻŌlelo Hawaiʻi"], ["iw", "עברית"], ["hi", "हिन्दी"],
  ["hu", "Magyar"], ["is", "Íslenska"], ["ig", "Igbo"], ["ga", "Gaeilge"], ["it", "Italiano"], ["jw", "Basa Jawa"], ["kn", "ಕನ್ನಡ"],
  ["kk", "Қазақ"], ["km", "ខ្មែរ"], ["ku", "Kurdî"], ["ky", "Кыргызча"], ["lo", "ລາວ"], ["la", "Latina"], ["lv", "Latviešu"],
  ["lt", "Lietuvių"], ["lb", "Lëtzebuergesch"], ["mk", "Македонски"], ["mg", "Malagasy"], ["ms", "Bahasa Melayu"], ["ml", "മലയാളം"],
  ["mt", "Malti"], ["mi", "Māori"], ["mr", "मराठी"], ["mn", "Монгол"], ["ne", "नेपाली"], ["no", "Norsk"], ["ps", "پښتو"], ["fa", "فارسی"],
  ["pl", "Polski"], ["pa", "ਪੰਜਾਬੀ"], ["ro", "Română"], ["ru", "Русский"], ["sm", "Gagana Samoa"], ["sr", "Српски"], ["si", "සිංහල"],
  ["sk", "Slovenčina"], ["sl", "Slovenščina"], ["so", "Soomaali"], ["sw", "Kiswahili"], ["sv", "Svenska"], ["tg", "Тоҷикӣ"], ["ta", "தமிழ்"],
  ["te", "తెలుగు"], ["tr", "Türkçe"], ["uk", "Українська"], ["ur", "اردو"], ["uz", "Oʻzbek"], ["cy", "Cymraeg"], ["xh", "isiXhosa"],
  ["yi", "ייִדיש"], ["yo", "Yorùbá"], ["zu", "isiZulu"],
];

const COOKIE = "googtrans";
/** The language Google's translator is set to, if it's on. */
function googleLanguage() {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|; )googtrans=\/en\/([^;]+)/);
  return m && m[1] !== "en" ? decodeURIComponent(m[1]) : null;
}
/** Sets (or clears) Google's translator language, on this host and its parent domain, then reloads into it. */
function applyGoogle(code: string | null, then: Lang = "en") {
  const host = location.hostname, parent = host.split(".").slice(-2).join(".");
  const value = code ? `/en/${code}` : "";
  const expires = code ? "" : "; expires=Thu, 01 Jan 1970 00:00:00 GMT";
  for (const domain of ["", `; domain=${host}`, `; domain=.${parent}`]) document.cookie = `${COOKIE}=${value}${expires}; path=/${domain}`;
  try { localStorage.setItem("aphrodite-language", then); } catch { /* optional */ }
  location.reload();
}

/**
 * Google's translator rewrites the page's text nodes, which React doesn't expect: without this the page can crash when
 * React later removes or moves a node Google moved. These let React carry on instead.
 */
function guardAgainstTranslator() {
  const proto = Node.prototype as Node & { __guarded?: boolean };
  if (proto.__guarded) return;
  proto.__guarded = true;
  const remove = proto.removeChild;
  proto.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child;
    return remove.call(this, child) as T;
  };
  const insert = proto.insertBefore;
  proto.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) return node;
    return insert.call(this, node, ref) as T;
  };
}

function loadGoogle() {
  guardAgainstTranslator();
  window.googleTranslateElementInit = () => { new window.google!.translate!.TranslateElement({ pageLanguage: "en", autoDisplay: false }, "google-translate-element"); };
  const script = document.createElement("script");
  script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
  script.async = true;
  document.head.appendChild(script);
}

export function LanguageMenu() {
  const lang = useLanguage();
  const [open, setOpen] = useState(false);
  // The cookie only changes with a reload, so there is nothing to subscribe to; the server render has no translator.
  const google = useSyncExternalStore(() => () => {}, googleLanguage, () => null);

  // The visitor's language as soon as the page is ready (or Google's translation again, if they chose one before).
  useEffect(() => {
    if (googleLanguage()) { loadGoogle(); return; }
    const wanted = preferredLanguage();
    if (wanted !== "en") void setLanguage(wanted);
  }, []);

  const choose = (code: Lang) => {
    setOpen(false);
    if (google) { applyGoogle(null, code); return; }
    void setLanguage(code);
  };

  const current = LANGUAGES.find(l => l.code === lang)!;
  const otherName = google ? OTHER_LANGUAGES.find(([c]) => c === google)?.[1] ?? google : null;
  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" className="nav-lang" aria-label={t("Language: {0}", { 0: otherName ?? current.name })} title={t("Language")} translate="no">
            <Globe size={15} aria-hidden="true" />
            <span className="nav-lang-code">{(google ?? current.code).toUpperCase().slice(0, 3)}</span>
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="lang-menu" translate="no">
          <p className="lang-menu-title">{t("Language")}</p>
          <ul className="lang-list" aria-label={t("Language")}>
            {LANGUAGES.map(l => {
              const on = l.code === lang && !google;
              return (
                <li key={l.code}>
                  <button type="button" aria-pressed={on} lang={l.code} onClick={() => choose(l.code)}>
                    <span className="lang-name" dir={l.rtl ? "rtl" : "ltr"}>{l.name}</span>
                    {l.name !== l.english && <span className="lang-english">{l.english}</span>}
                    {on && <Check size={14} aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <label className="lang-other">
            <span>{t("Other languages")}<small>{t("Translated automatically by Google")}</small></span>
            <select value={google ?? ""} onChange={e => applyGoogle(e.target.value || null)} aria-label={t("Other languages")}>
              <option value="">{google ? t("Back to English") : t("Choose…")}</option>
              {OTHER_LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
        </PopoverContent>
      </Popover>
      {/* Google's translator works here, out of sight (its own bar and picker are hidden). */}
      {google && <div id="google-translate-element" hidden />}
    </>
  );
}
