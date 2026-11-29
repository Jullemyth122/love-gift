// Writes docs/vocabulary.md: every word the studio understands, grouped by what it does, each with a prompt to try.
// Generated from lib/lexicon.ts, so it is always complete. Run: node scripts/vocabulary.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { concepts, snowmanMoves, readConcepts, vocabularySize } from "../lib/lexicon.ts";
import { flowerSpec } from "../lib/flower-spec.ts";

const shapes = {
  rose: "rose", peony: "peony", tulip: "tulip cup", lotus: "lotus", sunflower: "sunflower", daisy: "daisy", lily: "lily trumpet",
  hydrangea: "cluster of tiny florets", carnation: "frilled carnation", dahlia: "pointed-petal dahlia", orchid: "orchid",
  blossom: "flowering stem of small blossoms", twig: "flowering branch", poppy: "open cup (poppy)", hibiscus: "hibiscus", daffodil: "daffodil trumpet", spike: "tall spike of florets",
  phalaenopsis: "arching spray of orchid blooms", protea: "king protea", wisteria: "hanging wisteria chains", gypsophila: "spray of baby's breath",
};
const groups = [
  ["flower", "Flowers", "The flowers that grow. Shape is how it's drawn; color is its natural color when no color is said."],
  ["color", "Colors", "A color said right before a flower is that flower's color (\"red roses and white lilies\"). Said on its own, it colors every flower."],
  ["shade", "Shades", "Makes the colors deeper or softer."],
  ["colorful", "Mixed colors", "Mixes extra colors in with the ones named."],
  ["hue", "Wrapping-only colors", "Colors flowers don't come in. They color the wrapping paper or the ribbon."],
  ["accessory", "Wrapping and ribbon", "A color right before it (or \"in gold\" after it) colors it instead of the flowers."],
  ["setting", "Places and bouquet styles", "Where the flowers grow, or how they are presented: a hand-tied bouquet (the default), a vase, a pond, a meadow, or a crafted style (a photo bouquet, a paper cone bouquet, a cup of paper cones, a round hat box, a heart-shaped box). Lotuses alone, or koi, bring a pond."],
  ["sky", "Sky and time of day", ""],
  ["weather", "Weather", ""],
  ["effect", "Effects in the air", ""],
  ["creature", "Creatures and characters", "Butterflies, birds, frogs, koi, cats, and the characters that come when named: WALL-E, EVE and the snowman. A color right before a creature colors it (\"a red butterfly\", \"a white cat\"). Cats (a Siamese, a Maine Coon, a Persian, or a mix of the three for a plain \"cat\") stand beside the flowers, sniff and bat at them, and play with any butterfly there, rearing up to swat at it. the snowman stands alone, beside one robot, or at the end of the row with both; \"a snowman\" alone stays the Christmas snowman gift."],
  ["motion", "Motion", "Sets the flowers drifting or flowing."],
  ["action", "Moves and feelings", "What WALL-E, EVE and the snowman do and feel. A move belongs to whoever is named next to it (\"EVE flying, WALL-E dancing\"). Only EVE flies. Hugging, melting, sneezing (his head pops off), smelling a flower, blowing a kiss, bowing, clapping, falling apart and giving are the snowman's own: without him in the prompt they change nothing."],
  ["hold", "Holding", "A character holding a flower. The snowman holds one stem (\"a snowman holding a sunflower\", \"a single red rose\"), or hugs a little bouquet in both arms when the prompt asks for a plain bouquet or a number of flowers (\"a snowman with a bouquet of red roses\", \"a snowman holding seven tulips\"). Told to hold or give something with a surprise box, he is the surprise inside it."],
  ["flurry", "The snowman's personal flurry", "Only with the snowman: his own little snow cloud floats over his head and snows just on him, wherever he is (and the sky is a summer's day unless another is said)."],
  ["mood", "Moods", "The feeling of the scene (it also comes from the occasion you pick)."],
  ["present", "Christmas gifts", "A Christmas gift on a little plate of snow, under a navy winter sky with snow falling (another sky said wins). Twelve designs: snowflake, tartan tower, candy stripe hat box, starry night, kraft & pine, Nordic knit, Santa suit, snowman, reindeer, ornament hexagon, gingerbread house, Santa's sack. The seven wrapped as boxes arrive closed, then open like an explosion box (the lid pops off, every side falls flat onto the snow, gold sparkles rise, and a hand-tied bouquet wrapped to match grows up in the middle; a recipient taps to open), of the flowers named (red roses unless others are named, or one long stem for \"a single\" one), with holly and pine round the rim; the five dressed as something stand alone, or with any flowers named lying in the snow round them. A color said right before a wrapped one colors its paper, a second its ribbon (\"a red and gold christmas gift\"). \"Christmas\" alone still only means snow."],
  ["style", "Drawing style", "How the whole scene is drawn. Mesh toon draws it as an inked storybook: flat cel-shaded color in a few soft steps, an ink outline around every shape, on warm paper by day. Drawn (sketch, hand-drawn, doodle) draws it like an illustrator: blue ink lines round every shape, flat pastel color, the shade hatched in fine ink lines, on pale paper. Watercolor, painted, oil and gouache paint it. Each works with any prompt and never changes what grows."],
  ["unbox", "Surprise box", "Only when asked for: the gift arrives in a wrapped box that drops in and pops open (the lid flies off, the sides fall flat) as the flowers rise out of it. The recipient taps it open. A box always bursts with something: the flowers' own petals unless the words say what. Colors said with the box color it: \"a red gift box\" (red paper, gold ribbon), \"a black and gold surprise box\" (black paper, gold ribbon), \"a gift box in lavender\"."],
  ["popup", "Pop-up paper book", "The gift as a pop-up paper book, tied shut with a satin ribbon: it opens all the way round its spine, two of its leaves becoming the walls of a little hand-drawn room (a window with curtains, frames, a shelf, a garland), its paper floor unfolding between them and paper cut-outs folding up, the flowers and gifts standing inside. Drawn in ink unless another style is said. The recipient taps it open. Not for flowers growing outdoors (a pond, a meadow, a waterfall). Toon room words (or the book said with mesh toon) build the room from real 3D furniture in mesh toon instead: a bed, a desk and chair, a plant, a floor lamp, a rug, a window with curtains, a shelf and a clock."],
  ["collage", "Photo collages", "How your photos are arranged with the flowers, when the gift has a photo collage: tucked into the flowers on florist picks, a halo floating around them, polaroids on fairy lights, a heart of photos, or a scrapbook board. With no photos added, these words change nothing."],
  ["burst", "Bursts", "Something bursting out as the gift appears: out of the box, or all around the flowers as they bloom. A burst word with nothing named bursts the flowers' petals; \"an explosion of hearts\", \"a burst of confetti\" say what. A color said with a burst colors the burst, not the flowers: \"an explosion of pink flower\", \"gold confetti\", \"a pink explosion\"."],
];

