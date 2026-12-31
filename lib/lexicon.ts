// The vocabulary: thousands of everyday words mapped onto a few hundred things the 3D world can build.
// Growing the app's understanding means adding words here; growing what it can show means adding
// a builder in components/three and pointing new words at it.

import type { ColorName, FlowerKind, Mood, Setting, Shade } from "./flower-spec";
import type { CollageLayout } from "./collage";

export type Sky = "day" | "dawn" | "sunset" | "night";
export type Weather = "rain" | "clouds" | "snow" | "mist";
export type Effect = "fireflies" | "shimmer" | "hearts" | "stars" | "shootingstars" | "fireworks" | "skylanterns" | "sparkler" | "petals" | "dew" | "glass" | "seeds" | "lensflare" | "fresnel" | "photosynthesis" | "crystaldew" | "prism" | "biolum" | "aurora";
export type CreatureKind = "toad" | "bird" | "butterfly" | "koi" | "cat" | "robot" | "blocky";
/** What bursts out as the gift appears: the flowers' own petals, confetti, little hearts, soap bubbles or sparkles. */
export type Burst = "petals" | "confetti" | "hearts" | "bubbles" | "sparkles";
export const bursts: Burst[] = ["petals", "confetti", "hearts", "bubbles", "sparkles"];
/**
 * How a wrapped bouquet is dressed, beyond its colors. pattern: the print on its paper (gingham checks, a tartan plaid,
 * polka dots, stripes) or a see-through film (frosted, clear cellophane). shape: slim is tall and narrow, its paper hugging
 * the stems; lying is laid down on its side, paper cradling it from below; flared is the Korean wrap, layers of square
 * sheets opening wide round the flowers in pointed corners; diamond is a few big sheets turned corner up, standing tall
 * behind; cone is a petite posy in a paper cone cut on the slant; gathered is wrapped all round and gathered in soft
 * crumples, a paper skirt below the tie. filler: what fills between the flowers instead
 * of baby's breath (only greenery, or eucalyptus). tie: a ribbon with long trailing tails, or a twine bow.
 */
export type WrapPattern = "gingham" | "plaid" | "polka" | "stripe" | "frosted" | "clear";
export type WrapShape = "slim" | "lying" | "flared" | "diamond" | "cone" | "gathered";
export type Filler = "greenery" | "eucalyptus";
export type Tie = "long" | "twine";
/**
 * Where the flowers are set down, in a real place: a wooden table, a marble café table, a bed's white linen, a sunny
 * window sill (indoors); a picnic blanket on the grass, the sand at the beach, a garden bench (outdoors).
 */
export type Surface = "table" | "marble" | "bed" | "window" | "picnic" | "beach" | "bench";
/** Gifts given with the flowers, standing on the floor in front of them. */
export type GiftProp = "chocolates" | "strawberries" | "macarons" | "teddy" | "candles" | "letter" | "ring" | "champagne" | "balloons" | "cake" | "perfume"
  /** Folded paper: origami cranes, a folded heart, a paper boat, a jar of rolled lucky stars. */
  | "cranes" | "paperheart" | "boat" | "luckystars";
/**
 * How the whole scene is drawn. toon: "mesh toon", a hand-inked storybook look, flat cel-shaded color in a few soft
 * steps with ink outlines around every shape, on warm paper by day. Any prompt can ask for it.
 */
/** watercolor: a painting in soft washes on textured paper, its edges pooling darker, faint pencil lines. */
/**
 * painted: the scene as a painting, brushstrokes following the shapes: gouache by day, turning to oil as the sun goes
 * down. oil: always oil paint (rich color, thick strokes catching the light, canvas). gouache: always gouache (matte,
 * chalky, on paper).
 */
/**
 * sketch: drawn by hand, like an illustrator's ink drawing: blue ink lines round every shape, flat pastel color, soft
 * lavender shade hatched with fine lines, on pale paper. The pop-up book is drawn this way unless another style is said.
 */
/**
 * ascii: real-time colored 3D ASCII art made of crisp characters. pixel: retro 16-bit pixelated art with Bayer
 * dithering and crisp contours. asciiPixel: both combined — vibrant pixel tiles overlaid with luminous ASCII glyphs.
 */
export type Style = "toon" | "watercolor" | "painted" | "oil" | "gouache" | "vangogh" | "sketch" | "ascii" | "pixel" | "asciiPixel";
export type VaseStyle = "glass" | "ceramic" | "cotton";
/**
 * Camera-locked 4-slice multi-spectrum quadrant pipelines & their 20 individual aesthetic looks
 * (ported directly from CreativeWeb SceneGraph2_1 through SceneGraph2_5):
 *  · 5 Quadrant / 4-Slice Suites:
 *    - "futuristic": 4 horizontal laser slices (Holographic Prism / Quantum Plasma / Solar Singularity / Cyber Glitch)
 *    - "byobu": 4 vertical Japanese Byōbu gold-trimmed panels (Sumi-e / Kintsugi / Torii Vermilion / Aizome & Sakura)
 *    - "comic": 4 slanted comic/anime panels with bold gutters (Spider-Verse / Shōnen Manga / Sakuga Cel / Kirby Krackle)
 *    - "girly": 4 diagonal X-slice wedges with champagne-pearl halo (Rose Quartz / Y2K Barbiecore / Fairycore / Coquette)
 *    - "chaotic": 4 vertical chaotic aurora slices (Liquid Aurora / Shattered Prism / Light-Pillar Smear / Plasma Shockwave)
 *  · 20 Individual Full-Screen Looks (any single slice applied across the whole flower scene!).
 */
export type SpectrumMode =
  | "futuristic" | "byobu" | "comic" | "girly" | "chaotic"
  | "holoPrism" | "quantumPlasma" | "solarGold" | "cyberGlitch"
  | "sumie" | "kintsugi" | "vermilion" | "ukiyoe"
  | "spiderverse" | "manga" | "sakuga" | "kirby"
  | "roseQuartz" | "barbiecore" | "fairycore" | "coquette"
  | "liquidAurora" | "prismShards" | "lightPillar" | "plasmaShock";
/**
 * Real-time cinematic camera & post-processing looks:
 *  · golden: telephoto shallow bokeh, diagonal golden sunflare / god rays, warm halation & cinema grade.
 *  · film: intimate 35mm analog macro bokeh, authentic animated film grain, warm core halation & matte lifted violet-charcoal shadows.
 *  · moody: compressed editorial shallow DoF, selective desaturated dark charcoal/bronze foliage LUT with rich warm hero blooms & crisp clarity.
 */
export type CinemaLook = "golden" | "film" | "moody";
/**
 * The Christmas gift designs: a wrapped present standing on a little snowy plate. Six are wrapped boxes (snowflake
 * paper, a tall tartan tower, a candy-striped hat box, navy with gold stars, kraft with pine trees, a knitted sweater),
 * and six are dressed as something (Santa's suit, a snowman, a reindeer, a hexagonal ornament box, a gingerbread
 * house, Santa's sack of presents).
 */
export const presents = ["snowflake", "tartan", "candystripe", "starry", "kraft", "knit", "santa", "snowman", "reindeer", "ornament", "gingerbread", "sack"] as const;
export type Present = typeof presents[number];
/** The 12 Low-Poly Christmas Dioramas (modular stylized miniatures on beveled earth-and-snow islands). */
export const christmasDioramas = [
  "cabin", "plaza", "sleigh", "fireplace", "train", "gingerbreadCottage",
  "market", "skatingPond", "workshop", "windmillBakery", "nutcracker", "iglooCamp", "gingerbreadBaker",
  "papercraftSantaSleigh", "papercraftSantaFlowers", "papercraftSnowVillage", "papercraftFlowerTree", "papercraftFloralBouquet", "papercraftCozyHome",
] as const;
export type ChristmasDioramaId = typeof christmasDioramas[number];
/** The designs wrapped in paper: a color said with one colors its paper and ribbon. The rest are dressed as something. */
export const wrappedPresents: Present[] = ["snowflake", "tartan", "candystripe", "starry", "kraft", "knit", "ornament"];
/**
 * A flower's own head shape, for flowers that share another kind's stem, leaves and staging but look nothing like it:
 * a hydrangea grows like a peony but its head is a dome of tiny florets.
 */
export type FlowerForm = "hydrangea" | "carnation" | "dahlia" | "orchid" | "blossom" | "twig" | "poppy" | "hibiscus" | "daffodil" | "spike"
  | "phalaenopsis" | "protea" | "wisteria" | "gypsophila" | "iris" | "dandelion" | "spiderlily"
  | "solaris" | "celestia" | "phoenix" | "froststar" | "velvetbell" | "aurorabloom" | "prismrose" | "nebulalotus";
/**
 * What WALL-E, EVE and the snowman can be asked to do, and feel. Only EVE flies. The second row is the snowman's own
 * (see `snowmanMoves`): warm hugs, melting, sneezing his head off, smelling a flower, blowing a kiss, taking a bow,
 * clapping, falling to pieces, and giving what he holds (or showing off a present beside him).
 */
export type Move = "fly" | "spin" | "dance" | "wave" | "jump" | "happy" | "sad" | "shy" | "love" | "surprised"
  | "laugh" | "unimpressed" | "playful" | "sleepy" | "angry"
  | "hug" | "melt" | "sneeze" | "sniff" | "kiss" | "bow" | "clap" | "fallapart" | "give";
/** Moves only the snowman does: said without him in the prompt, they change nothing. */
export const snowmanMoves: Move[] = ["hug", "melt", "sneeze", "sniff", "kiss", "bow", "clap", "fallapart", "give"];
/** Moves that are feelings: shown the whole time, from the first moment (the rest are actions done now and then). */
export const feelings: Move[] = ["happy", "sad", "shy", "love", "surprised", "laugh", "unimpressed", "playful", "sleepy", "angry"];

export type Concept =
  | { group: "flower"; kind: FlowerKind; name: [string, string]; color?: ColorName; words: string[]; implies?: Partial<Implied>; mixed?: boolean; form?: FlowerForm }
  | { group: "color"; id: ColorName; words: string[] }
  | { group: "shade"; id: Exclude<Shade, "true">; words: string[] }
  | { group: "colorful"; words: string[] }
  /** Colors only wrapping and ribbons come in (flowers don't): black, kraft brown, green… */
  | { group: "hue"; id: string; words: string[] }
  /** The bouquet's wrapping paper or its ribbon; a color named with it colors it instead of the flowers. */
  | { group: "accessory"; id: "wrap" | "ribbon"; words: string[]; implies?: Partial<Implied> }
  /**
   * How the bouquet is dressed: its paper's print, its shape, what fills between the flowers, how it's tied. A color
   * said right before a print colors the paper ("pink gingham"), and before twine, the twine ("red twine").
   */
  | { group: "wrapping"; part: "pattern"; id: WrapPattern; words: string[]; implies?: Partial<Implied> }
  | { group: "wrapping"; part: "shape"; id: WrapShape; words: string[]; implies?: Partial<Implied> }
  | { group: "wrapping"; part: "filler"; id: Filler; words: string[]; implies?: Partial<Implied> }
  | { group: "wrapping"; part: "tie"; id: Tie; words: string[]; implies?: Partial<Implied> }
  /** The paper carried on down below the tie, over the stems (`sleeve`); a plain studio wall behind it (`backdrop`, a color said before it colors it). */
  | { group: "wrapping"; part: "sleeve" | "backdrop"; id?: undefined; words: string[]; implies?: Partial<Implied> }
  /** A gift given with the flowers (a color said right before it colors it: "pink macarons", "a white teddy bear"). */
  | { group: "keepsake"; id: GiftProp; words: string[]; implies?: Partial<Implied> }
  /** A real place the flowers are set down in. */
  | { group: "surface"; id: Surface; words: string[]; implies?: Partial<Implied> }
  | { group: "setting"; id: Setting; words: string[]; implies?: Partial<Implied> }
  | { group: "sky"; id: Sky; words: string[] }
  | { group: "weather"; id: Weather; words: string[]; implies?: Partial<Implied> }
  | { group: "effect"; id: Effect; words: string[]; implies?: Partial<Implied> }
  | { group: "creature"; kind: CreatureKind; species: string; color: string; words: string[]; implies?: Partial<Implied> }
  | { group: "motion"; id: "flowing"; words: string[] }
  /** Something a robot does; it belongs to the robot named nearest before it ("WALL-E spinning, EVE flying"). */
  | { group: "action"; id: Move; words: string[] }
  /** A robot holding something: EVE alone holds a flower when told to, even one not named. */
  | { group: "hold"; words: string[] }
  /** The snowman's own little snow cloud, snowing just on him ("his personal flurry", "a snowman in summer"). Only with him. */
  | { group: "flurry"; words: string[]; implies?: Partial<Implied> }
  | { group: "mood"; id: Mood; words: string[] }
  /** The gift arrives as a box that pops open ("unboxing", "a surprise box"). Only when the prompt asks for one. */
  | { group: "unbox"; words: string[] }
  /**
   * The gift is a pop-up paper book: it opens and a little drawn paper room unfolds with the flowers inside. `room`: its
   * room is built from real 3D furniture in mesh toon instead (a little cutaway dollhouse room).
   */
  | { group: "popup"; id?: "room"; words: string[] }
  /** How the scene is drawn ("mesh toon", "cartoon", "cel shaded"): it changes the look, never what grows. */
  | { group: "style"; id: Style; words: string[] }
  /** Camera-locked 4-slice quadrant multi-spectrum pipelines & 20 individual shader looks (SceneGraph2_1–2_5). */
  | { group: "spectrum"; id: SpectrumMode; words: string[]; implies?: Partial<Implied> }
  /** Cinematic camera framing & photographic post-processing (golden sunflare bokeh, 35mm analog film grain, moody editorial LUT). */
  | { group: "cinema"; id: CinemaLook; words: string[] }
  /** A Christmas gift; `id` is the design, when the words name one ("a snowman gift"). */
  | { group: "present"; id?: Present; words: string[]; implies?: Partial<Implied> }
  /** One of the 12 Low-Poly Christmas Dioramas ("cozy snowy cabin", "santa's sleigh", "winter steam train", etc.). */
  | { group: "diorama"; id: ChristmasDioramaId; words: string[]; implies?: Partial<Implied> }
  /** Something bursting out as the gift appears; `id` is what bursts, when the words themselves say it. */
  | { group: "burst"; id?: Burst; words: string[] }
  /**
   * How the sender's photos are arranged with the flowers ("a heart of our photos", "a scrapbook"). Photos only show
   * when the gift has some; with none, these words change nothing in the scene.
   */
  | { group: "collage"; id?: CollageLayout; words: string[] };

type Implied = { sky: Sky; effect: Effect; weather: Weather; setting: Setting };

const flower = (kind: FlowerKind, name: [string, string], words: string[], color?: ColorName, implies?: Partial<Implied>, form?: FlowerForm): Concept =>
  ({ group: "flower", kind, name, color, words: [name[0], name[1], ...words], implies, ...(form ? { form } : {}) });
/** The paper's nouns, for a print said with them ("gingham paper", "a polka dot wrap", "frosted film"). */
const paperNouns = ["paper", "papers", "wrap", "wrapping", "wrapper", "wrapping paper", "tissue", "tissue paper", "sleeve", "film", "print", "pattern", "cover"];
/** A print's words: those that say it alone (`alone`), and every one of them and `joined` said with the paper. */
const printed = (alone: string[], joined: string[] = []) =>
  [...alone, ...[...alone, ...joined].flatMap(w => paperNouns.map(n => `${w} ${n}`))].filter(w => w.split(" ").length <= 4);
const creature = (kind: CreatureKind, species: string, color: string, words: string[], implies?: Partial<Implied>): Concept =>
  ({ group: "creature", kind, species, color, words, implies });

