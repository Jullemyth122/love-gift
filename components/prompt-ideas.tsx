"use client";

// Editorial visual gallery for every ready-made prompt idea:
//  · Clean sticky header with live instant search across all 531 scenes
//  · Single-row swipeable category & sub-group pill rails on mobile (zero 5-row pill wrap bloat!)
//  · Full 16:10 visual 3D-rendered cards on BOTH mobile & desktop + live sticky showcase pane on wide screens
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Lightbulb, Search, Sparkles, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { allSamples, promptGroups } from "@/lib/samples";
import { IDEA_CATEGORIES, previewForGroup, previewForPrompt } from "@/lib/idea-previews";
import { t, useLanguage } from "@/lib/i18n";

const PAGE_SIZE = 10;
const ALL = "All";
const FAVORITES = "Favorites";

/** Every prompt, Favorites first. */
const everything = [
  ...promptGroups.filter(g => g.title === FAVORITES),
  ...promptGroups.filter(g => g.title !== FAVORITES),
].flatMap(g => g.prompts.map(text => ({ text, from: g.title })));

const groupMap = new Map(promptGroups.map(g => [g.title, g]));

/** The recipe every prompt follows, shown as a quick builder guide. */
const recipe = [
  ["Flowers & mythic blooms", "deep red roses, solaris blooms, prism roses, celestias, phoenix plumes, froststars, lantern bells, ribbon orchids, nebula lotuses"],
  ["Petal textures", "with broken petals, flame petals, autumn petals, kintsugi petals, frosted petals, galaxy petals, marbled petals, pressed petals, randomized petal textures"],
  ["Pose & setting", "one big oak or sakura tree with a wooden tree swing, carved heart, picnic blanket, campfire, or stepping stones; on the beach; in a cotton or ceramic vase"],
  ["Sky & light", "under the aurora borealis, with golden sunbeams, by moonlight, at sunset, at golden hour, at dawn"],
  ["Motion & magic", "hanging photos, hanging lanterns, fairy lights, torches, wish ribbons, wisteria vines, wind chimes, firefly mason jars, blowing petals, fireflies"],
  ["Style & lens", "papercraft Christmas house, cinematic bokeh, dark moody editorial, broken glass, mesh toon, ASCII art"],
  ["Company & friends", "with butterflies, WALL-E and EVE, a ginger kitten, a blocky couple"],
] as const;

