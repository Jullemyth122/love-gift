"use client";

// Every ready-made prompt, browsable a page at a time. It opens on the favorites; the themes and the occasions each fold
// open from one slim bar, so the prompts themselves are always right there. Picking one grows it in the studio.
import { useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Lightbulb } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { allSamples, guideGroups, promptGroups, sampleGroups } from "@/lib/samples";

import { t, useLanguage } from "@/lib/i18n";
const PAGE_SIZE = 8;
const ALL = "All";
const FAVORITES = "Favorites";
/** The two kinds of theme, each folded away behind one button: what you can make, and each occasion. */
const MENUS = [
  { label: "Themes", titles: guideGroups.map(g => g.title) },
  { label: "Occasions", titles: sampleGroups.map(g => g.title).filter(t => t !== FAVORITES) },
] as const;
type Menu = typeof MENUS[number]["label"];

/** Every prompt, the favorites first. */
const everything = [...promptGroups.filter(g => g.title === FAVORITES), ...promptGroups.filter(g => g.title !== FAVORITES)]
  .flatMap(g => g.prompts.map(text => ({ text, from: g.title })));

/** The recipe every prompt follows, folded away on the "All" tab. */
const recipe = [
  ["Flowers & color", "deep red roses"],
  ["Setting", "in a glass vase"],
  ["Sky & weather", "at sunset"],
  ["Company", "with a butterfly"],
  ["Friends", "with a blocky couple and a kitten"],
  ["Magic", "with falling petals"],
] as const;

export function PromptIdeas({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (open: boolean) => void; onPick: (prompt: string) => void }) {
  useLanguage();
  const [tab, setTab] = useState(FAVORITES);
  const [page, setPage] = useState(0);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [tipOpen, setTipOpen] = useState(false);

  const group = promptGroups.find(g => g.title === tab);
  const items = group ? group.prompts.map(text => ({ text, from: group.title })) : everything;
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = items.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);
  const choose = (title: string) => { setTab(title); setPage(0); setMenu(null); setTipOpen(false); };
  const count = (title: string) => (title === ALL ? allSamples.length : promptGroups.find(g => g.title === title)!.prompts.length);
  /** Which menu the chosen theme is in, if any (its button then says the theme's name). */
  const inMenu = MENUS.find(m => (m.titles as readonly string[]).includes(tab));
  const turn = (to: number) => {
    setPage(to);
    document.querySelector(".ideas-list")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="ideas-dialog">
        <p className="eyebrow">{t("PROMPT INSPIRATION GUIDE ·")}{" "}{allSamples.length} {t("IDEAS")}</p>
        <DialogTitle>{t("Scene ideas you can grow")}</DialogTitle>
        <DialogDescription>{t("Tap any prompt to grow it, then change the words to make it yours.")}</DialogDescription>

        <div className="ideas-bar" role="tablist" aria-label={t("Prompt ideas")}>
          {[FAVORITES, ALL].map(title => (
            <button type="button" role="tab" key={title} aria-selected={tab === title} className={tab === title ? "is-active" : ""} onClick={() => choose(title)}>
              {t(title)}<span>{count(title)}</span>
            </button>
          ))}
          {MENUS.map(m => {
            const picked = inMenu?.label === m.label;
            return (
              <button
                type="button"
                key={m.label}
                className={`ideas-menu-button${picked ? " is-active" : ""}${menu === m.label ? " is-open" : ""}`}
                aria-expanded={menu === m.label}
                aria-controls="ideas-menu"
                onClick={() => setMenu(open => (open === m.label ? null : m.label))}
              >
                {picked ? t(tab) : t(m.label)}<ChevronDown size={14} aria-hidden="true" />
              </button>
            );
          })}
        </div>
        {menu && (
          <div className="ideas-menu" id="ideas-menu" role="tablist" aria-label={menu}>
            {MENUS.find(m => m.label === menu)!.titles.map(title => (
              <button type="button" role="tab" key={title} aria-selected={tab === title} className={tab === title ? "is-active" : ""} onClick={() => choose(title)}>
                {t(title)}<span>{count(title)}</span>
              </button>
            ))}
          </div>
        )}

        {group?.tip ? (
          // (Two lines of it, with the rest a tap away: the prompts stay near the top.)
          <p className={`ideas-tip${tipOpen ? "" : " is-short"}`}><Lightbulb size={14} aria-hidden="true" /><span>{group.tip}</span>{group.tip.length > 150 && <button type="button" onClick={() => setTipOpen(v => !v)}>{tipOpen ? t("Less") : t("More")}</button>}</p>
        ) : !group && (
          <details className="ideas-recipe">
            <summary className="ideas-recipe-title"><Lightbulb size={14} aria-hidden="true" /> {t("Write your own: mix any of these, in any order")}<ChevronDown size={14} aria-hidden="true" /></summary>
            <ol>{recipe.map(([part, example]) => <li key={part}><strong>{part}</strong><span>{example}</span></li>)}</ol>
            <p className="ideas-recipe-example">{t("“Deep red roses in a glass vase at sunset with a butterfly and falling petals”. Add")}{" "}<em>{t("WALL-E")}</em>, <em>{t("EVE")}</em> {t("or")}{" "}<em>{t("the snowman")}</em> {t("and what they do, or the wrapping and ribbon colors.")}</p>
            <p className="ideas-recipe-example">{t("Or bring friends: a cat or a kitten by its coat (“with a ginger kitten”), or our own blocky people (“with a blocky couple”, “a blocky bunny”, “a blocky witch”), small or big.")}</p>
          </details>
        )}

        <ul className="ideas-list" role="tabpanel" aria-label={t("{0} prompts, page {1} of {2}", { 0: tab, 1: current + 1, 2: pages })}>
          {shown.map(item => (
            <li key={`${item.from}:${item.text}`}>
              <button type="button" onClick={() => onPick(item.text)}>
                {!group && <span className="ideas-from">{t(item.from)}</span>}
                {item.text}
              </button>
            </li>
          ))}
        </ul>

        {pages > 1 && (
          <nav className="ideas-pager" aria-label={t("Prompt pages")}>
            <button type="button" onClick={() => turn(current - 1)} disabled={current === 0} aria-label={t("Previous page")}><ChevronLeft size={16} /> {t("Prev")}</button>
            <span className="ideas-page-of" aria-live="polite">{t("Page")}{" "}{current + 1} {t("of")}{" "}{pages}</span>
            <button type="button" onClick={() => turn(current + 1)} disabled={current === pages - 1} aria-label={t("Next page")}>{t("Next")}{" "}<ChevronRight size={16} /></button>
          </nav>
        )}
      </DialogContent>
    </Dialog>
  );
}