/** Words for each Christmas gift design: its own names, and its shorter names joined with "gift", "present", "box"… */
function christmasPresents(): Concept[] {
  // A Christmas gift is a winter night: snow falling under a navy sky (another sky said in the prompt wins).
  const implies: Partial<Implied> = { setting: "christmas", weather: "snow", sky: "night" };
  const festive = ["christmas gift", "christmas present", "christmas box", "christmas gift box", "xmas gift", "xmas present", "xmas box",
    "holiday gift", "holiday present", "pamasko"];
  const joined = ["gift", "present", "box", "gift box", "present box", ...festive];
  const join = (names: string[], ends: string[]) => names.flatMap(s => ends.map(e => `${s} ${e}`)).filter(w => w.split(" ").length <= 4);
  // strong: names that only ever mean this design ("a snowman gift"); weak: everyday words that only do when said with
  // Christmas ("a tall christmas gift"), so "a tall vase" or "roses in kraft wrapping" stay what they were.
  const design = (id: Present | undefined, own: string[], strong: string[], weak: string[] = []): Concept =>
    ({ group: "present", ...(id ? { id } : {}), implies, words: [...own, ...join(strong, joined), ...join(weak, festive)] });
  return [
    design("sack", ["santa's sack", "santas sack", "santa sack", "santa's bag", "santas bag", "santa bag", "sack of presents", "sack of gifts",
      "bag of presents", "bag of gifts", "sack full of presents", "sack full of gifts", "gift sack", "present sack", "toy sack",
      "christmas sack", "xmas sack", "santa's gift sack", "santa's toy sack"], ["santa's sack", "santa sack", "sack"], ["burlap", "bag"]),
    design("santa", ["santa", "santa claus", "santa clause", "santa suit", "santa's suit", "santa outfit", "santa hat", "father christmas", "saint nick",
      "st nick", "kris kringle", "santa costume", "santa belt"], ["santa", "santa's", "santa claus", "santa suit", "santa hat"], ["red suit", "belt and buckle"]),
    // ("A snowman" on his own is the snowman himself; with gift, present or box, it's this design.)
    design("snowman", ["snowman christmas gift", "snowman christmas present"], ["snowman", "snow man"], ["top hat", "carrot nose"]),
    design("reindeer", ["reindeer", "reindeers", "raindeer", "rein deer", "reindeer with antlers"], ["reindeer", "antler", "antlers"], ["deer", "jingle bell"]),
    design("gingerbread", ["gingerbread", "gingerbread house", "ginger bread house", "ginger bread", "gingerbread home",
      "candy house", "cookie house", "christmas cottage", "christmas house", "candy cottage"], ["gingerbread", "gingerbread house"], ["cookie", "cottage", "house"]),
    design("ornament", ["ornament hexagon", "hexagon ornament", "christmas ornament", "christmas ornaments", "christmas bauble", "christmas baubles",
      "xmas ornament", "bauble box", "ornament box"], ["ornament", "ornaments", "bauble", "baubles", "ornament hexagon"], ["hexagon", "hexagonal", "hex"]),
    design("knit", ["nordic knit", "fair isle knit", "christmas sweater", "ugly sweater", "ugly christmas sweater", "xmas sweater", "knitted sweater"],
      ["knit", "knitted", "nordic knit", "sweater", "fair isle", "fair-isle", "pom-pom", "pom pom", "pompom"], ["nordic", "woolly", "wool", "knitting"]),
    design("kraft", ["kraft and pine", "kraft & pine", "kraft n pine", "pine and kraft"], ["kraft and pine", "christmas tree"],
      ["kraft", "kraft paper", "brown paper", "pine", "pine tree", "pine trees", "tree print", "rustic", "baker's twine", "bakers twine", "twine"]),
    design("starry", ["star topper", "star-topped gift", "star topped gift"], ["starry night", "gold star", "gold stars", "star-topped", "star topped", "star topper"],
      ["starry", "star", "stars", "navy and gold"]),
    design("candystripe", ["candy stripe", "candy stripes", "candy-stripe", "candy striped", "candy-striped", "candy stripe hat box", "candy cane",
      "candy canes", "peppermint stripe", "peppermint stripes", "candy cane stripes"], ["candy stripe", "candy-stripe", "candy striped", "candy cane",
      "peppermint", "candy stripe hat"], ["striped", "stripe", "stripes", "round", "cylinder", "hat box", "hatbox"]),
    design("tartan", ["tartan tower", "plaid tower"], ["tartan", "plaid", "tartan tower", "buffalo plaid"], ["tall", "tower", "checkered", "scottish"]),
    design("snowflake", ["snowflake classic", "classic snowflake", "snowflake paper", "snowflake wrapping", "snowflake wrapped"],
      ["snowflake", "snowflakes", "snowflake print", "snowflake classic"], ["classic", "classic red"]),
    // The Christmas gift itself, in whichever design the prompt names (else the classic snowflake one).
    design(undefined, ["christmas gift", "christmas present", "christmas box", "christmas gift box", "christmas present box", "christmas package",
      "christmas parcel", "wrapped christmas gift", "xmas gift", "xmas present", "xmas box", "xmas gift box", "holiday gift", "holiday present",
      "holiday gift box", "noel gift", "yuletide gift", "christmas surprise", "pamasko", "regalong pamasko", "regalo sa pasko", "regalo pamasko",
      "aginaldo", "pasko gift", "noche buena gift", "christmas regalo"], []),
  ];
}

/** Words for all 12 Low-Poly Christmas Dioramas (cozy winter night + falling snow by default; explicit sky/weather overrides). */
function christmasDioramaConcepts(): Concept[] {
  const implies: Partial<Implied> = { setting: "diorama", weather: "snow", sky: "night" };
  const entry = (id: ChristmasDioramaId, words: string[]): Concept => ({ group: "diorama", id, implies, words });
  return [
    entry("cabin", [
      "cozy snowy cabin", "snowy cabin", "log cabin", "christmas cabin", "winter cabin", "snow cabin",
      "cabin in the snow", "cozy cabin", "cabin diorama",
    ]),
    entry("plaza", [
      "festive village plaza", "village plaza", "christmas village plaza", "christmas plaza",
      "christmas village", "winter village", "festive plaza", "holiday plaza", "village square",
    ]),
    entry("sleigh", [
      "santa's sleigh", "santas sleigh", "santa sleigh", "christmas sleigh", "reindeer sleigh",
      "holiday sleigh", "santa sleigh diorama",
    ]),
    entry("fireplace", [
      "holiday fireplace", "christmas fireplace", "cozy fireplace", "fireplace room",
      "christmas hearth", "hearth and stockings", "holiday hearth",
    ]),
    entry("train", [
      "winter steam train", "christmas steam train", "christmas train", "steam train",
      "holiday train", "polar express", "santa train", "snow train", "steam locomotive",
    ]),
    entry("gingerbreadCottage", [
      "gingerbread cottage", "gingerbread cottage diorama", "gingerbread village",
      "candy cane cottage", "gumdrop cottage", "frosted gingerbread cottage", "gingerbread diorama",
    ]),
    entry("market", [
      "christmas market", "holiday market", "winter market", "festive market",
      "xmas market", "christmas stalls", "christmas market stalls",
    ]),
    entry("skatingPond", [
      "ice skating pond", "skating pond", "ice skating rink", "frozen pond",
      "ice rink", "skating rink", "winter skating pond", "ice skaters",
    ]),
    entry("workshop", [
      "santa's workshop", "santas workshop", "santa workshop", "toy workshop",
      "christmas workshop", "elf workshop", "north pole workshop",
    ]),
    entry("windmillBakery", [
      "windmill and bakery", "windmill & bakery", "christmas windmill", "winter windmill",
      "snowy windmill", "christmas bakery", "holiday bakery", "winter bakery", "bakery windmill",
    ]),
    entry("nutcracker", [
      "nutcracker guard", "nutcracker guards", "nutcracker guardhouse", "nutcracker soldier",
      "nutcracker soldiers", "christmas nutcracker", "nutcracker",
    ]),
    entry("iglooCamp", [
      "winter camp and igloo", "winter camp & igloo", "winter camp", "igloo camp",
      "snowy igloo", "christmas igloo", "cozy igloo", "igloo", "winter campfire",
    ]),
    {
      group: "diorama",
      id: "gingerbreadBaker",
      implies: { setting: "diorama", sky: "day" },
      words: [
        "gingerbread cookie table", "gingerbread baking table", "gingerbread man",
        "gingerbread man table", "gingerbread baker", "gingerbread waving",
        "christmas cookies", "baking cookies", "cookie table", "gingerbread cookies",
        "hot cocoa and cookies", "cookies and cocoa", "gingy",
      ],
    },
    entry("papercraftSantaSleigh", [
      "papercraft santa sleigh", "papercraft flying reindeer", "paper flying reindeer",
      "flying reindeer with santa", "papercraft santa and reindeer", "paper santa sleigh",
      "papercraft reindeer", "paper reindeer with santa", "papercraft christmas sleigh",
      "origami santa sleigh", "cut paper santa sleigh", "flying paper reindeer",
    ]),
    {
      group: "diorama",
      id: "papercraftSantaFlowers",
      implies: { setting: "diorama", sky: "day", weather: "snow" },
      words: [
        "papercraft santa flowers", "paper santa flowers", "papercraft santa",
        "paper santa", "papercraft santa garden", "papercraft christmas flowers",
        "paper christmas flowers", "papercraft poinsettia garden", "papercraft santa workshop",
        "christmas santa flowers", "santa flowers",
      ],
    },
    entry("papercraftSnowVillage", [
      "papercraft christmas village", "papercraft snow village", "papercraft snow hamlet",
      "paper christmas village", "papercraft winter village", "papercraft christmas",
      "paper christmas", "papercraft cabin", "papercraft winter cottage", "papercraft hamlet",
    ]),
    entry("papercraftFlowerTree", [
      "papercraft christmas tree", "paper christmas tree", "papercraft flower tree",
      "paper flower christmas tree", "papercraft poinsettia tree", "papercraft tree",
    ]),
    {
      group: "diorama",
      id: "papercraftCozyHome",
      implies: { setting: "diorama", sky: "night" },
      words: [
        "papercraft cozy christmas house", "papercraft christmas house", "papercraft house",
        "papercraft home", "papercraft living room", "papercraft christmas home",
        "inside a paper house", "inside a papercraft house", "paper house interior",
        "cozy paper house", "paper house with pets", "papercraft house with pets",
        "paper christmas living room", "papercraft indoor christmas",
      ],
    },
    {
      group: "diorama",
      id: "papercraftFloralBouquet",
      implies: { setting: "diorama", sky: "day" },
      words: [
        "papercraft flowers", "papercraft flower garden", "papercraft garden",
        "papercraft bouquet", "paper flowers", "paper flower garden",
        "papercraft spring garden", "papercraft", "paper craft", "cut paper flowers",
      ],
    },
  ];
}

