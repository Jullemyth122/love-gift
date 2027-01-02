// Reads a free-form description into a scene recipe: which flowers, which colors, where they live,
// the sky and weather around them, any creatures keeping them company, and the feeling behind it all.
// Deterministic, so a recipient's link regrows exactly what the sender saw.
import type { CollageLayout } from "./collage.ts";
import { bursts, christmasDioramas, commaBreaks, feelings, flowerWords, snowmanMoves, readConcepts, wrappedPresents, tokenize, type Burst, type ChristmasDioramaId, type CinemaLook, type CreatureKind, type Effect, type Filler, type FlowerForm, type GiftProp, type Move, type Present, type Sky, type SpectrumMode, type Style, type Surface, type Tie, type VaseStyle, type Weather, type WrapPattern, type WrapShape } from "./lexicon.ts";

export const flowerKinds = ["rose", "peony", "tulip", "lotus", "sunflower", "daisy", "lily"] as const;
export type FlowerKind = typeof flowerKinds[number];
export const colorNames = ["red", "pink", "white", "lavender", "blue", "yellow", "orange"] as const;
export type ColorName = typeof colorNames[number];
export type AuroraColor = "green" | "red" | "pink" | "blue" | "lavender" | "yellow" | "orange" | "cyan" | "rainbow";
/**
 * spray: one plant whose stem branches into several blooms and buds. moonpond: one flower opening from a glowing bud on
 * a dark mirror pond, fireflies rising from its heart, the sender's photos floating over little flowers around it.
 */
/** christmas: a Christmas gift on a snowy plate (`present` says which design), any flowers named nestled in the snow. */
/**
 * underwater: below the surface of clear, sunlit sea water, schools of fish swimming round. Any flowers named stand as a
 * bouquet on the sand; with none, the fish are the gift. Nothing that lives on land comes down there (no cats, people,
 * robots or gifts on the floor), and no weather.
 */
export type Setting = "bouquet" | "vase" | "pond" | "single" | "spray" | "waterfall" | "meadow" | "meadowtext" | "moonpond" | "photobouquet" | "conebouquet" | "conecup" | "flowerbox" | "heartbox" | "christmas" | "diorama" | "holidaytree" | "underwater" | "lanternhill" | "portrait";
export type MeadowTextMix = "wild" | "clover" | "blueFescue" | "foxtail" | "autumnSedge";
export interface MeadowTextSpec {
  /** The name, date, phrase, or short sentence blooming in real 3D meadow flowers. */
  text: string;
  /** The botanical grass/plant carpet mix underneath the blooming letters. */
  mix: MeadowTextMix;
  /** True when the prompt asked for the recipient's name ("name in flowers") rather than literal text. */
  usesRecipient?: boolean;
  /** True when the prompt asks for Polaroid photos nestled beside the flower letters (shows sample photos in Studio preview). */
  withPhotos?: boolean;
}
export type HolidayTreeSpecies = "classicFir" | "frostedPine" | "blueSpruce";
export type HolidayTreeShape = "slim" | "classic" | "full";
export type HolidayTreeWorld = "village" | "house" | "studio";
export type HolidayTreeLights = "warm" | "multi" | "ice";
export interface HolidayTreeSpec {
  species: HolidayTreeSpecies;
  shape: HolidayTreeShape;
  world: HolidayTreeWorld;
  lights: HolidayTreeLights;
}
export type HeroTreeSeason = "oak" | "sakura" | "autumn" | "winter" | "spring" | "custom";
export interface HeroTreeSpec {
  season: HeroTreeSeason;
  color?: ColorName;
  /** True when the user asked for one lone/big centerpiece tree -> zero extra background trees on the hills! */
  lone: boolean;
  /** True when explicitly describing a flower planet / endless fields full of flowers around the tree. */
  flowerPlanet?: boolean;
  /** True when user explicitly asked for sakura / cherry / flowering blossoms on the tree canopy. */
  blossoms?: boolean;
  /** Hanging memory Polaroids dangling from real oak boughs ("hanging photos", "photo tree", "memories on the tree"). */
  hangingPhotos?: boolean;
  /** Warm glowing lanterns dangling on cords from real lower/mid boughs ("hanging lanterns", "tree lanterns"). */
  hangingLanterns?: boolean;
  /** Draped warm twinkling fairy/string lights across the oak boughs ("fairy lights", "string lights", "tree lights"). */
  fairyLights?: boolean;
  /** Carved wooden garden/tiki torches with flickering flames planted around the meadow clearing ("torches", "tiki torches"). */
  torches?: boolean;
  /** Interactive flower-draped wooden rope swing hanging from a sturdy side oak bough ("tree swing", "rope swing"). */
  swing?: boolean;
  /** Carved heart with sender/recipient initials etched right into the oak bark ("carved heart", "carved initials"). */
  carvedHeart?: boolean;
  /** Optional explicit initials written in the prompt (e.g. "carved heart J + M" -> "J ♥ M"). */
  carvedText?: string;
  /** Japanese Tanabata wish ribbons / tanzaku strips fluttering from the boughs ("wish ribbons", "tanabata", "tanzaku"). */
  wishRibbons?: boolean;
  /** Cascading wisteria / glowing willow flower vines draping down from the canopy ("wisteria", "hanging vines", "glowing vines"). */
  wisteria?: boolean;
  /** Glass furin wind chimes & crystal suncatcher prisms dangling from the boughs ("wind chimes", "furin", "suncatchers"). */
  windChimes?: boolean;
  /** Hanging glass mason jars glowing with swirling tiny fireflies ("mason jars", "firefly jars"). */
  fireflyJars?: boolean;
  /** Cozy under-tree picnic blanket with throw pillows, wicker basket & glowing candles ("under-tree picnic", "picnic"). */
  picnic?: boolean;
  /** Storybook stone-ringed campfire with crackling flames & rising embers beside the roots ("campfire", "bonfire"). */
  campfire?: boolean;
  /** Mossy stepping-stone path lined with tiny glowing fairy mushrooms leading to the oak ("stepping stones", "glowing mushrooms"). */
  stonePath?: boolean;
  /** Soft volumetric sunbeams / god rays slanting down through the lacy oak canopy ("sunbeams", "god rays"). */
  sunbeams?: boolean;
}
export type Mood = "tender" | "apology" | "longing" | "passion" | "joy" | "gratitude" | "serene";
export type Shade = "deep" | "true" | "soft";
export { christmasDioramas };
export type { SpectrumMode };
export type { Burst, ChristmasDioramaId, CinemaLook, CreatureKind, Effect, Filler, FlowerForm, GiftProp, Move, Present, Sky, Style, Surface, Tie, VaseStyle, Weather, WrapPattern, WrapShape };
/** The characters that come when named. Snowman, Jirachi, and Bulbasaur are staged the way the robots are (the same creature kind, "robot"). */
export type Robot = "WALL-E" | "EVE" | "Snowman" | "Jirachi" | "Bulbasaur";
/**
 * Where each named character stands, from the middle of their stage (x to the viewer's right, z toward the viewer),
 * and the room each needs. One alone stands in the middle; two take the left and right places; three or more stand
 * in a clean balanced row. Shared by the 3D cast, the arrangements that leave them a clearing, and the tests.
 */
export function castPlaces(cast: Robot[]): { who: Robot; x: number; z: number; r: number }[] {
  const order: Robot[] = ["WALL-E", "EVE", "Snowman", "Jirachi", "Bulbasaur"], here = order.filter(r => cast.includes(r));
  if (here.length === 1) return [{ who: here[0], x: 0, z: 0, r: 0.42 }];
  const left = { x: -0.62, z: -0.12, r: 0.42 }, right = { x: 0.45, z: 0.1, r: 0.38 };
  if (here.length === 2) return [{ who: here[0], ...left }, { who: here[1], ...right }];
  if (here.length === 3) {
    return [{ who: here[0], ...left }, { who: here[1], ...right }, { who: here[2], x: 1.4, z: -0.06, r: 0.4 }];
  }
  const base = [
    { who: here[0], ...left },
    { who: here[1], ...right },
    { who: here[2], x: 1.38, z: -0.06, r: 0.4 },
    { who: here[3], x: -1.48, z: -0.04, r: 0.4 },
  ];
  if (here.length >= 5) base.push({ who: here[4], x: 2.18, z: -0.1, r: 0.4 });
  return base;
}
/**
 * Snowman, Jirachi, or Bulbasaur on their own beside a vase, a box or a bouquet on its stand stands to one side of it (in front
 * of glass they'd look as if they were inside it): how far from the cast's usual place. Null where they stand normally.
 */
export function standAside(spec: Pick<FlowerSpec, "creatures" | "bare" | "setting">): { x: number; z: number } | null {
  const cast = spec.creatures.filter(c => c.kind === "robot");
  const aside: Setting[] = ["vase", "flowerbox", "heartbox", "bouquet", "photobouquet", "conebouquet", "conecup", "single", "spray"];
  return cast.length === 1 && (cast[0].species === "Snowman" || cast[0].species === "Jirachi" || cast[0].species === "Bulbasaur") && !spec.bare && aside.includes(spec.setting) ? { x: 0.52, z: -0.1 } : null;
}
/** Something one robot does, e.g. EVE flying. */
export type RobotMove = { robot: Robot; move: Move };

/** Per-character held flower(s) or bouquet when multiple characters each hold their own items. */
export type CharacterHold = {
  robot: Robot;
  carry: "single" | "pair" | "bunch";
  flowerIdx: number;
  flower2Idx?: number;
  color?: ColorName;
  color2?: ColorName;
  count?: number;
};

/**
 * form: the flower's own head shape, when it only borrows `kind`'s stem and staging (a hydrangea on a peony's).
 * color: the color the flower is by nature (a dahlia is red); colors: the ones the prompt gave it ("red and pink roses").
 */
export type FlowerEntry = { kind: FlowerKind; name: [string, string]; color?: ColorName; colors?: ColorName[]; form?: FlowerForm };
/** tint: a color named right before the creature ("red butterfly"), which belongs to it rather than the flowers. */
/** How big a character is asked to be: small, its usual medium, or large (as tall as the flowers, a bouquet's height). */
export type CreatureSize = "small" | "medium" | "large";
/** Characters a size can be said of: the cats and the blocky people. */
export const sizedKinds: CreatureKind[] = ["cat", "blocky"];
/** `feeling`: how a blocky person feels, said right beside them ("a shy blocky girl", "a blocky boy <3"): it shows on their face. */
/** Together, for a blocky couple (or any two blocky people). */
export type PairAct = "hands" | "hug" | "kiss" | "dance" | "propose";
/** The words for each, most telling first: a proposal over a hug, a hug over a kiss, a kiss over a dance. */
const pairWords: [PairAct, RegExp][] = [
  ["propose", /\b(propos\w*|marry me|on one knee|engaged|engagement|asks? (her|him) to marry)\b/],
  ["hug", /\b(hug|hugs|hugging|hugged|cuddl\w*|embrac\w*)\b/],
  ["kiss", /\b(kiss|kisses|kissing|kissed|smooch\w*|peck on the cheek)\b/],
  ["dance", /\b(danc\w*|waltz\w*|swaying together)\b/],
  ["hands", /\b(holding hands|hold hands|holds hands|hand in hand|hand-in-hand|hands held)\b/],
];

export type Creature = { kind: CreatureKind; species: string; color: string; count: number; tint?: ColorName; size?: CreatureSize; feeling?: Move };

export type FogKind = "mist" | "fog" | "smoke" | "dryice";

export const petalFinishes = ["broken", "flame", "autumn", "kintsugi", "frosted", "galaxy", "marbled", "pressed", "randomized"] as const;
export type PetalFinish = typeof petalFinishes[number];

export type FlowerSpec = {
  flowers: FlowerEntry[];
  kinds: FlowerKind[];
  colors: ColorName[];
  colorful: boolean;
  shade: Shade;
  setting: Setting;
  count: number;
  mood: Mood;
  sky: Sky;
  weather: Weather[];
  effects: Effect[];
  creatures: Creature[];
  flowing: boolean;
  seed: number;
  /** Only characters were named (no place, no number): no arrangement is grown, the characters are the scene. */
  bare?: boolean;
  /** Which robot holds a single small flower. */
  holder?: Robot;
  /** Which of `flowers` that is, when it isn't the first ("pink tulips, WALL-E giving EVE a rose"). */
  held?: number;
  /**
   * What a character holds, when it's more than one stem: "bunch" is a little hand-tied bouquet of `count` flowers,
   * while "pair" is two individual stems held one in each of Bulbasaur's vines.
   */
  carry?: "bunch" | "pair";
  /** Per-character held flowers/bouquets when 2+ characters are each told to hold something. */
  holds?: CharacterHold[];
  /** the snowman's own little snow cloud, snowing just on him ("his personal flurry", "the snowman in summer"). */
  flurry?: true;
  /** What the robots do, in the order the prompt says it. */
  moves?: RobotMove[];
  /** What two blocky people do together: hold hands, hug, kiss (on the cheek), slow dance, or he proposes on one knee. */
  pair?: PairAct;
  /** The bouquet's wrapping paper and ribbon, when the prompt colors them ("black wrapping", "gold ribbon"). */
  wrap?: Trim;
  ribbon?: Trim;
  /**
   * The paper's print or film ("pink gingham", "polka dot paper", "frosted wrap", "clear cellophane"). Its color is `wrap`
   * (unnamed, the flowers' own); `wrapAccent` is a second color said with it ("navy and gold stripes"), white if none.
   */
  pattern?: WrapPattern;
  wrapAccent?: Trim;
  /**
   * A hand-tied bouquet's shape: tall and slim, laid down on its side, the flared Korean wrap, diamond-folded sheets, a
   * petite paper cone, or gathered paper with a skirt. Unset is the classic round, open bouquet.
   */
  wrapShape?: WrapShape;
  /** Its paper carries on down over the stems below the tie (asked for, or part of the flared, diamond and gathered shapes). */
  sleeve?: true;
  /**
   * Stood in a photo studio, against a plain wall that curves down into the floor, the way florists photograph a bouquet:
   * asked for ("against a pink wall", "a pastel backdrop"), or whenever a hand-tied bouquet is dressed in one of the
   * florist styles (a print, a film, a shape, a sleeve). `color`: the wall's color when said, else one that sets off the
   * flowers. Only by day, in clear weather.
   */
  studio?: { color?: Trim };
  /**
   * A real place the flowers are set down in: a wooden table, a marble café table, the bed, a sunny window sill, a picnic
   * blanket, the beach, a garden bench. A bouquet lies on it (one of the standing shapes stands), a vase stands on it.
   * Only for a hand-tied bouquet or a vase.
   */
  surface?: Surface;
  /** What fills between the flowers instead of baby's breath: only greenery, or eucalyptus. */
  filler?: Filler;
  /** How the bouquet is tied, when not with the usual satin bow: a ribbon with long trailing tails, or twine. */
  tie?: Tie;
  /**
   * Gifts given with the flowers, in the order said, each in the color said with it ("pink macarons", "a white teddy
   * bear"): a heart box of chocolates, chocolate strawberries, macarons, a teddy bear, candles, a love letter, a ring box,
   * champagne for two, balloons, a cake, perfume. They stand on the floor in front of the flowers.
   */
  gifts?: { kind: GiftProp; color?: Trim }[];
  /** The gift arrives in a box that pops open ("unboxing", "a surprise box"). Only when the prompt asks for it. */
  unbox?: true;
  /**
   * The gift is a pop-up paper book ("in a pop-up book", "a paper diorama"): a little drawn paper room unfolds as it
   * opens, the flowers and gifts standing in it. Not for flowers growing outdoors (a pond, a meadow, a waterfall).
   */
  popup?: true;
  /**
   * The pop-up book's room is real 3D furniture in mesh toon (a bed, a desk and chair, a plant, a lamp, a window with
   * curtains, a shelf), a little cutaway dollhouse room, instead of a drawing ("a toon room", "a dollhouse", or the
   * pop-up book said with mesh toon). Its flowers are drawn in clean mesh toon too.
   */
  room?: true;
  /**
   * The box's own colors, when said with it: "a red gift box" (red paper), "a black and gold surprise box" (black
   * paper, gold ribbon), "a surprise box in lavender". A box with none dresses as the wrapping and ribbon, else the scene.
   */
  box?: { paper: Trim; ribbon?: Trim };
  /** What bursts out as the gift appears ("an explosion of petals", "confetti"). A box always bursts with something. */
  bursts?: Burst[];
  /**
   * Colors said for a burst ("an explosion of pink flower", "gold confetti", "a pink explosion"): they color what
   * bursts, not the flowers. A burst with none uses the flowers' own colors (petals) or its usual mix.
   */
  burstTints?: { burst: Burst; name: string; hex: string }[];
  /**
   * The prompt talks about photos ("our photos", "a heart of photos"), and how to arrange them when it says. Only a gift
   * with photos shows a collage; this just picks its layout.
   */
  collage?: { layout?: CollageLayout };
  /** How the scene is drawn: "toon" is mesh toon, "vangogh" is WebGPU impasto canvas. Unset is the usual lifelike look. */
  style?: Style;
  /** Vase material style when `setting === "vase"`: crystal glass (default), Van Gogh two-tone ceramic, or tactile woven cotton/linen cloth. */
  vaseStyle?: VaseStyle;
  /** Optional custom tint hex for cotton/cloth or ceramic vases ("blush cotton vase", "sage linen vase", "blue ceramic vase"). */
  vaseColor?: string;
  /** Optional SceneGraph2_1–2_5 multi-spectrum 4-slice quadrant pipeline OR any of its 20 individual aesthetic looks. */
  spectrum?: SpectrumMode;
  /** Optional cinematic camera & photographic post-processing look: golden sunflare bokeh, 35mm film grain, or moody editorial LUT. */
  cinema?: CinemaLook;
  /**
   * The Christmas gift's design (always set on the christmas setting). Its flowers are only the ones the prompt asks
   * for: with none named, `count` is 0 and the present stands alone on its snowy plate.
   */
  present?: Present;
  /** Under the sea: the color the fish were asked in ("pink fish"), else the blues and aquas they come in. */
  fish?: ColorName;
  /** Two flowers whose arching stems curve outward and kiss bloom-to-bloom to form a living botanical heart (♡). */
  heartStems?: true;
  /** Festive Christmas attire & cozy display props for WALL-E and EVE (Santa hats, cotton-trimmed velvet capes, stockings & mini tree). */
  robotFestive?: { hat: boolean; cape: boolean; display: boolean };
  /** One of the 12 Low-Poly Christmas Dioramas (always set when `setting === "diorama"`). */
  diorama?: ChristmasDioramaId;
  /** Botanical 3D Holiday Tree Designer ("Pineprint"-style instanced conifer, sculpted ornaments, lights & Christmas houses world). */
  holidayTree?: HolidayTreeSpec;
  /** Photorealistic centerpiece 3D English Oak Tree (@thebuggeddev) in a vast flower-filled meadow/planet (oak, sakura, autumn, winter, spring, or any color). */
  heroTree?: HeroTreeSpec;
  /** Optional flying 3D Papercraft Santa & Reindeer Sleigh soaring overhead in compatible outdoor scenes (WALL-E & EVE, meadows, snowy fields, outdoor Christmas dioramas). */
  santaSleigh?: true;
  /** Preferred solo character silhouette inside `papercraftCozyHome` when a girl/woman is explicitly requested. */
  homeGender?: "girl" | "boy";
  /** Optional fluorescent/neon petal glow override hex (e.g. `#36ff8c` for fluorescent green flowers, `#ff2854` for fluorescent red roses). */
  fluorescent?: string;
  /** When true, each flower preserves & supercharges its OWN true petal color (e.g. red roses stay red while companion wildflowers keep their own hues). */
  fluorescentSelf?: true;
  /** Explicit color requested for the aurora borealis / northern lights (e.g. "green aurora borealis", "red aurora borealis"), independent of the flowers' own colors. */
  auroraColor?: AuroraColor;
  /** Post-processing volumetric 3D cloud/smoke fog configuration (mist, rolling cloud fog, billowing smoke, or low dry ice) with optional user-specified tint hex. */
  fog?: { kind: FogKind; color?: string };
  /** Global procedural artistic petal texture finish applied across every bloom, single flower, bouquet & plucked petal. */
  petalFinish?: PetalFinish;
  /** Optional interactive top-down botanical meadow spelling a custom name, date, or short sentence in real 3D flowers. */
  meadowText?: MeadowTextSpec;
};

/** A wrapping or ribbon color: the words used for it, its color, and whether it should shine like metal. */
export type Trim = { name: string; hex: string; metallic: boolean };

/** The held flower's color: as named, or a red rose by default. */
export function heldColor(spec: FlowerSpec): ColorName {
  if (spec.held) {
    const entry = spec.flowers[spec.held];
    return !entry.colors?.length && !entry.color && entry.kind === "rose" ? "red" : colorFor(spec, entry.kind, 0, entry);
  }
  const kind = spec.kinds[0];
  const named = spec.colors.length > 0 || spec.colorful || Boolean(spec.flowers[0]?.color);
  return !named && kind === "rose" ? "red" : colorFor(spec, kind, 0);
}

/** The color the scene dresses itself in (sky, tissue, ribbon): the first flower's. None for white flowers or a mixed bunch. */
export function themeColor(spec: FlowerSpec): Exclude<ColorName, "white"> | undefined {
  if (spec.colorful && !spec.colors.length) return undefined;
  const color = colorFor(spec, spec.kinds[0], 0);
  return color === "white" ? undefined : color;
}

export type Tone = { base: string; body: string; edge: string; vein: string; sheen: string };

const numberWords: Record<string, number> = {
  one: 1, single: 1, two: 2, double: 2, duo: 2, three: 3, triple: 3, trio: 3, four: 4, five: 5, cluster: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, dozen: 12, fifteen: 15, twenty: 20, hundred: 99, pair: 2, couple: 2, few: 3, several: 5, many: 15,
};
// Numbers only count flowers: "two hearts" or "three birds" must not change how many roses grow.
const countable = `(?:${[...flowerWords().sort((a, b) => b.length - a.length), "flowers?", "stems?", "blooms?", "buds?"].join("|")})`;
const countPattern = new RegExp(`\\b(two dozen|half a dozen|a dozen|a pair of|a couple of|a few|\\d{1,3}|${Object.keys(numberWords).join("|")})\\b(?:\\s+[\\w'-]+){0,3}?\\s+${countable}\\b`);
/** Words for a character's size. */
const sizeWords: Record<string, CreatureSize> = {
  tiny: "small", small: "small", little: "small", mini: "small", petite: "small", wee: "small", baby: "small",
  medium: "medium", regular: "medium", normal: "medium", average: "medium", midsize: "medium", "mid-size": "medium", "mid-sized": "medium", "medium-sized": "medium",
  big: "large", large: "large", giant: "large", huge: "large", tall: "large", jumbo: "large", oversized: "large", "life-size": "large", "life-sized": "large", "bouquet-sized": "large", "bouquet-size": "large", "flower-sized": "large", "full-size": "large", "full-sized": "large",
};
const sizeLabels: Record<CreatureSize, string> = { small: "small", medium: "medium", large: "big" };
const pluralCreature: Record<CreatureKind, number> = { toad: 2, bird: 3, butterfly: 3, koi: 3, cat: 2, robot: 1, blocky: 2 };
// The named characters, in the order they're always listed. "robots" or "robot couple" means WALL-E and EVE.
const robotPair: Creature[] = [
  { kind: "robot", species: "WALL-E", color: "#d9a521", count: 1 },
  { kind: "robot", species: "EVE", color: "#f4f6f8", count: 1 },
  { kind: "robot", species: "Snowman", color: "#f4f8fb", count: 1 },
  { kind: "robot", species: "Jirachi", color: "#f6e388", count: 1 },
  { kind: "robot", species: "Bulbasaur", color: "#57b99c", count: 1 },
];

export const occasionMoods: Record<string, Mood> = {
  "I’m sorry": "apology", "I miss you": "longing", "Let’s celebrate": "joy", "A little encouragement": "gratitude", "Just because": "tender",
  "I love you": "passion", "Thank you": "gratitude", "Happy birthday": "joy", "Happy anniversary": "passion", "Get well soon": "serene", "Good night": "serene",
  "Happy monthsary": "passion", "Happy Valentine’s Day": "passion", "Happy Mother’s Day": "gratitude", "Happy Father’s Day": "gratitude", "Congratulations": "joy",
  "Happy graduation": "joy", "Welcome, little one": "tender", "Happy wedding day": "joy", "Merry Christmas": "joy", "Happy New Year": "joy",
  "Thinking of you": "serene", "Good luck": "gratitude", "Farewell": "longing",
};
const moodPriority: Mood[] = ["apology", "longing", "passion", "gratitude", "joy", "serene"];