const settingExample = { bouquet: "Pink roses in a {w}", vase: "Pink roses in a {w}", pond: "Pink lotuses on a {w}", waterfall: "Pink roses by a {w}", meadow: "Pink roses in a {w}", single: "A {w} pink rose", spray: "Pink daisies on a {w}", moonpond: "A pink lotus on a {w}", photobouquet: "Red roses in a {w}", conebouquet: "Pink roses in a {w}", conecup: "Pink roses in a {w}", flowerbox: "Red roses in a {w}", heartbox: "Pink roses in a {w}", christmas: "A {w}", underwater: "Pink roses {w}" };
function example(c, w) {
  switch (c.group) {
    case "flower": return `A bouquet of ${w}`;
    case "color": return `${w} roses`;
    case "shade": return `${w} red roses`;
    case "colorful": return `${w} roses`;
    case "hue": return `Pink roses with ${w} wrapping`;
    case "accessory": return `Pink roses with a gold ${w}`;
    case "setting": return settingExample[c.id].replace("{w}", w);
    case "creature": return c.kind === "robot" ? `${w} in a meadow of pink roses` : `Pink roses with ${w}`;
    case "motion": return `Pink lotuses on a pond, ${w}`;
    case "action": return snowmanMoves.includes(c.id) ? `A snowman ${w} with a red rose` : `WALL-E and EVE ${w} in a meadow of pink roses`;
    case "flurry": return `A snowman holding a sunflower, ${w}`;
    case "hold": return `EVE ${w} a sunflower`;
    case "unbox": return `Pink roses, ${w}`;
    case "popup": return `Pink roses in a ${w}`;
    case "style": return `${w} pink roses in a glass vase`;
    case "present": return `A ${w} with red roses`;
    case "burst": return `Pink roses with ${w}`;
    case "collage": return `Pink roses with ${w}`;
    default: return `Pink roses ${w}`;
  }
}
const label = c => c.group === "flower" ? c.name[0] : c.group === "creature" ? c.species : c.group === "burst" ? c.id ?? "burst (what bursts is the next thing named)" : c.group === "collage" ? c.id ?? "photos (any layout)" : c.group === "present" ? c.id ?? "christmas gift (snowflake unless a design is named)" : c.id ?? c.group;
const detail = c => c.group === "flower" ? `${shapes[c.form ?? c.kind]}${c.color ? `, ${c.color}` : ""}${c.implies?.setting ? `, grows in a ${c.implies.setting}` : ""}${c.mixed ? ", mixed colors" : ""}`
  : c.group === "creature" ? (c.kind === "robot" ? (c.species === "Snowman" ? "character" : "robot") : c.kind) : c.group === "effect" || c.group === "weather" || c.group === "sky" ? "" : "";

