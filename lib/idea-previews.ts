// Maps every single prompt idea and category group in the Prompt Inspiration Guide 1:1 to its own real 3D-rendered
// Aphrodite preview thumbnail (`public/samples/ideas/<slug>.webp`), plus visual trait chips parsed from `flowerSpec`.
import { flowerSpec } from "./flower-spec";
import { ideaPreviewPath } from "./idea-slug";
import { allSamples, promptGroups } from "./samples";

export interface IdeaCategory {
  id: string;
  label: string;
  description: string;
  /** Group titles from `lib/samples.ts` (`guideGroups` and `sampleGroups`) belonging to this category. */
  groups: readonly string[];
}

/** Properly organized top-level categories so users can jump straight to any visual style, world, character, or occasion. */
export const IDEA_CATEGORIES: readonly IdeaCategory[] = [
  {
    id: "favorites",
    label: "Favorites",
    description: "Signature scenes across every style, flower, and world.",
    groups: ["Favorites"],
  },
  {
    id: "newyear",
    label: "New Year & Wishes",
    description: "Blazing 3D shooting stars, midnight fireworks, floating wish sky lanterns, golden sparklers & New Year photo lanterns.",
    groups: ["New Year & Wishes"],
  },
  {
    id: "optics",
    label: "Optics & Film",
    description: "Volumetric northern lights aurora, luminous crystal dew & bioluminescence, moonlit nights, golden sunflare bokeh & 35mm film grain.",
    groups: ["Aurora & Northern Lights", "Luminous & Celestial", "Moonlit nights", "Cinematic & 35mm film", "Real light & watercolor", "Sky, weather & magic"],
  },
  {
    id: "styles",
    label: "Art & Styles",
    description: "Van Gogh impasto living canvases & woven cotton/ceramic vases, 4-slice quadrant spectrums, 20 solo art filters, ASCII, pixel art, broken glass & paintings.",
    groups: ["Van Gogh & Cotton Vases", "Spectrum & Quadrants", "ASCII, pixel & broken glass", "Mesh toon", "Paintings", "Pop-up paper"],
  },
  {
    id: "nature",
    label: "Nature & Worlds",
    description: "Towering realistic 3D Oak, Sakura, Autumn & Winter trees in flower planets, Swash ocean beaches, dandelion fields, coral reefs under the sea, holiday trees & cafés.",
    groups: ["Giant Oak & Flower Planet", "Holiday trees & houses", "Ocean & Swash Beach", "Christmas dioramas", "Dandelions & wishes", "Under the sea", "Places to set them down"],
  },
  {
    id: "characters",
    label: "Characters & Pets",
    description: "Jirachi, Bulbasaur, WALL-E & EVE, Snowman, cats & kittens, blocky friends, butterflies, birds & koi.",
    groups: ["Jirachi", "Bulbasaur", "WALL-E & EVE", "Painted WALL-E & EVE", "Feelings & faces", "Robots & friends", "Snowman", "Snowman in every scene", "Cats & kittens", "Blocky friends", "Creatures"],
  },
  {
    id: "florist",
    label: "Florist & Flowers",
    description: "8 invented mythic blooms & global petal textures (broken, flame, autumn, kintsugi, frosted, galaxy, marbled, pressed & randomized), luxury wrapping, gifts, spikes & florist blooms.",
    groups: ["Mythic Blooms & Petal Textures", "Wrapping & ribbon", "Gifts with the flowers", "Tall spike flowers", "Philippine flowers", "Single flowers & branches", "More florist flowers", "Christmas gifts"],
  },
  {
    id: "occasions",
    label: "Occasions",
    description: "Ready-made bouquets grouped by the feeling you want to say.",
    groups: ["I love you", "I’m sorry", "I miss you", "Celebrate", "Thank you", "Happy birthday", "Anniversary", "Get well soon", "Good night", "Calm & dreamy", "Surprises", "Just because"],
  },
] as const;

const KNOWN_PROMPTS = new Set<string>(allSamples);
const GROUP_FIRST_PROMPT = new Map<string, string>(
  promptGroups
    .filter(g => g.prompts.length > 0)
    .map(g => [g.title, g.prompts[0]]),
);
const DEFAULT_PREVIEW = ideaPreviewPath(allSamples[0]);

export interface PromptPreviewInfo {
  src: string;
  tags: string[];
}

const cache = new Map<string, PromptPreviewInfo>();