const defaultColor: Record<FlowerKind, ColorName> = {
  rose: "pink", peony: "pink", tulip: "red", lotus: "pink", sunflower: "yellow", daisy: "white", lily: "white",
};
const accents: ColorName[] = ["pink", "yellow", "orange", "lavender", "white", "blue"];
// The moonlit pond has one flower of its own; the little ones around it come with the photos, one for each.
const defaultCount: Record<Setting, number> = { bouquet: 15, vase: 7, pond: 5, single: 1, spray: 3, waterfall: 5, meadow: 11, meadowtext: 12, moonpond: 1, photobouquet: 12, conebouquet: 15, conecup: 5, flowerbox: 19, heartbox: 24, christmas: 5, diorama: 5, holidaytree: 6, underwater: 12, lanternhill: 15, portrait: 1 };
const countRange: Record<Setting, [number, number]> = { bouquet: [3, 21], vase: [1, 15], pond: [1, 9], single: [1, 1], spray: [2, 6], waterfall: [1, 9], meadow: [1, 24], meadowtext: [4, 24], moonpond: [1, 1], photobouquet: [3, 21], conebouquet: [3, 21], conecup: [1, 9], flowerbox: [7, 37], heartbox: [9, 40], christmas: [1, 9], diorama: [1, 9], holidaytree: [1, 10], underwater: [1, 21], lanternhill: [1, 24], portrait: [1, 7] };
const settingPriority: Setting[] = ["underwater", "holidaytree", "diorama", "christmas", "photobouquet", "conecup", "conebouquet", "heartbox", "flowerbox", "lanternhill", "moonpond", "waterfall", "pond", "meadow", "portrait", "spray", "single", "vase", "bouquet"];
/** Words that may sit between a color and its flower without breaking the link: "pink and red roses", "a few soft white tulips". */
const colorJoiners = new Set(["and", "or", "n", "a", "an", "few", "some", "little", "small", "big", "tiny", "bright", "pale", "light", "pastel", "fresh", "lovely", "beautiful", "pretty", "long", "stemmed", "garden", "wild"]);

/** How each color word looks as paper or satin. Words not listed fall back to their flower color's tone. */
const trimHex: Record<string, string> = {
  black: "#1d1c1f", "jet black": "#141316", onyx: "#18171a", ebony: "#221e1c", noir: "#151416",
  gray: "#8a8d93", grey: "#8a8d93", charcoal: "#3b3d42", slate: "#5d6572", graphite: "#45474c", smoke: "#9a9ea6", smoky: "#9a9ea6",
  brown: "#7a5232", kraft: "#b48c5e", chocolate: "#4e3122", mocha: "#7b5a45", coffee: "#6f4e37", caramel: "#b07a3e", tan: "#c9a77c",
  beige: "#dccbb0", nude: "#e3c3ac", taupe: "#8f7f73", sand: "#d8c39d", latte: "#c8a98a",
  green: "#4f7d4a", emerald: "#2f7a55", sage: "#9cae8c", mint: "#b9e3cc", olive: "#727a3c", "forest green": "#2d4f32", jade: "#3f9b7a", pistachio: "#b7cf8f",
  gold: "#c9a24a", golden: "#c9a24a", silver: "#b9bdc4", "rose gold": "#d4a08f", champagne: "#e8d6b3", copper: "#b5693c",
  navy: "#1d3765", "midnight blue": "#1b2a4d", burgundy: "#6e1424", wine: "#6e1a2c", maroon: "#6a1626", plum: "#5b2f53",
  white: "#fbfbf8", ivory: "#f3efe6", cream: "#efe6d2", pearl: "#f1eee8", "snow white": "#ffffff",
  red: "#b3202d", crimson: "#9e1830", scarlet: "#c42430", pink: "#ef9db0", blush: "#f2c7cf", "baby pink": "#f6cfd8", "dusty pink": "#d9a3ad",
  "hot pink": "#e2457f", fuchsia: "#c8337a", magenta: "#b8327a", blue: "#4f78c4", "baby blue": "#bcd5ef", "sky blue": "#9cc5ea",
  "powder blue": "#c3d7ec", teal: "#2e7f86", turquoise: "#3fb8b0", lavender: "#c9b7e2", lilac: "#c8a9d9", purple: "#6c4a9a", violet: "#7d55b0",
  yellow: "#f2cf55", lemon: "#f4e27a", orange: "#ec8a48", peach: "#f6bb98", coral: "#ee7f6c",
};
const metallicTrims = new Set(["gold", "golden", "silver", "rose gold", "champagne", "copper"]);