export const concepts: Concept[] = [
  /* ---------- Flowers. Each borrows the closest kind's stem and staging; a form gives it its own head. ---------- */
  flower("rose", ["rose", "roses"], ["rosebud", "rosebuds", "garden rose", "spray rose", "long stem rose", "english rose", "rosa"]),
  flower("rose", ["camellia", "camellias"], [], "pink"),
  flower("rose", ["gardenia", "gardenias"], [], "white"),
  flower("rose", ["lisianthus", "lisianthus"], ["eustoma"], "lavender"),
  flower("peony", ["peony", "peonies"], ["paeonia", "peonie"]),
  flower("peony", ["carnation", "carnations"], ["dianthus"], "pink", undefined, "carnation"),
  flower("peony", ["ranunculus", "ranunculus"], ["buttercup", "buttercups"], "orange"),
  flower("peony", ["dahlia", "dahlias"], [], "red", undefined, "dahlia"),
  flower("peony", ["hydrangea", "hydrangeas"], [], "blue", undefined, "hydrangea"),
  flower("peony", ["chrysanthemum", "chrysanthemums"], ["mum", "mums"], "yellow", undefined, "dahlia"),
  flower("peony", ["marigold", "marigolds"], [], "orange", undefined, "carnation"),
  flower("tulip", ["tulip", "tulips"], ["tulipa"]),
  flower("tulip", ["poppy", "poppies"], [], "red", undefined, "poppy"),
  flower("tulip", ["crocus", "crocuses"], [], "lavender"),
  flower("tulip", ["freesia", "freesias"], [], "yellow"),
  flower("lotus", ["lotus", "lotuses"], ["water lily", "water lilies", "waterlily", "waterlilies", "nymphaea", "lotus flower", "lotus flowers"]),
  flower("lotus", ["magnolia", "magnolias"], [], "pink"),
  flower("sunflower", ["sunflower", "sunflowers"], ["helianthus"]),
  flower("daisy", ["daisy", "daisies"], ["oxeye"]),
  flower("daisy", ["dandelion", "dandelions"], ["dandelion clock", "dandelion clocks", "dandelion puff", "dandelion puffs", "blowball", "blowballs", "wish flower", "wish flowers", "taraxacum"], "white", undefined, "dandelion"),
  { group: "flower", kind: "daisy", name: ["wildflower", "wildflowers"], words: ["wildflower", "wildflowers", "wild flowers", "wild flower"], implies: { setting: "meadow" }, mixed: true },
  flower("daisy", ["gerbera", "gerberas"], ["gerbera daisy", "gerbera daisies"], "orange"),
  flower("daisy", ["chamomile", "chamomiles"], [], "white"),
  flower("daisy", ["cosmos", "cosmos"], [], "pink"),
  flower("daisy", ["zinnia", "zinnias"], [], "red"),
  flower("daisy", ["aster", "asters"], [], "lavender"),
  // Philippine flowers keep their own names, so the gift says "sampaguita", not "jasmine".
  flower("daisy", ["sampaguita", "sampaguita"], ["sampaguitas", "arabian jasmine"], "white", undefined, "blossom"),
  flower("lily", ["gumamela", "gumamela"], ["gumamelas"], "red", undefined, "hibiscus"),
  flower("daisy", ["kalachuchi", "kalachuchi"], ["calachuchi"], "white", undefined, "twig"),
  flower("daisy", ["jasmine", "jasmines"], [], "white", undefined, "blossom"),
  flower("daisy", ["cherry blossom", "cherry blossoms"], ["sakura", "blossom", "blossoms", "plum blossom", "plum blossoms"], "pink", undefined, "twig"),
  flower("daisy", ["forget-me-not", "forget-me-nots"], ["forget me not", "forget me nots", "forgetmenot"], "blue", undefined, "blossom"),
  flower("lily", ["lily", "lilies"], ["lilium", "stargazer", "stargazers", "calla", "callas", "calla lily", "calla lilies", "easter lily"]),
  flower("lily", ["spider lily", "spider lilies"], ["lycoris", "higanbana", "equinox flower", "equinox flowers", "hurricane lily", "hurricane lilies", "magic lily", "magic lilies", "cluster amaryllis"], "lavender", undefined, "spiderlily"),
  flower("lily", ["orchid", "orchids"], ["phalaenopsis"], "lavender", undefined, "phalaenopsis"),
  flower("lily", ["iris", "irises"], ["iris flower", "iris flowers", "bearded iris", "dutch iris", "dutch irises", "flag iris"], "blue", undefined, "iris"),
  flower("lily", ["hibiscus", "hibiscus"], ["hibiscuses"], "red", undefined, "hibiscus"),
  flower("lily", ["daffodil", "daffodils"], ["narcissus"], "yellow", undefined, "daffodil"),
  flower("lily", ["amaryllis", "amaryllises"], [], "red"),

  /* Invented Mythic Sculptural Flowers — Aphrodite original 3D botanical species (work globally in bouquets, vases, singles, meadows & plucking!). */
  flower("lotus", ["solaris bloom", "solaris blooms"], ["solaris", "solaris flower", "solaris flowers", "sunflare lotus", "sunflare flower", "solar lotus", "flame lotus", "ember crown"], "orange", undefined, "solaris"),
  flower("lily", ["celestia", "celestias"], ["celestia bloom", "celestia blooms", "celestia flower", "celestia flowers", "mooncrest", "mooncrests", "mooncrest flower", "mooncrest bloom", "crescent flower", "crescent bloom", "lunar bloom", "lunar flower"], "blue", undefined, "celestia"),
  flower("lily", ["phoenix plume", "phoenix plumes"], ["phoenix flower", "phoenix flowers", "phoenix lily", "phoenix lilies", "emberwing", "emberwings", "firebird flower", "flame lily", "flame lilies"], "red", undefined, "phoenix"),
  flower("daisy", ["froststar", "froststars"], ["frost star", "frost stars", "froststar bloom", "froststar flower", "crystal starbloom", "crystal starblooms", "starbloom", "starblooms", "ice star flower", "snowflake flower", "snowflake bloom"], "white", undefined, "froststar"),
  flower("tulip", ["lantern bell", "lantern bells"], ["velvetbell", "velvetbells", "velvet bell", "velvet bells", "fairy bellflower", "fairy bellflowers", "fairy bell", "fairy bells", "bell lantern", "hanging bellflower"], "lavender", undefined, "velvetbell"),
  flower("lily", ["ribbon orchid", "ribbon orchids"], ["aurora bloom", "aurora blooms", "aurora ribbon", "aurora ribbons", "spiral orchid", "spiral orchids", "silk ribbon flower", "ribbon flower", "ribbon flowers"], "pink", undefined, "aurorabloom"),
  flower("rose", ["prism rose", "prism roses"], ["faceted rose", "faceted roses", "crystal rose", "crystal roses", "crystal fold rose", "folded rose", "folded roses", "geometric rose", "geometric roses"], "pink", undefined, "prismrose"),
  flower("peony", ["nebula lotus", "nebula lotuses"], ["nebula crown", "nebula crowns", "nebula flower", "nebula flowers", "nebula bloom", "nebula blooms", "cosmic lotus", "cosmic flower", "cosmic bloom"], "lavender", undefined, "nebulalotus"),

  /* Spike flowers: a tall column of small florets, open at the bottom and in bud at the top (the "spike" shape). */
  flower("tulip", ["hyacinth", "hyacinths"], ["hyacinthus", "grape hyacinth", "grape hyacinths", "muscari"], "blue", undefined, "spike"),
  flower("tulip", ["snapdragon", "snapdragons"], ["antirrhinum", "antirrhinums"], "pink", undefined, "spike"),
  flower("tulip", ["delphinium", "delphiniums"], [], "blue", undefined, "spike"),
  flower("tulip", ["larkspur", "larkspurs"], ["consolida"], "blue", undefined, "spike"),
  flower("tulip", ["foxglove", "foxgloves"], ["digitalis"], "pink", undefined, "spike"),
  flower("tulip", ["lupine", "lupines"], ["lupin", "lupins", "lupinus"], "lavender", undefined, "spike"),
  flower("tulip", ["gladiolus", "gladioli"], ["gladiola", "gladiolas", "gladioluses", "glads", "sword lily", "sword lilies"], "red", undefined, "spike"),
  { group: "flower", kind: "tulip", name: ["stock", "stocks"], color: "pink", form: "spike", words: ["stock flower", "stock flowers", "matthiola", "gillyflower", "gillyflowers"] },
  flower("tulip", ["veronica", "veronicas"], ["speedwell", "speedwells"], "blue", undefined, "spike"),
  flower("tulip", ["salvia", "salvias"], ["sage flower", "sage flowers"], "blue", undefined, "spike"),
  flower("tulip", ["celosia", "celosias"], ["cockscomb", "cockscombs", "plume celosia"], "red", undefined, "spike"),
  flower("tulip", ["amaranthus", "amaranthus"], ["amaranth", "amaranths", "love-lies-bleeding"], "red", undefined, "spike"),
  flower("tulip", ["astilbe", "astilbes"], [], "pink", undefined, "spike"),
  flower("tulip", ["liatris", "liatris"], ["blazing star", "blazing stars"], "lavender", undefined, "spike"),
  flower("tulip", ["bluebell", "bluebells"], ["hyacinthoides"], "blue", undefined, "spike"),
  flower("tulip", ["tuberose", "tuberoses"], ["polianthes"], "white", undefined, "spike"),
  flower("tulip", ["bottlebrush", "bottlebrushes"], ["callistemon"], "red", undefined, "spike"),
  flower("tulip", ["banksia", "banksias"], [], "orange", undefined, "spike"),
  // These share their names with colors ("lavender tulips" stays a color): the plural or a longer name is the flower,
  // and a prompt with no other flower in it ("a bouquet of lavender") grows the flower itself (see flower-spec.ts).
  { group: "flower", kind: "tulip", name: ["lavender", "lavender"], color: "lavender", form: "spike", words: ["lavenders", "lavender flower", "lavender flowers", "lavender sprig", "lavender sprigs", "sprig of lavender", "sprigs of lavender", "lavender stems", "lavender bunch", "english lavender", "french lavender", "lavandula"] },
  { group: "flower", kind: "tulip", name: ["lilac", "lilacs"], color: "lavender", form: "spike", words: ["lilacs", "lilac flower", "lilac flowers", "lilac branch", "lilac branches", "lilac blossom", "lilac blossoms", "syringa"] },
  { group: "flower", kind: "tulip", name: ["heather", "heather"], color: "pink", form: "spike", words: ["heathers", "heather flowers", "calluna", "erica"] },
  { group: "flower", kind: "tulip", name: ["wisteria", "wisteria"], color: "lavender", form: "wisteria", words: ["wisterias", "wisteria flowers", "wisteria vine", "wisteria vines"] },

  /* Clusters: a dome or ball of tiny florets (the hydrangea's shape). */
  flower("peony", ["baby's breath", "baby's breath"], ["babys breath", "baby breath", "gypsophila"], "white", undefined, "gypsophila"),
  flower("peony", ["geranium", "geraniums"], ["pelargonium", "pelargoniums"], "red", undefined, "hydrangea"),
  flower("peony", ["lantana", "lantanas"], [], "orange", undefined, "hydrangea"),
  flower("peony", ["santan", "santan"], ["ixora", "ixoras", "jungle geranium"], "orange", undefined, "hydrangea"),
  flower("peony", ["yarrow", "yarrows"], ["achillea"], "yellow", undefined, "hydrangea"),
  flower("peony", ["verbena", "verbenas"], [], "lavender", undefined, "hydrangea"),
  flower("peony", ["alyssum", "alyssum"], ["sweet alyssum"], "white", undefined, "hydrangea"),
  flower("peony", ["craspedia", "craspedias"], ["billy buttons", "billy button", "billy ball", "billy balls"], "yellow", undefined, "hydrangea"),
  flower("peony", ["sea holly", "sea hollies"], ["eryngium", "eryngiums"], "blue", undefined, "hydrangea"),
  flower("peony", ["thistle", "thistles"], [], "lavender", undefined, "hydrangea"),
  flower("peony", ["mimosa", "mimosas"], ["acacia", "acacias", "wattle", "wattles", "golden wattle"], "yellow", undefined, "hydrangea"),
  flower("peony", ["allium", "alliums"], ["ornamental onion"], "lavender", undefined, "hydrangea"),
  flower("peony", ["phlox", "phlox"], [], "pink", undefined, "hydrangea"),
  flower("peony", ["viburnum", "viburnums"], ["snowball bush", "snowball flower", "snowball flowers"], "white", undefined, "hydrangea"),

  /* Big pointed-bract heads (the dahlia's shape). */
  flower("peony", ["protea", "proteas"], ["king protea", "king proteas", "sugarbush"], "pink", undefined, "protea"),
  flower("peony", ["pincushion protea", "pincushion proteas"], ["leucospermum", "pincushion", "pincushions"], "orange", undefined, "dahlia"),

  /* Broad, open cups (the poppy's shape). */
  flower("tulip", ["anemone", "anemones"], ["windflower", "windflowers"], "white", undefined, "poppy"),
  flower("tulip", ["petunia", "petunias"], [], "lavender", undefined, "poppy"),
  flower("tulip", ["pansy", "pansies"], [], "lavender", undefined, "poppy"),
  flower("tulip", ["morning glory", "morning glories"], ["ipomoea"], "blue", undefined, "poppy"),
  flower("tulip", ["hellebore", "hellebores"], ["christmas rose", "christmas roses", "lenten rose", "lenten roses"], "white", undefined, "poppy"),
  flower("tulip", ["nasturtium", "nasturtiums"], [], "orange", undefined, "poppy"),
  flower("tulip", ["gloxinia", "gloxinias"], [], "lavender", undefined, "poppy"),

  /* Orchids and other flowers with a showy lip or crest (the orchid's shape). */
  flower("lily", ["waling-waling", "waling-waling"], ["waling waling", "vanda sanderiana"], "pink", undefined, "phalaenopsis"),
  flower("lily", ["cattleya", "cattleyas"], [], "lavender", undefined, "phalaenopsis"),
  flower("lily", ["dendrobium", "dendrobiums"], [], "lavender", undefined, "phalaenopsis"),
  flower("lily", ["vanda", "vandas"], [], "lavender", undefined, "phalaenopsis"),
  flower("lily", ["cymbidium", "cymbidiums"], [], "pink", undefined, "phalaenopsis"),
  flower("lily", ["oncidium", "oncidiums"], ["dancing lady orchid", "dancing lady orchids"], "yellow", undefined, "phalaenopsis"),
  flower("lily", ["sweet pea", "sweet peas"], ["sweetpea", "sweetpeas", "lathyrus"], "pink", undefined, "orchid"),
  flower("lily", ["cyclamen", "cyclamens"], [], "pink", undefined, "orchid"),
  flower("lily", ["columbine", "columbines"], ["aquilegia"], "lavender", undefined, "orchid"),
  flower("lily", ["bleeding heart", "bleeding hearts"], ["dicentra"], "pink", undefined, "orchid"),
  flower("lily", ["anthurium", "anthuriums"], ["flamingo flower", "flamingo flowers", "flamingo lily", "flamingo lilies"], "red", undefined, "orchid"),
  flower("lily", ["bird of paradise", "birds of paradise"], ["strelitzia", "strelitzias", "crane flower", "crane flowers"], "orange", undefined, "orchid"),
  flower("lily", ["heliconia", "heliconias"], ["lobster claw", "lobster claws"], "red", undefined, "orchid"),
  { group: "flower", kind: "lily", name: ["fuchsia", "fuchsias"], color: "pink", form: "orchid", words: ["fuchsias", "fuchsia flower", "fuchsia flowers"] },

  /* Trumpets and bells (the lily's and tulip's own shapes). */
  flower("lily", ["alstroemeria", "alstroemerias"], ["peruvian lily", "peruvian lilies", "alstro", "lily of the incas"], "pink"),
  flower("lily", ["ilang-ilang", "ilang-ilang"], ["ilang ilang", "ylang-ylang", "ylang ylang", "cananga"], "yellow"),
  flower("lily", ["honeysuckle", "honeysuckles"], ["lonicera"], "yellow"),
  flower("lily", ["dama de noche", "dama de noche"], ["night-blooming jasmine", "night blooming jasmine", "lady of the night"], "white"),
  flower("tulip", ["snowdrop", "snowdrops"], ["galanthus"], "white"),
  flower("tulip", ["leucadendron", "leucadendrons"], ["conebush"], "red"),

  /* Small five-petaled blossoms (the blossom's shape). */
  flower("daisy", ["plumeria", "plumerias"], ["frangipani", "frangipanis"], "white", undefined, "twig"),
  flower("daisy", ["waxflower", "waxflowers"], ["wax flower", "wax flowers", "chamelaucium"], "white", undefined, "twig"),
  flower("daisy", ["statice", "statice"], ["limonium", "sea lavender"], "lavender", undefined, "blossom"),
  flower("daisy", ["bougainvillea", "bougainvilleas"], ["bougainvilla", "bougainvillaea"], "pink", undefined, "twig"),
  flower("daisy", ["azalea", "azaleas"], [], "pink", undefined, "twig"),
  flower("daisy", ["rhododendron", "rhododendrons"], [], "pink", undefined, "twig"),
  flower("daisy", ["primrose", "primroses"], ["primula", "primulas"], "yellow", undefined, "blossom"),
  flower("daisy", ["impatiens", "impatiens"], ["busy lizzie"], "pink", undefined, "blossom"),
  flower("daisy", ["oleander", "oleanders"], ["nerium"], "pink", undefined, "twig"),
  flower("daisy", ["forsythia", "forsythias"], [], "yellow", undefined, "twig"),
  flower("tulip", ["clematis", "clematis"], [], "lavender", undefined, "poppy"), // one big open flower, not a cluster
  flower("daisy", ["nigella", "nigellas"], ["love-in-a-mist", "love in a mist"], "blue", undefined, "blossom"),
  { group: "flower", kind: "daisy", name: ["violet", "violets"], color: "lavender", form: "blossom", words: ["violets", "violet flower", "violet flowers", "african violet", "african violets", "viola", "violas", "sweet violet", "sweet violets"] },
  { group: "flower", kind: "daisy", name: ["periwinkle", "periwinkles"], color: "lavender", form: "blossom", words: ["periwinkles", "periwinkle flower", "periwinkle flowers", "vinca", "vincas"] },

  /* Flat rayed heads (the daisy's or the sunflower's own shape). */
  flower("daisy", ["calendula", "calendulas"], ["pot marigold", "pot marigolds"], "orange"),
  flower("daisy", ["coneflower", "coneflowers"], ["echinacea", "echinaceas", "purple coneflower", "purple coneflowers"], "pink"),
  flower("daisy", ["scabiosa", "scabiosas"], ["pincushion flower", "pincushion flowers", "scabious"], "lavender"),
  flower("daisy", ["edelweiss", "edelweiss"], [], "white"),
  flower("daisy", ["feverfew", "feverfews"], [], "white"),
  flower("daisy", ["marguerite", "marguerites"], ["shasta daisy", "shasta daisies", "argyranthemum"], "white"),
  flower("daisy", ["passion flower", "passion flowers"], ["passionflower", "passionflowers", "passiflora"], "lavender"),
  flower("sunflower", ["black-eyed susan", "black-eyed susans"], ["black eyed susan", "black eyed susans", "rudbeckia", "rudbeckias"], "yellow"),

  /* Frilled heads (the carnation's shape) and rose-like ones. */
  flower("peony", ["cornflower", "cornflowers"], ["bachelor's button", "bachelor's buttons", "bachelors button", "bachelors buttons", "centaurea"], "blue", undefined, "carnation"),
  flower("peony", ["sweet william", "sweet williams"], [], "pink", undefined, "carnation"),
  flower("rose", ["begonia", "begonias"], [], "pink"),
  flower("rose", ["rosal", "rosal"], [], "white"),

  /* ---------- Colors and their many names ---------- */
  { group: "color", id: "red", words: ["red", "crimson", "scarlet", "burgundy", "ruby", "rouge", "wine", "cherry", "maroon", "vermilion", "garnet", "blood red", "cranberry", "cardinal red", "oxblood"] },
  { group: "color", id: "pink", words: ["pink", "blush", "fuchsia", "magenta", "rosy", "rose gold", "salmon", "bubblegum", "flamingo", "hot pink", "baby pink", "dusty pink", "millennial pink"] },
  { group: "color", id: "white", words: ["white", "ivory", "cream", "snow white", "pearl", "pearly", "silver", "champagne", "alabaster", "porcelain", "milky", "snowy white", "bridal"] },
  { group: "color", id: "lavender", words: ["purple", "lavender", "lilac", "violet", "mauve", "plum", "amethyst", "orchid purple", "periwinkle", "wisteria", "heather", "grape"] },
  { group: "color", id: "blue", words: ["blue", "azure", "ocean", "navy", "sky blue", "sapphire", "indigo", "teal", "turquoise", "aqua", "cyan", "cobalt", "cerulean", "denim", "ocean blue", "sea blue", "midnight blue", "baby blue", "powder blue"] },
  { group: "color", id: "yellow", words: ["yellow", "gold", "golden", "lemon", "sunny", "butter", "buttery", "honey", "mustard", "canary yellow", "sunshine", "saffron", "blonde"] },
  { group: "color", id: "orange", words: ["orange", "peach", "peachy", "coral", "apricot", "sunset orange", "tangerine", "amber", "copper", "terracotta", "rust", "marmalade", "mango"] },
  { group: "shade", id: "deep", words: ["deep", "dark", "rich", "bold", "velvet", "velvety", "intense", "dramatic", "moody", "jewel"] },
  { group: "shade", id: "soft", words: ["soft", "pale", "light", "pastel", "baby", "faded", "delicate", "muted", "dusty", "gentle", "whisper"] },
  { group: "hue", id: "black", words: ["black", "jet black", "onyx", "ebony", "noir"] },
  { group: "hue", id: "gray", words: ["gray", "grey", "charcoal", "slate", "graphite", "smoke", "smoky"] },
  { group: "hue", id: "brown", words: ["brown", "kraft", "chocolate", "mocha", "coffee", "caramel", "tan", "beige", "nude", "taupe", "sand", "latte"] },
  { group: "hue", id: "green", words: ["green", "emerald", "sage", "mint", "olive", "forest green", "jade", "pistachio"] },

  /* ---------- The bouquet's wrapping and ribbon ---------- */
  // The paper's print, or a see-through film. Each is said on its own ("pink gingham") or with the paper ("pink gingham
  // paper", "a polka dot wrap"): `printed` gives both. Films and words that mean something else alone ("clear", "frosted",
  // "mesh") count only with the paper said: "frosted roses" are roses in the frost, "a clear sky" is a sky.
  { group: "wrapping", part: "pattern", id: "gingham", implies: { setting: "bouquet" }, words: printed(["gingham", "gingham print", "gingham check",
    "gingham checks", "checkered", "chequered", "checkerboard", "checked print", "check print", "picnic check", "picnic print", "vichy", "vichy check",
    "buffalo check", "cottagecore"], ["checked"]) },
  { group: "wrapping", part: "pattern", id: "plaid", implies: { setting: "bouquet" }, words: printed(["plaid", "tartan", "plaid print", "tartan print",
    "flannel print", "scottish plaid"], ["flannel"]) },
  { group: "wrapping", part: "pattern", id: "polka", implies: { setting: "bouquet" }, words: printed(["polka", "polka dot", "polka dots", "polka-dot",
    "polka-dots", "polka dotted", "polka-dotted", "polkadot", "polkadots", "dotted", "dotty", "dot print", "dots print", "spotty", "dalmatian print"], ["spotted", "dot", "dots"]) },
  { group: "wrapping", part: "pattern", id: "stripe", implies: { setting: "bouquet" }, words: printed(["striped", "stripes", "stripy", "stripey",
    "pinstripe", "pinstripes", "pinstriped", "pin stripe", "pin-striped", "ticking stripe", "awning stripe", "striped print", "stripe print"], ["stripe"]) },
  { group: "wrapping", part: "pattern", id: "frosted", implies: { setting: "bouquet" }, words: printed(["translucent", "sheer", "organza", "tulle", "glassine",
    "vellum", "frosted cellophane", "frosted film", "matte film", "milky film", "korean film"], ["frosted", "milky", "mesh", "matte", "waterproof", "frosty"]) },
  { group: "wrapping", part: "pattern", id: "clear", implies: { setting: "bouquet" }, words: printed(["cellophane", "clear cellophane", "cello wrap",
    "plastic wrap", "plastic wrapping", "clear film", "glossy film"], ["clear", "transparent", "see-through", "see through", "plastic", "cello", "glossy", "glass"]) },
  // The bouquet's shape: tall and narrow, or laid down on its side. (Only a hand-tied bouquet takes one.)
  { group: "wrapping", part: "shape", id: "slim", words: ["slim", "slender", "skinny", "narrow", "tall and slim", "tall and narrow", "tall slim", "long and slim",
    "slim bouquet", "slim wrap", "slim wrapping", "slim and tall", "tall skinny", "narrow bouquet", "slender bouquet", "skinny bouquet", "sleeve bouquet",
    "flower sleeve", "long bouquet", "tall wrap", "tall wrapping", "single variety bouquet", "mono bouquet", "monobouquet", "mono-bouquet"] },
  { group: "wrapping", part: "shape", id: "lying", words: ["lying down", "laying down", "laid down", "lying flat", "laying flat", "laid flat", "on its side",
    "lying on its side", "laid on its side", "laying on its side", "resting on its side", "lying on the table", "laid on the table", "lying on a table",
    "laid on a table", "lying bouquet", "laid bouquet", "laid-down bouquet", "presentation bouquet", "arm bouquet", "arm sheaf", "sheaf", "pageant bouquet",
    "lying sideways", "laid sideways", "on the table", "nakahiga"] },
  { group: "wrapping", part: "shape", id: "flared", words: ["flared", "flared wrap", "flared wrapping", "flared paper", "flaring paper", "korean style",
    "korean-style", "korean style bouquet", "korean-style bouquet", "korean bouquet", "korean style wrap", "korean style wrapping", "korean wrapping style",
    "wide wrap", "wide wrapping", "open wrap", "pointed paper", "pointy paper", "pointed wrap", "pointy wrap", "layered wrap", "layered wrapping",
    "layered paper", "paper collar", "fanned wrap", "fanned paper", "fanned out paper"] },
  { group: "wrapping", part: "shape", id: "diamond", words: ["diamond wrap", "diamond wrapping", "diamond fold", "diamond folded", "diamond paper",
    "envelope wrap", "envelope fold", "envelope style", "folded corners", "corner fold", "corner folded", "corners up", "square paper", "square sheets",
    "square wrap", "pointed corners", "origami wrap", "origami fold", "folded wrap", "folded paper"] },
  { group: "wrapping", part: "shape", id: "cone", words: ["cone wrap", "cone wrapping", "cone-shaped", "cone shaped", "cone shape", "rolled cone", "paper cone",
    "in a cone", "mini bouquet", "petite bouquet", "tiny bouquet", "little cone", "small cone", "posy cone", "cone posy", "handheld cone",
    "mini posy", "petite posy"] },
  { group: "wrapping", part: "shape", id: "gathered", words: ["gathered", "gathered paper", "gathered wrap", "gathered wrapping", "scrunched", "scrunched paper",
    "scrunched wrap", "crumpled paper", "crumpled wrap", "crinkled paper", "crinkled wrap", "ruffled paper", "ruffled wrap", "ruffled wrapping", "puffy wrap",
    "puffy paper", "standing bouquet", "stand up bouquet", "stand-up bouquet", "self-standing", "self standing", "stands on its own", "standing on its own",
    "paper skirt", "bag wrap", "paper bag wrap"] },
  // The paper carried down over the stems, and a plain studio wall behind the bouquet.
  { group: "wrapping", part: "sleeve", words: ["stem sleeve", "paper sleeve", "covered stems", "stems covered", "wrapped stems", "stems wrapped", "hidden stems",
    "stems hidden", "wrapped to the bottom", "paper to the bottom", "wrapped all the way down", "all the way down", "sleeve to the bottom", "full sleeve",
    "with a sleeve", "to the bottom", "all the way to the bottom", "down to the bottom", "covering the stems", "over the stems"] },
  { group: "wrapping", part: "backdrop", words: ["backdrop", "backdrops", "background", "wall", "walls", "against a wall", "against the wall", "by a wall",
    "by the wall", "studio", "photo studio", "in a studio", "studio shot", "studio photo", "studio backdrop", "studio wall", "product shot", "product photo",
    "photoshoot", "photo shoot", "plain background", "pastel background", "simple background", "solid background", "seamless backdrop", "paper backdrop",
    "pastel wall", "plain wall", "pastel backdrop", "colored wall", "painted wall"] },
  /* ---------- Real places to set the flowers down ---------- */
  { group: "surface", id: "table", words: ["wooden table", "on a wooden table", "on the wooden table", "wood table", "dining table", "kitchen table", "coffee table",
    "farmhouse table", "rustic table", "oak table", "desk", "on a desk", "on my desk", "on the desk", "tabletop", "table top", "lamesa"] },
  { group: "surface", id: "marble", words: ["cafe", "café", "cafe table", "café table", "coffee shop", "coffeeshop", "bistro", "bistro table", "marble table", "marble tabletop",
    "marble counter", "marble countertop", "at a cafe", "at a café", "in a cafe", "in a café", "patisserie", "bakery table"] },
  { group: "surface", id: "bed", words: ["bed", "on the bed", "on a bed", "on my bed", "in bed", "bedroom", "bed sheets", "white sheets", "linen sheets", "pillow", "pillows",
    "breakfast in bed", "kama", "sa kama"] },
  { group: "surface", id: "window", words: ["window", "by the window", "by a window", "window sill", "windowsill", "window ledge", "sunny window", "near the window",
    "next to the window", "bintana"] },
  { group: "surface", id: "picnic", words: ["picnic", "picnic blanket", "on a picnic blanket", "picnic mat", "picnic in the park", "park picnic", "blanket on the grass",
    "garden picnic", "piknik"] },
  { group: "surface", id: "beach", words: ["beach", "at the beach", "on the beach", "on the sand", "sand", "seaside", "by the sea", "shore", "seashore", "ocean", "by the ocean",
    "sandy beach", "swash", "swash beach", "ocean waves", "crashing waves", "shoreline", "beach shoreline", "at the shoreline", "on the shoreline",
    "ocean shore", "coastal beach", "coastal rocks", "seafoam", "sea foam", "wet sand", "by the waves", "ocean tide", "dalampasigan", "tabing dagat", "dagat"] },
  { group: "surface", id: "bench", words: ["bench", "garden bench", "park bench", "on a bench", "on a garden bench", "on the bench", "wooden bench", "bangko"] },
  /* ---------- Gifts given with the flowers ---------- */
  // ("chocolate" and "champagne" alone stay colors: "chocolate ribbon", "champagne roses".)
  { group: "keepsake", id: "chocolates", words: ["chocolates", "box of chocolates", "a box of chocolates", "chocolate box", "heart box of chocolates", "heart-shaped box of chocolates",
    "truffles", "chocolate truffles", "pralines", "bonbons", "bon bons", "assorted chocolates", "tsokolate", "mga tsokolate"] },
  { group: "keepsake", id: "strawberries", words: ["strawberries", "chocolate strawberries", "chocolate covered strawberries", "chocolate-covered strawberries",
    "chocolate dipped strawberries", "chocolate-dipped strawberries", "dipped strawberries", "strawberry", "chocolate strawberry"] },
  { group: "keepsake", id: "macarons", words: ["macarons", "macaron", "macaroons", "macaroon", "french macarons", "box of macarons"] },
  { group: "keepsake", id: "teddy", words: ["teddy bear", "teddy bears", "teddy", "teddybear", "bear", "stuffed bear", "plush bear", "bear plush", "stuffed toy", "plushie",
    "plushy", "stuffed animal", "soft toy", "cuddly bear", "stuffed teddy"] },
  { group: "keepsake", id: "candles", words: ["candle", "candles", "candlelight", "candle light", "candlelit", "candle-lit", "scented candle", "scented candles", "pillar candles",
    "tealights", "tea lights", "tealight", "kandila"] },
  { group: "keepsake", id: "letter", words: ["love letter", "love letters", "letter", "a letter", "envelope", "wax seal", "sealed letter", "handwritten letter", "sulat",
    "liham", "letter for you"] },
  { group: "keepsake", id: "ring", words: ["ring", "engagement ring", "diamond ring", "ring box", "wedding ring", "promise ring", "proposal", "propose", "will you marry me",
    "marry me", "proposing"] },
  { group: "keepsake", id: "champagne", words: ["bottle of champagne", "champagne bottle", "champagne glasses", "champagne flutes", "glasses of champagne", "champagne toast",
    "a toast", "prosecco", "sparkling wine", "bubbly", "wine", "wine glasses", "bottle of wine", "cheers"] },
  { group: "keepsake", id: "balloons", words: ["balloon", "balloons", "heart balloon", "heart balloons", "heart-shaped balloons", "helium balloons", "foil balloons", "lobo",
    "mga lobo"] },
  { group: "keepsake", id: "cake", words: ["cake", "a cake", "birthday cake", "cupcake", "cupcakes", "cake with a candle", "little cake", "keyk"] },
  { group: "keepsake", id: "perfume", words: ["perfume", "perfume bottle", "fragrance", "cologne", "a bottle of perfume", "pabango"] },
  // Folded paper.
  { group: "keepsake", id: "cranes", words: ["paper crane", "paper cranes", "origami crane", "origami cranes", "crane", "cranes", "thousand cranes",
    "a thousand cranes", "1000 cranes", "senbazuru", "orizuru", "origami bird", "origami birds", "paper bird", "paper birds", "origami", "origamis",
    "folded cranes", "folded crane"] },
  { group: "keepsake", id: "paperheart", words: ["origami heart", "origami hearts", "paper heart", "paper hearts", "folded heart", "folded hearts",
    "folded paper heart", "folded paper hearts", "heart origami"] },
  { group: "keepsake", id: "boat", words: ["paper boat", "paper boats", "origami boat", "origami boats", "paper ship", "paper ships", "paper sailboat",
    "origami ship", "folded boat", "bangkang papel"] },
  { group: "keepsake", id: "luckystars", words: ["lucky stars", "lucky star", "paper stars", "paper star", "origami stars", "origami star", "star jar",
    "jar of stars", "jar of lucky stars", "lucky star jar", "wishing stars", "wish stars", "jar of wishes", "folded stars", "stars in a jar"] },
  // What fills between the flowers instead of baby's breath.
  { group: "wrapping", part: "filler", id: "eucalyptus", words: ["eucalyptus", "eucalyptus leaves", "eucalyptus greenery", "silver dollar", "silver dollar eucalyptus",
    "seeded eucalyptus", "eucalyptus sprigs", "eucalyptus stems", "eucalyptus branches"] },
  { group: "wrapping", part: "filler", id: "greenery", words: ["greenery", "just greenery", "only greenery", "greenery only", "with greenery", "fresh greenery",
    "lush greenery", "just leaves", "only leaves", "leaves only", "foliage", "with foliage", "fresh foliage", "green leaves", "no baby's breath",
    "no babys breath", "no baby breath", "without baby's breath", "without babys breath", "without baby breath", "no filler", "no fillers",
    "without filler", "without fillers", "no gypsophila", "without gypsophila", "minimalist", "minimal", "simple and clean", "clean and simple"] },
  // How it's tied: long trailing ribbon tails, or a twine bow (a color said before the twine colors it).
  { group: "wrapping", part: "tie", id: "long", words: ["long ribbon", "long ribbons", "long ribbon tails", "long tails", "ribbon tails", "ribbon streamers",
    "trailing ribbon", "trailing ribbons", "flowing ribbon", "flowing ribbons", "cascading ribbon", "cascading ribbons", "streaming ribbon", "streaming ribbons",
    "long satin ribbon", "long silk ribbon", "long bow", "trailing bow", "flowing bow", "dangling ribbon", "dangling ribbons", "long tails ribbon"] },
  { group: "wrapping", part: "tie", id: "twine", words: ["twine", "jute", "jute twine", "jute string", "jute cord", "jute bow", "twine bow", "raffia", "raffia ribbon",
    "raffia bow", "rustic twine", "hemp twine", "hemp cord", "baker's twine", "bakers twine", "kitchen string", "tied with string", "cotton cord", "string bow"] },
  { group: "accessory", id: "wrap", words: ["wrap", "wraps", "wrapping", "wrapping paper", "paper", "tissue", "tissue paper", "cover", "covering", "sleeve", "kraft paper", "packaging", "korean wrap", "korean wrapping", "wrapper", "bouquet wrapper", "bouquet wrap", "bouquet wrapping", "bouquet paper", "florist paper", "flower paper", "wrap paper", "paper wrap", "cloth wrap", "wrapping cloth", "balot"], implies: { setting: "bouquet" } },
  { group: "accessory", id: "ribbon", words: ["ribbon", "ribbons", "bow", "bows", "satin ribbon", "silk ribbon", "velvet ribbon", "lace ribbon"], implies: { setting: "bouquet" } },
  { group: "colorful", words: ["colorful", "colourful", "rainbow", "mixed", "multicolor", "multicolored", "multicolour", "multicoloured", "multi-color", "vibrant", "bright colors", "all the colors", "every color", "kaleidoscope", "confetti colors", "assorted"] },

  /* ---------- Settings ---------- */
  // The moonlit pond: one flower that opens from a glowing bud on dark mirror water, fireflies rising out of its heart,
  // and the sender's photos floating over little flowers around it. No phrase here names a flower, so "a red rose on a
  // moonlit pond" still grows a rose. Robots can't stand on water: with WALL-E or EVE named it stays a plain pond.
  // The photo bouquet: a florist's wrapped bouquet, two-tone paper fanned from a neck tied with a satin bow, the sender's
  // photos standing in it on picks in a fan of polaroids and the flowers clustered at the front. Fixed phrases only, so
  // "roses with our photos" still means flowers with a collage.
  { group: "setting", id: "photobouquet", words: [
    "photo bouquet", "photos bouquet", "photo flower bouquet", "photo and flower bouquet", "photos and flowers bouquet", "bouquet of photos",
    "bouquet of our photos", "bouquet of my photos", "bouquet of pictures", "bouquet of our pictures", "picture bouquet", "pictures bouquet",
    "polaroid bouquet", "polaroids bouquet", "bouquet of polaroids", "memory bouquet", "memories bouquet", "bouquet of memories",
    "bouquet of our memories", "photocard bouquet", "photo card bouquet", "photo-card bouquet", "bouquet with polaroids",
    "bouquet full of photos", "bouquet filled with photos", "photo collage bouquet", "collage bouquet", "scrapbook bouquet",
    "keepsake bouquet", "love photo bouquet", "couple photo bouquet", "our photo bouquet", "personalized photo bouquet",
    "custom photo bouquet", "picture flower bouquet", "selfie bouquet", "anniversary photo bouquet", "birthday photo bouquet"] },
  // The paper cone bouquet: the same wrapped bouquet without the photos, the flowers filling the paper's mouth.
  { group: "setting", id: "conebouquet", words: [
    "cone bouquet", "cones bouquet", "paper cone bouquet", "paper cones bouquet", "rolled paper bouquet", "rolled cone bouquet",
    "cone wrapped bouquet", "cone-wrapped bouquet", "flower cone bouquet", "a flower cone bouquet", "cones of flowers", "flowers in cones", "flowers in paper cones",
    "paper cone flowers", "korean cone bouquet", "fan bouquet", "fan-shaped bouquet", "fan shaped bouquet", "fanned bouquet",
    "cone fan bouquet", "crafted bouquet", "handcrafted bouquet",
    "deluxe bouquet", "premium bouquet", "luxury paper bouquet", "statement bouquet", "grand bouquet", "showpiece bouquet"] },
  // The cup of cones: rolled paper cones printed with hearts, each holding a flower, rising out of a printed paper cup
  // with glitter toppers.
  { group: "setting", id: "conecup", words: [
    "cone cup", "cones cup", "cup of cones", "cup of paper cones", "paper cone cup", "cones in a cup", "paper cones in a cup",
    "flower cup", "flowers cup", "cup bouquet", "bouquet cup", "bouquet in a cup", "flowers in a cup", "cup of flowers",
    "heart paper bouquet", "heart print bouquet", "heart print cones", "printed paper bouquet", "made with love cup"] },
  // The round flower box: blooms packed tight in a hat box, a ribbon round it and its lid leaning behind.
  { group: "setting", id: "flowerbox", words: [
    "flower box", "flowers box", "box of flowers", "box of blooms", "bloom box", "blooms box", "hat box", "hatbox", "hat-box",
    "flower hat box", "flower hatbox", "round box", "round flower box", "round hat box", "luxury flower box", "luxury box",
    "luxury hat box", "flower box arrangement", "flowers in a box", "blooms in a box", "flowers in a hatbox", "box arrangement", "boxed flowers", "boxed arrangement", "boxed bouquet", "bouquet in a box", "keepsake box of flowers",
    "cylinder box", "floral box", "floral hat box", "preserved flower box", "forever flower box", "eternal flower box", "infinity box",
    // ("a flower" alone is a robot holding one: these keep "a flower box" a box.)
    "a flower box", "a flowers box", "a flower hat box", "a flower hatbox", "a flower box arrangement", "with a flower box", "in a flower box"] },
  // The heart-shaped box: blooms packed into a heart, a bow at its point and a heart lid standing behind.
  { group: "setting", id: "heartbox", words: [
    "heart box", "heart-shaped box", "heart shaped box", "heart flower box", "heart-shaped flower box", "heart shaped flower box",
    "heart box of flowers", "heart of flowers box", "flowers in a heart", "heart-shaped arrangement",
    "heart shaped arrangement", "heart arrangement", "heart-shaped bouquet", "heart shaped bouquet", "heart bouquet", "flower heart",
    "heart of flowers", "heart made of flowers", "heart of blooms", "heart-shaped hat box", "heart hat box", "heart hatbox",
    "heart luxury box", "luxury heart box", "valentine box", "valentine's box", "valentines box", "love box", "a heart box", "a heart-shaped box", "a heart shaped box", "a heart flower box", "a heart of flowers", "a flower heart"] },
  // The Christmas gifts. Each design's own words, alone or with "gift", "present", "box"…: "a snowman", "a reindeer
  // gift", "a tartan christmas present". "Christmas" alone still only means snow; "a christmas gift" is the classic one.
  ...christmasPresents(),
  ...christmasDioramaConcepts(),
  { group: "setting", id: "moonpond", implies: { sky: "night", effect: "fireflies" }, words: [
    "moonlit pond", "moonlight pond", "moonlit lake", "moonlit water", "moonlit lagoon", "moon pond", "moonpond", "pond of the moon",
    "midnight pond", "night pond", "nighttime pond", "pond at night", "lake at night", "pond at midnight", "pond by moonlight",
    "pond in the moonlight", "pond under the moon", "pond under the stars", "starlit pond", "starry pond", "pond of stars",
    "glowing pond", "luminous pond", "enchanted pond", "magic pond", "magical pond", "fairy pond", "dream pond", "dreamy pond",
    "secret pond", "hidden pond", "quiet pond at night", "still pond at night", "mirror pond", "reflecting pond", "reflection pond",
    "firefly pond", "pond of fireflies", "pond with fireflies", "fireflies on a pond", "fireflies on the pond", "fireflies over the pond",
    "fireflies over a pond", "lantern pond", "pond of lanterns", "pond of memories", "memory pond", "memories on a pond",
    "floating memories", "glowing bud", "glowing buds", "blooming bud", "opening bud", "bud that blooms", "bud that opens",
    "flower that blooms", "flower that opens", "flower opening", "opening flower", "unfolding flower", "unfolding petals",
    "petals unfolding", "petals opening", "opening petals", "blooming flower", "flower of light",
    "heart of light", "lawa sa gabi", "lawa ng alitaptap", "alitaptap sa lawa"] },
  // Twilight lantern-lit hillside meadow of warm inner-glowing flowers overlooking distant golden valley city lights!
  { group: "setting", id: "lanternhill", implies: { sky: "sunset" }, words: [
    "lantern hillside", "lantern hill", "lantern meadow", "lantern field", "lantern flowers", "lantern blooms",
    "candlelit meadow", "candlelit field", "candlelit hillside", "candlelit flowers",
    "twilight hillside", "twilight city lights", "city lights hillside", "city lights meadow", "city lights field",
    "overlooking city lights", "hillside overlooking city lights", "meadow overlooking city lights", "valley of city lights",
    "glowing hillside", "glowing meadow", "glowing field", "glowing flower field",
    "warm glowing meadow", "warm glowing field", "fairy lit meadow", "fairy-lit meadow",
    "hillside at dusk", "dusk hillside", "blue hour hillside", "blue hour meadow",
  ] },
  // Fine-art dark midnight studio portrait for 1, 2, 3, or a cluster of bare luminous stems (no vase or wrap).
  { group: "setting", id: "portrait", implies: { sky: "night" }, words: [
    "dark studio", "black background", "dark background", "obsidian background", "midnight studio",
    "dark void", "botanical portrait", "macro portrait", "luminous portrait", "bare stems", "bare stem",
  ] },
  // Below the water: clear sunlit sea, fish swimming round (said of the place, or of the fish: "a school of fish").
  { group: "setting", id: "underwater", words: [
    "underwater", "under water", "under-water", "under the water", "below the water", "beneath the water", "below the surface",
    "beneath the surface", "under the surface", "under the sea", "undersea", "under-sea", "beneath the sea", "below the sea",
    "under the ocean", "beneath the ocean", "below the ocean", "under the waves", "beneath the waves", "below the waves",
    "ocean floor", "sea floor", "seafloor", "seabed", "sea bed", "bottom of the sea", "bottom of the ocean", "depths of the sea",
    "coral reef", "a coral reef", "reef", "school of fish", "a school of fish", "schools of fish", "shoal of fish", "a shoal of fish",
    "fish swimming", "swimming fish", "fishes swimming", "with the fish", "with the fishes", "among the fish", "underwater world",
    "ilalim ng dagat", "sa ilalim ng dagat", "ilalim ng tubig", "sa ilalim ng tubig", "ilalim ng karagatan", "sa ilalim ng karagatan"] },
  { group: "setting", id: "pond", words: ["pond", "lake", "pool", "lagoon", "river", "stream", "on water", "on the water", "floating", "float", "floats", "lily pad", "lily pads", "lilypad", "marsh", "swamp", "puddle"] },
  { group: "setting", id: "waterfall", words: ["waterfall", "waterfalls", "falls", "cascade", "cascades", "cascading", "rapids", "spring", "cliff", "rocks"] },
  { group: "setting", id: "meadow", words: ["meadow", "meadows", "field", "fields", "garden", "gardens", "grass", "grassy", "hill", "hillside", "prairie", "growing", "planted", "in bloom", "countryside", "lawn", "park"] },
  { group: "setting", id: "vase", words: [
    "vase", "jar", "vessel", "in glass", "in a glass", "glass vase", "mason jar", "pitcher", "bottle",
    "cotton vase", "cloth vase", "linen vase", "fabric vase", "woven vase", "knitted vase", "canvas vase", "cloth wrapped vase", "cloth-wrapped vase", "cotton pot",
    "ceramic vase", "clay vase", "terracotta vase", "pottery vase", "earthenware vase", "van gogh vase", "two-tone vase", "two tone vase", "painted vase",
  ] },
  { group: "setting", id: "single", words: ["single", "lone", "solitary", "just one", "only one", "one stem", "a stem"] },
  // One plant whose stem branches into several blooms and buds, like a daisy or spray rose cut from the garden.
  { group: "setting", id: "spray", words: ["spray", "sprays", "sprig", "sprigs", "branch", "branches", "branching", "branched", "flowering branch", "flower branch", "plant", "plants", "cluster", "clusters", "on one stem", "on a single stem", "on the same stem", "on one branch", "one branch"] },
  { group: "setting", id: "bouquet", words: ["bouquet", "bunch", "wrapped", "armful", "bundle", "arrangement", "posy", "nosegay", "hand-tied", "hand tied", "bloom box"] },

  /* ---------- Sky and time ---------- */
  { group: "sky", id: "night", words: ["night", "nighttime", "midnight", "moon", "moonlight", "moonlit", "lunar", "nocturnal", "after dark", "full moon", "crescent"] },
  { group: "sky", id: "sunset", words: ["sunset", "dusk", "golden hour", "twilight", "evening", "sundown", "afterglow"] },
  { group: "sky", id: "dawn", words: ["dawn", "sunrise", "morning", "daybreak", "first light", "early morning"] },
  { group: "sky", id: "day", words: ["daylight", "daytime", "noon", "afternoon", "sunshine day", "sunlit", "sunny day", "summer day", "sunny christmas", "sunny morning", "christmas day", "christmas morning", "bright day", "bright morning", "day mode", "light mode", "by day", "during the day", "in the daytime", "in daylight", "bright sunlight"] },

  /* ---------- Weather ---------- */
  { group: "weather", id: "rain", words: ["rain", "raining", "rainy", "rainfall", "raindrop", "raindrops", "drizzle", "drizzling", "shower", "showers", "downpour", "monsoon", "storm", "stormy", "pouring", "falling rain", "rainstorm", "thunderstorm", "wet"], implies: { weather: "clouds" } },
  { group: "weather", id: "clouds", words: ["cloud", "clouds", "cloudy", "overcast", "cumulus", "puffy", "heavenly", "heaven", "sky", "skies", "in the sky", "above the clouds"] },
  { group: "weather", id: "snow", words: ["snow", "snowing", "snowy", "snowflake", "snowflakes", "winter", "wintry", "frost", "frosty", "blizzard", "flurries", "christmas", "christmas eve"] },
  { group: "weather", id: "mist", words: [
    "mist", "misty", "morning mist", "fog", "foggy", "rolling fog", "thick fog", "dense fog", "volumetric fog",
    "cloud fog", "low fog", "ground fog", "floor fog", "haze", "hazy", "steam", "vapor", "cloud of mist",
    "smoke fog", "smoky fog", "fog smoke", "volumetric smoke", "swirling smoke", "billowing smoke",
    "mystical smoke", "colored smoke", "stage smoke", "incense smoke", "incense", "dry ice", "dry ice smoke",
    "dry ice fog", "in the smoke", "through the smoke", "smoke clouds", "smoke cloud", "smoky mist",
  ] },

  /* ---------- Effects ---------- */
  { group: "effect", id: "fireflies", words: ["firefly", "fireflies", "lightning bug", "lightning bugs", "glowworm", "glowworms", "glow bugs", "fairy lights", "alitaptap", "mga alitaptap"], implies: { sky: "night" } },
  { group: "effect", id: "shimmer", words: ["shimmer", "shimmering", "shimmers", "sparkle", "sparkles", "sparkling", "sparkly", "glitter", "glittering", "glimmer", "glimmering", "glisten", "glistening", "twinkle", "twinkling", "magic", "magical", "enchanted", "fairy", "fairytale", "glowing", "glow", "luminous", "radiant", "shining", "shiny", "dazzling", "gleaming", "stardust"] },
  { group: "effect", id: "stars", words: ["star", "stars", "starry", "starlight", "starlit", "constellation", "constellations", "galaxy", "milky way", "cosmos sky"], implies: { sky: "night" } },
  { group: "effect", id: "shootingstars", words: ["shooting star", "shooting stars", "falling star", "falling stars", "wishing star", "wishing stars", "wish upon a star", "meteor shower", "meteors", "meteor", "comets", "comet", "bulalakaw"], implies: { sky: "night" } },
  { group: "effect", id: "fireworks", words: ["fireworks", "firework", "midnight fireworks", "new year fireworks", "new year's fireworks", "new years fireworks", "happy new year fireworks", "new year's eve fireworks", "new years eve fireworks", "new year's eve", "new years eve", "firework show", "fireworks show", "fireworks display", "pyrotechnics", "paputok"], implies: { sky: "night" } },
  { group: "effect", id: "skylanterns", words: [
    "sky lanterns", "sky lantern", "wish lanterns", "wish lantern",
    "floating lanterns", "floating lantern", "floating wish lanterns", "floating wish lantern",
    "floating sky lanterns", "floating sky lantern", "floating paper lanterns", "floating paper lantern",
    "floating glowing lanterns", "floating glowing lantern", "glowing wish lanterns", "glowing sky lanterns",
    "paper lanterns", "paper lantern", "new year lanterns", "lantern festival", "sky lantern festival", "tangled lanterns", "flying lanterns", "glowing lanterns",
  ], implies: { sky: "night" } },
  { group: "effect", id: "sparkler", words: ["sparkler", "sparklers", "new year sparkler", "new year sparklers", "golden sparkler", "golden sparklers", "gold sparkler", "gold sparklers", "sparkler wand", "sparkling wand", "hand sparkler", "birthday sparkler", "lusis"] },
  { group: "effect", id: "hearts", words: ["hearts", "heart shaped", "heart-shaped", "little hearts", "floating hearts"] },
  { group: "effect", id: "petals", words: [
    "petals", "falling petals", "flying petals", "blowing petals", "wind-blown petals", "drifting petals",
    "shedding petals", "petals blowing", "petals flying", "petals in the wind",
    "petal rain", "petal shower", "scattered petals",
  ] },
  // Drops of water on the petals and leaves (rain leaves them too, without being asked).
  { group: "effect", id: "dew", words: ["dew", "dewy", "dew drops", "dewdrops", "dew drop", "dewdrop", "morning dew", "with dew", "fresh dew", "dew-kissed", "dew kissed",
    "water drops", "water droplets", "droplets", "raindrops on the petals", "rain drops on the petals", "wet petals", "glistening with dew", "hamog"] },
  { group: "effect", id: "glass", words: [
    "broken glass", "broken glasses", "broken glass art", "broken glass flowers", "broken glass style", "in broken glass", "with broken glass", "on broken glass",
    "shattered glass", "shattered glasses", "shattered glass art", "shattered glass flowers", "in shattered glass", "with shattered glass",
    "cracked glass", "fractured glass", "glass shards", "with glass shards", "shards of glass", "glass splinters",
    "stained glass", "stained glass art", "stained glass flowers", "in stained glass", "mosaic glass", "glass mosaic",
    "crystal shards", "shattered crystal", "broken crystal", "broken mirror", "shattered mirror", "kintsugi glass",
    "basag na salamin", "basag na baso", "basag na kristal"] },
  { group: "effect", id: "seeds", words: [
    "flying dandelion", "flying dandelions", "dandelion seeds", "dandelion seed",
    "flying dandelion seeds", "floating dandelions", "floating dandelion", "floating dandelion seeds",
    "dandelion feathers", "dandelion feather", "flying dandelion feathers", "flying feathers", "floating feathers",
    "dandelion fluff", "blowing dandelions", "blowing dandelion", "blowing seeds",
    "blowing in the wind", "blowing wishes", "wishes in the wind", "blowing away",
    "seeds blowing", "feathers blowing",
    "drifting dandelions", "drifting dandelion seeds", "drifting seeds", "wish seeds", "wishing seeds",
    "dandelion wind", "seeds in the wind", "feathers in the wind", "feathers flying"] },
  { group: "effect", id: "lensflare", words: [
    "lens flare", "lensflare", "sun flare", "sunflare", "golden flare", "eye flare", "camera flare",
    "optical flare", "rainbow flare", "prism flare", "iris flare", "sunburst", "starburst",
    "anamorphic flare", "sun rays", "sunbeams", "sunbeam", "god rays", "godrays", "light rays"] },
  { group: "effect", id: "fresnel", words: [
    "fresnel", "fresnel glow", "fresnel rim", "rim light", "rim lighting", "backlit", "backlighting",
    "backlit petals", "glowing edges", "iridescent", "iridescent glow", "iridescent petals",
    "crystal rim", "halo glow", "ethereal glow", "luminous edges"] },
  { group: "effect", id: "photosynthesis", words: [
    "photosynthesis", "hyper photosynthesis", "sunlit leaves", "glowing leaves", "translucent leaves",
    "luminous leaves", "emerald glow", "chlorophyll", "chlorophyll glow", "subsurface",
    "subsurface scattering", "sunlit foliage", "glowing foliage", "radiant leaves"] },
  // Luminous crystal dew core: glowing translucent inner petals, glass water-pearl heart & cool sapphire rim light.
  { group: "effect", id: "crystaldew", implies: { sky: "night" }, words: [
    "crystal dew", "crystal flower", "crystal flowers", "crystal petals", "crystal bloom", "crystal blooms",
    "crystal core", "glowing core", "inner glow", "inner light", "luminous core", "luminous heart",
    "glowing heart", "celestial bloom", "celestial flower", "celestial flowers", "moonlit crystal",
    "luminous dew", "ice blue glow", "sapphire rim", "dew heart", "pearl glow", "pearlescent glow",
  ] },
  // Prismatic rainbow dispersion & gossamer light wisps hugging curled translucent petal rims.
  { group: "effect", id: "prism", implies: { sky: "night" }, words: [
    "prism", "prismatic", "prism light", "prism glow", "prism rim", "prism flower", "prism flowers",
    "prism bloom", "prism blooms", "prism aura", "rainbow prism", "rainbow glow", "rainbow aura",
    "rainbow dispersion", "rainbow edge", "rainbow edges", "rainbow rim", "chromatic", "chromatic glow",
    "chromatic aura", "chromatic dispersion", "spectral", "spectral light", "spectral glow", "spectral rim",
    "holographic", "opalescent", "opal glow", "dispersion", "aurora petals", "aura threads", "light wisps",
  ] },
  // Universal bioluminescent / fluorescent / neon self-luminous bloom glow (applies across every flower & every scene!).
  { group: "effect", id: "biolum", implies: { sky: "night" }, words: [
    "bioluminescent", "bioluminescence", "fluorescent", "phosphorescent", "neon glow", "neon flower", "neon flowers", "neon bloom", "neon blooms",
    "fluorescent flower", "fluorescent flowers", "fluorescent bloom", "fluorescent blooms", "fluorescent petals",
    "neon petals", "glowing flower", "glowing flowers", "glowing petals", "glowing bloom", "glowing blooms",
    "self-lit", "ethereal neon", "electric glow", "ultraviolet", "uv glow", "glow in the dark", "glowing in the dark",
  ] },
  // Volumetric Northern Lights / Aurora Borealis canopy + snow-dusted arctic ridges & mirror lake reflection!
  { group: "effect", id: "aurora", implies: { sky: "night" }, words: [
    "aurora", "aurora borealis", "northern lights", "polar lights", "southern lights", "aurora australis",
    "aurora sky", "aurora lights", "dancing aurora", "volumetric aurora", "aurora lake", "aurora night",
  ] },

  /* ---------- Opening the gift: only when the prompt asks for it ---------- */
  // The gift arrives in a box that pops open, its four sides falling flat as the flowers rise out of it.
  // Mesh toon: the same scene drawn as an inked, cel-shaded storybook. It only changes how things are drawn.
  { group: "style", id: "toon", words: [
    "toon", "mesh toon", "meshtoon", "mesh-toon", "toon mesh", "toon style", "toon-style", "in toon", "toon look", "toon shaded",
    "toon-shaded", "toon shading", "toon shader", "3d toon", "toon 3d", "cartoon", "cartoon style", "cartoon-style", "cartoony",
    "cartoonish", "in cartoon", "as a cartoon", "like a cartoon", "cartoon look", "cel shaded", "cel-shaded", "cel shading", "cel style",
    "cell shaded", "cell-shaded", "cell shading", "storybook", "storybook style", "story book", "picture book", "illustrated",
    "illustration style", "hand inked", "inked", "ink outline", "ink outlines", "outlined", "comic style",
    "comic book", "comic-book", "anime style", "kawaii", "cute 3d", "sticker style", "kartun", "cartoon na"] },
  // Drawn: an illustrator's ink drawing, blue lines on pastel paper.
  { group: "style", id: "sketch", words: ["sketch", "sketched", "sketchy", "sketch style", "a sketch", "drawing", "drawings", "a drawing", "drawn",
    "like a drawing", "as a drawing", "drawing style", "drawn style", "hand drawn", "hand-drawn", "hand drawing", "hand sketched", "hand-sketched",
    "doodle", "doodles", "doodle style", "doodled", "pen drawing", "ink drawing", "ink sketch", "pen and ink", "line drawing", "line art", "lineart",
    "pencil drawing", "pencil sketch", "2d", "2d style", "2d drawing", "2d art", "flat 2d", "illustration", "an illustration", "drawn illustration",
    "drawn in ink", "blue ink", "isometric drawing", "drawing ng", "guhit", "drowing"] },
  { group: "style", id: "watercolor", words: ["watercolor", "watercolour", "water color", "water colour", "watercolors", "watercolours", "watercolor painting",
    "watercolour painting", "aquarelle", "hand painted", "hand-painted", "pastel painting", "watercolor style", "watercolour style", "in watercolor",
    "in watercolour", "watercolor wash", "ink and wash"] },
  { group: "style", id: "painted", words: ["painted", "painting", "a painting", "painterly", "like a painting", "as a painting", "painted style",
    "painting style", "painted scene", "painted world", "painted landscape", "landscape painting", "impressionist", "impressionism",
    "impressionist painting", "impressionistic", "brushstrokes", "brush strokes", "brushstroke", "brush stroke", "brushwork", "fine art",
    "art painting", "acrylic", "acrylic painting", "acrylics", "ipininta", "pininta", "parang painting"] },
  { group: "style", id: "oil", words: ["oil painting", "oil paint", "oil paints", "oil painted", "oil-painted", "in oil", "in oils", "oil on canvas",
    "on canvas", "painted on canvas", "impasto", "thick paint", "thick brushstrokes", "oil style", "classic oil painting", "old master",
    "old masters", "oil painting style"] },
  { group: "style", id: "gouache", words: ["gouache", "gouache painting", "in gouache", "gouache style", "poster paint", "matte paint",
    "matte painting", "tempera", "storybook painting", "painted storybook"] },
  // Van Gogh / Impressionism Strokes: Approach A true 3D InstancedMesh oil-paint brushstrokes + woven linen canvas & sun orb.
  { group: "style", id: "vangogh", words: [
    "van gogh", "vangogh", "van gogh style", "van gogh painting", "van gogh impasto", "van gogh impasto style", "vincent", "vincent van gogh",
    "impressionism", "impressionism strokes", "impressionist strokes", "oil brushstrokes", "3d brushstrokes", "paint strokes", "paint dabs",
    "post impressionist", "post-impressionist", "impasto canvas", "thick impasto", "living painting", "painted canvas",
    "swirling brushstrokes", "starry night", "starry night style", "gallery painting", "museum painting",
  ] },
  // ASCII, Pixel art, and combined ASCII + Pixel fusion — works on any existing 3D flower scene!
  { group: "style", id: "asciiPixel", words: [
    "ascii pixel", "pixel ascii", "ascii pixel art", "pixel ascii art", "ascii-pixel", "pixel-ascii",
    "pixelated ascii", "ascii pixelated", "pixelated ascii art", "ascii pixelated art",
    "ascii and pixel", "pixel and ascii", "ascii and pixel art", "pixel and ascii art",
    "ascii with pixel", "pixel with ascii", "ascii + pixel", "pixel + ascii",
    "retro ascii pixel", "8-bit ascii", "8 bit ascii", "16-bit ascii", "16 bit ascii"] },
  { group: "style", id: "ascii", words: [
    "ascii", "ascii art", "ascii flowers", "ascii flower", "ascii bouquet", "ascii style", "ascii scene", "ascii mode",
    "in ascii", "as ascii", "like ascii", "text art", "terminal art", "retro ascii", "matrix ascii", "character art", "ansi art"] },
  { group: "style", id: "pixel", words: [
    "pixel art", "pixel-art", "pixelart", "pixelated", "pixelated art", "pixelated style", "pixelated flowers", "pixelated bouquet",
    "pixel style", "pixel look", "pixel mode", "pixel flowers", "pixel flower", "pixel bouquet", "pixel scene", "pixel shader",
    "in pixel", "in pixels", "pixels", "pixelize", "pixelized", "pixelise", "pixelised", "retro pixel", "low-res pixel",
    "8-bit", "8 bit", "8bit", "8-bit art", "8-bit style", "16-bit", "16 bit", "16bit", "16-bit art", "16-bit style",
    "gameboy", "game boy", "snes style", "retro game style", "pixel na"] },
  /* ---------- 4-Slice Multi-Spectrum Quadrant Pipelines & 20 Individual Looks (SceneGraph2_1–2_5) ---------- */
  // 1. Futuristic 4-Horizontal-Slice Multi-Spectrum (SceneGraph2_1)
  { group: "spectrum", id: "futuristic", implies: { sky: "night" }, words: [
    "futuristic quadrants", "futuristic slices", "futuristic 4 slices", "futuristic 4-slice", "futuristic 4 slice", "futuristic split", "futuristic spectrum",
    "multi-spectrum", "multi spectrum", "multispectrum", "cyber quadrants", "neon quadrants", "sci-fi quadrants", "scifi quadrants",
    "horizontal quadrants", "horizontal slices", "horizontal 4 slices", "horizontal 4 cuts", "straight x cuts", "4 horizontal slices"] },
  // 2. Japanese Byōbu 4-Vertical-Slice Folding Screen (SceneGraph2_2)
  { group: "spectrum", id: "byobu", implies: { sky: "night" }, words: [
    "byobu", "byōbu", "japanese quadrants", "japanese slices", "japanese screen", "folding screen", "japanese folding screen",
    "byobu quadrants", "byobu screen", "byobu slices", "ukiyo quadrants", "kintsugi quadrants", "sumi-e quadrants", "sumie quadrants"] },
  // 3. 4-Panel Slanted Comic / Anime Multi-Style (SceneGraph2_3)
  { group: "spectrum", id: "comic", implies: { sky: "night" }, words: [
    "comic quadrants", "anime quadrants", "manga quadrants", "slanted quadrants", "slanted comic", "slanted 4 cuts", "slanted cuts",
    "slant quadrants", "slant cuts", "diagonal comic", "comic panels", "4 comic panels", "four comic panels", "anime panels",
    "manga panels", "spiderverse quadrants", "spider-verse quadrants", "comic split", "anime split"] },
  // 4. Diagonal X-Slice 4-Girly Aesthetic (SceneGraph2_4)
  { group: "spectrum", id: "girly", implies: { sky: "night" }, words: [
    "girly quadrants", "girly x slice", "girly x-slice", "x-slice", "x slice", "diagonal x", "x quadrants", "x-quadrants",
    "pastel quadrants", "coquette quadrants", "fairycore quadrants", "barbiecore quadrants", "rose quartz quadrants",
    "glitter quadrants", "pink quadrants", "dreamy quadrants", "diagonal quadrants", "diagonal 4 cuts", "4 wedges"] },
  // 5. 4-Vertical-Slice Chaotic Aurora (SceneGraph2_5)
  { group: "spectrum", id: "chaotic", implies: { sky: "night" }, words: [
    "chaotic aurora", "chaotic quadrants", "chaotic slices", "aurora quadrants", "aurora slices", "4 vertical slices",
    "vertical quadrants", "vertical slices", "vertical 4 cuts", "straight y cuts", "straight y quadrants",
    "quadrants", "4 quadrants", "four quadrants", "quadrant split", "quadrant view", "4 cuts", "four cuts"] },
  // Individual full-screen looks from SceneGraph2_1 (Futuristic)
  { group: "spectrum", id: "holoPrism", implies: { sky: "night" }, words: [
    "holographic prism", "holographic nebula", "holo prism", "iridescent prism", "hologram style", "hologram look", "holographic scanlines"] },
  { group: "spectrum", id: "quantumPlasma", implies: { sky: "night" }, words: [
    "quantum plasma", "electric cyan", "plasma cyan", "quantum blue", "cyber cyan", "plasma sweep"] },
  { group: "spectrum", id: "solarGold", implies: { sky: "night" }, words: [
    "solar singularity", "molten gold", "solar flare", "solar gold", "crimson gold", "golden singularity"] },
  { group: "spectrum", id: "cyberGlitch", implies: { sky: "night" }, words: [
    "cyber glitch", "glitch art", "glitch style", "neon glitch", "acid emerald", "glitch mode", "vaporwave glitch"] },
  // Individual full-screen looks from SceneGraph2_2 (Japanese Byōbu)
  { group: "spectrum", id: "sumie", words: [
    "sumi-e", "sumie", "sumi e", "japanese ink wash", "ink wash", "washi paper", "charcoal ink wash", "zen ink"] },
  { group: "spectrum", id: "kintsugi", implies: { sky: "night" }, words: [
    "kintsugi", "urushi lacquer", "black and gold lacquer", "molten gold lacquer", "gold leaf lacquer", "kintsugi gold"] },
  { group: "spectrum", id: "vermilion", implies: { sky: "night" }, words: [
    "torii vermilion", "vermilion", "cinnabar", "cinnabar obsidian", "torii red", "japanese vermilion"] },
  { group: "spectrum", id: "ukiyoe", implies: { sky: "night" }, words: [
    "ukiyo-e", "ukiyoe", "ukiyo e", "aizome", "aizome sakura", "japanese woodblock", "woodblock print", "indigo woodblock"] },
  // Individual full-screen looks from SceneGraph2_3 (Comic / Anime)
  { group: "spectrum", id: "spiderverse", implies: { sky: "night" }, words: [
    "spider-verse", "spiderverse", "spider verse", "cmyk halftone", "ben-day halftone", "pop art halftone", "comic halftone"] },
  { group: "spectrum", id: "manga", words: [
    "shonen manga", "shōnen manga", "manga style", "manga art", "manga ink", "manga speedlines", "manga screentone", "in manga", "black and white manga"] },
  { group: "spectrum", id: "sakuga", implies: { sky: "night" }, words: [
    "sakuga", "cel anime", "akira style", "anime cel", "sakuga anime", "4-band cel", "hard cel anime"] },
  { group: "spectrum", id: "kirby", implies: { sky: "night" }, words: [
    "kirby krackle", "retro cosmic comic", "marvel cosmic", "cosmic comic", "krackle"] },
  // Individual full-screen looks from SceneGraph2_4 (Girly Aesthetic)
  { group: "spectrum", id: "roseQuartz", implies: { sky: "night" }, words: [
    "rose quartz", "rose quartz glitter", "diamond glitter", "blush glitter", "sparkling rose quartz"] },
  { group: "spectrum", id: "barbiecore", implies: { sky: "night" }, words: [
    "barbiecore", "y2k barbiecore", "y2k pink", "glossy pink chrome", "hot pink chrome", "y2k glossy"] },
  { group: "spectrum", id: "fairycore", implies: { sky: "night" }, words: [
    "fairycore", "fairycore pastel", "iridescent lilac", "pastel lilac mint", "fairy pastel"] },
  { group: "spectrum", id: "coquette", implies: { sky: "night" }, words: [
    "coquette", "coquette satin", "velvet peach", "rose-gold pearl", "satin peach", "coquette style"] },
  // Individual full-screen looks from SceneGraph2_5 (Chaotic Aurora)
  { group: "spectrum", id: "liquidAurora", implies: { sky: "night" }, words: [
    "liquid aurora", "aurora melt", "liquid aurora melt", "melting aurora", "fluid aurora"] },
  { group: "spectrum", id: "prismShards", implies: { sky: "night" }, words: [
    "shattered prism", "prism refraction", "prism shards", "refraction shards", "rgb prism shards"] },
  { group: "spectrum", id: "lightPillar", implies: { sky: "night" }, words: [
    "light pillar", "light-pillar", "light pillar smear", "pixel sort", "pixel-sort", "aurora smear"] },
  { group: "spectrum", id: "plasmaShock", implies: { sky: "night" }, words: [
    "plasma shockwave", "shockwave interference", "moire shockwave", "moiré shockwave", "ripple shockwave"] },
  // Cinematic views & photographic post-processing (combines freely with any flower, dandelion, meadow, bouquet or character!).
  { group: "cinema", id: "golden", words: [
    "cinematic", "cinematic view", "cinematic look", "cinematic shot", "cinematic lighting", "cinematic scene", "cinematic photo",
    "cinema", "cinema view", "cinema look", "movie scene", "film still", "anamorphic",
    "bokeh", "dreamy bokeh", "golden bokeh", "creamy bokeh", "shallow depth of field", "depth of field", "shallow dof", "telephoto"] },
  { group: "cinema", id: "film", words: [
    "35mm", "35mm film", "35mm photo", "analog film", "analogue film", "analog photo", "film grain", "grainy", "grainy film",
    "film photography", "film photo", "film look", "film camera", "vintage film", "retro film", "matte film", "macro film",
    "kodak", "kodak portra", "portra", "cinestill", "halation", "lofi film", "lo-fi film", "soft film"] },
  { group: "cinema", id: "moody", words: [
    "dark moody", "moody cinematic", "moody editorial", "moody film", "moody look", "moody view", "moody photo", "moody tone", "moody tones",
    "moody autumn", "autumn moody", "editorial", "editorial look", "editorial photo", "dark editorial", "dark botanical",
    "desaturated", "muted cinematic", "muted tones", "bleach bypass", "melancholy film", "dark aesthetic"] },
  { group: "unbox", words: ["unboxing", "unbox", "unboxed", "unboxes", "gift box", "giftbox", "gift-box", "present box", "surprise box", "surprise gift",
    "surprise present", "surprise package", "surprise", "pop-up box", "pop up box", "popup box", "pop-up gift", "pop up gift", "popup gift",
    "explosion box", "exploding box", "magic box", "mystery box", "jack in the box", "jack-in-the-box", "out of a box", "out of the box",
    "from a box", "from the box", "inside a box", "in a box", "in a gift box", "wrapped present", "a present", "opening a present",
    "open the box", "opening the box", "open the gift", "opening the gift", "sorpresa", "box", "boxes", "gift boxes", "kahon"] },
  // A pop-up paper book: the gift opens as a little drawn paper room unfolding, the flowers standing in it.
  { group: "popup", words: ["pop-up book", "pop up book", "popup book", "pop-up books", "pop-up card", "pop up card", "popup card", "pop-up paper",
    "pop up paper", "popup paper", "paper pop-up", "paper pop up", "paper popup", "pop-up", "popup", "pop-up scene", "pop up scene", "pop-up room",
    "pop up room", "pop-out book", "pop out book", "carousel book", "star book", "tunnel book", "paper diorama", "diorama", "dioramas",
    "paper room", "paper house", "paper world", "papercraft", "paper craft", "paper-craft", "paper crafts", "paper art", "paper cutout",
    "paper cut-out", "paper cut out", "paper cuts", "paper theater", "paper theatre", "made of paper", "out of paper", "all paper",
    "in a book", "inside a book", "storybook pop-up", "kirigami", "paper sculpture", "paper gift"] },
  // The same pop-up book, its room real 3D furniture in mesh toon: a little cutaway dollhouse room.
  { group: "popup", id: "room", words: ["toon room", "toon rooms", "3d room", "3d toon room", "mesh toon room", "meshtoon room", "toon pop-up book",
    "toon pop up book", "3d pop-up book", "3d pop up book", "mesh toon pop-up book", "mesh toon pop up book", "dollhouse", "doll house",
    "dollhouse room", "doll house room", "dolls house", "mini room", "tiny room", "little room", "small room", "cozy room", "cosy room",
    "cutaway room", "cut-away room", "room diorama", "isometric room", "toy room", "game room style", "sim room", "sims room",
    "life sim room", "bedroom diorama", "toon bedroom", "3d bedroom", "miniature room", "room box", "roombox", "toon house", "toy house"] },
  /* ---------- Photo collages: how the sender's photos are arranged, when the gift has photos ---------- */
  { group: "collage", id: "lights", words: ["photo string", "string of photos", "polaroid string", "polaroids on a string", "photos on a string",
    "hanging photos", "hanging polaroids", "hanging pictures", "photo garland", "polaroid garland", "photos on fairy lights", "polaroids on fairy lights",
    "pictures on fairy lights", "photos on string lights", "polaroids on string lights", "photo lights", "clothespin photos", "photos with clothespins",
    "photos with fairy lights", "polaroids with fairy lights", "our photos hanging", "photos hanging"] },
  { group: "collage", id: "heart", words: ["heart of photos", "heart of our photos", "heart of pictures", "photo heart", "heart collage", "heart-shaped collage",
    "heart shaped collage", "heart of memories", "heart of polaroids", "heart made of photos", "photos in a heart", "heart-shaped photos",
    "photos forming a heart", "polaroid heart"] },
  { group: "collage", id: "tucked", words: ["photos tucked in", "photos tucked into", "tucked in the bouquet", "tucked into the bouquet", "tucked in the flowers",
    "tucked into the flowers", "photos in the bouquet", "photos inside the bouquet", "photos in the flowers", "photos among the flowers", "polaroids in the bouquet",
    "pictures in the bouquet", "photo picks", "florist picks", "card picks", "photos on picks", "polaroids on picks", "photos on sticks"] },
  // The carousel was retired for the halo: its words now float the photos around the flowers.
  { group: "collage", id: "halo", words: ["photo halo", "halo of photos", "halo of polaroids", "halo of memories", "photos around the flowers", "photos around the bouquet",
    "polaroids around the flowers", "pictures around the flowers", "floating photos", "floating polaroids", "photos floating", "arch of photos", "photo arch",
    "photo carousel", "memory carousel", "carousel of photos", "carousel of memories", "polaroid carousel", "carousel",
    "spinning photos", "photo wheel", "circle of photos", "ring of photos", "photos in a circle", "turning photos", "rotating photos"] },
  { group: "collage", id: "lanterns", words: ["photo lanterns", "photo lantern", "memory lanterns", "memory lantern", "lantern collage", "photos on lanterns", "photos in lanterns", "new year photo lanterns", "new year photo lantern", "wish photo lanterns", "wish photo lantern", "new year memories", "wish lantern photos", "polaroid lanterns", "floating photo lanterns"] },
  { group: "collage", id: "scrapbook", words: ["scrapbook", "scrap book", "scrapbooking", "photo board", "memory board", "corkboard", "cork board",
    "polaroid board", "mood board", "photo wall", "memory wall", "pinboard", "pin board", "bulletin board"] },
  { group: "collage", words: ["collage", "photo collage", "photos", "pictures", "our photos", "our pictures", "polaroids", "polaroid photos", "photo album", "our memories",
    "mga litrato", "litrato", "larawan", "mga larawan"] },
  // Words that make something burst out as the gift appears. What bursts is the next thing named ("an explosion of
  // cherry blossoms", "a burst of hearts"); with nothing named, the flowers' own petals do.
  { group: "burst", words: ["explosion", "explosions", "explode", "explodes", "exploding", "exploded", "burst", "bursts", "bursting", "burst out",
    "bursts out", "bursting out", "burst open", "blast", "blasts", "blasting", "boom", "kaboom", "pop out", "pops out", "popping out",
    "spill out", "spills out", "spilling out", "overflowing", "erupt", "erupts", "erupting", "eruption", "shower of", "flurry of", "whirlwind of",
    "sumabog", "pagsabog"] },
  { group: "burst", id: "petals", words: ["flower explosion", "flower burst", "explosion of flowers", "explosions of flowers", "explosion of flower",
    "explosions of flower", "burst of flowers", "burst of flower", "petal explosion", "petal burst", "explosion of petals", "burst of petals",
    "bloom burst", "burst of blooms", "explosion of blooms", "shower of flowers", "shower of petals"] },
  { group: "burst", id: "confetti", words: ["confetti", "confetti burst", "confetti cannon", "confetti popper", "party popper", "party poppers",
    "streamer", "streamers", "ticker tape", "glitter bomb"] },
  { group: "burst", id: "hearts", words: ["heart explosion", "heart burst", "explosion of hearts", "burst of hearts", "shower of hearts", "hearts bursting",
    "hearts exploding"] },
  { group: "burst", id: "bubbles", words: ["bubble", "bubbles", "soap bubble", "soap bubbles", "bubble burst", "floating bubbles", "explosion of bubbles",
    "burst of bubbles", "bula"] },
  { group: "burst", id: "sparkles", words: ["sparkle burst", "explosion of sparkles", "burst of sparkles", "glitter burst", "explosion of glitter",
    "burst of glitter", "starburst", "star burst", "burst of stars", "explosion of stars", "burst of light", "explosion of light"] },

  /* ---------- Creatures ---------- */
  creature("toad", "toad", "#6f7d3a", ["toad", "toads", "tadpole"]),
  creature("toad", "frog", "#5f8f3a", ["frog", "frogs", "froggy", "froggie", "tree frog", "bullfrog", "ribbit", "palaka"]),
  creature("bird", "nightingale", "#8a5a3c", ["nightingale", "nightingales"], { sky: "night" }),
  creature("bird", "songbird", "#7b5b44", ["bird", "birds", "songbird", "songbirds", "sparrow", "sparrows", "wren", "finch", "finches", "birdie", "warbler", "lark"]),
  // Lovebirds are their own bird (green, peach-faced), and come as a pair.
  creature("bird", "lovebird", "#4caf50", ["lovebird", "lovebirds", "love bird", "love birds"]),
  creature("bird", "robin", "#6e5a4c", ["robin", "robins"]),
  creature("bird", "bluebird", "#3d6fc4", ["bluebird", "bluebirds", "blue jay", "jay", "kingfisher"]),
  creature("bird", "cardinal", "#b3202d", ["cardinal", "cardinals"]),
  creature("bird", "canary", "#f2c230", ["canary", "canaries", "goldfinch"]),
  creature("bird", "dove", "#f3f1ec", ["dove", "doves", "white dove", "pigeon", "peace dove"]),
  creature("bird", "hummingbird", "#2f9c7a", ["hummingbird", "hummingbirds", "humming bird"]),
  creature("butterfly", "butterfly", "#3f86e8", ["butterfly", "butterflies", "papillon", "paru-paro"]),
  creature("butterfly", "monarch", "#e8650e", ["monarch", "monarchs", "orange butterfly", "orange butterflies", "monarch butterfly", "monarch butterflies"]),
  creature("butterfly", "morpho", "#3f86e8", ["morpho", "morphos", "blue morpho", "blue morpho butterfly", "morpho butterfly", "blue butterfly", "blue butterflies"]),
  creature("butterfly", "eggfly", "#2a1fb0", ["eggfly", "eggfly butterfly", "black butterfly", "black butterflies"]),
  creature("butterfly", "violet", "#8a6af0", ["purple butterfly", "purple butterflies", "pink butterfly", "pink butterflies", "violet butterfly"]),
  creature("butterfly", "moth", "#cdbf9f", ["moth", "moths"]),
  creature("koi", "koi", "#f26b2a", ["koi", "koi fish", "carp", "goldfish", "fish", "fishes"]),
  // Cats sit beside the flowers, washing a paw and stopping to watch (a butterfly, if there's one). A plain "cat" is a
  // short-haired house cat in one of its coats; a "kitten" is the chibi kitten with the bell. The species is what the
  // scene card says ("with a black cat"), so each reads as words.
  creature("cat", "cat", "#c99a6b", ["cat", "cats", "kitty", "kitties", "kitty cat", "kitty cats", "pussycat", "pussycats",
    "house cat", "house cats", "pet cat", "pusa", "mga pusa", "muning", "ming-ming"]),
  creature("cat", "kitten", "#f2e6da", ["kitten", "kittens", "kitty kitten", "baby cat", "baby cats", "kuting", "mga kuting"]),
  creature("cat", "tabby", "#8f7457", ["tabby", "tabbies", "tabby cat", "tabby cats", "brown tabby", "brown tabbies", "mackerel tabby"]),
  creature("cat", "siamese", "#e8dcc6", ["siamese", "siamese cat", "siamese cats", "siamese kitten", "siamese kittens", "thai cat"]),
  creature("cat", "maine-coon", "#8a6440", ["maine coon", "maine coons", "maine coon cat", "maine coon cats", "maine coon kitten", "maine coon kittens", "coon cat"]),
  creature("cat", "persian", "#f2ece2", ["persian", "persian cat", "persian cats", "persian kitten", "persian kittens"]),
  // Coats, for a cat and for a kitten.
  creature("cat", "black cat", "#1f1d1f", ["black cat", "black cats", "itim na pusa"]),
  creature("cat", "gray cat", "#8d9096", ["gray cat", "grey cat", "gray cats", "grey cats", "russian blue", "russian blues", "blue cat", "blue cats"]),
  creature("cat", "ginger cat", "#d9822b", ["ginger cat", "ginger cats", "orange tabby", "orange tabbies", "orange cat", "orange cats", "ginger tabby", "marmalade cat"]),
  creature("cat", "brown cat", "#7a5232", ["brown cat", "brown cats"]),
  creature("cat", "white cat", "#f3f0ea", ["white cat", "white cats", "puting pusa"]),
  creature("cat", "cream cat", "#ecd3a8", ["cream cat", "cream cats", "cream tabby"]),
  creature("cat", "silver tabby", "#c3c6c9", ["silver tabby", "silver tabbies", "silver cat", "silver cats"]),
  creature("cat", "tuxedo cat", "#26232a", ["tuxedo cat", "tuxedo cats", "tuxedo kitten", "tuxedo kittens", "black and white cat", "black and white cats"]),
  creature("cat", "calico cat", "#e39a4c", ["calico", "calicos", "calico cat", "calico cats", "calico kitten", "calico kittens", "tortoiseshell cat", "tortie"]),
  creature("cat", "black kitten", "#1f1d1f", ["black kitten", "black kittens"]),
  creature("cat", "gray kitten", "#8d9096", ["gray kitten", "grey kitten", "gray kittens", "grey kittens"]),
  creature("cat", "ginger kitten", "#d9822b", ["ginger kitten", "ginger kittens", "orange kitten", "orange kittens"]),
  creature("cat", "brown kitten", "#7a5232", ["brown kitten", "brown kittens", "tabby kitten", "tabby kittens"]),
  creature("cat", "white kitten", "#f3f0ea", ["white kitten", "white kittens"]),
  creature("cat", "cream kitten", "#ecd3a8", ["cream kitten", "cream kittens"]),
  // Blocky pixel people (our own designs, components/three/blocky.ts): a boy and a girl, each in a few outfits.
  creature("blocky", "blocky boy", "#c8343c", ["blocky boy", "blocky boys", "pixel boy", "pixel boys", "block boy", "blocky guy", "pixel guy", "voxel boy", "blocky man", "pixel man"]),
  creature("blocky", "blocky girl", "#f08fb0", ["blocky girl", "blocky girls", "pixel girl", "pixel girls", "block girl", "voxel girl", "blocky lady", "pixel lady", "blocky woman", "pixel woman"]),
  creature("blocky", "blocky couple", "#c8343c", ["blocky couple", "pixel couple", "blocky pair", "pixel pair", "blocky friends", "pixel friends", "blocky lovers", "pixel lovers", "block couple", "voxel couple", "blocky people", "pixel people"]),
  creature("blocky", "blocky knight", "#b8c0c8", ["blocky knight", "blocky knights", "pixel knight", "pixel knights", "block knight"]),
  creature("blocky", "blocky gardener", "#4f8a3c", ["blocky gardener", "pixel gardener", "blocky farmer", "pixel farmer"]),
  creature("blocky", "blocky artist", "#b9a3e3", ["blocky artist", "pixel artist", "blocky painter", "pixel painter"]),
  creature("blocky", "blocky astronaut", "#f1f2f4", ["blocky astronaut", "pixel astronaut", "blocky astronauts", "pixel astronauts", "blocky spacegirl", "pixel spacegirl"]),
  // Cute costumes (our own designs): animal hoodies, a strawberry dress, starry pajamas, a witch.
  creature("blocky", "blocky bunny", "#f7a8c4", ["blocky bunny", "pixel bunny", "blocky bunny girl", "pixel bunny girl", "blocky bunnies", "blocky girl in a bunny hoodie", "kawaii blocky girl", "cute blocky girl"]),
  creature("blocky", "blocky puppy", "#fbf6ee", ["blocky puppy", "pixel puppy", "blocky puppy boy", "blocky dog", "pixel dog", "blocky boy in a puppy hoodie", "kawaii blocky boy", "cute blocky boy"]),
  creature("blocky", "blocky devil", "#26232b", ["blocky devil", "pixel devil", "blocky little devil", "pixel little devil", "blocky devil girl"]),
  creature("blocky", "blocky bear", "#8a5a35", ["blocky bear", "pixel bear", "blocky bear boy", "blocky boy in a bear hoodie"]),
  creature("blocky", "blocky frog", "#5cbf4a", ["blocky frog", "pixel frog", "blocky frog boy", "blocky boy in a frog hoodie"]),
  creature("blocky", "blocky strawberry girl", "#e2364a", ["blocky strawberry", "pixel strawberry", "blocky strawberry girl", "pixel strawberry girl"]),
  creature("blocky", "blocky sleepyhead", "#2c3a7a", ["blocky sleepyhead", "pixel sleepyhead", "blocky pajamas", "pixel pajamas", "blocky boy in pajamas", "blocky boy in pyjamas"]),
  creature("blocky", "blocky witch", "#8e4fd0", ["blocky witch", "pixel witch", "blocky witches", "pixel witches", "blocky witch girl"]),
  // WALL-E and EVE (characters © Disney/Pixar) come only when named; "robots" or "robot couple" names both.
  // The pair comes first so "robots" means both rather than the plural of WALL-E's "robot".
  creature("robot", "pair", "#d9a521", ["robots", "robot couple", "robot love", "robot lovers", "wall-e and eve", "walle and eve"]),
  creature("robot", "WALL-E", "#d9a521", ["wall-e", "wall-e's", "walle", "wall e", "robot", "little robot"]),
  creature("robot", "EVE", "#f4f6f8", ["eve", "eve's", "eve robot"]),
  // The snowman (our own: bobble hat, striped scarf, mittens, coal eyes and a carrot nose) comes when named. He stands
  // with the robots' staging (the same kind), on his own or beside them. With gift, present or box, "snowman" is the
  // Christmas snowman design instead (see christmasPresents).
  creature("robot", "Snowman", "#f4f8fb", ["snowman", "snowman's", "snowmen", "snow man", "snow men", "the snowman", "little snowman", "cute snowman",
    "jolly snowman", "friendly snowman", "funny snowman", "talking snowman", "living snowman", "walking snowman", "summer snowman", "snowman friend",
    "snowman buddy", "snow buddy", "snow friend", "snowman who hugs", "hugging snowman", "warm hugs snowman", "cozy snowman", "knitted snowman",
    "snowman with a scarf", "snowman in a scarf", "snowman with mittens", "taong niyebe", "taong yelo"]),
  // Jirachi (rigged 3D wish star companion): levitates gracefully, blinks/smiles, flows ribbons, and holds a single flower or bouquet.
  creature("robot", "Jirachi", "#f6e388", ["jirachi", "jirachi's", "wish pokemon", "wish star pokemon"]),
  // Bulbasaur (rigged 143-bone 3D companion): expressive jaw & eyelids, breathing bulb, vine heart, and vine-held flowers/bouquets.
  creature("robot", "Bulbasaur", "#57b99c", ["bulbasaur", "bulbasaur's", "balbasaur", "balbasaur's", "fushigidane"]),

  /* ---------- Motion ---------- */
  { group: "motion", id: "flowing", words: ["flowing", "flow", "flows", "drifting", "drift", "drifts", "swirling", "carried", "gliding", "sailing", "streaming", "tumbling"] },

  /* ---------- What the robots do ---------- */
  { group: "action", id: "fly", words: ["fly", "flying", "flies", "flew", "flight", "fly around", "flying around", "flies around", "soar", "soaring", "soars", "zoom", "zooming", "zooms", "swoop", "swooping", "loop", "loops", "looping", "flying in circles", "circling", "lumilipad", "lipad"] },
  { group: "action", id: "spin", words: ["spin", "spins", "spinning", "spun", "spin around", "spinning around", "twirl", "twirls", "twirling", "twirled", "whirl", "whirling", "pirouette", "turning around", "turns around", "turn around", "rotating", "umiikot", "ikot"] },
  { group: "action", id: "dance", words: ["dance", "dances", "dancing", "danced", "dancer", "dancers", "boogie", "grooving", "groove", "sway", "swaying", "sways", "sayaw", "sumasayaw", "define dancing"] },
  { group: "action", id: "wave", words: ["wave", "waves", "waving", "waved", "wave hello", "waving hello", "say hi", "says hi", "saying hi", "say hello", "says hello", "saying hello", "hello", "kaway", "kumakaway"] },
  { group: "action", id: "jump", words: ["jump", "jumps", "jumping", "jumped", "hop", "hops", "hopping", "hopped", "leap", "leaps", "leaping", "bounce", "bounces", "bouncing", "jump for joy", "jumping for joy", "tumalon", "tumatalon", "talon"] },
  // Feelings shown by the robots. "Happy" and "in love" also set the gift's mood (see flower-spec).
  { group: "action", id: "happy", words: ["happy", "happily", "excited", "excitedly", "overjoyed", "ecstatic", "giddy", "thrilled", "delighted", "gleeful", "masaya", "tuwang-tuwa", "natutuwa"] },
  { group: "action", id: "sad", words: ["sad", "sadly", "crying", "cries", "cry", "teary", "tearful", "sulking", "sulks", "upset", "lonely", "heartbroken", "gloomy", "malungkot", "umiiyak", "lungkot"] },
  { group: "action", id: "shy", words: ["shy", "shyly", "bashful", "blushing", "timid", "flustered", "nahihiya", "hiya", "mahiyain"] },
  { group: "action", id: "love", words: ["in love", "lovestruck", "love struck", "love-struck", "heart eyes", "smitten", "falling in love", "fell in love", "lovey dovey", "lovey-dovey", "kilig", "inlove", "inlab"] },
  { group: "action", id: "laugh", words: ["laugh", "laughs", "laughing", "laughed", "giggle", "giggles", "giggling", "chuckle", "chuckles", "chuckling", "haha", "hahaha", "hehe", "lol", "tawa", "tumatawa", "natatawa"] },
  { group: "action", id: "unimpressed", words: ["unimpressed", "not impressed", "bored", "meh", "deadpan", "not amused", "poker face", "straight face", "blank stare", "bagot", "nababagot"] },
  { group: "action", id: "playful", words: ["playful", "playfully", "wink", "winks", "winking", "winked", "cheeky", "silly", "goofy", "teasing", "tease", "teases", "mischievous", "tongue out", "sticking out tongue", "kindat", "pilyo", "pilya"] },
  { group: "action", id: "sleepy", words: ["sleepy", "tired", "drowsy", "asleep", "sleeping", "napping", "yawning", "yawns", "yawn", "zzz", "half asleep", "antok", "inaantok", "pagod"] },
  { group: "action", id: "angry", words: ["angry", "angrily", "mad", "furious", "grumpy", "annoyed", "irritated", "pouting", "pout", "pouts", "fuming", "galit", "nagagalit", "inis", "naiinis"] },
  { group: "action", id: "surprised", words: ["surprised", "shocked", "amazed", "astonished", "startled", "stunned", "gasp", "gasps", "gasping", "nagulat", "gulat"] },
  // The snowman's own moves (see snowmanMoves): nothing here changes a scene without him.
  { group: "action", id: "hug", words: ["hug", "hugs", "hugging", "hugged", "warm hug", "warm hugs", "likes warm hugs", "i like warm hugs", "loves warm hugs", "big hug", "big hugs", "bear hug", "group hug", "free hugs",
    "cuddle", "cuddles", "cuddling", "cuddly", "embrace", "embraces", "embracing", "open arms", "arms wide open", "arms wide", "snuggle", "snuggles", "snuggling",
    "yakap", "yumayakap", "payakap", "akap", "mahigpit na yakap"] },
  { group: "action", id: "melt", words: ["melt", "melts", "melting", "melted", "melty", "worth melting for", "melting for you", "melts for you", "melt for you",
    "melting with love", "melts with love", "melting away", "melts away", "into a puddle", "melts into a puddle", "melting into a puddle", "heart melting", "heart melts",
    "melting heart", "thaw", "thaws", "thawing", "natutunaw", "tunaw", "natunaw", "natutunaw sa kilig"] },
  { group: "action", id: "sneeze", words: ["sneeze", "sneezes", "sneezing", "sneezed", "achoo", "ah-choo", "atchoo", "hachoo", "a-choo", "hay fever", "allergy", "allergies",
    "allergic", "head pops off", "head flies off", "head falls off", "loses his head", "losing his head", "lost his head", "sneezes his head off", "sneezing his head off", "bless you",
    "bahing", "bumabahing", "hatsing", "hatsu"] },
  { group: "action", id: "sniff", words: ["sniff", "sniffs", "sniffing", "sniffed", "smell", "smells", "smelling", "smelled", "smell the flowers", "smells the flowers",
    "smelling the flowers", "smell the flower", "smells the flower", "smelling the flower", "smell the roses", "smelling the roses", "stop and smell", "whiff",
    "inhale", "inhales", "inhaling", "breathes in", "breathing in", "nose in the flowers", "amoy", "inaamoy", "umaamoy", "singhot"] },
  { group: "action", id: "kiss", words: ["blow a kiss", "blows a kiss", "blowing a kiss", "blew a kiss", "blowing kisses", "blows kisses", "blow kisses", "flying kiss",
    "flying kisses", "air kiss", "air kisses", "kissing", "kissy", "smooch", "smooches", "smooching", "mwah", "muah", "mwuah", "xoxo", "peck", "halik", "humahalik", "pahalik"] },
  { group: "action", id: "bow", words: ["bowing", "bowed", "bows down", "bow down", "bowing down", "take a bow", "takes a bow", "taking a bow", "took a bow", "curtsy",
    "curtsies", "curtsying", "curtsey", "bows politely", "bowing politely", "bows like a gentleman", "like a gentleman", "gentleman", "gentlemanly", "gallant",
    "at your service", "tips his hat", "yumuyuko", "yuko", "nagmamano", "magalang"] },
  { group: "action", id: "clap", words: ["clap", "claps", "clapping", "clapped", "clap hands", "clapping hands", "claps his hands", "applaud", "applauds", "applauding",
    "applause", "round of applause", "cheering", "cheering on", "cheers on", "bravo", "encore", "standing ovation", "high five", "palakpak", "pumapalakpak", "palakpakan"] },
  { group: "action", id: "fallapart", words: ["falls apart", "fall apart", "falling apart", "fell apart", "falls to pieces", "fall to pieces", "falling to pieces", "in pieces",
    "comes apart", "coming apart", "came apart", "tumbles apart", "goes to pieces", "pulls himself together", "pull yourself together", "puts himself together",
    "puts himself back together", "rearranges himself", "all over the place", "head rolls", "juggles his head", "impaled", "nagkahiwa-hiwalay", "nagkalat", "nagkandahulog"] },
  { group: "action", id: "give", words: ["give", "gives", "giving", "gave", "offer", "offers", "offering", "offered", "hand over", "hands over", "handing", "handing over",
    "hands you", "presenting", "for you", "this is for you", "these are for you", "here you go", "from me to you", "bigay", "binibigay", "nagbibigay", "ibinibigay",
    "para sa iyo", "para sayo", "para sa'yo", "alay", "handog"] },
  // His personal flurry: a little snow cloud of his own that keeps him from melting, even on a summer's day.
  { group: "flurry", implies: { sky: "day" }, words: ["personal flurry", "own personal flurry", "my own personal flurry", "his own personal flurry", "own flurry",
    "his own flurry", "flurry cloud", "snow cloud", "little snow cloud", "own snow cloud", "own little cloud", "personal snow cloud", "personal cloud", "tiny snowstorm",
    "summer", "in summer", "summertime", "summer time", "loves summer", "dreams of summer", "summer sun", "summer vacation", "beach day", "tag-init", "tag-araw"] },
  { group: "hold", words: ["hold", "holds", "holding", "held", "carry", "carries", "carrying", "flower", "a flower", "with a flower", "holding a flower", "hawak", "may hawak"] },

  /* ---------- Feelings ---------- */
  { group: "mood", id: "apology", words: ["sorry", "apology", "apologize", "apologise", "apologies", "forgive", "forgive me", "forgiveness", "mistake", "my mistake", "regret", "my fault", "make it up", "make up", "i was wrong", "pasensya", "patawad"] },
  { group: "mood", id: "longing", words: ["miss", "miss you", "missing", "far", "far away", "distance", "long distance", "apart", "longing", "away from", "until i see", "homesick", "wish you were here", "across the miles", "miles"] },
  { group: "mood", id: "passion", words: ["love you", "i love", "in love", "passion", "passionate", "romance", "romantic", "desire", "kiss", "kisses", "my heart", "forever", "valentine", "valentines", "sweetheart", "soulmate", "darling", "beloved", "adore", "mahal kita", "anniversary", "marry me", "proposal"] },
  { group: "mood", id: "gratitude", words: ["thank", "thanks", "thank you", "grateful", "gratitude", "appreciate", "appreciation", "salamat", "thankful"] },
  { group: "mood", id: "joy", words: ["congrats", "congratulations", "celebrate", "celebration", "birthday", "proud", "happy", "joy", "joyful", "cheer", "cheerful", "hooray", "graduation", "graduate", "promotion", "yay", "party", "fun", "new year's eve", "new years eve", "new year"] },
  { group: "mood", id: "serene", words: ["calm", "peace", "peaceful", "serene", "still", "quiet", "gentle", "tranquil", "beautiful", "dream", "dreaming", "rest", "relax", "healing", "get well", "breathe", "soothing", "zen", "hope", "hopeful"] },
];