export function PromptIdeas({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (open: boolean) => void; onPick: (prompt: string) => void }) {
  useLanguage();
  const [categoryId, setCategoryId] = useState<string>("favorites");
  const [tab, setTab] = useState<string>(FAVORITES);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [tipOpen, setTipOpen] = useState(false);
  const [hovered, setHovered] = useState<{ text: string; from: string } | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const trimmedQuery = query.trim().toLowerCase();
  const searching = trimmedQuery.length > 0;

  const activeCategory = useMemo(
    () => IDEA_CATEGORIES.find(c => c.id === categoryId) ?? null,
    [categoryId],
  );

  const categoryGroups = useMemo(() => {
    if (!activeCategory) return [];
    return activeCategory.groups
      .map(title => groupMap.get(title))
      .filter((g): g is NonNullable<typeof g> => Boolean(g));
  }, [activeCategory]);

  const group = tab === ALL ? undefined : groupMap.get(tab);
  const items = useMemo(() => {
    if (searching) {
      const terms = trimmedQuery.split(/\s+/).filter(Boolean);
      return everything.filter(item => {
        const hay = `${item.text} ${item.from}`.toLowerCase();
        return terms.every(term => hay.includes(term));
      });
    }
    return group ? group.prompts.map(text => ({ text, from: group.title })) : everything;
  }, [group, searching, trimmedQuery]);

  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = useMemo(
    () => items.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE),
    [items, current],
  );

  // Keep the desktop showcase pane synced to the hovered card (or first visible card).
  const activeItem = useMemo(() => {
    if (hovered && shown.some(s => s.text === hovered.text && s.from === hovered.from)) return hovered;
    return shown[0] ?? items[0] ?? null;
  }, [hovered, shown, items]);

  useEffect(() => {
    if (open) setHovered(null);
  }, [open, tab, current, trimmedQuery]);

  const activePreview = useMemo(
    () => (activeItem ? previewForPrompt(activeItem.text, activeItem.from) : null),
    [activeItem],
  );

  const selectCategory = (id: string) => {
    setQuery("");
    setCategoryId(id);
    setPage(0);
    setTipOpen(false);
    setHovered(null);
    if (id === "all") {
      setTab(ALL);
      return;
    }
    const cat = IDEA_CATEGORIES.find(c => c.id === id);
    const firstValid = cat?.groups.find(g => groupMap.has(g)) ?? FAVORITES;
    setTab(firstValid);
    bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const chooseGroup = (title: string) => {
    setQuery("");
    setTab(title);
    setPage(0);
    setTipOpen(false);
    setHovered(null);
    bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const categoryCount = (id: string) => {
    if (id === "all") return allSamples.length;
    const cat = IDEA_CATEGORIES.find(c => c.id === id);
    if (!cat) return 0;
    return cat.groups.reduce((sum, title) => sum + (groupMap.get(title)?.prompts.length ?? 0), 0);
  };

  const turn = (to: number) => {
    setPage(to);
    setHovered(null);
    bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="ideas-dialog ideas-dialog-wide">
        {/* Sticky compact top chrome: title + search + horizontal swipeable category & sub-group rails */}
        <div className="ideas-top">
          <div className="ideas-header">
            <div className="ideas-title-wrap">
              <p className="eyebrow">{t("DESCRIBE IDEAS ·")}{" "}{allSamples.length} {t("IDEAS")}</p>
              <DialogTitle>{t("Describe Ideas")}</DialogTitle>
              <DialogDescription>{t("Tap any scene to grow it, then change the words to make it yours.")}</DialogDescription>
            </div>
            <label className="ideas-search" aria-label={t("Search describe ideas")}>
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={e => { setQuery(e.target.value); setPage(0); }}
                placeholder={t("Search tree swing, carved heart, hanging photos, wisteria, sakura, Jirachi…")}
                autoComplete="off"
                spellCheck={false}
              />
              {query && (
                <button
                  type="button"
                  className="ideas-search-clear"
                  aria-label={t("Clear search")}
                  onClick={() => { setQuery(""); setPage(0); }}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </label>
          </div>

          {!searching && (
            <>
              <div className="ideas-categories" role="tablist" aria-label={t("Describe Ideas guide")}>
                {IDEA_CATEGORIES.map(cat => (
                  <button
                    type="button"
                    role="tab"
                    key={cat.id}
                    aria-selected={categoryId === cat.id}
                    className={categoryId === cat.id ? "is-active" : ""}
                    onClick={() => selectCategory(cat.id)}
                  >
                    {t(cat.label)}<span>{categoryCount(cat.id)}</span>
                  </button>
                ))}
                <button
                  type="button"
                  role="tab"
                  aria-selected={categoryId === "all"}
                  className={categoryId === "all" ? "is-active" : ""}
                  onClick={() => selectCategory("all")}
                >
                  {t(ALL)}<span>{allSamples.length}</span>
                </button>
              </div>

              {categoryGroups.length > 1 && (
                <div className="ideas-subgroups" role="tablist" aria-label={activeCategory?.label}>
                  {categoryGroups.map(g => (
                    <button
                      type="button"
                      role="tab"
                      key={g.title}
                      aria-selected={tab === g.title}
                      className={tab === g.title ? "is-active" : ""}
                      onClick={() => chooseGroup(g.title)}
                    >
                      <img
                        src={previewForGroup(g.title)}
                        alt=""
                        className="ideas-subgroup-thumb"
                        loading="lazy"
                        width={28}
                        height={20}
                      />
                      <span className="ideas-subgroup-name">{t(g.title)}</span>
                      <span className="ideas-subgroup-count">{g.prompts.length}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Scrollable editorial visual gallery body */}
        <div className="ideas-scroll" ref={bodyRef}>
          {searching ? (
            <p className="ideas-search-status">
              {items.length > 0
                ? t("{0} matching scenes for “{1}”", { 0: items.length, 1: query.trim() })
                : t("No scenes match “{0}”. Try “beach”, “roses”, “moonlight”, “Christmas”, or “WALL-E”.", { 0: query.trim() })}
            </p>
          ) : group?.tip ? (
            <p className={`ideas-tip${tipOpen ? "" : " is-short"}`}>
              <Lightbulb size={14} aria-hidden="true" />
              <span>{group.tip}</span>
              {group.tip.length > 140 && (
                <button type="button" onClick={() => setTipOpen(v => !v)}>
                  {tipOpen ? t("Less") : t("More")}
                </button>
              )}
            </p>
          ) : !group && (
            <details className="ideas-recipe">
              <summary className="ideas-recipe-title">
                <Lightbulb size={14} aria-hidden="true" /> {t("Write your own: mix any of these, in any order")}
                <ChevronDown size={14} aria-hidden="true" />
              </summary>
              <ol>{recipe.map(([part, example]) => <li key={part}><strong>{part}</strong><span>{example}</span></li>)}</ol>
              <p className="ideas-recipe-example">{t("“Deep red roses in a glass vase at sunset with a butterfly and falling petals”. Add")}{" "}<em>{t("WALL-E")}</em>, <em>{t("EVE")}</em> {t("or")}{" "}<em>{t("the snowman")}</em> {t("and what they do, or the wrapping and ribbon colors.")}</p>
              <p className="ideas-recipe-example">{t("Or bring friends: a cat or a kitten by its coat (“with a ginger kitten”), or our own blocky people (“with a blocky couple”, “a blocky bunny”, “a blocky witch”), small or big.")}</p>
            </details>
          )}

          {shown.length > 0 && (
            <div className="ideas-workspace">
              <div className="ideas-left">
                <ul className="ideas-grid" role="tabpanel" aria-label={t("{0} ideas, page {1} of {2}", { 0: searching ? "Search" : tab, 1: current + 1, 2: pages })}>
                  {shown.map(item => {
                    const preview = previewForPrompt(item.text, item.from);
                    const isSelected = activeItem?.text === item.text && activeItem?.from === item.from;
                    return (
                      <li key={`${item.from}:${item.text}`}>
                        <button
                          type="button"
                          className={`ideas-tile${isSelected ? " is-previewed" : ""}`}
                          onMouseEnter={() => setHovered(item)}
                          onFocus={() => setHovered(item)}
                          onClick={() => onPick(item.text)}
                        >
                          <span className="ideas-tile-media" aria-hidden="true">
                            <img
                              src={preview.src}
                              alt=""
                              loading="lazy"
                              width={360}
                              height={225}
                            />
                            <span className="ideas-tile-group">{t(item.from)}</span>
                            <span className="ideas-tile-grow">
                              {t("Grow")} <ArrowRight size={11} aria-hidden="true" />
                            </span>
                          </span>
                          <span className="ideas-tile-body">
                            <span className="ideas-tile-text">{item.text}</span>
                            {preview.tags.length > 0 && (
                              <span className="ideas-tile-tags">
                                {preview.tags.slice(0, 3).map(tag => (
                                  <span key={tag} className="ideas-tile-tag">{tag}</span>
                                ))}
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {activeItem && activePreview && (
                <aside className="ideas-preview-pane" aria-label={t("Scene preview")}>
                  <div className="ideas-preview-frame">
                    <img
                      src={activePreview.src}
                      alt={activeItem.text}
                      width={480}
                      height={300}
                    />
                    <span className="ideas-preview-badge">
                      <Sparkles size={11} aria-hidden="true" /> {t(activeItem.from)}
                    </span>
                  </div>
                  <div className="ideas-preview-body">
                    <p className="ideas-preview-prompt">{activeItem.text}</p>
                    {activePreview.tags.length > 0 && (
                      <div className="ideas-preview-tags">
                        {activePreview.tags.map(tag => (
                          <span key={tag} className="ideas-preview-tag">{tag}</span>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      className="primary-button ideas-preview-cta"
                      onClick={() => onPick(activeItem.text)}
                    >
                      {t("Grow this scene")} <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </aside>
              )}
            </div>
          )}
        </div>

        {/* Sticky footer pagination */}
        {pages > 1 && (
          <nav className="ideas-pager" aria-label={t("Describe idea pages")}>
            <button type="button" onClick={() => turn(current - 1)} disabled={current === 0} aria-label={t("Previous page")}>
              <ChevronLeft size={16} /> {t("Prev")}
            </button>
            <span className="ideas-page-of" aria-live="polite">
              {t("Page")}{" "}{current + 1} {t("of")}{" "}{pages}
            </span>
            <button type="button" onClick={() => turn(current + 1)} disabled={current === pages - 1} aria-label={t("Next page")}>
              {t("Next")}{" "}<ChevronRight size={16} />
            </button>
          </nav>
        )}
      </DialogContent>
    </Dialog>
  );
}