function trimOf(word: string, concept: { group: string; id?: string }, shade?: string): Trim {
  let hex = trimHex[word] ?? (concept.group === "color" ? tones[concept.id as ColorName].body : "#8a8d93");
  if (shade === "deep") hex = mix(hex, "#14090c", 0.3);
  if (shade === "soft") hex = mix(hex, "#ffffff", 0.4);
  return { name: word, hex, metallic: metallicTrims.has(word) };
}

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function detectMeadowTextSpec(rawPrompt: string, fallbackName?: string): MeadowTextSpec | undefined {
  const prompt = rawPrompt.trim();
  if (!prompt) return undefined;
  const lower = prompt.toLowerCase();

  const mix: MeadowTextMix =
    /\bblue\s*fescue\b/i.test(lower) ? "blueFescue" :
    /\bautumn\s*sedge\b|\bsedge\s+meadow\b/i.test(lower) ? "autumnSedge" :
    /\bfoxtail\b/i.test(lower) ? "foxtail" :
    /\bclover\b/i.test(lower) ? "clover" :
    "wild";

  const withPhotos = /\b(?:with\s+(?:our\s+|my\s+|some\s+|polaroid\s+|photo\s+)?(?:photos?|polaroids?|pictures?|memories)|polaroid\s+photos?|photo\s+memories)\b/i.test(lower);
  const photoFlag = withPhotos ? { withPhotos: true } : {};

  const stripModifiers = (s: string) =>
    s
      .replace(/^[\s"'“”‘’:,—–-]+|[\s"'“”‘’:,—–-]+$/g, "")
      .replace(/\s+(?:with\s+(?:broken|flame|autumn|kintsugi|frosted|galaxy|marbled|pressed|random(?:ized)?|our\s+photos?|my\s+photos?|polaroid\s+photos?|photo\s+memories|photos?|polaroids?|pictures?|memories).*|in\s+(?:a\s+)?(?:wild\s+meadow|clover|blue\s+fescue|foxtail|autumn\s+sedge|flowers|blooms).*|on\s+(?:a\s+)?(?:wild\s+meadow|clover|blue\s+fescue|foxtail|autumn\s+sedge|grass|meadow).*|at\s+(?:night|sunset|dawn|dusk|midnight).*|by\s+moonlight.*)$/i, "")
      .replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/g, "")
      .trim()
      .slice(0, 64);

  const hasMeadowTextCue =
    /\b(?:flower\s*(?:letters?|text|words?|name|typography|writing|spelling)|blooming\s*(?:name|letters?|words?|text)|name\s+in\s+flowers|words?\s+in\s+flowers|sentence\s+in\s+flowers|message\s+in\s+flowers|spell(?:ing|ed)?|in\s+flowers\b|blue\s*fescue|autumn\s*sedge|foxtail\s+meadow|clover\s+meadow)\b/i.test(lower);

  const quoted = prompt.match(/["“]([^"”]{1,64})["”]/);
  if (quoted && hasMeadowTextCue) {
    const clean = stripModifiers(quoted[1]);
    if (clean) return { text: clean, mix, ...photoFlag };
  }

  const spellMatch = prompt.match(/\b(?:spell(?:ing|ed)?|writ(?:e|ing|ten)\s+(?:out\s+)?|saying)\s+["“']?([^"”'\n]+?)(?:["”']|$)/i);
  if (spellMatch) {
    const clean = stripModifiers(spellMatch[1]);
    if (clean && !/^(?:her|his|their|my|your|a|the)?\s*(?:lover'?s?\s+)?name$/i.test(clean)) {
      return { text: clean, mix, ...photoFlag };
    }
    return { text: (fallbackName || "").trim() || "2027", mix, usesRecipient: true, ...photoFlag };
  }

  const inFlowersMatch = prompt.match(/^(.{1,64}?)\s+in\s+(?:3d\s+)?flowers\b/i);
  if (inFlowersMatch) {
    const rawCandidate = stripModifiers(inFlowersMatch[1]);
    if (/^(?:her|his|their|my|your|a|the)?\s*(?:lover'?s?\s+)?(?:name|word|words|message|sentence)$/i.test(rawCandidate)) {
      return { text: (fallbackName || "").trim() || "2027", mix, usesRecipient: true, ...photoFlag };
    }
    const isSceneCharacter = /\b(?:wall-?e|eve|snowman|bulbasaur|jirachi|cat|kitten|dog|puppy|bunny|bear|couple|girl|boy|bouquet|vase|box|basket|tree|oak|pond|field|meadow|beach)\b/i.test(rawCandidate);
    if (rawCandidate && !isSceneCharacter) {
      return { text: rawCandidate, mix, ...photoFlag };
    }
  }

  if (/\b(?:flower\s*(?:letters?|text|typography|name)|blooming\s*(?:name|letters?|words?)|name\s+in\s+flowers|words?\s+in\s+flowers|message\s+in\s+flowers|sentence\s+in\s+flowers)\b/i.test(lower)) {
    return { text: (fallbackName || "").trim() || "2027", mix, usesRecipient: true, ...photoFlag };
  }

  return undefined;
}

export function flowerSpec(prompt: string, occasion?: string, fallbackName?: string): FlowerSpec {
  const text = ` ${prompt.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ")} `;
  const matches = readConcepts(prompt);

  const flowers: FlowerEntry[] = [];
  const colors: ColorName[] = [], weather = new Set<Weather>(), effects = new Set<Effect>(), settings = new Set<Setting>(), moods = new Set<Mood>();
  const creatures = new Map<string, Creature>();
  let colorful = false, deep = false, soft = false, flowing = false;
  let sky: Sky | undefined, impliedSky: Sky | undefined;

  const tokens = tokenize(prompt), breaks = commaBreaks(prompt);
  /** Whether the words from token `from` up to `to` read on as one phrase: no comma, and no "with" or "and" between. */
  const readsOn = (from: number, to: number) => !tokens.slice(from, to).some(t => t === "with" || t === "and") && ![...breaks].some(b => b > from && b <= to);
  const numberAt = (i: number) => {
    // (Never across "with" or "and": "a blocky couple with koi" isn't a couple of koi.)
    for (const t of tokens[i - 1] === "with" || tokens[i - 1] === "and" ? [] : [tokens[i - 1], tokens[i - 2]]) {
      if (t && /^\d{1,2}$/.test(t)) return Number(t);
      if (t && numberWords[t] && t !== "many") return numberWords[t];
    }
    return undefined;
  };
  /**
   * A size said with a character: right before it ("a big cat", "two tiny blocky knights", "a medium sized kitten"), or
   * after it as the flowers' size ("a blocky boy as tall as the bouquet", "a cat the same size as the flowers").
   */
  const sizeAt = (at: number, length: number): CreatureSize | undefined => {
    for (let k = 1; k <= 4; k++) {
      const t = tokens[at - k];
      if (!t || t === "with" || t === "and" || [...breaks].some(b => b > at - k && b <= at)) break;
      if ((t === "size" || t === "sized") && ["life", "bouquet", "flower", "flowers", "full"].includes(tokens[at - k - 1] ?? "")) return "large";
      if (sizeWords[t]) return sizeWords[t];
    }
    return sizedAfter(at, length) ? "large" : undefined;
  };
  /** How many words after a character say it's the flowers' size ("as tall as the bouquet"), or 0. */
  const sizedAfter = (at: number, length: number) => {
    const after = tokens.slice(at + length, at + length + 7).join(" ");
    const said = /^(?:that is |who is |is )?(?:as (?:big|tall|large|high) as|(?:the )?same (?:size|height) as)(?: the| their| those| these)? (?:bouquet|flowers?|vase|roses?)(?![a-z])|^(?:bouquet|flower)[- ]sized?(?![a-z])/.exec(after);
    return said ? said[0].split(" ").length : 0;
  };
  // A color word right before a creature ("red butterfly", "deep blue bird") describes that creature, not the flowers.
  const owned = new Map<number, ColorName>(); // match index of the creature → its color
  const claimed = new Set<number>();          // match indexes of color words used that way
  matches.forEach((m, i) => {
    if (m.concept.group !== "creature" || m.concept.kind === "robot") return;
    for (let j = i - 1; j >= 0 && m.at - matches[j].at <= 3; j--) {
      const prev = matches[j].concept;
      // ("pink gingham with butterflies", "champagne, butterflies": the color is the paper's, or the drink.)
      if (!readsOn(matches[j].at + matches[j].text.split(" ").length, m.at)) break;
      if (prev.group === "shade" || (prev.group === "wrapping" && prev.part === "pattern")) continue; // "an orange striped cat"
      if (prev.group === "color") { owned.set(i, prev.id); claimed.add(j); }
      break;
    }
  });
  // The bouquet a character is sized against ("a blocky boy as tall as the bouquet") is that comparison, not a place asked for.
  matches.forEach((m, i) => {
    if (m.concept.group !== "creature") return;
    const length = m.text.split(" ").length, reach = sizedAfter(m.at, length);
    if (reach) matches.forEach((x, j) => { if (j > i && x.at >= m.at + length && x.at < m.at + length + reach && x.concept.group === "setting") claimed.add(j); });
  });
  // A color right before the wrapping or ribbon ("black wrapping", "deep red ribbon"), or just after it ("ribbon in
  // gold"), colors that instead of the flowers.
  const trims: { wrap?: Trim; ribbon?: Trim; backdrop?: Trim } = {};
  /** Colors the wrap or ribbon (or the studio wall) named at `i` from the color before it (or, `after`, just after it), if `allow`ed. */
  const dress = (i: number, id: "wrap" | "ribbon" | "backdrop", allow: (j: number) => boolean = () => true, after = true) => {
    const m = matches[i];
    const take = (j: number, shadeAt?: number) => {
      // A shade right before the color belongs to it too: "soft pink tissue", "deep red bow".
      if (shadeAt === undefined && matches[j - 1]?.concept.group === "shade" && matches[j].at - matches[j - 1].at === 1) shadeAt = j - 1;
      claimed.add(j);
      if (shadeAt !== undefined) claimed.add(shadeAt);
      const shade = shadeAt !== undefined ? matches[shadeAt] : undefined;
      const trim = trimOf(matches[j].text, matches[j].concept as { group: string; id?: string }, shade?.concept.group === "shade" ? shade.concept.id : undefined);
      trims[id] = shade ? { ...trim, name: `${shade.text} ${trim.name}` } : trim;
    };
    let shadeAt: number | undefined;
    for (let j = i - 1; j >= 0 && m.at - matches[j].at <= 3; j--) {
      const prev = matches[j].concept;
      if (prev.group === "shade") { shadeAt ??= j; continue; }
      if (prev.group === "wrapping") continue; // "pink gingham wrap", "a gold long ribbon": the print is the paper's
      if ((prev.group === "color" || prev.group === "hue") && !claimed.has(j) && allow(j)) take(j, shadeAt);
      break;
    }
    const next = matches[i + 1];
    if (after && !trims[id] && next && (next.concept.group === "color" || next.concept.group === "hue") && next.at - m.at === 2 && ["in", "of", "colored", "coloured"].includes(tokens[m.at + 1])) take(i + 1);
    // Kraft paper is a color in itself.
    if (!trims[id] && id === "wrap" && m.text.includes("kraft")) trims.wrap = { ...trimOf("kraft", { group: "hue" }), name: "kraft" };
  };
  // A print is the paper, and twine (or a long ribbon) the ribbon: a color said with one dresses it. A print said with two
  // colors takes both ("red and white gingham", "navy and gold stripes"): the first that isn't white is the paper's own,
  // the other, if it isn't white, its second color.
  let wrapAccent: Trim | undefined;
  const giftColors = new Map<number, Trim>();
  const printColors = (i: number) => {
    const run: number[] = [];
    let start = matches[i].at;
    for (let j = i - 1; j >= 0 && !claimed.has(j); j--) {
      const prev = matches[j];
      if (!["color", "hue", "shade"].includes(prev.concept.group)) break;
      if (!tokens.slice(prev.at + prev.text.split(" ").length, start).every(t => colorJoiners.has(t))) break;
      if (prev.concept.group !== "shade") run.unshift(j);
      start = prev.at;
    }
    if (run.length < 2) return false;
    const trimAt = (j: number) => {
      const shade = matches[j - 1]?.concept.group === "shade" && matches[j].at - matches[j - 1].at === 1 ? matches[j - 1] : undefined;
      const trim = trimOf(matches[j].text, matches[j].concept as { group: string; id?: string }, shade?.concept.group === "shade" ? shade.concept.id : undefined);
      if (shade) claimed.add(j - 1);
      claimed.add(j);
      return shade ? { ...trim, name: `${shade.text} ${trim.name}` } : trim;
    };
    const said = run.slice(0, 2).map(trimAt);
    run.slice(2).forEach(j => claimed.add(j));
    const white = (t: Trim) => /\b(white|ivory|cream|snow white|pearl)$/.test(t.name);
    const own = said.find(t => !white(t)) ?? said[0], other = said.find(t => t !== own);
    trims.wrap = { ...own, name: said.map(t => t.name).join(" & ") };
    if (other && !white(other)) wrapAccent = other;
    return true;
  };
  // "Champagne" on its own, describing nothing after it, is the drink ("roses with champagne"); before a flower or a
  // ribbon it's a color ("champagne roses").
  let bubbly = false;
  matches.forEach((m, i) => {
    if (m.concept.group !== "color" || m.text !== "champagne" || claimed.has(i)) return;
    const next = matches[i + 1];
    // (A place said with its preposition, "champagne in a glass vase", isn't one champagne colors.)
    const placeSaid = next?.concept.group === "setting" && /^(in|on|at|by|beneath|under|inside|over)(?![a-z])/.test(next.text);
    if (next && next.at === m.at + 1 && !breaks.has(next.at) && !placeSaid && ["flower", "accessory", "wrapping", "keepsake", "creature", "setting", "hue", "present"].includes(next.concept.group)) return;
    claimed.add(i); bubbly = true;
  });
  matches.forEach((m, i) => {
    const c = m.concept;
    if (c.group === "accessory") dress(i, c.id);
    else if (c.group === "wrapping" && c.part === "pattern") { if (!trims.wrap && !printColors(i)) dress(i, "wrap"); }
    else if (c.group === "wrapping" && c.part === "tie") dress(i, "ribbon");
    else if (c.group === "wrapping" && c.part === "backdrop") dress(i, "backdrop");
    else if (c.group === "keepsake") {
      // A color right before a gift is the gift's own ("pink macarons", "a white teddy bear", "red heart balloons").
      for (let j = i - 1, start = m.at; j >= 0; j--) {
        const prev = matches[j];
        if (prev.at + prev.text.split(" ").length !== start) break; // (said right before it, nothing between)
        start = prev.at;
        if (prev.concept.group === "shade") continue;
        if ((prev.concept.group === "color" || prev.concept.group === "hue") && !claimed.has(j)) {
          claimed.add(j);
          giftColors.set(i, trimOf(prev.text, prev.concept as { group: string; id?: string }));
        }
        break;
      }
    }
  });
  // "A blue bouquet with a red flower": the bouquet's own color is its wrapping when the flowers are given a color of
  // their own (and a wrap-only color like black or kraft always is). A named wrapping wins.
  matches.forEach((m, i) => {
    // The same for the crafted styles: "a black hat box", "a pink photo bouquet" color the box or the sleeve.
    const crafted = m.concept.group === "setting" && ["photobouquet", "conebouquet", "conecup", "flowerbox", "heartbox"].includes(m.concept.id ?? "");
    if (trims.wrap || m.concept.group !== "setting" || (!crafted && (m.concept.id !== "bouquet" || !/^bouquets?$/.test(m.text)))) return;
    dress(i, "wrap", j => matches[j].concept.group === "hue" || matches.some((x, k) => k !== j && x.concept.group === "color" && !claimed.has(k)), false);
  });
  // A Christmas gift's own colors, said right before it: "a green snowflake gift" (green paper), "a red and gold
  // christmas gift" (red paper, gold ribbon). They dress the present, never the flowers.
  const design = matches.find(m => m.concept.group === "present" && m.concept.id)?.concept as { id?: Present } | undefined;
  const wrapped = wrappedPresents.includes(design?.id ?? "snowflake");
  matches.forEach((m, i) => {
    if (m.concept.group !== "present" || trims.wrap || !wrapped) return;
    const before: number[] = [];
    let start = m.at;
    for (let j = i - 1; j >= 0 && !claimed.has(j); j--) {
      const prev = matches[j];
      if (!["color", "hue", "shade"].includes(prev.concept.group)) break;
      if (!tokens.slice(prev.at + prev.text.split(" ").length, start).every(t => colorJoiners.has(t))) break;
      if (prev.concept.group !== "shade") before.unshift(j);
      start = prev.at;
    }
    before.slice(0, 2).forEach((j, k) => {
      const shade = matches[j - 1]?.concept.group === "shade" && matches[j].at - matches[j - 1].at === 1 ? matches[j - 1] : undefined;
      const trim = trimOf(matches[j].text, matches[j].concept as { group: string; id?: string }, shade?.concept.group === "shade" ? shade.concept.id : undefined);
      const named = shade ? { ...trim, name: `${shade.text} ${trim.name}` } : trim;
      if (k === 0) trims.wrap = named; else trims.ribbon ??= named;
      claimed.add(j);
      if (shade) claimed.add(j - 1);
    });
  });
  // A color said right before a flower belongs to that flower: "red lotus and violet peonies" grows red lotuses and
  // violet peonies, not both in both colors. Only joining words may sit in between ("pink and white roses"), so the
  // pink of "pink cauliflower and red lotus" reaches no flower at all.
  const boundTo = (i: number) => {
    const bound: ColorName[] = [];
    let start = matches[i].at;
    for (let j = i - 1; j >= 0 && !claimed.has(j); j--) {
      const prev = matches[j];
      if (!tokens.slice(prev.at + prev.text.split(" ").length, start).every(t => colorJoiners.has(t))) break;
      if (prev.concept.group === "color") { if (!bound.includes(prev.concept.id)) bound.unshift(prev.concept.id); }
      else if (prev.concept.group !== "shade") break;
      start = prev.at;
    }
    return bound;
  };
  // What bursts out: a burst word's own kind ("confetti", "a burst of hearts"), else the next thing named after it ("an
  // explosion of cherry blossoms" bursts petals, "bursting with little hearts" hearts), else the flowers' own petals. An
  // effect carried by a burst ("an explosion of falling petals") bursts once instead of floating the whole time.
  // Colors said with a burst belong to it, not to the flowers: "a pink explosion", "an explosion of pink flower", "gold
  // confetti", "a shower of red hearts". A color right before a flower still colors that flower ("an explosion of pink
  // peonies" grows pink peonies, and they burst pink).
  let lightString = false;
  const burstKinds = new Set<Burst>();
  const tints: { burst: Burst; name: string; hex: string }[] = [];
  /** The color words (and shades) that run straight up to match `i` from before it, with only joining words between. */
  const colorsBefore = (i: number) => {
    const found: number[] = [];
    let start = matches[i].at;
    for (let j = i - 1; j >= 0 && !claimed.has(j); j--) {
      const prev = matches[j];
      if (prev.concept.group !== "color" && prev.concept.group !== "shade") break;
      if (!tokens.slice(prev.at + prev.text.split(" ").length, start).every(t => colorJoiners.has(t))) break;
      found.unshift(j); start = prev.at;
    }
    return found;
  };
  // The box's own colors: said right before it ("a red gift box", "a black and gold surprise box", "a pink surprise")
  // or right after it ("a gift box in navy", "a box colored lilac"). The first is its paper, a second its ribbon.
  // They color the box, not the flowers: "unboxing a lavender box of sunflowers" still grows yellow sunflowers.
  // Colors written together with nothing between ("mint green", "navy blue") are one color, named in full and shown
  // as the first word says; "red and gold" are two.
  const box: Trim[] = [];
  const dressBox = (said: number[]) => {
    const groups: number[][] = [];
    for (const j of said) {
      const last = groups.at(-1)?.at(-1);
      if (last !== undefined && matches[last].at + matches[last].text.split(" ").length === matches[j].at) groups.at(-1)!.push(j);
      else groups.push([j]);
    }
    for (const group of groups.slice(0, 2)) {
      const j = group[0];
      const shade = matches[j - 1]?.concept.group === "shade" && matches[j].at - matches[j - 1].at === 1 ? matches[j - 1] : undefined;
      const trim = trimOf(matches[j].text, matches[j].concept as { group: string; id?: string }, shade?.concept.group === "shade" ? shade.concept.id : undefined);
      const name = [shade?.text, ...group.map(k => matches[k].text)].filter(Boolean).join(" ");
      box.push({ ...trim, name });
    }
    for (const j of said) { claimed.add(j); if (matches[j - 1]?.concept.group === "shade") claimed.add(j - 1); }
  };
  const isTint = (j: number) => matches[j] && !claimed.has(j) && (matches[j].concept.group === "color" || matches[j].concept.group === "hue");
  matches.forEach((m, i) => {
    if (box.length || m.concept.group !== "unbox" || /^(unbox|open)/.test(m.text)) return; // "unboxing" is the act, not the box
    const before: number[] = [];
    let start = m.at;
    for (let j = i - 1; j >= 0 && !claimed.has(j); j--) {
      const prev = matches[j];
      if (!["color", "hue", "shade"].includes(prev.concept.group)) break;
      if (!tokens.slice(prev.at + prev.text.split(" ").length, start).every(t => colorJoiners.has(t))) break;
      if (prev.concept.group !== "shade") before.unshift(j);
      start = prev.at;
    }
    if (before.length) { dressBox(before); return; }
    const end = m.at + m.text.split(" ").length;
    if (!["in", "colored", "coloured"].includes(tokens[end])) return;
    // "a gift box in red and gold": the colors straight after, with only joining words between.
    const after: number[] = [];
    let j = i + 1, from = end + 1;
    while (j < matches.length) {
      if (matches[j].concept.group === "shade") { j++; continue; }
      if (!isTint(j) || !tokens.slice(from, matches[j].at).every(t => colorJoiners.has(t) || t === "shade" || t === "shades")) break;
      // A color that runs into a flower is the flower's: "a box in pink roses" isn't a pink box.
      if (matches[j + 1]?.concept.group === "flower" && matches[j + 1].at - matches[j].at <= 2) break;
      after.push(j); from = matches[j].at + matches[j].text.split(" ").length; j++;
    }
    if (after.length) dressBox(after);
  });
  /** Gives the color words at these matches to a burst (a shade right before a color goes with it: "deep pink"). */
  const tint = (burst: Burst, at: number[]) => {
    for (const j of at) {
      claimed.add(j);
      if (matches[j].concept.group !== "color") continue;
      const shade = matches[j - 1]?.concept.group === "shade" && matches[j].at - matches[j - 1].at === 1 ? matches[j - 1] : undefined;
      const trim = trimOf(matches[j].text, matches[j].concept as { group: string; id?: string }, shade?.concept.group === "shade" ? shade.concept.id : undefined);
      tints.push({ burst, name: shade ? `${shade.text} ${trim.name}` : trim.name, hex: trim.hex });
    }
  };
  // Some flowers are named for their color (lavender, lilac, violet). Next to a burst, with other flowers named,
  // "lavender flower" is the burst's color, as "lavender tulips" is the tulips' color.
  const otherFlowers = (j: number) => matches.some((x, k) => k !== j && x.concept.group === "flower");
  const colorNamed = (j: number) => {
    const word = /^(\S+) flowers?$/.exec(matches[j].text)?.[1];
    const color = word ? readConcepts(word).find(x => x.concept.group === "color")?.concept : undefined;
    return color?.group === "color" && word ? trimOf(word, color) : undefined;
  };
  matches.forEach((m, i) => {
    if (m.concept.group !== "burst") return;
    const before = colorsBefore(i);
    if (m.concept.id) { burstKinds.add(m.concept.id); tint(m.concept.id, before); return; }
    const prev = matches[i - 1]; // "confetti explosion": the confetti already counts
    if (prev && m.at - prev.at <= 2 && prev.concept.group === "burst" && prev.concept.id) return;
    let kind: Burst | null = "petals";
    const after: number[] = [];
    let ownColors = false;
    for (let j = i + 1; j < matches.length && matches[j].at - m.at <= 5; j++) {
      const next = matches[j].concept;
      if (next.group === "color" || next.group === "shade") { after.push(j); continue; }
      if (next.group === "flower") {
        const asColor = otherFlowers(j) ? colorNamed(j) : undefined;
        if (asColor) { claimed.add(j); tints.push({ burst: "petals", name: asColor.name, hex: asColor.hex }); }
        else ownColors = true; // "an explosion of pink peonies": pink is the peonies'
        break;
      }
      if (next.group === "burst") { if (next.id) { tint(next.id, after); after.length = 0; kind = null; } break; } // "bursting with pink bubbles"
      if (next.group === "effect" && next.id !== "fireflies") {
        kind = next.id === "hearts" ? "hearts" : next.id === "petals" ? "petals" : "sparkles";
        claimed.add(j);
      }
      break;
    }
    if (kind) { burstKinds.add(kind); tint(kind, before); if (!ownColors) tint(kind, after); }
  });
  // Fairy lights said with photos ("our photos on fairy lights") are the string the photos hang from, not fireflies.
  matches.forEach((m, i) => {
    const next = matches[i + 1];
    if (m.concept.group !== "collage" || m.concept.id || !next || next.concept.group !== "effect" || next.concept.id !== "fireflies" || !/lights?$/.test(next.text)) return;
    if (!tokens.slice(m.at + m.text.split(" ").length, next.at).every(t => ["on", "with", "and", "under", "in", "a", "the", "some"].includes(t))) return;
    claimed.add(i + 1);
    lightString = true;
  });
  // Colors spoken directly with the aurora ("green aurora borealis", "red northern lights", "purple aurora", "aurora in red")
  // belong strictly to the sky curtains (`auroraColor`) and NEVER leak into flower colors or fluorescent flower tints!
  let auroraColor: AuroraColor | undefined;
  const auroraColorMap = (word: string, concept?: { group: string; id?: string }): AuroraColor | undefined => {
    const w = word.toLowerCase();
    if (/^(?:green|greenish|emerald|lime|mint|chartreuse|jade|neon\s+green)$/.test(w)) return "green";
    if (/^(?:cyan|aqua|teal|turquoise)$/.test(w)) return "cyan";
    if (/^(?:rainbow|multicolor|multicolored|prismatic)$/.test(w)) return "rainbow";
    if (/^(?:red|crimson|scarlet|ruby|burgundy|maroon|cherry)$/.test(w)) return "red";
    if (/^(?:pink|magenta|fuchsia|rose|blush|hot\s+pink)$/.test(w)) return "pink";
    if (/^(?:blue|cobalt|sapphire|indigo|azure|navy|ice\s+blue)$/.test(w)) return "blue";
    if (/^(?:lavender|purple|violet|lilac|amethyst|plum)$/.test(w)) return "lavender";
    if (/^(?:yellow|gold|golden|amber|sunburst)$/.test(w)) return "yellow";
    if (/^(?:orange|coral|peach|tangerine)$/.test(w)) return "orange";
    if (concept?.group === "color" && concept.id && concept.id !== "white") return concept.id as AuroraColor;
    if (concept?.group === "colorful") return "rainbow";
    return undefined;
  };
  const auroraBridge = new Set([...colorJoiners, "vibrant", "bright", "glowing", "luminous", "neon", "vivid", "dancing", "shimmering", "radiant", "electric", "polar", "arctic", "sky", "skies", "curtain", "curtains"]);
  matches.forEach((m, i) => {
    if (m.concept.group !== "effect" || m.concept.id !== "aurora") return;
    let start = m.at;
    for (let j = i - 1; j >= 0 && !claimed.has(j); j--) {
      const prev = matches[j];
      if (!["color", "hue", "shade", "colorful"].includes(prev.concept.group)) break;
      if (!readsOn(prev.at + prev.text.split(" ").length - 1, start)) break;
      if (!tokens.slice(prev.at + prev.text.split(" ").length, start).every(t => auroraBridge.has(t))) break;
      const mapped = auroraColorMap(prev.text, prev.concept as { group: string; id?: string });
      if (mapped) auroraColor ??= mapped;
      claimed.add(j);
      start = prev.at;
    }
    if (!auroraColor) {
      for (let k = m.at - 1; k >= Math.max(0, m.at - 3); k--) {
        if (!readsOn(k, m.at)) break;
        const mapped = auroraColorMap(tokens[k]);
        if (mapped) { auroraColor = mapped; break; }
        if (!auroraBridge.has(tokens[k])) break;
      }
    }
    const end = m.at + m.text.split(" ").length;
    if (!auroraColor && (tokens[end] === "in" || tokens[end] === "of") && tokens[end + 1]) {
      const nextMatchIdx = matches.findIndex((x, idx) => x.at === end + 1 && !claimed.has(idx));
      const mapped = auroraColorMap(tokens[end + 1], nextMatchIdx >= 0 ? (matches[nextMatchIdx].concept as { group: string; id?: string }) : undefined);
      if (mapped) {
        auroraColor = mapped;
        if (nextMatchIdx >= 0) claimed.add(nextMatchIdx);
      }
    }
  });
  // Volumetric 3D cloud fog, mist, dry ice, and customizable colored smoke fog ("pink smoke fog", "purple mist", "dark smoke", "rolling fog").
  const fogHexMap = (word: string, concept?: { group: string; id?: string }): string | undefined => {
    const w = word.toLowerCase();
    if (/^(?:black|noir|onyx|ebony|obsidian|charcoal|dark)$/.test(w)) return "#252a36";
    if (/^(?:gray|grey|slate|ash|graphite)$/.test(w)) return "#8f98a8";
    if (/^(?:white|ivory|cream|pearl|silver|snowy|snow)$/.test(w)) return "#f2f5fb";
    if (/^(?:pink|blush|rose|pastel|magenta|fuchsia)$/.test(w) || concept?.id === "pink") return "#f2a4be";
    if (/^(?:purple|violet|lavender|lilac|plum|amethyst)$/.test(w) || concept?.id === "lavender") return "#b692ec";
    if (/^(?:blue|cyan|aqua|teal|turquoise|sky|indigo|navy|cobalt|ice)$/.test(w) || concept?.id === "blue") return "#7eb6f2";
    if (/^(?:green|emerald|mint|jade|sage|forest)$/.test(w)) return "#7cd6a4";
    if (/^(?:gold|golden|yellow|amber|honey|warm|sunlit)$/.test(w) || concept?.id === "yellow") return "#f5ce78";
    if (/^(?:orange|peach|coral|terracotta|sunset)$/.test(w) || concept?.id === "orange") return "#f29e6a";
    if (/^(?:red|crimson|ruby|scarlet|burgundy|wine)$/.test(w) || concept?.id === "red") return "#d95b6e";
    return undefined;
  };
  let fogKind: FogKind | undefined;
  let fogColor: string | undefined;
  const fogBridge = new Set(["morning", "evening", "soft", "gentle", "light", "heavy", "thick", "dense", "rolling", "swirling", "billowing", "volumetric", "cloud", "mystical", "dreamy", "ethereal", "low", "ground", "floor", "stage", "colored", "tinted"]);
  const smokeNounBlock = new Set(["paper", "wrap", "wrapping", "ribbon", "bow", "box", "vase", "rose", "roses", "tulip", "tulips", "lily", "lilies", "peony", "peonies", "flower", "flowers", "gray", "grey"]);
  // Catch "<color> smoke" (e.g. "red roses with pink smoke", "white lilies in dark smoke") without interfering with "smoke gray paper".
  matches.forEach((m, i) => {
    if (claimed.has(i)) return;
    if (m.concept.group === "hue" && (m.text === "smoke" || m.text === "smoky")) {
      const nextTok = tokens[m.at + 1] ?? "";
      if (smokeNounBlock.has(nextTok)) return;
      const prevIdx = matches.findIndex((x, idx) => !claimed.has(idx) && idx < i && x.at + x.text.split(" ").length === m.at && readsOn(x.at, m.at));
      const prevTok = m.at > 0 ? tokens[m.at - 1] : "";
      const mapped = prevIdx >= 0
        ? fogHexMap(matches[prevIdx].text, matches[prevIdx].concept as { group: string; id?: string })
        : (prevTok && readsOn(m.at - 1, m.at) ? fogHexMap(prevTok) : undefined);
      if (mapped || /^(?:in|with|through|of|and)$/.test(prevTok)) {
        fogKind = "smoke";
        weather.add("mist");
        claimed.add(i);
        if (mapped) {
          fogColor ??= mapped;
          if (prevIdx >= 0) claimed.add(prevIdx);
        }
      }
    }
  });
  // Detect cotton/linen/cloth or ceramic/earthenware vase styles & claim any immediately preceding color tint for the vase!
  let vaseStyle: VaseStyle | undefined;
  let vaseColor: string | undefined;
  const vaseColorHex = (word: string, concept?: { group: string; id?: string }): string | undefined => {
    const w = word.toLowerCase();
    if (w === "cream" || w === "ivory" || w === "oatmeal" || w === "natural" || w === "beige" || w === "linen") return "#ebe1cf";
    if (w === "white" || w === "pure white" || w === "milk") return "#f2f0ec";
    if (w === "blush" || w === "pink" || w === "rose" || w === "pastel pink") return "#e6c3c6";
    if (w === "sage" || w === "green" || w === "olive" || w === "mint") return "#b9cab6";
    if (w === "blue" || w === "baby blue" || w === "sky blue" || w === "cobalt" || w === "navy") return "#8da8c8";
    if (w === "lavender" || w === "lilac" || w === "purple" || w === "violet") return "#c7bdd9";
    if (w === "terracotta" || w === "rust" || w === "clay" || w === "orange" || w === "peach") return "#cc7e54";
    if (w === "yellow" || w === "gold" || w === "golden" || w === "ochre" || w === "mustard") return "#d69d38";
    if (w === "red" || w === "crimson" || w === "burgundy") return "#a84448";
    if (w === "brown" || w === "mocha" || w === "kraft" || w === "tan") return "#b59574";
    if (w === "gray" || w === "grey" || w === "charcoal" || w === "black") return "#585d66";
    if (concept?.group === "color" && concept.id && tones[concept.id as ColorName]) return tones[concept.id as ColorName].body;
    return undefined;
  };
  matches.forEach((m, i) => {
    if (claimed.has(i) || m.concept.group !== "setting" || m.concept.id !== "vase") return;
    const t = m.text.toLowerCase();
    if (/cotton|cloth|linen|fabric|woven|knitted|canvas/.test(t)) vaseStyle = "cotton";
    else if (/ceramic|clay|terracotta|pottery|earthenware|van gogh|two-tone|two tone|painted/.test(t)) vaseStyle = "ceramic";
    if (vaseStyle) {
      for (let j = i - 1; j >= 0 && m.at - matches[j].at <= 2; j--) {
        const prev = matches[j];
        if (claimed.has(j) || !readsOn(prev.at, m.at)) break;
        if (prev.concept.group === "color" || prev.concept.group === "hue") {
          const hex = vaseColorHex(prev.text, prev.concept as { group: string; id?: string });
          if (hex) { vaseColor ??= hex; claimed.add(j); }
        }
        break;
      }
    }
  });

  // Claim any color word OR sakura/cherry-blossom flower token strictly modifying "tree" / "oak"
  // (e.g. "one big blue tree in a field of red roses", "one big sakura tree in a field of white lilies")
  // so the tree's own canopy color/blossoms NEVER steal or pollute the field flowers!
  const treeMods = new Set(["big", "giant", "huge", "tall", "lone", "single", "ancient", "great", "oak", "sakura", "cherry", "blossom", "autumn", "fall", "winter", "snowy", "frosted", "spring", "flowering"]);
  matches.forEach((m, i) => {
    if (claimed.has(i)) return;
    const isTreeColor = m.concept.group === "color" || m.concept.group === "hue";
    const isTreeBlossom = m.concept.group === "flower" && /^(?:sakura|cherry\s+blossoms?|blossoms?)$/i.test(m.text);
    if (!isTreeColor && !isTreeBlossom) return;
    const end = m.at + m.text.split(" ").length;
    for (let k = end; k < Math.min(tokens.length, end + 4); k++) {
      if (!readsOn(m.at, k)) break;
      if (tokens[k] === "tree" || tokens[k] === "oak") {
        claimed.add(i);
        break;
      }
      if (!treeMods.has(tokens[k])) break;
    }
  });

  // Inspect weather:"mist" matches to pick the exact volumetric preset ("dryice" | "smoke" | "fog" | "mist") and claim any preceding fog/smoke tint color.
  matches.forEach((m, i) => {
    if (claimed.has(i) || m.concept.group !== "weather" || m.concept.id !== "mist") return;
    const t = m.text.toLowerCase();
    if (/dry ice|floor fog|low fog|ground fog/.test(t)) fogKind = "dryice";
    else if (/smoke|smoky|incense/.test(t) && fogKind !== "dryice") fogKind = "smoke";
    else if (/fog|foggy/.test(t) && fogKind !== "dryice" && fogKind !== "smoke") fogKind = "fog";
    else fogKind ??= "mist";

    // Claim an immediately preceding color/mood tint for the fog/smoke (e.g. "pink smoke fog", "purple mist", "golden morning mist", "dark rolling fog").
    let start = m.at;
    for (let j = i - 1; j >= 0 && start - matches[j].at <= 3; j--) {
      const prev = matches[j];
      if (claimed.has(j) || !readsOn(prev.at, m.at)) break;
      if (prev.concept.group === "color" || prev.concept.group === "hue") {
        const prevEnd = prev.at + prev.text.split(" ").length;
        const between = tokens.slice(prevEnd, m.at);
        if (between.every(tok => fogBridge.has(tok))) {
          const mapped = fogHexMap(prev.text, prev.concept as { group: string; id?: string });
          if (mapped) {
            fogColor ??= mapped;
            claimed.add(j);
            start = prev.at;
          }
        }
      }
      break;
    }
    if (!fogColor) {
      for (let k = m.at - 1; k >= Math.max(0, m.at - 2); k--) {
        if (!readsOn(k, m.at)) break;
        const mapped = fogHexMap(tokens[k]);
        if (mapped) { fogColor = mapped; break; }
        if (!fogBridge.has(tokens[k])) break;
      }
    }
  });
  let unbox = false, photos = false, flurry = false, popup = false, room = false;
  let pattern: WrapPattern | undefined, wrapShape: WrapShape | undefined, filler: Filler | undefined, tie: Tie | undefined;
  let sleeve = false, backdrop = false, surface: Surface | undefined;
  const gifts: { kind: GiftProp; color?: Trim }[] = [];
  const flowerPlaces = new Set<Setting>();
  let style: Style | undefined;
  let spectrum: SpectrumMode | undefined;
  let cinema: CinemaLook | undefined;
  let present: Present | undefined;
  let diorama: ChristmasDioramaId | undefined;
  let layout: CollageLayout | undefined;
  for (const [index, { concept, at, text: said }] of matches.entries()) {
    if (claimed.has(index)) continue;
    const implies = "implies" in concept ? concept.implies : undefined;
    if (implies?.sky) impliedSky ??= implies.sky;
    if (implies?.weather) weather.add(implies.weather);
    if (implies?.effect) effects.add(implies.effect);
    // (A place a flower brings with it, wildflowers' meadow, gives way to any other place said or implied: "wildflowers in
    // kraft paper" is a bouquet.)
    if (implies?.setting) (concept.group === "flower" ? flowerPlaces : settings).add(implies.setting);
    switch (concept.group) {
      case "flower": {
        const bound = boundTo(index), existing = flowers.find(f => f.name[0] === concept.name[0]);
        if (!existing) flowers.push({ kind: concept.kind, name: concept.name, color: concept.color, ...(bound.length ? { colors: bound } : {}), ...(concept.form ? { form: concept.form } : {}) });
        else if (bound.length) existing.colors = [...new Set([...(existing.colors ?? []), ...bound])]; // "pink lotus and white lotus"
        if (concept.mixed) colorful = true; // "wildflowers" are a mix of colors by nature
        break;
      }
      case "color": if (!colors.includes(concept.id)) colors.push(concept.id); break;
      case "shade": if (concept.id === "deep") deep = true; else soft = true; break;
      case "colorful": colorful = true; break;
      case "hue": case "accessory": break; // only ever color the wrapping or ribbon (handled above)
      case "wrapping": {
        if (concept.part === "pattern") pattern ??= concept.id;
        // ("a cat lying down by the roses" is the cat lying down, not the bouquet)
        else if (concept.part === "shape") {
          // (After a comma it's a new phrase: "with a ginger cat, laid on its side" lays the bouquet down.)
          const someoneElse = concept.id === "lying" && matches.slice(Math.max(0, index - 2), index).some(x => x.concept.group === "creature" && at - x.at <= 3 && readsOn(x.at + x.text.split(" ").length - 1, at));
          if (!someoneElse) wrapShape ??= concept.id;
          // ("lying on the table": a real table under it.)
          if (!someoneElse && concept.id === "lying" && /table/.test(said)) surface ??= "table";
        }
        else if (concept.part === "filler") filler = filler === "eucalyptus" ? filler : concept.id;
        else if (concept.part === "sleeve") sleeve = true;
        else if (concept.part === "backdrop") backdrop ||= tokens[at + said.split(" ").length] !== "of"; // ("a wall of roses" is the roses)
        else tie = tie === "twine" ? tie : concept.id;
        break;
      }
      case "surface": surface ??= concept.id; break;
      case "keepsake": {
        // ("a ring of roses" is the roses; "ring" said once is one ring box.)
        if (concept.id === "ring" && tokens[at + said.split(" ").length] === "of") break;
        if (!gifts.some(g => g.kind === concept.id)) gifts.push({ kind: concept.id, ...(giftColors.has(index) ? { color: giftColors.get(index) } : {}) });
        break;
      }
      case "setting": settings.add(concept.id); break;
      case "sky": sky ??= concept.id; break;
      case "weather": weather.add(concept.id); break;
      case "effect": effects.add(concept.id); break;
      case "creature": {
        const plural = concept.species === "lovebird" ? 2 : said.endsWith("s") && !concept.species.endsWith("s") ? pluralCreature[concept.kind] : concept.kind === "koi" ? 3 : 1;
        const count = Math.min(6, numberAt(at) ?? plural);
        const tint = owned.get(index), key = `${concept.species}:${tint ?? ""}`;
        const existing = creatures.get(key);
        if (existing) existing.count = Math.max(existing.count, count);
        const size = sizedKinds.includes(concept.kind) ? sizeAt(at, said.split(" ").length) : undefined;
        if (existing && size && !existing.size) existing.size = size;
        else if (!existing) creatures.set(key, { kind: concept.kind, species: concept.species, color: concept.color, count, ...(tint ? { tint } : {}), ...(size ? { size } : {}) });
        break;
      }
      case "motion": flowing = true; break;
      // A robot's feeling colors the gift's mood too: happy is joy, in love is wholehearted.
      // (the snowman's own moves only color the mood when he's there to do them: see below.)
      case "action": if (concept.id === "happy" || concept.id === "laugh") moods.add("joy"); else if (concept.id === "love") moods.add("passion"); break;
      case "flurry": flurry = true; break;
      case "hold": break; // read below, with who is holding
      case "mood": moods.add(concept.id); break;
      case "unbox": unbox = true; break;
      case "popup": popup = true; if (concept.id === "room") room = true; break;
      // (The first style said wins, except that plain "painted" gives way to a named medium or watercolor, and asking
      // for both ASCII and pixel anywhere in the prompt fuses them into "asciiPixel".)
      case "style":
        if ((style === "ascii" && concept.id === "pixel") || (style === "pixel" && concept.id === "ascii")) style = "asciiPixel";
        else if (!style || (style === "painted" && concept.id !== "toon") || concept.id === "asciiPixel") style = concept.id;
        break;
      case "spectrum":
        // Specific themed quadrant pipeline or individual look overrides the generic "chaotic" fallback.
        if (!spectrum || (spectrum === "chaotic" && concept.id !== "chaotic")) spectrum = concept.id;
        break;
      case "cinema":
        if (!cinema || (cinema === "golden" && concept.id !== "golden")) cinema = concept.id;
        break;
      case "present": if (concept.id) present ??= concept.id; break; // the first design named; the plain words add none
      case "diorama": diorama ??= concept.id; break;
      case "burst": break; // read above, with what each one carries
      case "collage": photos = true; layout ??= concept.id; break;
    }
  }
  if (!settings.size) flowerPlaces.forEach(place => settings.add(place));
  if (bubbly && !gifts.some(g => g.kind === "champagne")) gifts.push({ kind: "champagne" });
  // A ribbon said long ("a long gold ribbon", "trailing satin bows") trails long tails.
  const ribbons = matches.filter(m => m.concept.group === "accessory" && m.concept.id === "ribbon");
  const trailing = ["long", "trailing", "flowing", "cascading", "streaming", "dangling"];
  if (!tie && ribbons.some(m => tokens.slice(Math.max(0, m.at - 3), m.at).some(t => trailing.includes(t)))) tie = "long";
  // Kraft paper is tied with twine, as florists do, unless a ribbon or a bow is asked for.
  if (!tie && !ribbons.length && trims.wrap?.name === "kraft") tie = "twine";
  // A box always opens with something bursting out of it: the flowers' own petals, unless the prompt says what.
  if (unbox && !burstKinds.size) burstKinds.add("petals");

  // "A bouquet of lavender", "lilac at sunset": with no flower named, a color that is also a flower's name is that
  // flower (in its own color). "Lavender tulips" keeps lavender a color, since tulips are named.
  if (!flowers.length && !settings.has("underwater")) for (const [index, m] of matches.entries()) {
    if (claimed.has(index) || m.concept.group !== "color") continue;
    const named = readConcepts(`${m.text} flowers`).find(x => x.concept.group === "flower")?.concept;
    if (named?.group === "flower") { flowers.push({ kind: named.kind, name: named.name, color: named.color, ...(named.form ? { form: named.form } : {}) }); break; }
  }

  let count: number | undefined;
  // ("A blocky couple with red roses" is the two of them, not a couple of roses; "4 quadrants" / "4 comic panels" / "4 slices" is the split layout, not 4 stems.)
  const counted = text
    .replace(/\b(blocky|pixel|block|voxel|robot) (couple|pair)\b/g, "$1 lovers")
    .replace(/\b(?:4|four)[-\s]+(?:way\s+|slanted\s+|slant\s+|diagonal\s+|vertical\s+|horizontal\s+|comic\s+|anime\s+|manga\s+|futuristic\s+)?(?:quadrants?|cuts?|slices?|panels?|wedges?|splits?)\b/gi, "quadrant layout")
    .match(countPattern);
  // Refine generic "quadrants" / "4 cuts" when directional or theme words appear alongside it:
  if (spectrum === "chaotic") {
    if (/\b(?:slant(?:ed)?|comic|anime|manga|spider[-\s]?verse)\b/i.test(text)) spectrum = "comic";
    else if (/\b(?:x[-\s]?slice|diagonal|girly|pastel|fairycore|barbiecore|coquette|glitter)\b/i.test(text)) spectrum = "girly";
    else if (/\b(?:horizontal|straight\s+x|futuristic|cyber|sci[-\s]?fi|plasma|hologram)\b/i.test(text)) spectrum = "futuristic";
    else if (/\b(?:japanese|byobu|byōbu|kintsugi|sumi[-\s]?e|ukiyo[-\s]?e|vermilion)\b/i.test(text)) spectrum = "byobu";
  }
  if (counted) {
    const word = counted[1];
    count = word === "two dozen" ? 24 : word === "half a dozen" ? 6 : word === "a dozen" ? 12 : word === "a pair of" || word === "a couple of" ? 2
      : word === "a few" ? 3 : /^\d+$/.test(word) ? Number(word) : numberWords[word];
  }

  // Two flowers of ANY kind whose arching stems bend to form a heart ("two red flowers that bend to look like a heart",
  // "two sunflowers bending into a heart", "heart-shaped orchids", "a red rose and a white lily bending into a heart") —
  // never clashing with heart boxes or "heart of photos"!
  const heartStems =
    !settings.has("heartbox") &&
    !(/\bheart\s+of\b[^.,;]{0,24}\b(?:photos?|pictures?|memories|snapshots?|polaroids?)\b|\b(?:photos?|pictures?|memories)\s+(?:in|as|like)\s+(?:a\s+)?heart\b/i.test(text)) &&
    (/\b(?:bend(?:s|ing)?|bent|arch(?:es|ing)?|arched|curv(?:e|es|ing)|curved|lean(?:s|ing)?|form(?:s|ing)?|shap(?:e|ed|ing)|twin(?:e|ed|ing)|make|making|look(?:s|ing)?\s+like)\b[^.,;]{0,44}\b(?:a\s+)?heart\b/i.test(text) ||
      (/\bheart[- ]shaped\b/i.test(text) &&
        !/\bheart[- ]shaped\s+(?:box|gift|vase|pot|jar|bouquet|frame|collage|photos?|pictures?|balloon|pillow|cushion|cake|chocolate)/i.test(text) &&
        (flowers.length > 0 || /\b(?:stems?|flowers?|blooms?)\b/i.test(text))) ||
      /\b(?:two|pair\s+of|couple\s+of)\b[^.,;]{0,40}\b(?:in|into|as|like)\s+(?:a\s+)?heart\b/i.test(text));

  // Festive Christmas attire & cozy display for WALL-E and EVE (Santa hats, cotton-trimmed velvet capes, knitted
  // Christmas stockings & mini tree). When WALL-E/EVE are named with attire/stocking words like "santa hat" or "santa cape"
  // (without explicitly asking for a wrapped Christmas gift box / Santa suit box), keep WALL-E & EVE as the hero stars
  // rather than replacing them with the Santa Suit gift box!
  const hasMachines = [...creatures.values()].some(c => c.kind === "robot" && c.species !== "Snowman" && c.species !== "Jirachi" && c.species !== "Bulbasaur");
  const lowerAll = text.toLowerCase();
  const askedHat = /\b(?:santa|christmas|xmas|holiday|festive)\s+hats?\b/i.test(lowerAll);
  const askedCape = /\b(?:(?:santa|christmas|xmas|holiday|festive|red|velvet|cotton)\s+)?(?:capes?|cloaks?)\b/i.test(lowerAll);
  const askedDisplay = /\b(?:(?:christmas|xmas|holiday|festive|santa)\s+)?(?:stockings?|socks?)\b|\b(?:christmas|xmas|holiday|festive)\s+(?:display|decor|decorations?|tree|scene|corner|setup)\b/i.test(lowerAll);
  const askedGeneralXmas = /\b(?:christmas|xmas|merry\s+christmas|festive|santa|pasko)\b/i.test(lowerAll);
  const askedExplicitBox = /\b(?:christmas|xmas|holiday|noel|yuletide)\s+(?:gift|present|box|package|parcel|surprise|regalo)\b|\b(?:santa(?:'s|s)?\s+(?:suit|sack|bag|outfit|costume|belt)|gingerbread|tartan|candy\s+stripe|starry\s+night|kraft\s*(?:and|&)\s*pine|nordic\s+knit|ornament\s+hexagon|reindeer\s+(?:gift|present|box)|snowflake\s+(?:christmas|gift|present|box))\b/i.test(lowerAll);

  if (hasMachines && (askedHat || askedCape || askedDisplay || askedGeneralXmas) && !askedExplicitBox && settings.has("christmas")) {
    settings.delete("christmas");
    present = undefined;
  }
  const robotFestive = hasMachines && (askedHat || askedCape || askedDisplay || askedGeneralXmas)
    ? (() => {
        const specific = askedHat || askedCape || askedDisplay;
        const hat = askedHat || !specific || (askedGeneralXmas && !askedDisplay);
        const cape = askedCape || !specific || (askedGeneralXmas && !askedHat && !askedDisplay);
        const display = (askedDisplay || (!specific && askedGeneralXmas)) && !settings.has("christmas") && !settings.has("diorama");
        return { hat, cape, display };
      })()
    : undefined;
  if (robotFestive && !settings.has("christmas")) {
    if (!weather.size && (askedGeneralXmas || askedDisplay)) weather.add("snow");
    if (!sky && !impliedSky && (askedGeneralXmas || askedDisplay)) impliedSky = "night";
  }

  // Intelligent Papercraft Christmas × Floral composer: combines "papercraft / paper craft / cut paper / origami"
  // with ANY sensible Christmas or flower cue regardless of word order (never overrides pop-up books or aquatic settings
  // like under the sea, ponds, or waterfalls — paper doesn't belong underwater!).
  // ALSO supports sensible cross-scene combos: e.g. WALL-E & EVE (or an outdoor flower meadow / snowy field / low-poly
  // Christmas diorama) + "papercraft Santa sleigh / flying Santa" keeps the hero scene AND flies Santa's 3D papercraft
  // sleigh overhead!
  const aquaticSetting = settings.has("underwater") || settings.has("pond") || settings.has("moonpond") || settings.has("waterfall");
  if (aquaticSetting && diorama?.startsWith("papercraft")) {
    diorama = undefined;
    settings.delete("diorama");
  }
  const explicitPopupBook = /\b(?:pop[- ]?up|popup|pop[- ]?out|carousel\s+book|star\s+book|tunnel\s+book|in\s+a\s+book|inside\s+a\s+book|dollhouse|doll\s+house|toon\s+room|3d\s+room|room\s+box|roombox|paper\s+diorama)\b/i.test(lowerAll);
  const askedPaperHouseIndoor = /\b(?:paper\s+house|papercraft\s+(?:cozy\s+)?(?:christmas\s+)?(?:house|home|living\s+room)|inside\s+(?:a\s+)?(?:paper|papercraft)\s+(?:house|home))\b/i.test(lowerAll);
  const askedPapercraftWord = /\b(?:papercraft|paper\s+craft|cut[- ]?paper|cardstock|origami)\b/i.test(lowerAll);
  const askedFlyingPaperSleigh = /\b(?:papercraft|paper|origami|cut[- ]?paper)\s+(?:flying\s+)?(?:santa(?:'s|s)?\s+sleigh|reindeer\s+sleigh|flying\s+reindeer|santa\s+(?:and|&|with)\s+(?:his\s+)?sleigh)\b/i.test(lowerAll)
    || /\b(?:flying\s+(?:papercraft|paper)\s+(?:santa|reindeer)(?:\s+sleigh)?)\b/i.test(lowerAll)
    || (askedPapercraftWord && /\b(?:reindeer|sleigh)\b/i.test(lowerAll));
  const askedNonPaperDiorama = Boolean(diorama && !diorama.startsWith("papercraft"));
  // Cross-scene Flying Papercraft Santa Sleigh overlay:
  // If WALL-E/EVE (with Santa hats/capes/stockings or snow), OR a meadow/outdoor flower field, OR a non-papercraft outdoor
  // diorama explicitly asks for a flying papercraft Santa sleigh (without asking to go inside a paper house), keep the
  // hero scene intact and fly Santa's 3D papercraft sleigh across the sky above them!
  const outdoorNonPaperHero = !askedPaperHouseIndoor && !explicitPopupBook && !aquaticSetting && !surface && (
    (hasMachines && (askedHat || askedCape || askedDisplay || /\b(?:wall[- ]?e|eve)\b/i.test(lowerAll)))
    || settings.has("meadow")
    || (askedNonPaperDiorama && diorama !== "gingerbreadBaker")
  );
  let santaSleighOverlay = false;
  if (askedFlyingPaperSleigh && outdoorNonPaperHero && !askedPaperHouseIndoor) {
    santaSleighOverlay = true;
    if (diorama === "papercraftSantaSleigh") {
      diorama = undefined;
      settings.delete("diorama");
    }
    if (hasMachines && !weather.size) weather.add("snow");
    if (!sky && !impliedSky) impliedSky = "night";
  }

  const askedPapercraft = !explicitPopupBook && !aquaticSetting && !santaSleighOverlay && (
    askedPaperHouseIndoor || askedPapercraftWord
  );
  const askedGiftBoxCue = /\b(?:gift|gifts|present|presents|box|boxes|sack|tartan|plaid|candy[- ]?stripe\w*|knit|knitted|sweater|ornament|gingerbread|wrapping|wrapped)\b/i.test(lowerAll);
  let papercraftGiftDesign: Present | undefined;
  if (askedPapercraft) {
    popup = false;
    room = false;
    if (askedGiftBoxCue && (settings.has("christmas") || present)) {
      papercraftGiftDesign = present ?? "snowflake";
    } else if (/\b(?:christmas\s+(?:gift|present|box)|gift\s+box|holiday\s+(?:gift|present|box)|wrapped\s+present|present\s+box)\b/i.test(lowerAll)) {
      papercraftGiftDesign = "snowflake";
    }
    if (askedPaperHouseIndoor || /\b(?:inside|indoor|interior|living\s+room|home|room|pets?|dogs?|pupp(?:y|ies)|cats?|kittens?|person|people|family|fireplace|hearth|couch|sofa|armchair|paper\s+house|papercraft\s+house)\b/i.test(lowerAll)) {
      diorama = "papercraftCozyHome";
      settings.add("diorama");
      impliedSky ??= "night";
    } else if (/\b(?:reindeer|sleigh|flying|rudolph)\b/i.test(lowerAll)) {
      diorama = "papercraftSantaSleigh";
      settings.add("diorama");
      impliedSky ??= "night";
      weather.add("snow");
    } else if (/\b(?:christmas\s+tree|flower\s+tree|poinsettia\s+tree|pine\s+tree|tree)\b/i.test(lowerAll)) {
      diorama = "papercraftFlowerTree";
      settings.add("diorama");
      impliedSky ??= "night";
      weather.add("snow");
    } else if (/\b(?:village|hamlet|cabin|cottage|town|houses|bakery|campfire|snow\s+house|gingerbread)\b/i.test(lowerAll)) {
      diorama = "papercraftSnowVillage";
      settings.add("diorama");
      impliedSky ??= "night";
      weather.add("snow");
    } else if (papercraftGiftDesign || /\b(?:santa|christmas|xmas|holiday|poinsettia|noel|pasko|winter)\b/i.test(lowerAll)) {
      diorama = "papercraftSantaFlowers";
      settings.add("diorama");
      impliedSky ??= "day";
      weather.add("snow");
    } else {
      diorama = "papercraftFloralBouquet";
      settings.add("diorama");
      impliedSky ??= "day";
    }
    settings.delete("christmas");
    present = papercraftGiftDesign;
  }
  // Explicit sunny/morning/bright daylight cues always win over implied night skies!
  if (!sky && /\b(?:sunny|sunlit|daylight|daytime|light\s+mode|day\s+mode|bright\s+day|bright\s+morning|christmas\s+day|christmas\s+morning|morning)\b/i.test(lowerAll)) {
    sky = /\bmorning\b/i.test(lowerAll) && !/\bsunny\b/i.test(lowerAll) ? "dawn" : "day";
  }

  // Natural-language adjective bridging for luminous aesthetics (e.g. "glowing purple spider lilies",
  // "crystal white peony", "lantern-lit white tulips") when a color sits between the aesthetic word and flower!
  const flNoun = `(?:rose|roses|peony|peonies|lily|lilies|spider\\s+lil(?:y|ies)|lycoris|higanbana|tulip|tulips|lotus|lotuses|orchid|orchids|sunflower|sunflowers|daisy|daisies|hibiscus|gumamela|dandelion|dandelions|dahlia|dahlias|hydrangea|hydrangeas|sakura|blossom|blossoms|carnation|carnations|lavender|wildflower|wildflowers|flower|flowers|bloom|blooms|petals?)`;
  if (!settings.has("diorama") && !settings.has("christmas") && !settings.has("pond") && !settings.has("moonpond")) {
    if (new RegExp(`\\blantern(?:-lit|\\s+lit)?\\s+(?:[a-z-]+\\s+){0,2}(?:${flNoun}|meadow|field|hill|hillside)\\b`, "i").test(lowerAll)) {
      settings.add("lanternhill");
      impliedSky ??= "sunset";
    }
    if (!/\b(?:broken|shattered|cracked|shards?|vase)\b/i.test(lowerAll) && new RegExp(`\\bcrystal\\s+(?:[a-z-]+\\s+){0,2}(?:${flNoun}|dew)\\b`, "i").test(lowerAll)) {
      effects.add("crystaldew");
      impliedSky ??= "night";
    }
    if (!settings.has("lanternhill") && new RegExp(`\\b(?:glowing|fluorescent|neon|phosphorescent)\\s+(?:[a-z-]+\\s+){0,2}${flNoun}\\b`, "i").test(lowerAll)) {
      effects.add("biolum");
      impliedSky ??= "night";
    }
  }
  // Fluorescent / neon botanical tint — strictly scoped to the flower phrases so "green aurora borealis" or
  // "green meadow" NEVER steals the flower color from "Fluorescent red roses and wildflowers under the green aurora"!
  const flowerPhraseText = lowerAll
    .replace(/\b(?:(?:deep|soft|bright|vivid|vibrant|glowing|luminous|neon|electric|dancing|shimmering|dark|pale|emerald|lime|mint|chartreuse|jade|green|greenish|cyan|aqua|teal|turquoise|red|crimson|scarlet|ruby|pink|magenta|fuchsia|blue|cobalt|sapphire|indigo|purple|violet|lavender|lilac|yellow|gold|golden|amber|orange|coral|rainbow)\s+){0,3}(?:aurora(?:\s+borealis)?|northern\s+lights?|polar\s+lights?)(?:\s+(?:in|of)\s+[a-z-]+)?\b/gi, " ")
    .replace(/\b(?:green|greenish|emerald|lime|mint|chartreuse|jade)\s+(?:meadow|field|grass|hills?|hillside|valley|leaves?|foliage|stems?|trees?|forest|moss|paper|wrap|wrapping|ribbon|bow|box|gift|present|frog|toad|vase|pot|jar)\b/gi, " ");
  const askedFluorescent = /\b(?:fluorescent|phosphorescent|neon\s+(?:green|red|pink|blue|purple|violet|yellow|orange|cyan|flowers?|roses?|peonies?|tulips?|lilies?|dandelions?|wildflowers?|blooms?)|glowing\s+green|greenish|radioactive\s+green|luminous\s+green)\b/i.test(flowerPhraseText);
  const askedGreenOnFlowers = /\b(?:green|greenish|emerald|lime|mint|chartreuse|jade)\b/i.test(flowerPhraseText);
  const explicitGreenFlower = !askedFluorescent && new RegExp(`\\b(?:green|emerald|lime|mint|chartreuse|jade)\\s+(?:[a-z-]+\\s+){0,1}${flNoun}\\b`, "i").test(flowerPhraseText);
  const hasNamedFlowerColor = colors.length > 0 || flowers.some(f => Boolean(f.colors?.length));
  const neonHexByColor: Record<ColorName, string> = {
    red: "#ff2854",
    pink: "#ff44ba",
    white: "#dff8ff",
    lavender: "#b45cff",
    blue: "#28b8ff",
    yellow: "#ffe438",
    orange: "#ff7e28",
  };
  let fluorescentHex: string | undefined;
  let fluorescentSelf = false;
  const allDandelions = flowers.length > 0 && flowers.every(f => f.form === "dandelion");
  if (askedFluorescent || explicitGreenFlower) {
    if (askedFluorescent || effects.has("aurora") || sky === "night" || impliedSky === "night") {
      effects.add("biolum");
      impliedSky ??= "night";
    }
    if (allDandelions && !hasNamedFlowerColor && !askedGreenOnFlowers && !explicitGreenFlower) {
      // Natural dandelions stay crisp snowy white catching pearlescent moonlight & aurora shimmer (never artificially dyed green/red!).
      fluorescentHex = "#f4f9ff";
      fluorescentSelf = true;
    } else if (askedGreenOnFlowers || explicitGreenFlower || (!hasNamedFlowerColor && effects.has("aurora") && (!auroraColor || auroraColor === "green"))) {
      fluorescentHex = /\b(?:lime|chartreuse)\b/i.test(flowerPhraseText)
        ? "#a6ff38"
        : /\b(?:mint|aqua|teal)\b/i.test(flowerPhraseText)
          ? "#38ffd2"
          : "#36ff8c";
    } else if (hasNamedFlowerColor) {
      // Preserve EACH flower's own true pigment (e.g. fluorescent red roses glow crimson-red while companion wildflowers glow in their own hues!)
      const leadCol = flowers.find(f => f.colors?.length)?.colors?.[0] ?? colors[0];
      fluorescentHex = neonHexByColor[leadCol] ?? "#ff44ba";
      fluorescentSelf = true;
    } else if (auroraColor && auroraColor !== "rainbow") {
      const auroraNeon: Record<Exclude<AuroraColor, "rainbow">, string> = {
        green: "#36ff8c", red: "#ff2e63", pink: "#ff44ba", blue: "#28c8ff",
        lavender: "#a85cff", yellow: "#ffe438", orange: "#ff862e", cyan: "#2effe0",
      };
      fluorescentHex = auroraNeon[auroraColor];
    } else {
      fluorescentHex = "#36ff8c";
    }
  }
  if (effects.has("prism") && colors.length > 0 && /\brainbow\b/i.test(lowerAll)) {
    // "Prismatic white lily with rainbow aura" keeps pure white petals with spectral rainbow edge dispersion!
    colorful = false;
  }

  let setting = settingPriority.find(s => settings.has(s));
  // Pineprint-inspired Botanical 3D Holiday Tree Designer + Storybook Christmas Houses World!
  // Keeps existing papercraft trees & paper houses untouched while capturing "Christmas tree", "holiday tree",
  // "classic fir", "frosted pine", "blue spruce", "Pineprint", and "Christmas day" tree/houses prompts cleanly.
  const isPaperPrompt = Boolean(diorama && diorama.startsWith("papercraft") && diorama !== "papercraftSantaSleigh")
    || /\b(?:papercraft\s+(?:floral\s+)?christmas\s+tree|paper\s+house)\b/i.test(lowerAll);
  const askedHolidayTree = !isPaperPrompt && !settings.has("underwater") && (
    /\b(?:christmas\s+trees?|holiday\s+trees?|xmas\s+trees?|pineprint|tree\s+designer|ornament\s+tree|classic\s+fir|frosted\s+pine|blue\s+spruce|silver\s+spruce|fir\s+tree|spruce\s+tree|festive\s+tree)\b/i.test(lowerAll)
    || (/\bchristmas\s+day\b/i.test(lowerAll) && !settings.has("christmas") && (!diorama || /\b(?:houses?|village|tree|living\s+room)\b/i.test(lowerAll)))
  );
  let holidayTree: HolidayTreeSpec | undefined;
  if (askedHolidayTree) {
    if (diorama === "papercraftSantaSleigh" || /\bflying\s+(?:papercraft\s+)?(?:santa|reindeer)\b/i.test(lowerAll)) {
      santaSleighOverlay = true;
    }
    setting = "holidaytree";
    settings.add("holidaytree");
    diorama = undefined;
    const species: HolidayTreeSpecies = /\b(?:frosted|flocked|snowy\s+pine|snow[\s-]dusted)\b/i.test(lowerAll)
      ? "frostedPine"
      : /\b(?:blue\s+spruce|silver\s+spruce|spruce)\b/i.test(lowerAll)
        ? "blueSpruce"
        : "classicFir";
    const shape: HolidayTreeShape = /\b(?:slim|slender|narrow)\b/i.test(lowerAll)
      ? "slim"
      : /\b(?:full|grand|lush|wide|giant)\b/i.test(lowerAll)
        ? "full"
        : "classic";
    const world: HolidayTreeWorld = /\b(?:pineprint|tree\s+designer|white\s+studio|white\s+background|clean\s+background|studio\s+backdrop|in\s+a\s+studio|on\s+white)\b/i.test(lowerAll)
      ? "studio"
      : /\b(?:inside|living\s+room|indoor|indoors|fireplace|hearth|cozy\s+house|christmas\s+house\s+inside|by\s+the\s+fire)\b/i.test(lowerAll) && !/\b(?:houses|village|courtyard|neighborhood|street|outdoors?|outside|snowy\s+houses)\b/i.test(lowerAll)
        ? "house"
        : "village";
    const lights: HolidayTreeLights = /\b(?:multicolor|multi[\s-]color|rainbow\s+lights|colorful\s+lights|festive\s+lights)\b/i.test(lowerAll)
      ? "multi"
      : /\b(?:ice\s+lights|icy\s+lights|blue\s+lights|silver\s+lights|cool\s+lights)\b/i.test(lowerAll)
        ? "ice"
        : "warm";
    holidayTree = { species, shape, world, lights };
    // Crisp bright Christmas Day by default; explicit sunset/dawn/night/aurora always wins even if "Christmas day" is written!
    if (/\b(?:at\s+sunset|sunset|golden\s+hour)\b/i.test(lowerAll)) sky = "sunset";
    else if (/\b(?:at\s+dawn|sunrise|dawn)\b/i.test(lowerAll)) sky = "dawn";
    else if (effects.has("aurora") || /\b(?:christmas\s+eve|at\s+night|night|midnight|moonlight|starry|under\s+the\s+stars)\b/i.test(lowerAll)) sky = "night";
    else if (!sky || world === "studio") {
      impliedSky = "day";
    }
    if (world === "village" && !/\b(?:no\s+snow|without\s+snow)\b/i.test(lowerAll)) {
      weather.add("snow");
    } else if (world !== "village") {
      weather.delete("snow");
      weather.delete("rain");
    }
  }
  // Photorealistic 3D Oak Tree centerpiece ("Realistic 3D Oak Tree" by @thebuggeddev) in a vast field/planet full of flowers!
  // Captures "one big tree", "giant oak", "lone tree", "sakura tree", "autumn tree", "winter tree", "blue big tree",
  // "under a big tree", and "flower planet / fields full of flowers" cleanly without clashing with holiday/papercraft trees!
  const askedFlowerPlanet = /\b(?:flower\s+planet|planet\s+(?:full\s+)?of\s+flowers?|fields?\s+full\s+of\s+flowers?|endless\s+fields?\s+of\s+flowers?)\b/i.test(lowerAll);
  const askedBigTree = /\b(?:one\s+big\s+tree|a\s+big\s+tree|big\s+tree|giant\s+tree|huge\s+tree|tall\s+tree|lone\s+tree|single\s+tree|solitary\s+tree|ancient\s+tree|great\s+tree|oak\s+tree|big\s+oak|giant\s+oak|english\s+oak|tree\s+of\s+life|under\s+(?:a|the)\s+(?:(?:big|giant|huge|old|ancient|lone|oak|sakura|cherry|blossom|autumn|fall|winter|snowy|spring|golden|pink|blue|purple|lavender|red|white)\s+){0,2}tree|(?:sakura|cherry\s+blossom|cherry|blossom|autumn|fall|maple|winter|snowy|frosted|spring|golden)\s+(?:big\s+|giant\s+|lone\s+|oak\s+)?tree|(?:red|crimson|scarlet|pink|blush|white|ivory|lavender|purple|violet|blue|cyan|yellow|gold|orange|peach|coral|emerald|green)\s+(?:(?:big|giant|huge|lone|oak|blossom|flowering)\s+){0,2}tree)\b/i.test(lowerAll);
  const explicitContainer = settings.has("vase") || settings.has("bouquet") || settings.has("flowerbox") || settings.has("heartbox")
    || settings.has("photobouquet") || settings.has("conebouquet") || settings.has("conecup")
    || settings.has("christmas") || settings.has("diorama") || settings.has("moonpond") || settings.has("pond") || settings.has("waterfall");
  let heroTree: HeroTreeSpec | undefined;
  if (!askedHolidayTree && !isPaperPrompt && !settings.has("underwater") && (askedBigTree || (askedFlowerPlanet && !explicitContainer))) {
    // Parse explicit tree color strictly from words modifying "tree" / "oak" so flower colors stay untouched!
    const treeColorMatch = lowerAll.match(/\b(red|crimson|scarlet|ruby|pink|blush|rose|white|ivory|snow|lavender|purple|violet|lilac|blue|cyan|cobalt|ice|yellow|gold|golden|amber|orange|peach|coral)\s+(?:(?:big|giant|huge|tall|lone|single|ancient|great|oak|sakura|cherry|blossom|autumn|fall|winter|snowy|spring|flowering)\s+){0,2}(?:tree|oak)\b/i);
    const mapTreeColor = (w?: string): ColorName | undefined => {
      if (!w) return undefined;
      const c = w.toLowerCase();
      if (/^(?:red|crimson|scarlet|ruby)$/.test(c)) return "red";
      if (/^(?:pink|blush|rose)$/.test(c)) return "pink";
      if (/^(?:white|ivory|snow)$/.test(c)) return "white";
      if (/^(?:lavender|purple|violet|lilac)$/.test(c)) return "lavender";
      if (/^(?:blue|cyan|cobalt|ice)$/.test(c)) return "blue";
      if (/^(?:yellow|gold|golden|amber)$/.test(c)) return "yellow";
      if (/^(?:orange|peach|coral)$/.test(c)) return "orange";
      return undefined;
    };
    const treeColor = mapTreeColor(treeColorMatch?.[1]);
    const isSakuraTree = /\b(?:sakura|cherry\s+blossom|cherry\s+tree|blossom\s+tree)\b/i.test(lowerAll);
    const isAutumnTree = /\b(?:autumn|fall\s+tree|fall\s+oak|maple\s+tree|october|november)\b/i.test(lowerAll);
    const isWinterTree = /\b(?:winter|snowy\s+tree|frosted\s+tree|frozen\s+tree|icy\s+tree)\b/i.test(lowerAll) || weather.has("snow");
    const isSpringTree = /\bspring\b/i.test(lowerAll);
    const season: HeroTreeSeason = isSakuraTree ? "sakura"
      : isAutumnTree ? "autumn"
      : isWinterTree ? "winter"
      : isSpringTree ? "spring"
      : treeColor ? "custom"
      : "oak";
    if (isWinterTree && !/\b(?:no\s+snow|without\s+snow)\b/i.test(lowerAll)) {
      weather.add("snow");
    }
    const askedHangingPhotos = /\b(?:hanging\s+(?:photos?|pictures?|polaroids?|memories)|(?:photos?|pictures?|polaroids?|memories)\s+(?:hanging\s+)?(?:on|from|in)\s+(?:the\s+)?(?:tree|oak|branches?|boughs?)|photo\s+tree|memory\s+tree)\b/i.test(lowerAll);
    const askedHangingLanterns = /\b(?:hanging\s+lanterns?|tree\s+lanterns?|lanterns?\s+(?:hanging\s+)?(?:on|from|in)\s+(?:the\s+)?(?:tree|oak|branches?|boughs?)|paper\s+lanterns?)\b/i.test(lowerAll)
      || (/\blanterns?\b/i.test(lowerAll) && !/\b(?:floating|sky|wish|photo|new\s+year|hillside)\s+(?:\w+\s+)?lanterns?\b/i.test(lowerAll));
    const askedFairyLights = /\b(?:fairy\s+lights?|string\s+lights?|tree\s+lights?|twinkle\s+lights?|warm\s+lights?|hanging\s+lights?|glowing\s+lights?|lights?\s+(?:on|in|draped)\s+(?:the\s+)?(?:tree|oak|branches?))\b/i.test(lowerAll);
    const askedTorches = /\b(?:tiki\s+torch(?:es)?|fire\s+torch(?:es)?|flaming\s+torch(?:es)?|garden\s+torch(?:es)?|torch\s+lights?|torch(?:es)?)\b/i.test(lowerAll);
    const askedSwing = /\b(?:tree\s+swing|rope\s+swing|wooden\s+swing|flower\s+swing|swing(?:ing)?)\b/i.test(lowerAll);
    const askedCarvedHeart = /\b(?:carved\s+heart|carved\s+initials?|initials?\s+on\s+(?:the\s+)?(?:tree|bark|trunk)|bark\s+carving|carve\s+our\s+(?:names?|initials?)|heart\s+carving)\b/i.test(lowerAll);
    const carvedPairMatch = askedCarvedHeart
      ? text.match(/\b(?:carved\s+(?:heart|initials?)|initials?|carving)\s+(?:with\s+|of\s+)?([A-Za-z]{1,2})\s*(?:\+|&|and|♥|❤|x)\s*([A-Za-z]{1,2})\b/i)
      : null;
    const carvedText = carvedPairMatch ? `${carvedPairMatch[1].toUpperCase()} ♥ ${carvedPairMatch[2].toUpperCase()}` : undefined;
    const askedWishRibbons = /\b(?:wish\s+ribbons?|tanabata|tanzaku|wish\s+tags?|ribbons?\s+(?:hanging\s+)?(?:on|from)\s+(?:the\s+)?(?:tree|oak|branches?)|silk\s+ribbons?)\b/i.test(lowerAll);
    const askedWisteria = /\b(?:wisteria|hanging\s+vines?|willow\s+vines?|glowing\s+vines?|floral\s+garlands?|flower\s+vines?|cascading\s+vines?)\b/i.test(lowerAll);
    const askedWindChimes = /\b(?:wind\s+chimes?|furin|suncatchers?|crystal\s+prisms?|hanging\s+crystals?|glass\s+chimes?)\b/i.test(lowerAll);
    const askedFireflyJars = /\b(?:mason\s+jars?|firefly\s+jars?|jar\s+lanterns?|jars?\s+of\s+fireflies)\b/i.test(lowerAll);
    const askedTreePicnic = /\b(?:picnic\s+blanket|under[-\s]?tree\s+picnic|picnic\s+basket|cozy\s+picnic|picnic)\b/i.test(lowerAll);
    const askedCampfire = /\b(?:campfire|camp\s+fire|bonfire|fire\s+pit)\b/i.test(lowerAll);
    const askedStonePath = /\b(?:stepping\s+stones?|stone\s+path|glowing\s+mushrooms?|fairy\s+mushrooms?|mushroom\s+path)\b/i.test(lowerAll);
    const askedSunbeams = /\b(?:sunbeams?|god\s+rays?|light\s+rays?|sun\s+rays?|sunlight\s+beams?)\b/i.test(lowerAll);
    if (askedHangingLanterns && !/\b(?:floating|sky|wish)\s+(?:\w+\s+)?lanterns?\b/i.test(lowerAll)) {
      effects.delete("skylanterns");
    }
    if (askedHangingPhotos) {
      photos = true;
      if (!/\b(?:fairy[-\s]?light\s+string|string\s+lights?|heart\s+of\s+photos?|scrapbook|board|arch|halo|moon[-\s]?gate|wish\s+lanterns?|photo\s+lanterns?)\b/i.test(lowerAll)) {
        layout = "tucked";
      }
    }
    // Keep the towering oak centerpiece even when "lanterns" or "picnic blanket" was mentioned!
    settings.delete("lanternhill");
    if (askedTreePicnic) surface = undefined; // picnic blanket is built right under the giant oak roots instead of replacing the meadow!
    heroTree = {
      season,
      ...(treeColor ? { color: treeColor } : {}),
      // Lone centerpiece tree whenever "one big tree" / lone tree / centerpiece oak/sakura/autumn/winter tree is requested -> ZERO extra background trees!
      lone: askedBigTree || askedFlowerPlanet,
      ...(askedFlowerPlanet ? { flowerPlanet: true } : {}),
      ...(isSakuraTree ? { blossoms: true } : {}),
      ...(askedHangingPhotos ? { hangingPhotos: true } : {}),
      ...(askedHangingLanterns ? { hangingLanterns: true } : {}),
      ...(askedFairyLights ? { fairyLights: true } : {}),
      ...(askedTorches ? { torches: true } : {}),
      ...(askedSwing ? { swing: true } : {}),
      ...(askedCarvedHeart ? { carvedHeart: true, ...(carvedText ? { carvedText } : {}) } : {}),
      ...(askedWishRibbons ? { wishRibbons: true } : {}),
      ...(askedWisteria ? { wisteria: true } : {}),
      ...(askedWindChimes ? { windChimes: true } : {}),
      ...(askedFireflyJars ? { fireflyJars: true } : {}),
      ...(askedTreePicnic ? { picnic: true } : {}),
      ...(askedCampfire ? { campfire: true } : {}),
      ...(askedStonePath ? { stonePath: true } : {}),
      ...(askedSunbeams ? { sunbeams: true } : {}),
    };
    if (!explicitContainer) {
      setting = "meadow";
      settings.add("meadow");
    }
    // "One big tree in a field of red roses": the word "one" belongs to the tree, NOT a single flower!
    if (count === 1 && /\b(?:one|a\s+single|single)\s+(?:(?:big|giant|huge|tall|lone|ancient|great|oak|sakura|cherry|blossom|autumn|fall|winter|snowy|spring|\w+)\s+){0,3}tree\b/i.test(lowerAll)
      && !/\b(?:one|a\s+single|single)\s+(?:rose|peony|tulip|lily|sunflower|daisy|lotus|orchid|dandelion|flower|bloom|stem)\b/i.test(lowerAll)) {
      count = undefined;
    }
    // Ensure a lush field full of flowers always blooms around the tree even if only the tree was named!
    if (!flowers.length) {
      if (season === "sakura") {
        flowers.push({ kind: "daisy", name: ["wildflower", "wildflowers"], color: treeColor ?? "pink" });
        flowers.push({ kind: "tulip", name: ["tulip", "tulips"], color: "white" });
      } else if (season === "autumn") {
        flowers.push({ kind: "sunflower", name: ["sunflower", "sunflowers"], color: "yellow" });
        flowers.push({ kind: "daisy", name: ["wildflower", "wildflowers"], color: "orange" });
      } else if (season === "winter") {
        flowers.push({ kind: "rose", name: ["winter rose", "winter roses"], color: "white" });
        flowers.push({ kind: "tulip", name: ["tulip", "tulips"], color: treeColor ?? "blue" });
      } else if (treeColor) {
        flowers.push({ kind: "daisy", name: ["wildflower", "wildflowers"], color: treeColor });
        flowers.push({ kind: "tulip", name: ["tulip", "tulips"], color: "white" });
      } else {
        flowers.push({ kind: "daisy", name: ["wildflower", "wildflowers"], color: "yellow" });
        flowers.push({ kind: "tulip", name: ["tulip", "tulips"], color: "pink" });
        flowers.push({ kind: "daisy", name: ["daisy", "daisies"], color: "white" });
      }
    }
  }
  // Van Gogh impasto still life: default to the iconic 1888 two-tone ceramic vase (and sunflowers if no flower was named)
  // when no explicit outdoor/container setting or bouquet wrap was asked. "Starry night" implies night sky + stars!
  if (style === "vangogh") {
    if (/\bstarry\s+night\b/i.test(lowerAll)) {
      if (!sky) impliedSky = "night";
      effects.add("stars");
    }
    if (!flowers.length) {
      flowers.push({ kind: "sunflower", name: ["sunflower", "sunflowers"], color: "yellow" });
    }
    if (!setting && !surface && !popup && !unbox && !heartStems && !(trims.wrap || trims.ribbon || pattern || wrapShape || sleeve || filler || tie || backdrop) && ![...creatures.values()].some(c => c.kind === "robot" || c.kind === "koi")) {
      setting = "vase";
      vaseStyle ??= "ceramic";
      count ??= 15;
    } else if (setting === "vase") {
      vaseStyle ??= "ceramic";
      count ??= 15;
    }
  }
  if (!setting && heartStems) setting = "meadow";
  if (!setting && count === 1) setting = "single";
  // "A group of dandelions", "groups of dandelions", "a clump/cluster of dandelions", or 2..7 dandelions grows a lush wild dandelion clump!
  const askedDandelionClump = allDandelions && !surface && !popup && !unbox && !heartStems
    && !(trims.wrap || trims.ribbon || pattern || wrapShape || sleeve || filler || tie || backdrop)
    && (/\b(?:groups?|clumps?|clusters?|patch(?:es)?|tufts?|family)\s+of\s+(?:[a-z-]+\s+){0,2}dandelions?\b|\bdandelion\s+(?:groups?|clumps?|clusters?|patch(?:es)?|tufts?)\b/i.test(lowerAll)
      || (!setting && count !== undefined && count >= 2 && count <= 7));
  if (askedDandelionClump && (!setting || setting === "meadow")) {
    setting = "spray";
  }
  if (setting === "single" && settings.has("pond")) setting = "pond";
  // "A single rose in a glass vase" is one stem in a vase, not a stem on its own little island.
  if (setting === "single" && settings.has("vase")) setting = "vase";
  // "A single red flower in a meadow" is one hero stem growing in a sweeping wildflower meadow (no vase!).
  if (setting === "single" && settings.has("meadow")) setting = "meadow";
  if (heartStems && setting === "single") setting = "meadow";
  if (heartStems && (count === undefined || count < 2)) count = 2;
  if (heartStems && !/\b(?:floating|falling|shower\s+of|burst\s+of|little)\s+hearts?\b|\bwith\s+hearts\b/i.test(text)) {
    effects.delete("hearts");
  }
  // Fine-art luminous botanical portrait: when crystaldew, prism, or biolum is asked without an explicit container/outdoor
  // setting (or wraps/surface/popup/robots/aurora), stage 1, 2, 3, or a cluster of bare luminous stems against dark midnight space!
  const hasLuminousAura = effects.has("crystaldew") || effects.has("prism") || effects.has("biolum");
  const isBareLuminousCandidate = hasLuminousAura && !effects.has("aurora") && !surface && !popup && !unbox && !heartStems
    && !(trims.wrap || trims.ribbon || pattern || wrapShape || sleeve || filler || tie || backdrop)
    && ![...creatures.values()].some(c => c.kind === "robot" || c.kind === "koi");
  if (!setting && isBareLuminousCandidate) {
    setting = "portrait";
    if (count === undefined) {
      const firstFlowerMatch = matches.find(m => m.concept.group === "flower");
      const askedPlural = Boolean(firstFlowerMatch && firstFlowerMatch.concept.group === "flower" && firstFlowerMatch.text === firstFlowerMatch.concept.name[1] && firstFlowerMatch.concept.name[1] !== firstFlowerMatch.concept.name[0]);
      const isSpiderLily = flowers.some(f => f.form === "spiderlily");
      count = isSpiderLily && askedPlural ? 5 : askedPlural ? 3 : 1;
    }
  }
  if (setting === "single" && isBareLuminousCandidate) {
    setting = "portrait";
    count ??= 1;
  }
  if (setting === "portrait" && count === undefined) {
    const firstFlowerMatch = matches.find(m => m.concept.group === "flower");
    const askedPlural = Boolean(firstFlowerMatch && firstFlowerMatch.concept.group === "flower" && firstFlowerMatch.text === firstFlowerMatch.concept.name[1] && firstFlowerMatch.concept.name[1] !== firstFlowerMatch.concept.name[0]);
    const isSpiderLily = flowers.some(f => f.form === "spiderlily");
    count = isSpiderLily && askedPlural ? 5 : askedPlural ? 3 : 1;
  }
  if (setting === "portrait" && weather.has("mist") && !/\b(?:mist|misty|fog|foggy|haze|hazy|steam|vapor|smoke|smoky|dry\s+ice|incense)\b/i.test(lowerAll)) {
    // Keep fine-art obsidian portraits crisp (words like "ethereal" in "ethereal light wisps" shouldn't lay floor fog).
    weather.delete("mist");
    fogKind = undefined;
    fogColor = undefined;
  }
  if (setting === "single" && settings.has("lanternhill")) setting = "lanternhill";
  if (setting === "lanternhill" && !flowers.length) {
    // Classic lantern hillside defaults to luminous ivory white tulips when no specific flower is named!
    flowers.push({ kind: "tulip", name: ["tulip", "tulips"], color: "white" });
  }
  // If user asked "crystal peony", "glowing spider lilies", etc. without naming another flower, make sure that flower grows!
  if (hasLuminousAura && !flowers.length) {
    if (/\bpeon(?:y|ies)\b/i.test(lowerAll)) flowers.push({ kind: "peony", name: ["peony", "peonies"], color: "white" });
    else if (/\bspider\s+lil(?:y|ies)\b/i.test(lowerAll)) flowers.push({ kind: "lily", name: ["spider lily", "spider lilies"], color: "lavender", form: "spiderlily" });
    else if (/\blil(?:y|ies)\b/i.test(lowerAll)) flowers.push({ kind: "lily", name: ["lily", "lilies"], color: "white" });
    else if (/\btulips?\b/i.test(lowerAll)) flowers.push({ kind: "tulip", name: ["tulip", "tulips"], color: "white" });
    else if (/\blotus(?:es)?\b/i.test(lowerAll)) flowers.push({ kind: "lotus", name: ["lotus", "lotuses"], color: "white" });
    else if (/\borchids?\b/i.test(lowerAll)) flowers.push({ kind: "lily", name: ["orchid", "orchids"], color: "lavender", form: "phalaenopsis" });
    else if (/\bsunflowers?\b/i.test(lowerAll)) flowers.push({ kind: "sunflower", name: ["sunflower", "sunflowers"], color: "yellow" });
    else if (/\bdais(?:y|ies)\b/i.test(lowerAll)) flowers.push({ kind: "daisy", name: ["daisy", "daisies"], color: "white" });
    else if (/\b(?:hibiscus|gumamela)\b/i.test(lowerAll)) flowers.push({ kind: "lily", name: ["gumamela", "gumamela"], color: "red", form: "hibiscus" });
    else if (/\bdandelions?\b/i.test(lowerAll)) flowers.push({ kind: "daisy", name: ["dandelion", "dandelions"], color: "white", form: "dandelion" });
    else if (/\broses?\b/i.test(lowerAll)) flowers.push({ kind: "rose", name: ["rose", "roses"], color: "white" });
    else if (effects.has("crystaldew")) flowers.push({ kind: "peony", name: ["peony", "peonies"], color: "white" });
    else if (effects.has("prism")) flowers.push({ kind: "lily", name: ["lily", "lilies"], color: "white" });
  }

  // "Three daisies on a single stem" is one branching plant, not one flower.
  if (setting === "single" && count !== undefined && count > 1) setting = "spray";
  // Small flowers (cherry blossom, jasmine, forget-me-nots) never grow one to a long stalk: "a single" one is a sprig.
  if (setting === "single" && (flowers[0]?.form === "blossom" || flowers[0]?.form === "twig")) { setting = "spray"; count = undefined; }
  // "Aurora" without an explicit container/wrap naturally stages the flowers in a lush open field under the dancing northern lights!
  if (!setting && effects.has("aurora") && flowers.length > 0 && !surface && !popup && !unbox && !(trims.wrap || trims.ribbon || pattern || wrapShape || sleeve || filler || tie || backdrop)) {
    setting = "meadow";
  }
  if (!setting) setting = flowers.length && flowers.every(f => f.kind === "lotus") ? "pond" : "bouquet";
  // A koi or a toad needs water nearby; give them a pond unless the prompt placed them elsewhere.
  if (!settings.size && [...creatures.values()].some(c => c.kind === "koi")) setting = "pond";
  // WALL-E and EVE (or a cat) can't stand on the moonlit pond's water, and a gift box has nowhere to land on it: with
  // either asked for, it's the classic pond (at night), so nothing named goes missing.
  if (setting === "moonpond" && (unbox || [...creatures.values()].some(c => c.kind === "robot" || c.kind === "cat" || c.kind === "blocky"))) setting = "pond";
  // In a pop-up book the moonlit pond opens as the book's own pond room, by night.
  if (setting === "moonpond" && popup) setting = "pond";
  // Under the sea there are only the fish (and any flowers): nothing from dry land comes down (no cats, people, robots,
  // birds or butterflies, no gifts on the floor), no weather, no fireflies, and it is its own place (no box, no book).
  // A color said with the fish ("pink fish"), or said with no flower named, is the fish's.
  const fishColor = setting === "underwater" ? [...creatures.values()].find(c => c.kind === "koi")?.tint ?? (flowers.length ? undefined : colors[0]) : undefined;
  if (setting === "underwater") {
    creatures.clear(); weather.clear(); effects.delete("fireflies"); effects.delete("seeds"); effects.delete("shootingstars"); effects.delete("fireworks"); effects.delete("skylanterns"); effects.delete("sparkler"); gifts.length = 0;
    unbox = false; popup = false; room = false; surface = undefined;
    fogKind = undefined; fogColor = undefined;
    // Stripped sky-only effects (fireworks/shootingstars/skylanterns) should not drag a sunlit reef into night unless night/stars/moon was explicitly asked.
    if (!sky && !effects.has("stars")) impliedSky = undefined;
  }

  // Robots appear exactly as named, WALL-E listed first.
  const named = new Set([...creatures.values()].filter(c => c.kind === "robot").flatMap(c => c.species === "pair" ? ["WALL-E", "EVE"] : [c.species]));
  // Koi only live in water: in a vase, a bouquet or a meadow there is none for them, so they aren't promised either.
  const watery = setting === "pond" || setting === "waterfall"; // (koi would swim unseen under the moonlit pond's mirror)
  const company = [...robotPair.filter(r => named.has(r.species)), ...[...creatures.values()].filter(c => c.kind !== "robot" && (c.kind !== "koi" || watery))];
  // With robots named and no place, number or koi (koi need a pond) asked for, the robots are the whole scene and any flower named is
  // the one in a hand: WALL-E always holds one (a red rose unless told otherwise); EVE alone only holds a named one.
  // A gift box always holds flowers, so robots named with one stand beside it rather than being the whole scene.
  const koiHere = [...creatures.values()].some(c => c.kind === "koi");
  const told = matches.some(m => m.concept.group === "hold"); // "EVE holding a flower"
  // the snowman has hands for more (WALL-E, when he's there, brings the flower himself):
  //  - a little bouquet hugged in both arms, when the prompt asks for a plain bouquet or a number of flowers and no
  //    other place ("the snowman with a bouquet of red roses", "the snowman holding seven tulips");
  //  - one stem, "a single" one included ("the snowman holding a single sunflower"), or whatever he's told to hold, give or
  //    smell (in a vase's or a meadow's flowers he'd have to climb to reach one, so he's handed his own);
  //  - and with a gift box, told to hold or give, he's the surprise inside it, flowers in hand.
  const snowman = named.has("Snowman"), jirachi = named.has("Jirachi"), bulbasaur = named.has("Bulbasaur"), hands = (snowman || jirachi || bulbasaur) && !named.has("WALL-E");
  const offered = told || matches.some(m => m.concept.group === "action" && (m.concept.id === "give" || m.concept.id === "sniff"));
  const onlyBouquet = settings.size > 0 && [...settings].every(s => s === "bouquet");
  // A place, a gift or a pop-up book asked for is a scene the characters join, never one they replace ("tulips in a pop-up
  // book with paper cranes, WALL-E giving EVE a rose"); wrapping asked for is a bouquet: in the snowman's/Jirachi's arms,
  // or one WALL-E and EVE stand beside.
  const staged = (!!surface && !(surface === "beach" && !flowers.length)) || gifts.length > 0 || popup;
  const dressed = !!(trims.wrap || trims.ribbon || pattern || wrapShape || sleeve || filler || tie || backdrop);
  const robotsAt = matches.flatMap(m => m.concept.group === "creature" && m.concept.kind === "robot"
    ? [{ at: m.at, who: (m.concept.species === "pair" ? ["WALL-E", "EVE"] : [m.concept.species]) as Robot[] }] : []);
  // Per-character holding clauses ("Bulbasaur holding two red roses with Jirachi holding one flower"):
  // when 2+ named characters each have their own hold/give/sniff/bouquet clause, give EACH character exactly what was asked for!
  const parseClauseCount = (clauseText: string): number | undefined => {
    const m = clauseText.match(countPattern);
    if (!m) return undefined;
    const w = m[1];
    if (w === "two dozen") return 24;
    if (w === "half a dozen") return 6;
    if (w === "a dozen") return 12;
    if (w === "a pair of" || w === "a couple of") return 2;
    if (w === "a few") return 3;
    return numberWords[w] ?? Number(w);
  };
  const parsedHolds: CharacterHold[] = [];
  if (robotsAt.length >= 2) {
    for (let i = 0; i < robotsAt.length; i++) {
      if (robotsAt[i].who.length !== 1) continue;
      const who = robotsAt[i].who[0];
      if (parsedHolds.some(h => h.robot === who)) continue;
      const start = robotsAt[i].at;
      const end = i + 1 < robotsAt.length ? robotsAt[i + 1].at : tokens.length;
      const clauseMatches = matches.filter(m => m.at > start && m.at < end);
      const hasHold = clauseMatches.some(
        m => m.concept.group === "hold" || (m.concept.group === "action" && (m.concept.id === "give" || m.concept.id === "sniff")),
      );
      const clauseBouquet = clauseMatches.some(m => m.concept.group === "setting" && m.concept.id === "bouquet");
      if (!hasHold && !clauseBouquet) continue;

      const clauseFlowers = clauseMatches.filter(m => m.concept.group === "flower");
      const clauseColors = clauseMatches
        .filter(m => m.concept.group === "color")
        .map(m => (m.concept as { id: ColorName }).id);
      const clauseCount = parseClauseCount(tokens.slice(start + 1, end).join(" "));

      const idxOf = (m?: (typeof matches)[number]) => {
        if (!m || m.concept.group !== "flower") return 0;
        const name0 = (m.concept as { name: [string, string] }).name[0];
        const idx = flowers.findIndex(f => f.name[0] === name0);
        return idx >= 0 ? idx : 0;
      };
      const flowerIdx = idxOf(clauseFlowers[0]);
      const flower2Idx = clauseFlowers.length > 1 ? idxOf(clauseFlowers[1]) : flowerIdx;

      const isPair = who === "Bulbasaur" && !clauseBouquet
        && (clauseCount === 2 || (clauseCount === undefined && clauseFlowers.length >= 2));
      const isBunch = !isPair && (who === "Bulbasaur" || who === "Jirachi" || who === "Snowman")
        && (clauseBouquet || (clauseCount !== undefined && clauseCount > 1));

      parsedHolds.push({
        robot: who,
        carry: isPair ? "pair" : isBunch ? "bunch" : "single",
        flowerIdx,
        ...(isPair ? { flower2Idx } : {}),
        ...(clauseColors[0] ? { color: clauseColors[0] } : {}),
        ...(isPair && clauseColors.length > 1 ? { color2: clauseColors[1] } : clauseColors[0] && isPair ? { color2: clauseColors[0] } : {}),
        ...(isBunch ? { count: Math.min(15, Math.max(3, clauseCount ?? 9)) } : {}),
      });
    }
  }
  const multiHold = parsedHolds.length >= 2 ? parsedHolds : undefined;
  const pairHeld = bulbasaur && hands && !koiHere && !staged && !onlyBouquet && !dressed && !settings.size && (!unbox || offered)
    && (multiHold ? parsedHolds.some(h => h.robot === "Bulbasaur" && h.carry === "pair") : (count === 2 || (count === undefined && flowers.length === 2 && offered)));
  // Bulbasaur can ALSO hold 2 individual stems ("holding two red roses") while standing inside any venue (meadow, pond, beach, etc.)!
  const bulbaScenePair = bulbasaur && !pairHeld && offered && !onlyBouquet && !dressed && count === 2
    && (!multiHold || parsedHolds.some(h => h.robot === "Bulbasaur" && h.carry === "pair"));
  const bunch = hands && !pairHeld && !bulbaScenePair && !koiHere && !staged && (onlyBouquet || (!settings.size && ((count ?? 0) > 1 || dressed))) && (!unbox || offered);
  // (Another flower named besides the one in a hand, "lavender tulips, WALL-E giving EVE a rose", is a scene of its own
  // that they join, not one they replace.)
  const open = !staged && flowers.length <= 1 && (hands ? [...settings].every(s => s === "single") && (count ?? 1) === 1 : !settings.size && count === undefined && !dressed);
  const multiBare = Boolean(multiHold && !koiHere && !staged && (!settings.size || onlyBouquet) && !unbox);
  const bare = named.size > 0 && !koiHere && (multiBare || bunch || pairHeld || (open && (!unbox || (hands && named.size === 1 && offered))));
  const holder = named.has("WALL-E") ? "WALL-E" as const
    : bulbasaur && (bunch || pairHeld || (bare ? flowers.length > 0 || offered : offered)) ? "Bulbasaur" as const
    : jirachi && (bunch || (bare ? flowers.length > 0 || offered : offered)) ? "Jirachi" as const
    : snowman && (bunch || (bare ? flowers.length > 0 || offered : offered)) ? "Snowman" as const
    : bare && (flowers.length || told) && named.has("EVE") ? "EVE" as const : undefined;
  // The flower in that hand: the one named with the giving or holding ("pink tulips…, WALL-E giving EVE a rose" is a
  // rose), else the first one named.
  const handed = matches.findIndex(m => m.concept.group === "hold" || (m.concept.group === "action" && ["give", "sniff"].includes(m.concept.id)));
  const handedFlower = handed < 0 ? undefined : matches.slice(handed + 1).find(m => m.concept.group === "flower" && m.at - matches[handed].at <= 5 && readsOn(matches[handed].at, m.at));
  const heldAt = handedFlower?.concept.group === "flower" ? flowers.findIndex(f => f.name[0] === (handedFlower.concept as { name: [string, string] }).name[0]) : -1;
  // What each robot does. An action belongs to the robots named just before it, names a word or two apart counting as
  // one group ("EVE and WALL-E dancing"); said first, to those named right after it, and said right before a name
  // ("happy EVE", "shy WALL-E"), to that one. Only EVE flies.
  const groupOf = (k: number) => {
    let a = k, b = k;
    while (a > 0 && robotsAt[a].at - robotsAt[a - 1].at <= 2) a--;
    while (b < robotsAt.length - 1 && robotsAt[b + 1].at - robotsAt[b].at <= 2) b++;
    return robotsAt.slice(a, b + 1).flatMap(r => r.who);
  };
  // A feeling said right beside a blocky person, before or after ("a shy blocky girl", "a blocky boy <3", "a happy
  // big blocky girl"), is theirs: it shows on their face. (Then it isn't WALL-E's or EVE's.)
  const blockyAt = matches.filter(m => m.concept.group === "creature" && m.concept.kind === "blocky");
  const felt = new Set<(typeof matches)[number]>();
  for (const m of matches) {
    if (m.concept.group !== "action" || !feelings.includes(m.concept.id)) continue;
    const end = m.at + m.text.split(" ").length;
    const near = blockyAt.find(b => b.at === end || (b.at === end + 1 && !!sizeWords[tokens[end]]) || b.at + b.text.split(" ").length === m.at);
    if (!near || near.concept.group !== "creature") continue;
    for (const c of creatures.values()) if (c.kind === "blocky" && c.species === near.concept.species) c.feeling ??= m.concept.id;
    felt.add(m);
  }
  const moves: RobotMove[] = [];
  for (const m of matches) {
    if (m.concept.group !== "action" || felt.has(m) || setting === "underwater") continue;
    const move = m.concept.id;
    // A robot named right before it ("EVE <3 WALL-E"), else right after it ("happy EVE"), else the nearest before.
    let k = robotsAt.findIndex(r => r.at === m.at - 1);
    if (k < 0) k = robotsAt.findIndex(r => r.at === m.at + m.text.split(" ").length);
    if (k < 0) for (let j = 0; j < robotsAt.length; j++) if (robotsAt[j].at < m.at) k = j;
    if (k < 0) k = robotsAt.findIndex(r => r.at > m.at);
    if (k < 0) continue;
    // EVE and Jirachi both fly! And the snowman's own moves (warm hug, melting, sneezing…) belong to him (Jirachi also shares hug/sniff/kiss/clap!).
    const flyers: Robot[] = [...(named.has("EVE") ? ["EVE" as const] : []), ...(named.has("Jirachi") ? ["Jirachi" as const] : [])];
    const sharedCharMoves: Move[] = ["hug", "sniff", "kiss", "clap", "bow", "give"];
    const who = move === "fly"
      ? (groupOf(k).filter(r => flyers.includes(r)).length ? groupOf(k).filter(r => flyers.includes(r)) : flyers)
      : snowmanMoves.includes(move)
        ? groupOf(k).filter(r => r === "Snowman" || ((r === "Jirachi" || r === "Bulbasaur") && sharedCharMoves.includes(move)))
        : groupOf(k);
    for (const robot of who) if (!moves.some(x => x.robot === robot && x.move === move)) moves.push({ robot, move });
  }

  // Melting for someone, or blowing them a kiss, is wholehearted; clapping is a celebration.
  if (moves.some(m => m.move === "melt" || m.move === "kiss")) moods.add("passion");
  if (moves.some(m => m.move === "clap")) moods.add("joy");

  // Two blocky people (a couple, or two said) can do something together, said anywhere in the prompt.
  const blockyCount = [...creatures.values()].filter(c => c.kind === "blocky").reduce((n, c) => n + (c.species === "blocky couple" ? 2 : c.count), 0);
  const lower = prompt.toLowerCase();
  const pairAct = blockyCount >= 2 ? pairWords.find(([, re]) => re.test(lower))?.[0] : undefined;
  // (Proposing, he holds the ring: no second ring box sits on the floor.)
  if (pairAct === "propose") for (let i = gifts.length - 1; i >= 0; i--) if (gifts[i].kind === "ring") gifts.splice(i, 1);
  // (A proposal, a kiss or a hug is wholehearted.)
  if (pairAct === "propose" || pairAct === "kiss" || pairAct === "hug") moods.add("passion");
  const said = count; // the number as written, before this setting's limits
  const [min, max] = countRange[setting];
  // (A petite paper cone holds about seven.)
  count = Math.min(max, Math.max(min, count ?? (setting === "bouquet" && wrapShape === "cone" ? 7 : defaultCount[setting])));
  // What the snowman/Bulbasaur holds: a pair of stems (one per vine) or a small hand-tied bouquet.
  if (pairHeld) count = 2;
  else if (bulbaScenePair && setting === "meadow") count = defaultCount.meadow;
  else if (bunch) count = said !== undefined ? Math.min(15, Math.max(3, said)) : 9;
  // A Christmas gift wrapped as a box opens (its sides falling flat) to a hand-tied bouquet: the flowers named, else
  // red roses, a dozen unless a number is said ("a single" one is one long stem). One dressed as something (Santa, a snowman, a reindeer, a gingerbread
  // house, Santa's sack) stands alone on its snow unless flowers are asked for, and then they lie in the snow round it.
  const chosen = present ?? "snowflake", boxed = setting === "christmas" && wrappedPresents.includes(chosen);
  if (boxed) {
    count = said !== undefined ? Math.min(21, Math.max(1, said)) : 12;
    if (!flowers.length && !colors.length) colors.push("red");
  } else if ((setting === "christmas" || setting === "diorama" || setting === "holidaytree") && !flowers.length && !counted) count = 0;
  // Under the sea with no flower named, the fish are the whole gift.
  if (setting === "underwater" && !flowers.length && !counted) count = 0;
  // A pop-up paper book holds what stands on a floor (a bouquet, a vase, a box, a Christmas gift…), never flowers growing
  // outdoors or WALL-E and EVE on their own: it is drawn by hand unless another style is said, and it is its own place
  // (no table or studio wall) and its own opening (no surprise box).
  // (A pond, a meadow or a waterfall opens as a painted nature room: drawn only when the words ask.)
  const book = popup && !bare && setting !== "moonpond";
  const wild = ["pond", "waterfall", "meadow"].includes(setting);
  // The toon room: asked for by name, or the pop-up book said with mesh toon. It's drawn in mesh toon.
  const toonRoom = book && !wild && (room || style === "toon");
  if (book) { if (!wild) style ??= toonRoom ? "toon" : "sketch"; unbox = false; }
  // Set down somewhere real: indoor/picnic/bench surfaces stage bouquets & vases, while the Swash coastal beach
  // harmonizes across EVERY compatible floral & character scene (bouquets, vases, single stems, sprays, flower boxes,
  // heart boxes, cone cups, photo bouquets, luminous blooms, and WALL-E & EVE) — strictly EXCLUDED from papercraft,
  // Christmas dioramas, pop-up books, meadows, ponds, waterfalls, lantern hillsides, and underwater worlds!
  const beachCompatible = !book && surface === "beach" && (
    bare || heartStems || ["bouquet", "vase", "single", "spray", "flowerbox", "heartbox", "conecup", "photobouquet", "conebouquet"].includes(setting)
  );
  // Luminous flowers on the beach without explicit paper wrapping stand upright directly in the coastal sand!
  if (beachCompatible && !bare && hasLuminousAura && setting === "bouquet" && !dressed && !settings.has("bouquet")) {
    setting = (count ?? 1) === 1 ? "single" : "spray";
    if (setting === "spray") count = Math.min(count ?? 4, 5);
  }
  const placed = (!book && !!surface && (setting === "bouquet" || setting === "vase")) || beachCompatible;
  if (placed && !bare && setting === "bouquet" && (!wrapShape || wrapShape === "slim")) wrapShape = "lying";
  // Sensible combination rules — keep every rich visual combo that works, and strip effects that clash with a scene's physics or medium:
  // 0. "Blowing in the wind" / "blowing away" on non-dandelion flowers (roses, gumamela/hibiscus, tulips, sunflowers…)
  //    peels that flower's OWN petals into the breeze instead of spawning dandelion seeds (unless dandelions/seeds/feathers were named).
  if (effects.has("seeds") && !flowers.some(f => f.form === "dandelion") && !tokens.some(w => /^(dandelion|dandelions|seed|seeds|feather|feathers|fluff|wish|wishes)$/.test(w))) {
    effects.delete("seeds");
    effects.add("petals");
  }
  // 1. Wind-blown dandelion seeds don't belong underwater, inside closed boxes, Christmas snow plates/dioramas, pop-up rooms, or indoor tables/beds.
  const noSeeds = setting === "underwater" || setting === "christmas" || setting === "diorama" || setting === "holidaytree" || setting === "flowerbox" || setting === "heartbox" || setting === "conecup"
    || book || (placed && (surface === "bed" || surface === "marble" || surface === "table"));
  if (noSeeds) effects.delete("seeds");
  // 2. Photographic cinema grades (35mm grain, moody LUT, golden sunflare) yield to hand-drawn/paper art styles & pop-up books so they never muddy the paper.
  const paperArt = book || style === "toon" || style === "sketch" || style === "watercolor" || style === "vangogh";
  if (paperArt) cinema = undefined;
  // 3. Dry optical sun/camera lens flares don't belong underwater, inside pop-up books, Christmas snow globes/dioramas, or windowless indoor rooms (window sills keep sunlit flares!).
  const noFlare = setting === "underwater" || setting === "christmas" || setting === "diorama" || (setting === "holidaytree" && holidayTree?.world !== "village") || book || (placed && (surface === "bed" || surface === "marble" || surface === "table"));
  if (noFlare) effects.delete("lensflare");
  // 4. Leaf photosynthesis subsurface glow applies to botanical land foliage, not underwater reefs or indoor bare studio stages with no plants.
  const bareIndoors = bare && (sky ?? impliedSky ?? "day") === "day" && !weather.size && !effects.has("seeds");
  if (setting === "underwater" || bareIndoors || ((setting === "christmas" || setting === "diorama") && count === 0)) effects.delete("photosynthesis");
  // 5. Shattered glass view yields inside pop-up paper books and papercraft cardstock worlds;
  //    papercraft also keeps dry paper free of rain, floating surprise boxes, aquatic fish, and photo LUTs,
  //    while honoring ALL sensible flowers, Christmas gift designs, skies, hearts, land characters, and styles!
  const isPapercraft = setting === "diorama" && !!diorama?.startsWith("papercraft");
  if (book || isPapercraft) effects.delete("glass");
  if (isPapercraft) {
    surface = undefined;
    weather.delete("rain");
    if (diorama === "papercraftCozyHome") weather.delete("snow");
    cinema = undefined;
    unbox = false;
    // Remove aquatic-only fish on dry papercraft cardstock; keep land companions & fliers!
    // Inside the cozy paper house, pets (cat & dog) and people are crafted natively in folded cardstock,
    // so strip duplicate non-papercraft cats/blocky figures while keeping WALL-E, EVE, Snowman & butterflies!
    for (let i = company.length - 1; i >= 0; i--) {
      if (
        company[i].kind === "koi"
        || (company[i].kind === "toad" && diorama !== "papercraftFloralBouquet")
        || (diorama === "papercraftCozyHome" && (company[i].kind === "cat" || company[i].kind === "blocky"))
      ) {
        company.splice(i, 1);
      }
    }
    const cozyCouple = diorama === "papercraftCozyHome" && /\b(?:couple|two\s+people|family|friends|together|lovers|partners|husband|wife|boyfriend|girlfriend)\b/i.test(lowerAll);
    if (cozyCouple && !pairAct) {
      // Handled below when building the returned spec.
    }
    // Keep gentle cut-paper dandelion wishes when dandelions are named in papercraft!
    if (flowers.some(f => f.form === "dandelion") && /\b(?:flying|blow\w*|wish\w*|feather\w*|wind|breeze|float\w*)\b/i.test(lowerAll)) {
      effects.add("seeds");
    }
  }
  // Keep volumetric aurora strictly in compatible outdoor skies (exclude underwater, pop-up books, indoor rooms & cozy indoor paper house).
  const noAurora = setting === "underwater" || book || diorama === "papercraftCozyHome" || diorama === "gingerbreadBaker"
    || (setting === "holidaytree" && holidayTree?.world !== "village")
    || (placed && (surface === "bed" || surface === "marble" || surface === "table"));
  if (noAurora) effects.delete("aurora");
  const mood = moodPriority.find(m => moods.has(m)) ?? (occasion ? occasionMoods[occasion] : undefined) ?? "tender";
  const entries = flowers.length ? flowers : [{ kind: "rose" as const, name: ["rose", "roses"] as [string, string] }];

  // Global procedural artistic petal texture finishes (work on EVERY flower — classic & mythic, single stems, bouquets & plucked petals!):
  // Checked carefully so "broken petals" never triggers broken glass, "kintsugi petals" never hijacks the scene into lacquer shader,
  // and "galaxy petals" never forces night sky unless night/stars/moon were also requested!
  let petalFinish: PetalFinish | undefined;
  if (/\b(?:broken|torn|shattered|ripped|frayed|weathered|tattered|cracked|wilted)\s+petals?\b|\bpetals?\s+(?:that\s+(?:are|look)\s+|are\s+)?(?:broken|torn|ripped|frayed|tattered|weathered)\b/i.test(lowerAll)) {
    petalFinish = "broken";
    if (!/\b(?:broken\s+glass|shattered\s+glass|mirror|crystal\s+shards?)\b/i.test(lowerAll)) effects.delete("glass");
  } else if (/\b(?:flame|fire|ember|burning|fiery|blazing|molten|scorched|singed)\s+petals?\b|\bpetals?\s+(?:of\s+fire|on\s+fire|like\s+flames?|made\s+of\s+fire)\b|\bflame[-\s]?tipped\b/i.test(lowerAll)) {
    petalFinish = "flame";
  } else if (/\b(?:autumn|fall|maple|harvest|crisp\s+autumn)\s+petals?\b|\bpetals?\s+(?:that\s+look\s+|like\s+)?(?:autumn|fall\s+leaves?|maple\s+leaves?)\b/i.test(lowerAll)) {
    petalFinish = "autumn";
  } else if (/\b(?:kintsugi|gold[-\s]?cracked|gold[-\s]?veined|gilded\s+cracks?|cracked\s+gold)\s+petals?\b|\bkintsugi\s+(?:roses?|flowers?|peonies|tulips?|lilies|blooms?|bouquet|lotus(?:es)?|solaris|celestia|prism\s+roses?)\b/i.test(lowerAll)) {
    petalFinish = "kintsugi";
    if (spectrum === "kintsugi" && !/\b(?:lacquer|urushi|quadrant|panels?|filter|shader|style)\b/i.test(lowerAll)) {
      spectrum = undefined;
      if (!sky && !/\b(?:night|moon|moonlight|stars?|midnight)\b/i.test(lowerAll)) impliedSky = undefined;
    }
  } else if (/\b(?:frosted|frozen|icy|ice|crystallized|crystal\s+frost|snow[-\s]?rimmed|hoarfrost)\s+petals?\b|\bpetals?\s+(?:frosted|covered\s+in\s+frost|with\s+frost)\b/i.test(lowerAll)) {
    petalFinish = "frosted";
  } else if (/\b(?:galaxy|cosmic|nebula|starry|starfield|constellation)\s+petals?\b|\bpetals?\s+(?:like\s+(?:a\s+)?galaxy|of\s+stars)\b/i.test(lowerAll)) {
    petalFinish = "galaxy";
    const strippedGalaxyPetals = lowerAll.replace(/\b(?:galaxy|cosmic|nebula|starry|starfield|constellation)\s+petals?\b/g, "");
    if (!/\b(?:stars?|starry|starlight|starlit|constellation|galaxy|milky\s+way|night|moon|moonlight|midnight)\b/i.test(strippedGalaxyPetals)) {
      effects.delete("stars");
      if (!sky) impliedSky = undefined;
    }
  } else if (/\b(?:marbled|marble|swirled|swirl|painted\s+swirl|fluid\s+art|ebru|tie[-\s]?dye)\s+petals?\b|\bmarbled\s+(?:roses?|peonies|tulips?|lilies|flowers?|blooms?|bouquet|prism\s+roses?|solaris|celestia)\b/i.test(lowerAll)) {
    petalFinish = "marbled";
  } else if (/\b(?:pressed|dried|vintage|herbarium|parchment|antique|preserved)\s+petals?\b|\b(?:pressed|dried)\s+(?:roses?|flowers?|bouquet|blooms?)\b/i.test(lowerAll)) {
    petalFinish = "pressed";
  } else if (/\b(?:random(?:ized|ise[d]?)?|varied|mixed\s+texture|assorted\s+texture|unique\s+texture|artistic\s+texture|petal[-\s]by[-\s]petal)\s+(?:petal(?:s)?(?:\s+textures?)?|textures?|blooms?|flowers?)\b|\bpetals?\s+by\s+petals?\b|\brandom(?:ized|ise[d]?)?\s+petals?\b/i.test(lowerAll)) {
    petalFinish = "randomized";
  }
  // Naming a petal texture ("with broken petals", "with kintsugi petals", "with flame petals") must NOT accidentally
  // trigger falling/blowing petals unless the prompt also asks for falling/blowing/drifting/wind petals!
  if (petalFinish && effects.has("petals")) {
    const strippedFinish = lowerAll
      .replace(/\b(?:broken|torn|shattered|ripped|frayed|weathered|tattered|cracked|wilted|flame|fire|ember|burning|fiery|blazing|molten|scorched|singed|autumn|fall|maple|harvest|crisp\s+autumn|kintsugi|gold[-\s]?cracked|gold[-\s]?veined|gilded\s+cracks?|cracked\s+gold|frosted|frozen|icy|ice|crystallized|crystal\s+frost|snow[-\s]?rimmed|hoarfrost|galaxy|cosmic|nebula|starry|starfield|constellation|marbled|marble|swirled|swirl|painted\s+swirl|fluid\s+art|ebru|tie[-\s]?dye|pressed|dried|vintage|herbarium|parchment|antique|preserved|random(?:ized|ise[d]?)?|varied|mixed\s+texture|assorted\s+texture|unique\s+texture|artistic\s+texture|petal[-\s]by[-\s]petal)\s+petals?\b/gi, "")
      .replace(/\bpetals?\s+by\s+petals?\b/gi, "");
    if (!/\b(?:falling|drifting|floating|flying|blowing|wind|breeze|shower|rain\s+of|shedding|petals?)\b/i.test(strippedFinish)) {
      effects.delete("petals");
    }
  }

  // Keep Santa's flying sleigh strictly in compatible outdoor scenes (never indoors, underwater, or in a pop-up book!)
  if (santaSleighOverlay && (setting === "underwater" || book || !!surface || diorama === "papercraftCozyHome" || diorama === "gingerbreadBaker" || (setting === "holidaytree" && holidayTree?.world !== "village"))) {
    santaSleighOverlay = false;
  }
  const homeGender: "girl" | "boy" | undefined = diorama === "papercraftCozyHome"
    ? (/\b(?:girl|woman|lady|girlfriend|wife|daughter|mom|mother|sister|she|her|queen|princess)\b/i.test(lowerAll) ? "girl" : "boy")
    : undefined;

  const meadowText = detectMeadowTextSpec(prompt, fallbackName);
  if (meadowText) {
    setting = "meadowtext";
    // Don't let "blue fescue" grass name hijack the flower letters into monochrome blue unless "blue" was also said for flowers!
    if (meadowText.mix === "blueFescue") {
      const withoutBlueFescue = prompt.replace(/\bblue\s*fescue\b/gi, "");
      if (!/\b(?:blue|azure|cobalt|navy|sapphire|ocean|sky)\b/i.test(withoutBlueFescue)) {
        const idx = colors.indexOf("blue");
        if (idx >= 0) colors.splice(idx, 1);
      }
    }
  }

  return {
    flowers: entries, kinds: entries.map(f => f.kind), colors, colorful,
    shade: deep ? "deep" : soft ? "soft" : "true",
    setting, count, mood,
    ...(pairAct ? { pair: pairAct } : diorama === "papercraftCozyHome" && /\b(?:couple|two\s+people|family|friends|together|lovers|partners|husband|wife|boyfriend|girlfriend|boy\s+and\s+girl|man\s+and\s+woman)\b/i.test(lowerAll) ? { pair: "hands" as const } : {}),
    // The moonlit pond is always at night, and always has its fireflies.
    sky: setting === "moonpond" ? "night" : sky ?? impliedSky ?? "day",
    weather: [...weather], effects: setting === "moonpond" && !effects.has("fireflies") ? [...effects, "fireflies"] : [...effects], creatures: company, flowing, ...(bare ? { bare } : {}), ...(holder ? { holder } : {}), ...(holder && heldAt > 0 ? { held: heldAt } : {}), ...(moves.length ? { moves } : {}),
    ...(pairHeld || bulbaScenePair ? { carry: "pair" as const } : bunch ? { carry: "bunch" as const } : {}), ...(multiHold ? { holds: multiHold } : {}), ...(flurry && snowman ? { flurry: true as const } : {}),
    ...(trims.wrap ? { wrap: trims.wrap } : {}), ...(trims.ribbon ? { ribbon: trims.ribbon } : {}),
    ...(pattern ? { pattern } : {}), ...(pattern && wrapAccent ? { wrapAccent } : {}),
    ...(wrapShape ? { wrapShape } : {}), ...(sleeve && wrapShape !== "lying" ? { sleeve: true as const } : {}), ...(filler ? { filler } : {}), ...(tie ? { tie } : {}),
    ...(placed && !isPapercraft ? { surface } : {}),
    // The studio: a hand-tied bouquet only, by day in clear weather, asked for or dressed in a florist style (not set
    // down somewhere real).
    ...(!placed && !book && setting === "bouquet" && !bare && (sky ?? impliedSky ?? "day") === "day" && !weather.size && (backdrop || pattern || wrapShape || sleeve)
      ? { studio: trims.backdrop ? { color: trims.backdrop } : {} } : {}),
    ...(gifts.length && !bare ? { gifts: gifts.slice(0, 4) } : {}),
    ...(unbox ? { unbox: true as const } : {}), ...(book ? { popup: true as const } : {}), ...(toonRoom ? { room: true as const } : {}), ...(unbox && box.length ? { box: { paper: box[0], ...(box[1] ? { ribbon: box[1] } : {}) } } : {}),
    ...(burstKinds.size ? { bursts: bursts.filter(b => burstKinds.has(b)) } : {}),
    ...(tints.length ? { burstTints: tints } : {}),
    ...(photos ? { collage: layout ?? (lightString ? "lights" as const : undefined) ? { layout: layout ?? "lights" } : {} } : {}),
    ...(style ? { style } : {}),
    ...(setting === "vase" && vaseStyle ? { vaseStyle } : {}),
    ...(setting === "vase" && vaseColor ? { vaseColor } : {}),
    ...(spectrum ? { spectrum } : {}),
    ...(cinema ? { cinema } : {}),
    ...(setting === "christmas" ? { present: present ?? "snowflake" } : isPapercraft && present ? { present } : {}),
    ...(setting === "diorama" ? { diorama: diorama ?? "cabin" } : {}),
    ...(setting === "holidaytree" && holidayTree ? { holidayTree } : {}),
    ...(heroTree ? { heroTree } : {}),
    ...(fishColor ? { fish: fishColor } : {}),
    ...(heartStems ? { heartStems: true as const } : {}),
    ...(robotFestive ? { robotFestive } : {}),
    ...(santaSleighOverlay ? { santaSleigh: true as const } : {}),
    ...(homeGender ? { homeGender } : {}),
    ...(fluorescentHex ? { fluorescent: fluorescentHex } : {}),
    ...(fluorescentSelf ? { fluorescentSelf: true as const } : {}),
    ...(effects.has("aurora") && auroraColor ? { auroraColor } : {}),
    ...(weather.has("mist") ? { fog: { kind: fogKind ?? "mist", ...(fogColor ? { color: fogColor } : {}) } } : {}),
    ...(petalFinish ? { petalFinish } : {}),
    ...(meadowText ? { meadowText } : {}),
    seed: hash(text.trim() || "aphrodite"),
  };
}

/** How each bouquet shape is said in its title ("A slim bouquet of…", "…, laid on its side") and its tag. */
const shapeWords: Record<WrapShape, { before: string; after: string; tag: string }> = {
  slim: { before: "slim ", after: "", tag: "Slim & tall" },
  lying: { before: "", after: ", laid on its side", tag: "Laid on its side" },
  flared: { before: "Korean-style ", after: "", tag: "Flared Korean wrap" },
  diamond: { before: "", after: " in diamond-folded paper", tag: "Diamond fold" },
  cone: { before: "petite ", after: " in a paper cone", tag: "Paper cone" },
  gathered: { before: "", after: " in gathered paper", tag: "Gathered paper" },
};

/**
 * The color for the i-th flower of a kind (or of one `entry`): the colors said with that flower, else the colors said
 * on their own ("roses and lilies in pink and white"), else its natural color, with mixed accents when the prompt
 * asks for color.
 */
export function colorFor(spec: FlowerSpec, kind: FlowerKind, i: number, entry?: FlowerEntry): ColorName {
  const flower = entry ?? spec.flowers.find(f => f.kind === kind);
  const bound = new Set(spec.flowers.flatMap(f => f.colors ?? []));
  const loose = spec.colors.filter(c => !bound.has(c));
  const base = flower?.colors?.length ? flower.colors : loose.length ? loose : [flower?.color ?? defaultColor[kind]];
  // When a prompt names a specific colored flower alongside uncolored wildflowers ("red roses and wildflowers"),
  // keep the explicitly colored flower true to its color while letting the wildflowers bloom multicolor!
  const entryHasOwnColor = Boolean(flower?.colors?.length && spec.flowers.length > 1 && spec.flowers.some(f => !f.colors?.length));
  if (spec.colorful && !entryHasOwnColor && i % 2 === 1) {
    const pool = accents.filter(c => !base.includes(c));
    return pool[Math.floor(i / 2) % pool.length];
  }
  return base[Math.floor(spec.colorful && !entryHasOwnColor ? i / 2 : i) % base.length];
}

/* ---------- Colors ---------- */

const tones: Record<ColorName, Tone> = {
  red: { base: "#c33a40", body: "#a3132c", edge: "#62081a", vein: "#640a1b", sheen: "#ff8597" },
  pink: { base: "#f6e2c4", body: "#ec9fb1", edge: "#f8cdd6", vein: "#cf768f", sheen: "#ffe1ea" },
  white: { base: "#ece0a9", body: "#f5eddd", edge: "#fffbf3", vein: "#d8caa8", sheen: "#ffffff" },
  lavender: { base: "#efe2e8", body: "#c0a1d4", edge: "#dccbe9", vein: "#8f6dab", sheen: "#f3e8ff" },
  blue: { base: "#edf3fb", body: "#5b86cc", edge: "#a6c0ea", vein: "#2c528f", sheen: "#d8e7ff" },
  yellow: { base: "#f3c84a", body: "#f6cf3a", edge: "#ffe27a", vein: "#c9951b", sheen: "#fff3c4" },
  orange: { base: "#f9cf98", body: "#f0864a", edge: "#ffb98e", vein: "#c0602a", sheen: "#ffe0c8" },
};

export function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return "#" + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0");
}

export function toneFor(color: ColorName, shade: Shade, kind: FlowerKind): Tone {
  let tone = { ...tones[color] };
  if (shade === "deep") tone = { ...tone, body: mix(tone.body, "#1a0008", 0.22), edge: mix(tone.edge, "#1a0008", 0.3) };
  if (shade === "soft") tone = { ...tone, body: mix(tone.body, "#ffffff", 0.38), edge: mix(tone.edge, "#ffffff", 0.45) };
  // Sunflower rays run amber at the base to bright gold at the tip.
  if (kind === "sunflower" && color === "yellow") tone = { base: "#b8650c", body: "#f4b30f", edge: "#ffd545", vein: "#c77c0a", sheen: "#fff1b0" };
  // A lotus is pale at the heart and deepens toward each pointed tip.
  if (kind === "lotus") tone = { ...tone, base: mix(tone.body, "#fffaf0", 0.82), body: mix(tone.body, "#ffffff", 0.3), edge: tone.body };
  return tone;
}

/* ---------- Words ---------- */

const colorLabels: Record<ColorName, string> = { red: "red", pink: "pink", white: "ivory", lavender: "lavender", blue: "ocean blue", yellow: "golden", orange: "peach" };
const moodWords: Record<Mood, { label: string; feeling: string; note: [string, string] }> = {
  tender: { label: "Tender", feeling: "a soft little love", note: ["Just because", "you’re *you.*"] },
  apology: { label: "An apology", feeling: "an apology, softly spoken", note: ["I’m sorry. You matter", "more than being *right.*"] },
  longing: { label: "Missing you", feeling: "for the distance between us", note: ["Every mile between us,", "I’m thinking of *you.*"] },
  passion: { label: "Wholehearted", feeling: "a wholehearted love", note: ["In a world of everyone,", "I’m so glad there’s *you.*"] },
  joy: { label: "Celebration", feeling: "a little celebration", note: ["Look at you.", "I’m so *proud.*"] },
  gratitude: { label: "Gratitude", feeling: "a thank-you, in bloom", note: ["Thank you for", "being *you.*"] },
  serene: { label: "Serene", feeling: "quiet, still, and beautiful", note: ["Some feelings are quiet.", "This is one of *them.*"] },
};
const settingPhrases: Record<Setting, [string, string]> = {
  bouquet: ["Hand-tied bouquet", ""], vase: ["In a glass vase", " in a glass vase"], pond: ["On a still pond", " on a still pond"],
  single: ["A single stem", ""], spray: ["One branching stem", " on one branching stem"], waterfall: ["Beneath a waterfall", " beneath a waterfall"], meadow: ["Growing in a meadow", " in a meadow"], meadowtext: ["Blooming in flowers", " blooming in a meadow"],
  moonpond: ["Moonlit pond", " on a moonlit pond"],
  photobouquet: ["Photo bouquet", " in a photo bouquet"], conebouquet: ["Paper cone bouquet", " in a paper cone bouquet"],
  conecup: ["Cup of paper cones", " in a cup of paper cones"],
  flowerbox: ["Round flower box", " in a round flower box"], heartbox: ["Heart-shaped box", " in a heart-shaped box"],
  christmas: ["Christmas gift", " with a Christmas gift"],
  diorama: ["Christmas diorama", " in a Christmas diorama"],
  holidaytree: ["Holiday Christmas tree", " around a holiday Christmas tree"],
  underwater: ["Under the sea", " under the sea"],
  lanternhill: ["Twilight lantern hillside", " on a twilight lantern hillside"],
  portrait: ["Luminous portrait", ""],
};
/** Each Low-Poly Christmas Diorama: its display name and title phrasing. */
export const dioramaNames: Record<ChristmasDioramaId, { name: string; title: string }> = {
  cabin: { name: "Cozy Snowy Cabin", title: "A cozy snowy cabin" },
  plaza: { name: "Festive Village Plaza", title: "A festive village plaza" },
  sleigh: { name: "Santa's Sleigh", title: "Santa's sleigh" },
  fireplace: { name: "Holiday Fireplace", title: "A holiday fireplace" },
  train: { name: "Winter Steam Train", title: "A winter steam train" },
  gingerbreadCottage: { name: "Gingerbread Cottage", title: "A gingerbread cottage" },
  market: { name: "Christmas Market", title: "A Christmas market" },
  skatingPond: { name: "Ice Skating Pond", title: "An ice skating pond" },
  workshop: { name: "Santa's Workshop", title: "Santa's workshop" },
  windmillBakery: { name: "Windmill & Bakery", title: "A windmill & bakery" },
  nutcracker: { name: "Nutcracker Guard", title: "A nutcracker guardhouse" },
  iglooCamp: { name: "Winter Camp & Igloo", title: "A winter camp & igloo" },
  gingerbreadBaker: { name: "Gingerbread Cookie Table", title: "A gingerbread cookie table" },
  papercraftSantaSleigh: { name: "Papercraft Flying Reindeer & Santa", title: "A papercraft Santa & flying reindeer diorama" },
  papercraftSantaFlowers: { name: "Papercraft Santa's Flower Garden", title: "A papercraft Santa & Christmas flowers diorama" },
  papercraftSnowVillage: { name: "Papercraft Christmas Village", title: "A papercraft Christmas flower village" },
  papercraftFlowerTree: { name: "Papercraft Floral Christmas Tree", title: "A papercraft floral Christmas tree" },
  papercraftFloralBouquet: { name: "Papercraft Flower Garden", title: "A papercraft flower garden" },
  papercraftCozyHome: { name: "Papercraft Cozy Christmas Home", title: "Inside a papercraft Christmas house" },
};
/** Each Christmas gift design: its name, and how a title says it. */
export const presentNames: Record<Present, { name: string; title: string }> = {
  snowflake: { name: "Snowflake Classic", title: "A snowflake Christmas gift" },
  tartan: { name: "Tartan Tower", title: "A tartan tower Christmas gift" },
  candystripe: { name: "Candy Stripe Hat Box", title: "A candy stripe hat box" },
  starry: { name: "Starry Night", title: "A starry night Christmas gift" },
  kraft: { name: "Kraft & Pine", title: "A kraft & pine Christmas gift" },
  knit: { name: "Nordic Knit", title: "A Nordic knit Christmas gift" },
  santa: { name: "Santa Suit", title: "A Santa suit Christmas gift" },
  snowman: { name: "Snowman", title: "A snowman Christmas gift" },
  reindeer: { name: "Reindeer", title: "A reindeer Christmas gift" },
  ornament: { name: "Ornament Hexagon", title: "An ornament Christmas gift" },
  gingerbread: { name: "Gingerbread House", title: "A gingerbread house gift" },
  sack: { name: "Santa's Sack", title: "Santa's sack of presents" },
};
const skyWords: Record<Sky, string> = { day: "", dawn: "at dawn", sunset: "at sunset", night: "by moonlight" };
const weatherWords: Record<Weather, string> = { rain: "in the rain", clouds: "under soft clouds", snow: "in falling snow", mist: "in the mist" };
/** Where the flowers are set down, as said in the title ("…on a wooden table") and its tag. */
const surfaceWords: Record<Surface, { said: string; tag: string }> = {
  table: { said: "on a wooden table", tag: "Wooden table" }, marble: { said: "on a marble café table", tag: "Café table" },
  bed: { said: "on the bed", tag: "On the bed" }, window: { said: "by a sunny window", tag: "By the window" },
  picnic: { said: "on a picnic blanket", tag: "Picnic blanket" }, beach: { said: "on the beach", tag: "At the beach" },
  bench: { said: "on a garden bench", tag: "Garden bench" },
};
/** How each gift is said in the scene ("with a box of chocolates") and in its tag. */
const giftWords: Record<GiftProp, { said: (color?: string) => string; tag: string }> = {
  chocolates: { said: c => `a ${c ? `${c} ` : ""}heart box of chocolates`, tag: "Chocolates" },
  strawberries: { said: () => "chocolate-dipped strawberries", tag: "Chocolate strawberries" },
  macarons: { said: c => `${c ? `${c} ` : ""}macarons`, tag: "Macarons" },
  teddy: { said: c => `a ${c ? `${c} ` : ""}teddy bear`, tag: "Teddy bear" },
  candles: { said: c => `${c ? `${c} ` : ""}candles`, tag: "Candlelight" },
  letter: { said: () => "a love letter", tag: "Love letter" },
  ring: { said: () => "a ring box", tag: "Ring box" },
  champagne: { said: () => "champagne for two", tag: "Champagne" },
  balloons: { said: c => `${c ? `${c} ` : ""}balloons`, tag: "Balloons" },
  cake: { said: c => `a ${c ? `${c} ` : ""}cake`, tag: "Cake" },
  perfume: { said: () => "perfume", tag: "Perfume" },
  cranes: { said: c => `${c ? `${c} ` : ""}paper cranes`, tag: "Paper cranes" },
  paperheart: { said: c => `${c ? `${c} ` : ""}origami hearts`, tag: "Origami hearts" },
  boat: { said: c => `a ${c ? `${c} ` : ""}paper boat`, tag: "Paper boat" },
  luckystars: { said: () => "a jar of lucky stars", tag: "Lucky stars" },
};
const effectWords: Record<Effect, string> = {
  fireflies: "fireflies", shimmer: "shimmer", stars: "stars", shootingstars: "shooting stars", fireworks: "midnight fireworks", skylanterns: "floating wish lanterns", sparkler: "golden sparkler", hearts: "hearts", petals: "falling petals",
  dew: "morning dew", glass: "broken glass", seeds: "flying dandelion seeds",
  lensflare: "optical lens flare", fresnel: "Fresnel rim glow", photosynthesis: "sunlit leaf photosynthesis",
  crystaldew: "crystal dew glow", prism: "prismatic rainbow aura", biolum: "bioluminescent glow", aurora: "northern lights aurora",
};
const burstWords: Record<Burst, { said: string; tag: string }> = {
  petals: { said: "petals", tag: "Petal burst" }, confetti: { said: "confetti", tag: "Confetti burst" }, hearts: { said: "hearts", tag: "Heart burst" },
  bubbles: { said: "bubbles", tag: "Bubble burst" }, sparkles: { said: "sparkles", tag: "Sparkle burst" },
};

const moveWords: Record<Move, { one: string; both: string; tag: string }> = {
  fly: { one: "flies around", both: "fly around", tag: "Flying" }, spin: { one: "spins", both: "spin", tag: "Spinning" },
  dance: { one: "dances", both: "dance", tag: "Dancing" }, wave: { one: "waves", both: "wave", tag: "Waving" },
  jump: { one: "jumps", both: "jump", tag: "Jumping" }, happy: { one: "is overjoyed", both: "are overjoyed", tag: "Happy" },
  sad: { one: "is sad", both: "are sad", tag: "Sad" }, shy: { one: "is shy", both: "are shy", tag: "Shy" },
  love: { one: "is in love", both: "are in love", tag: "In love" }, surprised: { one: "is surprised", both: "are surprised", tag: "Surprised" },
  laugh: { one: "laughs", both: "laugh", tag: "Laughing" }, unimpressed: { one: "is unimpressed", both: "are unimpressed", tag: "Unimpressed" },
  playful: { one: "is playful", both: "are playful", tag: "Playful" }, sleepy: { one: "is sleepy", both: "are sleepy", tag: "Sleepy" },
  angry: { one: "is angry", both: "are angry", tag: "Angry" },
  hug: { one: "gives a warm hug", both: "hug", tag: "Warm hugs" }, melt: { one: "melts", both: "melt", tag: "Melting" },
  sneeze: { one: "sneezes his head off", both: "sneeze", tag: "Sneezing" }, sniff: { one: "smells the flowers", both: "smell the flowers", tag: "Smelling the flowers" },
  kiss: { one: "blows a kiss", both: "blow a kiss", tag: "Blowing a kiss" }, bow: { one: "takes a bow", both: "take a bow", tag: "Taking a bow" },
  clap: { one: "claps", both: "clap", tag: "Clapping" }, fallapart: { one: "falls to pieces", both: "fall to pieces", tag: "Falling apart" },
  give: { one: "offers it to you", both: "offer it to you", tag: "Giving" },
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** How each print is said: "pink gingham", "polka dot", "frosted". */
const patternWords: Record<WrapPattern, string> = {
  gingham: "gingham", plaid: "plaid", polka: "polka dot", stripe: "striped", frosted: "frosted", clear: "cellophane",
};
/** The paper's name with its print: "pink gingham", "red & white gingham", "frosted", "clear cellophane", "pink cellophane". */
function wrapName(spec: FlowerSpec) {
  const print = patternWords[spec.pattern!], color = spec.wrap?.name;
  if (spec.pattern === "clear") return `${color ?? "clear"} ${print}`;
  if (spec.pattern === "stripe" && color) return `${color} striped`;
  return color ? `${color} ${print}` : print;
}
const list = (items: string[]) => items.length > 2 ? `${items.slice(0, -1).join(", ")} & ${items.at(-1)}` : items.join(" & ");

/** How a character is named mid-sentence: "the snowman holds a red rose", "WALL-E offers EVE a red rose". */
const said = (who: string) => (who === "Snowman" ? "the snowman" : who);

export function describeSpec(spec: FlowerSpec) {
  const shadeWord = spec.shade === "deep" ? "deep " : spec.shade === "soft" ? "soft " : "";
  // When flowers were given their own colors, each is named in its own ("red lotuses & lavender peonies"), and only
  // colors some flower actually wears are named at all: the pink of "pink cauliflower" isn't.
  const bound = new Set(spec.flowers.flatMap(f => f.colors ?? []));
  const looseIds = spec.colors.filter(c => !bound.has(c)), loose = looseIds.map(c => colorLabels[c]);
  const eachOwn = bound.size > 0 && !spec.colorful;
  const worn = eachOwn ? [...new Set(spec.flowers.flatMap(f => (f.colors?.length ? f.colors : looseIds)))] : spec.colors;
  const named = worn.map(c => colorLabels[c]);
  const colorPhrase = named.length
    ? shadeWord + (named.length > 2 ? `${named.slice(0, 2).join(", ")} & more` : named.join(" & ")) + (spec.colorful ? " & colorful" : "")
    : spec.colorful ? "colorful" : shadeWord.trim();
  const many = spec.count > 1;
  const names = spec.flowers.map(f => f.name[many ? 1 : 0]);
  const kindPhrase = names.length > 2 ? `${names.slice(0, 2).join(", ")} & more` : names.join(" & ");
  const ownPhrase = (f: FlowerEntry) => {
    const said = f.colors?.length ? f.colors.map(c => colorLabels[c]) : loose;
    return [said.length > 2 ? `${said.slice(0, 2).join(" & ")} & more` : said.join(" & "), f.name[many ? 1 : 0]].filter(Boolean).join(" ");
  };
  let flowers = eachOwn
    ? shadeWord + (spec.flowers.length > 3 ? `${spec.flowers.slice(0, 2).map(ownPhrase).join(", ")} & more` : list(spec.flowers.map(ownPhrase)))
    : [colorPhrase, kindPhrase].filter(Boolean).join(" ");
  // A flower named for its color says it once: "lavender", not "lavender lavender".
  flowers = flowers.replace(/\b([\w-]+) \1\b/g, "$1");
  const title = spec.setting === "meadowtext" && spec.meadowText
    ? `“${spec.meadowText.text}” in ${spec.meadowText.mix === "clover" ? "a clover meadow" : spec.meadowText.mix === "blueFescue" ? "blue fescue" : spec.meadowText.mix === "foxtail" ? "a foxtail meadow" : spec.meadowText.mix === "autumnSedge" ? "autumn sedge" : "a wild meadow"}`
    : spec.heartStems
    ? `${spec.flowers.length > 1 ? capitalize(flowers) : `Two ${flowers}`} bending into a heart${spec.setting === "meadow" ? " in a meadow" : settingPhrases[spec.setting][1]}`
    : spec.setting === "meadow" && spec.count === 1 ? `A single ${flowers} in a meadow`
    : spec.setting === "single" ? `A single ${flowers}`
    : spec.setting === "bouquet" ? `A ${spec.wrapShape ? shapeWords[spec.wrapShape].before : ""}bouquet of ${flowers}${spec.surface ? `${spec.wrapShape && spec.wrapShape !== "lying" ? shapeWords[spec.wrapShape].after : ""} ${surfaceWords[spec.surface].said}` : spec.wrapShape ? shapeWords[spec.wrapShape].after : ""}`
    : spec.setting === "spray" ? `A branching stem of ${flowers}`
    : spec.setting === "photobouquet" ? `A photo bouquet with ${flowers}`
    : spec.setting === "conebouquet" ? `A paper cone bouquet of ${flowers}`
    : spec.setting === "conecup" ? `A cup of paper cones with ${flowers}`
    : spec.setting === "flowerbox" ? `A hat box of ${flowers}`
    : spec.setting === "heartbox" ? `A heart box of ${flowers}`
    : spec.setting === "underwater" && !spec.count ? `A school of ${spec.fish ? `${colorLabels[spec.fish]} ` : ""}fish under the sea`
    : spec.setting === "underwater" && spec.count === 1 ? `A single ${flowers} under the sea`
    : spec.setting === "christmas" ? `${presentNames[spec.present ?? "snowflake"].title}${!spec.count ? "" : !wrappedPresents.includes(spec.present ?? "snowflake") ? ` with ${flowers}` : spec.count === 1 ? ` with a single ${flowers}` : ` of ${flowers}`}`
    : spec.setting === "diorama" ? `${dioramaNames[spec.diorama ?? "cabin"].title}${!spec.count ? "" : spec.count === 1 ? ` with a single ${flowers}` : ` with ${flowers}`}`
    : spec.setting === "holidaytree" ? `${holidayTreeTitle(spec.holidayTree)}${!spec.count ? "" : spec.count === 1 ? ` with a single ${flowers}` : ` with ${flowers}`}`
    : spec.heroTree ? `${spec.heroTree.season === "sakura" ? "A giant sakura tree" : spec.heroTree.season === "autumn" ? "A giant autumn oak tree" : spec.heroTree.season === "winter" ? "A giant winter oak tree" : spec.heroTree.season === "spring" ? "A giant spring oak tree" : spec.heroTree.color ? `A giant ${colorLabels[spec.heroTree.color]} tree` : "A giant oak tree"} in a field of ${flowers}`
    : spec.setting === "vase" ? `${capitalize(flowers)} in a ${spec.vaseStyle === "cotton" ? "cotton" : spec.vaseStyle === "ceramic" ? "ceramic" : "glass"} vase${spec.surface ? ` ${surfaceWords[spec.surface].said}` : ""}`
    : `${capitalize(flowers)}${settingPhrases[spec.setting][1]}${spec.surface ? ` ${surfaceWords[spec.surface].said}` : ""}`;
  const plural = (word: string) => word === "koi" ? "koi" : /[^aeiou]y$/.test(word) ? word.slice(0, -1) + "ies" : word + "s";
  const robots = spec.creatures.filter(c => c.kind === "robot").map(c => c.species);
  // A robot already named for what it does ("EVE flies around") isn't named again as company ("with EVE").
  const acting = new Set((spec.moves ?? []).map(m => m.robot));
  // A flower given or held as said, in a scene the robots join ("pink tulips, WALL-E giving EVE a rose"), is told as on
  // their own stage: "WALL-E offers EVE a red rose", and those two aren't listed again as company.
  const giving = !!spec.holder && (spec.bare || spec.held !== undefined);
  const inGift = (robot: string) => giving && (robot === spec.holder || (spec.holder === "WALL-E" && robot === "EVE"));
  const company = spec.creatures.filter(c => c.kind !== "robot" || (!spec.bare && !acting.has(c.species as Robot) && !inGift(c.species))).map(c => {
    if (c.kind === "robot") return said(c.species);
    const name = `${c.size ? `${sizeLabels[c.size]} ` : ""}${c.tint ? `${colorLabels[c.tint]} ` : ""}${c.species}`;
    return c.count > 1 ? `${c.count} ${plural(name)}` : `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`;
  });
  // "On a moonlit pond" already says it's night.
  const atmosphere = [spec.setting === "moonpond" ? "" : skyWords[spec.sky], ...spec.weather.filter(w => !(w === "clouds" && spec.weather.includes("rain"))).map(w => weatherWords[w])].filter(Boolean);
  const extras = [...(spec.gifts ?? []).map(g => giftWords[g.kind].said(g.color?.name)), ...spec.effects.map(e => effectWords[e])];
  // "WALL-E offers EVE a red rose", "EVE holds a golden sunflower"
  const held = colorLabels[heldColor(spec)];
  const holdPhrase = (h: CharacterHold) => {
    const f = spec.flowers[Math.min(h.flowerIdx, spec.flowers.length - 1)];
    const col = colorLabels[h.color ?? heldColor(spec)];
    if (h.carry === "bunch") return `${said(h.robot)} holds a bouquet of ${col} ${f.name[1]}`;
    if (h.carry === "pair") {
      if (h.flower2Idx !== undefined && h.flower2Idx !== h.flowerIdx) {
        const f2 = spec.flowers[Math.min(h.flower2Idx, spec.flowers.length - 1)];
        const col2 = colorLabels[h.color2 ?? heldColor(spec)];
        return `${said(h.robot)} holds ${/^[aeiou]/.test(col) ? "an" : "a"} ${col} ${f.name[0]} and ${/^[aeiou]/.test(col2) ? "an" : "a"} ${col2} ${f2.name[0]}`;
      }
      return `${said(h.robot)} holds two ${col} ${f.name[1]}`;
    }
    return `${said(h.robot)} holds ${/^[aeiou]/.test(col) ? "an" : "a"} ${col} ${f.name[0]}`;
  };
  // "the snowman holds a bouquet of red roses": what he hugs is named as the bouquet it is.
  const gift = spec.holds?.length
    ? list(spec.holds.map(holdPhrase))
    : spec.carry === "bunch" ? `${said(spec.holder!)} holds a bouquet of ${flowers}`
    : spec.carry === "pair" ? `${said(spec.holder!)} holds two ${flowers}`
    : spec.holder
    ? `${said(spec.holder)} ${spec.holder === "WALL-E" ? `offers${robots.includes("EVE") ? " EVE" : ""}` : "holds"} ${/^[aeiou]/.test(held) ? "an" : "a"} ${held} ${spec.flowers[spec.held ?? 0].name[0]}`
    : "";
  // What they do: shared moves ("WALL-E & EVE dance"), then each robot's own ("EVE flies around"). The holder's own
  // moves follow the gift: "WALL-E offers a red rose and spins".
  const moves = spec.moves ?? [];
  const both = [...new Set(moves.map(m => m.move))].filter(move => moves.filter(m => m.move === move).length > 1);
  const own = (robot: string) => list(moves.filter(m => m.robot === robot && !both.includes(m.move)).map(m => moveWords[m.move].one));
  const given = giving && gift ? (own(spec.holder!) ? `${gift} and ${own(spec.holder!)}` : gift) : "";
  const doing = [
    given,
    both.length ? `${list(robots.map(said))} ${list(both.map(m => moveWords[m].both))}` : "",
    ...robots.filter(robot => !(given && robot === spec.holder)).map(robot => (own(robot) ? `${said(robot)} ${own(robot)}` : "")),
  ].filter(Boolean).join(", ");
  if (spec.flurry) atmosphere.push("under his own little snow cloud");
  const rest = [doing, atmosphere.join(", "), company.length ? `with ${list(company)}` : "", extras.length ? `${company.length ? "and" : "with"} ${list(extras)}` : ""].filter(Boolean).join(" ");
  // Wrapping and ribbon only exist on a hand-tied bouquet: "Wrapped in black paper and tied with a gold ribbon".
  const bouquet = ["bouquet", "photobouquet", "conebouquet", "conecup"].includes(spec.setting) && !spec.bare;
  const boxed = (spec.setting === "flowerbox" || spec.setting === "heartbox") && !spec.bare;
  // A Christmas gift's paper and ribbon ("in green paper, tied with a gold ribbon").
  const present = spec.setting === "christmas" && !spec.bare;
  const article = (word: string) => (/^[aeiou]/.test(word) ? "an" : "a");
  // The print's own words: "wrapped in pink gingham paper", "in frosted paper", "in clear cellophane".
  const printed = bouquet && spec.pattern && spec.setting !== "conecup";
  const paperName = printed ? wrapName(spec) : spec.wrap?.name;
  const tied = spec.tie === "twine" ? `tied with ${spec.ribbon ? `${spec.ribbon.name} ` : ""}twine`
    : spec.tie === "long" ? `tied with a long, trailing ${spec.ribbon ? `${spec.ribbon.name} ` : ""}ribbon`
    : spec.ribbon ? `tied with ${article(spec.ribbon.name)} ${spec.ribbon.name} ribbon` : "";
  const filled = spec.filler === "eucalyptus" ? "with eucalyptus" : spec.filler === "greenery" ? "with just greenery" : "";
  const dressed = [
    bouquet && paperName ? `wrapped in ${paperName}${printed && spec.pattern === "clear" ? "" : " paper"}` : "",
    boxed && spec.wrap ? `in ${article(spec.wrap.name)} ${spec.wrap.name} box` : "",
    present && spec.wrap ? `in ${spec.wrap.name} paper` : "",
    bouquet && spec.setting !== "conecup" ? tied : (boxed || present) && spec.ribbon ? `tied with ${article(spec.ribbon.name)} ${spec.ribbon.name} ribbon` : "",
  ].filter(Boolean).join(" and ");
  const dressedAll = [dressed, bouquet && spec.setting !== "conecup" ? filled : ""].filter(Boolean).join(", ");
  // "Out of a surprise box, in a burst of petals & confetti"
  const tinted = (b: Burst) => { const named = [...new Set((spec.burstTints ?? []).filter(t => t.burst === b).map(t => t.name))]; return named.length ? `${list(named)} ${burstWords[b].said}` : burstWords[b].said; };
  const burstPhrase = (spec.bursts ?? []).length ? `in a burst of ${list((spec.bursts ?? []).map(tinted))}` : "";
  const boxColors = spec.box ? `${list([spec.box.paper.name, ...(spec.box.ribbon ? [spec.box.ribbon.name] : [])])} ` : "";
  const opening = spec.unbox ? [`out of a ${boxColors}surprise box`, burstPhrase].filter(Boolean).join(", ")
    : spec.popup ? [spec.room ? "in a pop-up toon room" : ["pond", "meadow", "waterfall"].includes(spec.setting) ? "in a pop-up nature book" : "in a pop-up paper book", burstPhrase].filter(Boolean).join(", ") : burstPhrase;
  const scene = [opening, dressedAll, rest].filter(Boolean).join(", ");
  const mood = moodWords[spec.mood];
  return {
    title: spec.bare ? list(robots) : title,
    scene: scene ? capitalize(scene) : "",
    feeling: mood.feeling,
    note: mood.note,
    tags: [
      ...(spec.setting === "underwater" && !spec.count ? ["School of fish", ...(spec.fish ? [capitalize(`${colorLabels[spec.fish]} fish`)] : []), "Under the sea"] : spec.bare ? [...robots, ...(spec.carry === "bunch" ? [capitalize(spec.flowers.map(f => f.name[1]).join(" & ")), `Bouquet in his arms · ${spec.count}`] : [])] : present ? [
        presentNames[spec.present ?? "snowflake"].name,
        ...(spec.count ? [capitalize(spec.flowers.map(f => f.name[1]).join(" & ")), named.length || spec.colorful ? capitalize(colorPhrase) : "Their natural colors",
          !wrappedPresents.includes(spec.present ?? "snowflake") ? `Flowers in the snow · ${spec.count}` : spec.count === 1 ? "A single stem inside" : `Bouquet inside · ${spec.count}`] : []),
      ] : spec.setting === "diorama" ? [
        dioramaNames[spec.diorama ?? "cabin"].name,
        "Christmas diorama",
        ...(spec.count ? [capitalize(spec.flowers.map(f => f.name[1]).join(" & ")), named.length || spec.colorful ? capitalize(colorPhrase) : "Their natural colors"] : []),
      ] : spec.setting === "holidaytree" ? [
        holidayTreeSpeciesTag[spec.holidayTree?.species ?? "classicFir"],
        holidayTreeWorldTag[spec.holidayTree?.world ?? "village"],
        ...(spec.count ? [capitalize(spec.flowers.map(f => f.name[1]).join(" & ")), named.length || spec.colorful ? capitalize(colorPhrase) : "Their natural colors"] : []),
      ] : [
        capitalize(spec.flowers.map(f => f.name[1]).join(" & ")),
        named.length || spec.colorful ? capitalize(colorPhrase) : "Their natural colors",
        spec.setting === "single" || spec.setting === "moonpond" ? settingPhrases[spec.setting][0] : `${settingPhrases[spec.setting][0]} · ${spec.count}`,
      ]),
      ...(bouquet && paperName ? [`${capitalize(paperName)}${printed && spec.pattern === "clear" ? "" : " wrap"}`] : []),
      ...(spec.setting === "bouquet" && !spec.bare && spec.wrapShape ? [shapeWords[spec.wrapShape].tag] : []),
      ...(spec.surface && !spec.bare ? [surfaceWords[spec.surface].tag] : []),
      ...(spec.setting === "bouquet" && !spec.bare && spec.sleeve && spec.wrapShape !== "flared" && spec.wrapShape !== "diamond" && spec.wrapShape !== "gathered" ? ["Stems in a sleeve"] : []),
      ...(spec.setting === "bouquet" && !spec.bare && spec.studio ? [spec.studio.color ? `${capitalize(spec.studio.color.name)} studio wall` : "Studio wall"] : []),
      ...(bouquet && spec.setting !== "conecup" && spec.filler ? [spec.filler === "eucalyptus" ? "Eucalyptus" : "Just greenery"] : []),
      ...(bouquet && spec.setting !== "conecup" && spec.tie ? [spec.tie === "twine" ? `${spec.ribbon ? `${capitalize(spec.ribbon.name)} twine` : "Twine"} bow` : `Long${spec.ribbon ? ` ${spec.ribbon.name}` : ""} ribbon`] : []),
      ...(boxed && spec.wrap ? [`${capitalize(spec.wrap.name)} box`] : []),
      ...(present && spec.wrap ? [`${capitalize(spec.wrap.name)} paper`] : []),
      ...((bouquet || boxed || present) && spec.ribbon && !(bouquet && spec.tie && spec.setting !== "conecup") ? [`${capitalize(spec.ribbon.name)} ribbon`] : []),
      ...(spec.sky !== "day" && spec.setting !== "moonpond" ? [capitalize(skyWords[spec.sky])] : []),
      ...spec.weather.map(w => capitalize(weatherWords[w])),
      ...company.map(capitalize),
      ...(spec.gifts ?? []).map(g => giftWords[g.kind].tag),
      ...spec.effects.map(e => capitalize(effectWords[e])),
      ...[...new Set(moves.map(m => moveWords[m.move].tag))],
      ...(spec.flurry ? ["Personal flurry"] : []),
      ...(spec.flowing ? ["Flowing"] : []),
      ...(spec.unbox ? [spec.box ? capitalize(`${boxColors}surprise box`) : "Surprise box"] : []),
      ...(spec.popup ? [spec.room ? "Toon room" : ["pond", "meadow", "waterfall"].includes(spec.setting) ? "Nature pop-up book" : "Pop-up book"] : []),
      ...(spec.bursts ?? []).map(b => burstWords[b].tag),
      ...(spec.style ? [styleTags[spec.style]] : []),
      ...(spec.setting === "vase" && spec.vaseStyle === "cotton" ? ["Cotton cloth vase"] : spec.setting === "vase" && spec.vaseStyle === "ceramic" ? ["Ceramic vase"] : []),
      ...(spec.heroTree ? [
        spec.heroTree.season === "sakura" ? "Sakura tree" : spec.heroTree.season === "autumn" ? "Autumn oak" : spec.heroTree.season === "winter" ? "Winter oak" : spec.heroTree.season === "spring" ? "Spring oak" : "Lone oak tree",
        ...(spec.heroTree.hangingPhotos ? ["Hanging photos"] : []),
        ...(spec.heroTree.hangingLanterns ? ["Hanging lanterns"] : []),
        ...(spec.heroTree.fairyLights ? ["Fairy lights"] : []),
        ...(spec.heroTree.torches ? ["Torches"] : []),
        ...(spec.heroTree.swing ? ["Tree swing"] : []),
        ...(spec.heroTree.carvedHeart ? ["Carved initials"] : []),
        ...(spec.heroTree.wishRibbons ? ["Wish ribbons"] : []),
        ...(spec.heroTree.wisteria ? ["Wisteria vines"] : []),
        ...(spec.heroTree.windChimes ? ["Wind chimes"] : []),
        ...(spec.heroTree.fireflyJars ? ["Firefly jars"] : []),
        ...(spec.heroTree.picnic ? ["Under-tree picnic"] : []),
        ...(spec.heroTree.campfire ? ["Campfire"] : []),
        ...(spec.heroTree.stonePath ? ["Stepping stones"] : []),
        ...(spec.heroTree.sunbeams ? ["Sunbeams"] : []),
      ] : []),
      ...(spec.spectrum ? [spectrumTags[spec.spectrum]] : []),
      ...(spec.cinema ? [cinemaTags[spec.cinema]] : []),
      ...(spec.petalFinish ? [petalFinishTags[spec.petalFinish]] : []),
      ...(spec.santaSleigh ? ["Papercraft Santa sleigh"] : []),
      mood.label,
    ],
  };
}

const styleTags: Record<Style, string> = { toon: "Mesh toon", watercolor: "Watercolor", painted: "Painted", oil: "Oil painting", gouache: "Gouache", vangogh: "Van Gogh impasto", sketch: "Drawn", ascii: "ASCII art", pixel: "Pixel art", asciiPixel: "ASCII pixel art" };
const spectrumTags: Record<SpectrumMode, string> = {
  futuristic: "Futuristic 4-Slice",
  byobu: "Japanese Byōbu 4-Panel",
  comic: "Slanted Comic 4-Panel",
  girly: "Diagonal X-Slice",
  chaotic: "Chaotic Aurora 4-Slice",
  holoPrism: "Holographic Prism",
  quantumPlasma: "Quantum Plasma",
  solarGold: "Solar Singularity",
  cyberGlitch: "Cyber Glitch",
  sumie: "Sumi-e Ink Wash",
  kintsugi: "Kintsugi Gold",
  vermilion: "Torii Vermilion",
  ukiyoe: "Aizome Ukiyo-e",
  spiderverse: "Spider-Verse Halftone",
  manga: "Shōnen Manga",
  sakuga: "Sakuga Cel Anime",
  kirby: "Cosmic Kirby Krackle",
  roseQuartz: "Rose Quartz Glitter",
  barbiecore: "Y2K Barbiecore",
  fairycore: "Fairycore Pastel",
  coquette: "Coquette Satin",
  liquidAurora: "Liquid Aurora Melt",
  prismShards: "Shattered Prism",
  lightPillar: "Light-Pillar Smear",
  plasmaShock: "Plasma Shockwave",
};
const cinemaTags: Record<CinemaLook, string> = { golden: "Cinematic bokeh", film: "35mm film", moody: "Moody editorial" };
const petalFinishTags: Record<PetalFinish, string> = {
  broken: "Broken torn petals",
  flame: "Flame ember petals",
  autumn: "Autumn foliage petals",
  kintsugi: "Kintsugi gold petals",
  frosted: "Frosted ice petals",
  galaxy: "Galaxy nebula petals",
  marbled: "Marbled swirl petals",
  pressed: "Pressed vintage petals",
  randomized: "Randomized petal textures",
};
const holidayTreeSpeciesTag: Record<HolidayTreeSpecies, string> = {
  classicFir: "Classic Fir Tree",
  frostedPine: "Frosted Pine Tree",
  blueSpruce: "Blue Spruce Tree",
};
const holidayTreeWorldTag: Record<HolidayTreeWorld, string> = {
  village: "Christmas Houses Village",
  house: "Cozy Christmas Living Room",
  studio: "Holiday Tree Studio",
};
function holidayTreeTitle(cfg?: HolidayTreeSpec) {
  const sp = cfg?.species === "frostedPine" ? "A frosted pine Christmas tree" : cfg?.species === "blueSpruce" ? "A blue spruce Christmas tree" : "A classic fir Christmas tree";
  const loc = cfg?.world === "house" ? " in a cozy Christmas house" : cfg?.world === "studio" ? " with sculpted ornaments" : " in a snowy Christmas houses village";
  return `${sp}${loc}`;
}

const paletteWords: Record<string, string> = { blush: "pink", rouge: "red", ivory: "ivory", lavender: "lavender", azure: "ocean blue" };

/** The recipe for a received gift. Links made before free-form prompts only carry a rose palette. */
export function specForGift(gift: { flowers?: string; bouquet?: string; mood: string; to?: string }) {
  return flowerSpec(gift.flowers ?? `${paletteWords[gift.bouquet ?? "blush"] ?? "pink"} roses`, gift.mood, gift.to);
}