/* ---------- Lookup index ---------- */

type Entry = { concept: Concept; words: number };
const index = new Map<string, Entry>();
const singleWords: string[] = [];

/** Emoticons and what they mean, longest first so ">:(" isn't read as ":(". */
const emoticons: [string, string][] = [
  [">:(", "angry"], [">_<", "angry"], ["^_^", "laughing"], ["^-^", "laughing"], ["^.^", "laughing"], ["^^", "laughing"],
  ["-_-", "unimpressed"], ["-.-", "unimpressed"], ["t_t", "sad"], ["t.t", "sad"], [";_;", "sad"], [":'(", "sad"], [":(", "sad"], [":-(", "sad"],
  [":*", "blowing a kiss"], [":-*", "blowing a kiss"], [":p", "playful"], [":-p", "playful"], [";p", "playful"], [";)", "playful"], [";-)", "playful"], ["<3", "in love"],
  [":o", "surprised"], [":-o", "surprised"], ["o_o", "surprised"], ["o.o", "surprised"], [":d", "happy"], [":)", "happy"], [":-)", "happy"],
];

export const normalize = (text: string) => {
  let s = ` ${text.toLowerCase().replace(/[’‘`]/g, "'")} `;
  for (const [face, word] of emoticons) s = s.split(face).join(` ${word} `);
  return ` ${s.replace(/[^a-z0-9'\s-]/g, " ").replace(/\s+/g, " ").trim()} `;
};

function plural(word: string) {
  if (/(s|x|z|ch|sh)$/.test(word)) return word + "es";
  if (/[^aeiou]y$/.test(word)) return word.slice(0, -1) + "ies";
  return word + "s";
}

// Every word as written first, then the plurals made from them: a word written into the vocabulary always beats a plural
// made for another ("chocolates" are the gift, though "chocolate" is a color). Among written words, the first, most
// specific meaning wins.
for (const pass of [0, 1]) for (const concept of concepts) {
  for (const raw of concept.words) {
    const word = normalize(raw).trim(), form = pass === 0 ? word : plural(word);
    if (index.has(form)) continue;
    index.set(form, { concept, words: form.split(" ").length });
    if (!form.includes(" ")) singleWords.push(form);
  }
}

/** Everyday words that must never be "corrected" into a vocabulary word. */
const common = new Set(["little", "really", "always", "because", "lovely", "please", "special", "someone", "something", "things", "flower", "flowers", "colors", "colours", "matches", "feeling", "feelings", "makes", "beautiful", "would", "should", "could", "together", "another", "better", "lights", "nights", "starts", "inside", "around", "sister", "mother", "father", "friend", "brother", "mommy", "daddy", "baby's", "honey", "sweet", "simple", "maybe", "should", "wonder", "wonderful", "pretty", "meeting", "hanging", "spelling", "having", "living", "making", "helping", "healing", "smiles"]);

function distance(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]; row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = temp;
    }
  }
  return row[b.length];
}