const lines = [`# What Aphrodite understands`, "",
  `Every word the 3D studio reads from a prompt, generated from \`lib/lexicon.ts\` (run \`node scripts/vocabulary.mjs\` to refresh).`,
  `Plurals are understood automatically ("rose" also means "roses"), and small typos in longer words are forgiven.`,
  `Lavender, lilac, violet, heather, wisteria, periwinkle and fuchsia are colors too: "lavender tulips" are lavender-colored, while "a bouquet of lavender" (no other flower named) grows the flower.`, ""];
const totals = [];
let words = 0, broken = [];
for (const [group, title, about] of groups) {
  const list = concepts.filter(c => c.group === group);
  const count = list.reduce((n, c) => n + c.words.length, 0);
  words += count; totals.push(`| ${title} | ${list.length} | ${count} |`);
  lines.push(`## ${title} (${list.length} · ${count} words)`, "");
  if (about) lines.push(about, "");
  lines.push(group === "flower" ? "| Flower | Drawn as | Words that mean it | Try |" : "| Means | Words that mean it | Try |", group === "flower" ? "|---|---|---|---|" : "|---|---|---|");
  for (const c of list) {
    // A flower named like a color (lavender) or a common word (stock) is tried by a word that always means the flower.
    const w = c.group !== "flower" ? c.words[0] : c.words.includes(c.name[1]) || c.words.includes(c.name[0]) ? c.name[1] : c.words[0];
    const tryIt = example(c, w);
    const works = c.group === "flower" ? flowerSpec(tryIt).flowers.some(f => f.name[0] === c.name[0]) : readConcepts(tryIt).some(m => m.concept === c);
    if (!works) broken.push(`${label(c)}: "${tryIt}"`);
    const all = [...new Set(c.words)].join(", ");
    lines.push(group === "flower" ? `| ${label(c)} | ${detail(c)} | ${all} | \`${tryIt}\` |` : `| ${label(c)}${detail(c) ? ` (${detail(c)})` : ""} | ${all} | \`${tryIt}\` |`);
  }
  lines.push("");
}
lines.splice(6, 0, "## At a glance", "", "| Group | Things | Words |", "|---|---|---|", ...totals, `| **All** | **${concepts.length}** | **${words}** (${vocabularySize()} counting plurals) |`, "");

mkdirSync(new URL("../docs/", import.meta.url), { recursive: true });
writeFileSync(new URL("../docs/vocabulary.md", import.meta.url), lines.join("\n"));
console.log(`docs/vocabulary.md: ${concepts.length} things, ${words} words, ${vocabularySize()} with plurals`);
if (broken.length) console.log(`examples that don't trigger their own word:\n  ${broken.join("\n  ")}`);