/** Returns the exact 1:1 3D-rendered preview thumbnail + concise visual tags for any prompt idea. */
export function previewForPrompt(prompt: string, groupTitle?: string): PromptPreviewInfo {
  const key = `${groupTitle ?? ""}::${prompt}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const spec = flowerSpec(prompt);
  const src = KNOWN_PROMPTS.has(prompt)
    ? ideaPreviewPath(prompt)
    : groupTitle && GROUP_FIRST_PROMPT.has(groupTitle)
      ? ideaPreviewPath(GROUP_FIRST_PROMPT.get(groupTitle)!)
      : DEFAULT_PREVIEW;

  // Concise visual feature badges for the right-side preview card
  const tags: string[] = [];
  if (spec.setting === "meadowtext" && spec.meadowText) {
    tags.push("Flower letters");
    const mixLabel: Record<string, string> = {
      wild: "Wild meadow",
      clover: "Clover",
      blueFescue: "Blue fescue",
      foxtail: "Foxtail",
      autumnSedge: "Autumn sedge",
    };
    tags.push(mixLabel[spec.meadowText.mix] ?? "Wild meadow");
    if (spec.meadowText.withPhotos) tags.push("Polaroid photos");
  }
  if (spec.heroTree) {
    const ht = spec.heroTree;
    tags.push(
      ht.season === "sakura" ? "Giant sakura tree"
        : ht.season === "autumn" ? "Autumn oak tree"
        : ht.season === "winter" ? "Winter oak tree"
        : ht.season === "spring" ? "Spring oak tree"
        : ht.color ? `Giant ${ht.color} tree`
        : "Giant oak tree",
    );
    if (ht.hangingPhotos) tags.push("Hanging photos");
    if (ht.hangingLanterns) tags.push("Hanging lanterns");
    if (ht.fairyLights) tags.push("Fairy lights");
    if (ht.torches) tags.push("Torches");
    if (ht.swing) tags.push("Tree swing");
    if (ht.carvedHeart) tags.push("Carved heart");
    if (ht.wishRibbons) tags.push("Wish ribbons");
    if (ht.wisteria) tags.push("Wisteria vines");
    if (ht.windChimes) tags.push("Wind chimes");
    if (ht.fireflyJars) tags.push("Firefly jars");
    if (ht.picnic) tags.push("Under-tree picnic");
    if (ht.campfire) tags.push("Campfire");
    if (ht.stonePath) tags.push("Stepping stones");
    if (ht.sunbeams) tags.push("Sunbeams");
    if (tags.length === 1) tags.push("Flower planet");
  }
  if (spec.petalFinish) {
    const finishBadges: Record<string, string> = {
      broken: "Broken petals",
      flame: "Flame petals",
      autumn: "Autumn petals",
      kintsugi: "Kintsugi petals",
      frosted: "Frosted petals",
      galaxy: "Galaxy petals",
      marbled: "Marbled petals",
      pressed: "Pressed petals",
      randomized: "Randomized petals",
    };
    tags.push(finishBadges[spec.petalFinish] ?? "Artistic petals");
  }
  const mythicForms = new Set(["solaris", "celestia", "phoenix", "froststar", "velvetbell", "aurorabloom", "prismrose", "nebulalotus"]);
  if (spec.flowers.some(f => f.form && mythicForms.has(f.form))) tags.push("Mythic bloom");
  if (spec.heartStems) tags.push("Heart stems");
  if (spec.robotFestive?.hat && spec.robotFestive?.cape) tags.push("Santa hat & cape");
  else if (spec.robotFestive?.hat) tags.push("Santa hat");
  if (spec.robotFestive?.display) tags.push("Christmas stockings");
  if (spec.cinema === "golden") tags.push("Golden bokeh");
  if (spec.cinema === "film") tags.push("35mm film grain");
  if (spec.cinema === "moody") tags.push("Moody editorial");
  if (spec.effects.includes("lensflare")) tags.push("Lens flare");
  if (spec.effects.includes("fresnel")) tags.push("Fresnel glow");
  if (spec.effects.includes("photosynthesis")) tags.push("Sunlit leaves");
  if (spec.effects.includes("glass")) tags.push("Broken glass");
  if (spec.effects.includes("seeds")) tags.push("Flying seeds");
  else if (spec.effects.includes("petals")) {
    tags.push(spec.setting === "single" ? "Blowing petals" : "Falling petals");
  }
  if (spec.effects.includes("shootingstars")) tags.push("Shooting stars");
  if (spec.effects.includes("fireworks")) tags.push("Midnight fireworks");
  if (spec.effects.includes("skylanterns")) tags.push("Wish lanterns");
  if (spec.effects.includes("sparkler")) tags.push("Golden sparkler");
  if (spec.collage?.layout === "lanterns") tags.push("Photo lanterns");
  if (spec.fog) tags.push(spec.fog.kind === "smoke" ? "Smoke fog" : spec.fog.kind === "dryice" ? "Dry ice fog" : "Volumetric fog");
  if (spec.creatures.some(c => c.species === "Jirachi")) tags.push("Jirachi");
  if (spec.creatures.some(c => c.species === "Bulbasaur")) tags.push("Bulbasaur");
  if (spec.effects.includes("aurora")) tags.push("Aurora");
  if (spec.fluorescent) tags.push("Fluorescent");
  if (spec.effects.includes("crystaldew")) tags.push("Crystal dew");
  if (spec.effects.includes("prism")) tags.push("Prism aura");
  if (spec.effects.includes("biolum")) tags.push("Bioluminescent");
  if (spec.effects.includes("fireflies")) tags.push("Fireflies");
  if (spec.effects.includes("hearts")) tags.push("Floating hearts");
  if (spec.style === "ascii") tags.push("ASCII art");
  if (spec.style === "pixel") tags.push("Pixel art");
  if (spec.style === "asciiPixel") tags.push("ASCII + Pixel");
  if (spec.spectrum) {
    const specLabels: Record<string, string> = {
      futuristic: "Futuristic 4-Slice", byobu: "Japanese Byōbu", comic: "Slanted Comic 4-Panel",
      girly: "Diagonal X-Slice", chaotic: "Chaotic Aurora 4-Slice",
      holoPrism: "Holographic Prism", quantumPlasma: "Quantum Plasma", solarGold: "Solar Gold", cyberGlitch: "Cyber Glitch",
      sumie: "Sumi-e Ink", kintsugi: "Kintsugi Gold", vermilion: "Torii Vermilion", ukiyoe: "Ukiyo-e Indigo",
      spiderverse: "Spider-Verse", manga: "Shōnen Manga", sakuga: "Sakuga Anime", kirby: "Kirby Krackle",
      roseQuartz: "Rose Quartz", barbiecore: "Y2K Barbiecore", fairycore: "Fairycore", coquette: "Coquette Satin",
      liquidAurora: "Liquid Aurora", prismShards: "Prism Shards", lightPillar: "Light-Pillar", plasmaShock: "Plasma Shockwave",
    };
    tags.push(specLabels[spec.spectrum] ?? "Spectrum");
  }
  if (spec.style === "toon") tags.push("Mesh toon");
  if (spec.style === "watercolor") tags.push("Watercolor");
  if (spec.style === "vangogh") tags.push("Van Gogh impasto");
  if (spec.style === "painted" || spec.style === "oil" || spec.style === "gouache") tags.push("Oil / Gouache");
  if (spec.vaseStyle === "cotton") tags.push("Cotton vase");
  else if (spec.vaseStyle === "ceramic") tags.push("Ceramic vase");
  if (spec.popup) tags.push("Pop-up book");
  if (spec.setting === "diorama") {
    tags.push(spec.diorama?.startsWith("papercraft") ? "Papercraft" : "Christmas diorama");
  }
  if (spec.surface === "beach") tags.push("Swash beach");
  if (spec.setting === "lanternhill") tags.push("Lantern hillside");
  else if (spec.setting === "underwater") tags.push("Underwater");
  else if (spec.setting === "waterfall") tags.push("Waterfall");
  else if (spec.setting === "pond" || spec.setting === "moonpond") tags.push("Lotus pond");
  if (spec.weather.includes("rain")) tags.push("Rain");
  else if (spec.weather.includes("snow")) tags.push("Snow");
  if (spec.sky === "sunset") tags.push("Sunset");
  else if (spec.sky === "night") tags.push("Moonlight");
  else if (spec.sky === "dawn") tags.push("Dawn");

  const info: PromptPreviewInfo = { src, tags: tags.slice(0, 4) };
  cache.set(key, info);
  return info;
}

/** Returns the representative 3D thumbnail for a whole prompt group (its lead prompt's exact render). */
export function previewForGroup(groupTitle: string): string {
  const lead = GROUP_FIRST_PROMPT.get(groupTitle);
  return lead ? ideaPreviewPath(lead) : DEFAULT_PREVIEW;
}