function singular(word: string) {
  if (word.endsWith("ies") && word.length > 4) return word.slice(0, -3) + "y";
  if (/(ches|shes|sses|xes|zes)$/.test(word)) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) return word.slice(0, -1);
  return word;
}

export type Match = { concept: Concept; at: number; text: string; fuzzy: boolean };

/** Finds every vocabulary concept in a prompt, longest phrases first, forgiving plurals and small typos. */
export function readConcepts(prompt: string): Match[] {
  const tokens = tokenize(prompt), breaks = commaBreaks(prompt);
  const found: Match[] = [];
  for (let i = 0; i < tokens.length;) {
    let matched = false;
    for (let n = Math.min(4, tokens.length - i); n >= 1 && !matched; n--) {
      // (A phrase never runs across a comma: "in falling snow, white lilies" is snow and lilies, not "snow white".)
      if (Array.from({ length: n - 1 }, (_, k) => i + k + 1).some(k => breaks.has(k))) continue;
      const phrase = tokens.slice(i, i + n).join(" ");
      const entry = index.get(phrase) ?? (n === 1 ? index.get(singular(phrase)) : undefined);
      if (entry) { found.push({ concept: entry.concept, at: i, text: phrase, fuzzy: false }); i += n; matched = true; }
    }
    if (matched) continue;
    const token = tokens[i];
    if (token.length >= 6 && !common.has(token)) {
      const limit = token.length >= 9 ? 2 : 1;
      let best: string | undefined, bestDistance = limit + 1;
      for (const word of singleWords) {
        if (word[0] !== token[0]) continue;
        const d = distance(token, word);
        if (d < bestDistance) { best = word; bestDistance = d; }
      }
      if (best) found.push({ concept: index.get(best)!.concept, at: i, text: token, fuzzy: true });
    }
    i++;
  }
  return found;
}

export const vocabularySize = () => index.size;

/** Every word that names a flower, for counting phrases like "a dozen tulips". */
export const flowerWords = () => [...index.entries()].filter(([, e]) => e.concept.group === "flower").map(([w]) => w);

export const tokenize = (prompt: string) => normalize(prompt).trim().split(" ").filter(Boolean);

/** Where the prompt's commas fall: the index (in `tokenize`'s tokens) of the first word after each one. */
export function commaBreaks(prompt: string) {
  const breaks = new Set<number>();
  let at = 0;
  prompt.split(",").forEach((part, k) => { if (k) breaks.add(at); at += tokenize(part).length; });
  return breaks;
}
