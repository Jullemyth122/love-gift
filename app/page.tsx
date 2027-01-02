"use client";

import Link from "next/link";
import { AccountButton, SignInButtons, accessLabel } from "@/components/account-button";
import { PassCheckout, PlanCards } from "@/components/pass-checkout";
import { accountRequest, markGiftWaiting, openPlans, openSignIn, useAccount } from "@/lib/account-store";
import { describeLimits, describeSends, describeWait, formatWords, FREE_GIFT_ENABLED, LONGEST_GIFT_DAYS, noteTooLongMessage, planForWords, planSalePct, PLANS, sendBlockedMessage, sendCostLine, timedPlanIds, TRIAL, type PlanId } from "@/lib/plans";
import { LICENSE, modelCredits, TRADEMARKS } from "@/lib/credits";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { AlignCenter, AlignLeft, AlignRight, ArrowLeft, ArrowRight, Camera, Check, ChevronDown, ChevronUp, Clock3, Copy, CreditCard, Download, ExternalLink, Eye, EyeOff, Feather, FileText, Flower2, Heart, Images, KeyRound, LayoutGrid, Link2, Lock, Mail, Maximize2, Minimize2, Music2, Orbit, Play, Plus, Rotate3D, RotateCcw, ShieldCheck, Shuffle, Smartphone, Sparkles, Unlock, Volume2, VolumeX, X } from "lucide-react";
import { downloadGiftKeepsakeHtml, downloadGiftKeepsakePng } from "@/lib/keepsake";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import GiftScene from "@/components/gift-scene";
import { enterImmersive, leaveImmersive, onImmersiveExit } from "@/lib/immersive";
import GiftReveal from "@/components/gift-reveal";
import CollageStep from "@/components/collage-step";
import { ComposerSection } from "@/components/composer-section";
import { CREATOR_EVENT } from "@/components/creator-code";
import PhotoViewer from "@/components/photo-viewer";
import { ScrollHint } from "@/components/scroll-hint";
import { COLLAGE_MAX, collageLabels, photoUrl, type Collage, type CollageLayout, type ShownPhoto } from "@/lib/collage";
import { collagePhotos, sampleLocalPhotos, type LocalPhoto } from "@/lib/photos";
import { connectDrive, DriveError, driveConnected, saveSongToDrive, saveToDrive } from "@/lib/drive";
import { checkSongFile, driveMediaUrl, readYoutubeLink, SONG_ACCEPT, SONG_NAME_MAX, songName, youtubeThumb, type GiftMusic, type ShownMusic } from "@/lib/music";
import LoveNote, { noteClassName } from "@/components/love-note";
import { closingFor, countWords, decodeGift, defaultNoteStyle, encodeGift, giftWords, LONG_NOTE, MESSAGE_MAX, MESSAGE_WORDS_MAX, moods, NOTE_LINE_MAX, noteAligns, noteExcerpt, noteFonts, noteInks, notePapers, noteSizes, palettes, recipientLabels, recipients, validateGift, type GiftData, type NoteStyle, type Occasion, type Recipient } from "@/lib/gift";
import { FIRST_OCCASIONS, occasionsFor, starterLine } from "@/lib/occasions";
import { bouquetFromPrompt, createEmailDraft, createGmailDraft } from "@/lib/bouquet";
import { COST_QUESTION, costAnswer, faqs, homeSchema } from "@/lib/site";
import { usePricing } from "@/lib/price-store";
import { HUB_PATH, MEANINGS_PATH } from "@/lib/seo-pages";
import { describeSpec, flowerSpec, type MeadowTextMix, type PetalFinish } from "@/lib/flower-spec";
import { allSamples, randomSample } from "@/lib/samples";
import { PromptIdeas } from "@/components/prompt-ideas";
import { ambienceForSpec, SceneAmbience } from "@/lib/ambient-audio";
import { t, useLanguage } from "@/lib/i18n";
import { LanguageMenu } from "@/components/language-menu";
import {
  buildRecipientUrl,
  DEV_BYPASS_STORAGE_KEY,
  generateGiftTransactionId,
} from "@/lib/payment";
import {
  fetchGiftRecordRealtime,
  saveGiftRecordRealtime,
  subscribeToGiftRealtime,
  trackRecipientOpenRealtime,
  type RealtimeGiftRecord,
} from "@/lib/firebase-gifts";

const paperLabels: Record<NoteStyle["paper"], string> = { classic: "Classic", cream: "Cream", blush: "Blush", kraft: "Kraft", lined: "Lined", midnight: "Midnight" };
const fontLabels: Record<NoteStyle["font"], string> = { serif: "Elegant", script: "Script", hand: "Handwritten", sans: "Clean", type: "Typewriter" };
const inkLabels: Record<NoteStyle["ink"], string> = { auto: "Auto", navy: "Navy", black: "Black", rose: "Rose", sepia: "Sepia", gold: "Gold" };
const sizeLabels: Record<NoteStyle["size"], string> = { s: "Small", m: "Medium", l: "Large" };
const alignIcons = { left: AlignLeft, center: AlignCenter, right: AlignRight } as const;

/**
 * The studio's guide: the kinds of things a description can say, one tab each, with phrases to tap into it. Every
 * phrase is one the studio understands (the full list is in docs/vocabulary.md).
 */
const promptGuide: { label: string; hint: string; examples: string[] }[] = [
  { label: "Flowers", hint: "Name any flowers, with their colors.", examples: ["deep red roses", "soft pink peonies", "blue lotuses", "lavender tulips", "golden sunflowers", "white lilies", "daisies", "dandelions"] },
  { label: "Mythic Blooms", hint: "8 original 3D sculptural flowers invented for Aphrodite — grow them as a single stem, wrapped bouquet, vase, or flower field in any color.", examples: ["solaris blooms", "blue celestias", "phoenix plumes", "white froststars", "lantern bells", "ribbon orchids", "prism roses", "nebula lotuses"] },
  { label: "Flower Letters", hint: "Bloom ANY lover's name, date, or short sentence in real 3D meadow flowers — works with Wild meadow, Clover, Blue fescue, Foxtail, Autumn sedge, photos, and all petal textures!", examples: ["2027 in flowers", "name in flowers", "flowers spelling I love you", "clover meadow spelling Happy Birthday", "blue fescue spelling Forever Yours", "foxtail meadow spelling Always yours", "autumn sedge spelling Good night", "flowers spelling Nura with broken petals"] },
  { label: "Petal Textures", hint: "Procedural artistic textures that dress ANY flower globally — single flowers, bouquets, meadows, and plucked petals.", examples: ["with broken petals", "with flame petals", "with autumn petals", "with kintsugi petals", "with frosted petals", "with galaxy petals", "with marbled petals", "with pressed petals", "with randomized petal textures"] },
  { label: "Setting", hint: "Where they grow, or how they’re given.", examples: ["one big tree", "one big sakura tree", "hand-tied bouquet", "in a glass vase", "on a still pond", "beneath a waterfall", "in a meadow", "a single red rose in a meadow", "two red roses bending into a heart", "a single stem", "in a heart box", "in a hat box"] },
  { label: "Giant Tree", hint: "One towering realistic 3D oak, sakura, autumn, winter, or custom-color tree centered in a rolling flower planet — swipe or tap branches to shake leaves, tap the swing to push it, or carve your initials into the bark.", examples: ["one big tree", "one big oak tree", "one big sakura tree", "one big autumn oak tree", "one big winter tree", "with hanging photos", "with hanging lanterns", "with fairy lights", "with torches", "with a wooden tree swing", "with a carved heart", "with wish ribbons", "with wisteria vines", "with wind chimes", "with firefly mason jars", "with a picnic blanket", "with a campfire", "with stepping stones", "with golden sunbeams"] },
  { label: "Sky", hint: "The time of day and the weather.", examples: ["at sunset", "by moonlight", "at dawn", "in the rain", "in falling snow", "in the mist", "in swirling pink smoke fog", "under shooting stars", "with midnight fireworks", "with floating wish lanterns"] },
  { label: "Life", hint: "Something alive in the scene.", examples: ["with butterflies", "with koi fish", "with a frog", "with lovebirds", "with fireflies", "with floating hearts", "with falling petals", "with flying dandelions", "with dandelion feathers", "with morning dew"] },
  { label: "Gifts", hint: "Something to give with the flowers.", examples: ["with a box of chocolates", "with chocolate strawberries", "with pink macarons", "with a teddy bear", "with candles", "with a love letter", "with an engagement ring", "with champagne", "with heart balloons", "with a birthday cake", "with perfume"] },
  { label: "Places", hint: "Where the flowers are set down.", examples: ["on a wooden table", "by the window", "on the bed", "at a café", "on a picnic blanket", "at the beach", "on the beach with ocean waves and coastal rocks", "on a garden bench"] },
  { label: "Ocean & Beach", hint: "Coastal Swash beach with breaking ocean waves, lacy seafoam, wet mirror sand & granite boulders — works day, sunset, dawn, or bioluminescent night.", examples: ["on the beach with ocean waves and coastal rocks", "on a sandy beach with seafoam", "on the beach at golden hour", "on the beach at sunset", "on the beach by moonlight", "on the beach at night with glowing seafoam"] },
  { label: "Luminous", hint: "Glowing crystal dew petals, prismatic rainbow aura dispersion, fluorescent neon flowers, bioluminescent spider lilies, or a lantern-lit twilight meadow.", examples: ["with crystal dew glowing from within", "with rainbow aura dispersion", "fluorescent green flowers", "bioluminescent spider lilies", "lantern-lit on a twilight hillside"] },
  { label: "Aurora", hint: "Volumetric dancing northern lights sky curtains, snow-dusted arctic peaks & aurora-reflecting lake — adapts its colors to your flowers across fields, ponds, beaches, and WALL-E & EVE.", examples: ["under the aurora borealis", "under the northern lights", "fluorescent green flowers under the aurora", "in a meadow under the northern lights", "on a still pond under the aurora", "with flying dandelions under the aurora"] },
  { label: "Wrapping", hint: "The paper and the ribbon, with their colors.", examples: ["in black paper with a gold ribbon", "in kraft paper", "in soft pink tissue", "with a navy bow", "in pink gingham", "in polka dot paper", "in navy and white stripes", "in frosted paper", "in clear cellophane", "a slim bouquet", "laid on its side", "Korean style", "with a diamond fold", "in a paper cone", "in gathered paper", "paper to the bottom", "against a pink wall", "with eucalyptus", "with just greenery", "tied with twine", "a long, trailing ribbon"] },
  { label: "Characters", hint: "Jirachi, Bulbasaur, WALL-E, EVE or the snowman, and what they do or feel.", examples: ["Bulbasaur in love", "Bulbasaur holding a red rose", "Bulbasaur with a bouquet of pink peonies", "Jirachi holding a red rose", "Jirachi with a bouquet of pink peonies", "Jirachi flying under the aurora", "Wall-E giving Eve a rose", "Eve flying around", "Wall-E and Eve with flying dandelions", "robots dancing", "a snowman holding a sunflower", "a snowman hugging a bouquet", "warm hugs", "blowing a kiss", "shy", "in love"] },
  { label: "Cats", hint: "A cat or a kitten, by its coat or breed. Say small or big.", examples: ["with a kitten", "with a ginger cat", "with a calico cat", "with a tuxedo cat", "with a Siamese cat", "with a Persian cat", "with a Maine Coon", "with a small white kitten", "with a big gray cat"] },
  { label: "Blocky friends", hint: "Our own pixel people, in a costume. Say small or big.", examples: ["with a blocky couple", "with a blocky boy", "with a blocky girl", "with a blocky knight", "with a blocky bunny", "with a blocky puppy", "with a blocky bear", "with a blocky frog", "with a blocky witch", "with a blocky astronaut", "with a blocky strawberry girl", "with a big blocky boy"] },
  { label: "Surprise", hint: "Optional: the gift arrives in a box that pops open.", examples: ["unboxing a surprise gift box", "a red and gold gift box", "an explosion of petals", "a burst of confetti", "bubbles", "a shower of hearts"] },
  { label: "Toon", hint: "Optional: the same scene, inked and hand-painted.", examples: ["mesh toon", "cartoon", "storybook"] },
  { label: "Watercolor", hint: "Optional: the same scene, painted in soft watercolor.", examples: ["watercolor", "hand-painted", "aquarelle"] },
  { label: "Painted", hint: "Optional: the same scene as a living Van Gogh impasto canvas (works with any flower, color, or cotton/ceramic vase), gouache by day, or oil at sunset.", examples: ["Van Gogh style", "Van Gogh impasto", "Starry night Van Gogh", "in a cotton vase", "in a cream linen vase", "in a two-tone ceramic vase", "painted", "impressionist", "an oil painting", "in gouache"] },
  { label: "ASCII & glass", hint: "Optional: draw any scene in living ASCII art, retro pixel art, both combined, or shattered glass shards on every flower.", examples: ["ASCII art", "pixel art", "ASCII pixel art", "with broken glass", "in shattered glass"] },
  { label: "Cinematic & film", hint: "Optional: telephoto shallow bokeh, golden sunflare & god rays, 35mm analog film grain & halation, or dark moody editorial color grading.", examples: ["cinematic view", "with lens flare", "with dreamy bokeh", "with Fresnel glow", "with sunlit leaves", "with photosynthesis", "35mm analog film", "with film grain", "dark moody editorial"] },
  { label: "Paper & origami", hint: "Optional: a pop-up paper book, drawn in ink, with origami gifts.", examples: ["in a pop-up book", "in a toon room", "a dollhouse", "a waterfall in a pop-up book", "hand-drawn", "with paper cranes", "with origami hearts", "with a paper boat", "with a jar of lucky stars"] },
  { label: "Christmas", hint: "Optional: Botanical 3D Holiday Trees (Classic Fir, Frosted Pine, Blue Spruce) with sculpted ornaments & fairy lights in a Christmas Day snowy houses village, cozy fireplace living room, or crisp white Pineprint studio — plus papercraft cozy houses, flying Santa sleigh, snow dioramas & gift boxes.", examples: ["Classic fir Christmas tree in a snowy Christmas houses village on Christmas day with red roses", "Frosted pine Christmas tree inside a cozy Christmas house with fireplace", "Classic fir holiday tree designer studio with sculpted ornaments", "Blue spruce Christmas tree in a snowy houses village under the aurora borealis", "Sunny day papercraft cozy Christmas house with a couple", "Wall-E and Eve with Santa hats, velvet capes and flying papercraft Santa sleigh", "Cozy snowy cabin", "a snowflake Christmas gift"] },
];
/** Phrases that read on from what's already written ("…roses in a glass vase"); anything else joins with a comma. */
const CONNECTS = /^(in|on|at|by|with|beneath|under|over|inside|from)\b/i;
/** `prompt` with `phrase` added (joined the way it reads), or taken out again if it's already there. */
function togglePhrase(prompt: string, phrase: string) {
  const text = prompt.trim(), found = text.toLowerCase().indexOf(phrase.toLowerCase());
  if (found >= 0) {
    // Out, with the comma or space that joined it.
    const before = text.slice(0, found).replace(/[,\s]+$/, ""), after = text.slice(found + phrase.length).replace(/^[,\s]+/, "");
    const joined = [before, after].filter(Boolean).join(after && CONNECTS.test(after) ? " " : ", ");
    return joined ? joined.charAt(0).toUpperCase() + joined.slice(1) : "";
  }
  if (!text) return phrase.charAt(0).toUpperCase() + phrase.slice(1);
  return `${text.replace(/[,.\s]+$/, "")}${CONNECTS.test(phrase) ? " " : ", "}${phrase}`;
}

/**
 * What the studio grows before anything is typed, and the hint in every prompt box: Aphrodite's own blue, head to toe.
 * A mixed bouquet, all in ocean blue, in baby blue paper with a navy ribbon, and the scene dresses itself in blue.
 */
/** The gift's song in the studio: a YouTube video, or the sender's own song file (on this device until it's sent). */
type StudioSong = { kind: "youtube"; id: string; start: number; title: string } | { kind: "file"; name: string; url: string; file?: File; saved?: string };

/** Where the studio remembers (for this visit) that it has shown the hint to turn the phone sideways. */
const ROTATE_HINT_KEY = "aphrodite_rotate_hint";

const DEFAULT_PROMPT = "Roses, peonies, tulips and lilies in ocean blue with baby blue wrapping and a navy satin ribbon";

/** Ready-made scenes. The `featured` highlights show directly as chips on the page; the rest are in “Describe Ideas” (lib/samples.ts). */
const starterRecipes: { label: string; swatch: string; occasion: Occasion; prompt: string; featured?: true }[] = [
  // (7 curated front-page highlights — blooming name/words in flowers, oak swing & photos, broken-petal roses, mythic flame blooms, Van Gogh impasto, Jirachi shooting stars & New Year photo lanterns.)
  {
    label: "Name in flowers",
    featured: true,
    swatch: "blue",
    occasion: "I love you",
    prompt: "Name in flowers in a wild meadow",
  },
  {
    label: "Oak swing & photos",
    featured: true,
    swatch: "gold",
    occasion: "I love you",
    prompt: "One big oak tree with a wooden tree swing, carved heart A + B, and hanging photos in a field of red roses at sunset",
  },
  {
    label: "Broken petal roses",
    featured: true,
    swatch: "red",
    occasion: "I’m sorry",
    prompt: "A bouquet of red roses with broken petals in black paper with a gold ribbon",
  },
  {
    label: "Solaris flame blooms",
    featured: true,
    swatch: "orange",
    occasion: "I love you",
    prompt: "Solaris blooms and phoenix plumes with flame petals in a glass vase by moonlight",
  },
  {
    label: "Van Gogh sunflowers",
    featured: true,
    swatch: "gold",
    occasion: "Just because",
    prompt: "Van Gogh sunflowers in a two-tone ceramic vase",
  },
  {
    label: "Jirachi & shooting stars",
    featured: true,
    swatch: "gold",
    occasion: "Thinking of you",
    prompt: "Jirachi under shooting stars with white lilies",
  },
  {
    label: "New Year photo lanterns",
    featured: true,
    swatch: "gold",
    occasion: "Happy New Year",
    prompt: "New Year photo lanterns with red roses and midnight fireworks — our memories",
  },
  {
    label: "Playful Bulbasaur & heart",
    swatch: "pine",
    occasion: "I love you",
    prompt: "Bulbasaur in love with a vine heart",
  },
  // (Additional holiday & year-round scenes, browsable inside “Describe Ideas”.)
  {
    label: "Sakura & wish ribbons",
    swatch: "pink",
    occasion: "Thinking of you",
    prompt: "One big sakura tree with wish ribbons, wisteria vines, and fairy lights in a field of white lilies by moonlight",
  },
  {
    label: "Cotton vase & roses",
    swatch: "red",
    occasion: "I love you",
    prompt: "Deep red roses in a cream cotton vase",
  },
  {
    label: "New Year fireworks",
    swatch: "gold",
    occasion: "Happy New Year",
    prompt: "Red roses and gold peonies with midnight fireworks and a golden sparkler — happy New Year",
  },
  {
    label: "Wish sky lanterns",
    swatch: "gold",
    occasion: "Happy New Year",
    prompt: "White lilies and pink peonies with floating wish lanterns under the stars",
  },
  {
    label: "Pink smoke & red roses",
    swatch: "pink",
    occasion: "I love you",
    prompt: "Red roses in swirling pink smoke fog by moonlight",
  },
  {
    label: "Pink peonies & teddy bear",
    swatch: "pink",
    occasion: "I love you",
    prompt: "A mesh toon bouquet of pink peonies and roses with pink bear and pink butterflies",
  },
  {
    label: "Red roses & chocolates",
    swatch: "red",
    occasion: "I love you",
    prompt: "Deep red roses with a box of chocolates and candles at golden hour",
  },
  {
    label: "Dandelion & green aurora",
    swatch: "pine",
    occasion: "Thinking of you",
    prompt: "A single dandelion blowing in the wind with snowflakes under the green aurora borealis",
  },
  {
    label: "Jirachi under the aurora",
    swatch: "gold",
    occasion: "Thinking of you",
    prompt: "Jirachi flying under the aurora borealis with dandelions",
  },
  {
    label: "Bulbasaur & peony bouquet",
    swatch: "pink",
    occasion: "Just because",
    prompt: "Bulbasaur with a bouquet of pink peonies",
  },
  {
    label: "WALL-E, EVE & Santa sleigh",
    swatch: "red",
    occasion: "Merry Christmas",
    prompt: "Wall-E and Eve with Santa hats, velvet capes and flying papercraft Santa sleigh",
  },
  {
    label: "Christmas Day sunset & sleigh",
    swatch: "gold",
    occasion: "Merry Christmas",
    prompt: "Christmas day classic fir tree in a snowy houses village at sunset with flying papercraft Santa sleigh",
  },
  {
    label: "Cozy paper house & pets",
    swatch: "christmas",
    occasion: "Merry Christmas",
    prompt: "Papercraft cozy Christmas house inside with a person, pet cat, dog, glowing tree and red roses",
  },
  {
    label: "Sunny paper house couple",
    swatch: "gold",
    occasion: "Merry Christmas",
    prompt: "Sunny day papercraft cozy Christmas house with a couple, pet cat, dog, glowing tree and red roses",
  },
  {
    label: "Flying Santa sleigh & roses",
    swatch: "christmas",
    occasion: "Merry Christmas",
    prompt: "Papercraft flying reindeer with Santa and red roses",
  },
  {
    label: "Cozy snowy cabin",
    swatch: "snow",
    occasion: "Merry Christmas",
    prompt: "Cozy snowy cabin with red roses at sunset",
  },
  {
    label: "Santa’s flower courtyard",
    swatch: "pink",
    occasion: "Merry Christmas",
    prompt: "Papercraft Santa flowers with pink peonies",
  },
  {
    label: "Christmas village at night",
    swatch: "night",
    occasion: "Merry Christmas",
    prompt: "Papercraft Christmas village at night with blue roses",
  },
  {
    label: "Floral Christmas tree",
    swatch: "pine",
    occasion: "Merry Christmas",
    prompt: "Papercraft floral Christmas tree with golden stars",
  },
  {
    label: "WALL-E & EVE Christmas",
    swatch: "red",
    occasion: "Merry Christmas",
    prompt: "Wall-E and Eve with Santa hats, velvet capes and Christmas stockings",
  },
  {
    label: "Santa’s sleigh & robots",
    swatch: "gold",
    occasion: "Merry Christmas",
    prompt: "Santa's sleigh with Wall-E and Eve in Santa hats",
  },
  {
    label: "Snowflake Christmas box",
    swatch: "blue",
    occasion: "Merry Christmas",
    prompt: "A mesh toon snowflake Christmas gift",
  },
  // (Classic year-round scenes, browsable by group inside “More prompt ideas”.)
  {
    label: "Two roses as a heart",
    swatch: "red",
    occasion: "I love you",
    prompt: "Two red roses bending into a heart in a meadow at sunset with golden sunflare and optical lens flare — I love you",
  },
  {
    label: "Wish upon a dandelion",
    swatch: "orange",
    occasion: "I miss you",
    prompt: "A single dandelion at sunset with flying dandelion feathers and golden sunflare — I miss you",
  },
  {
    label: "Still thinking of you",
    swatch: "red",
    occasion: "I miss you",
    prompt: "A single red rose in a meadow at sunset with optical lens flare and falling petals — still thinking of you",
  },
  {
    label: "Through shattered glass",
    swatch: "night",
    occasion: "I’m sorry",
    prompt: "Dark moody editorial crimson roses in a meadow in the rain with shattered glass and shallow bokeh — I’m sorry",
  },
  {
    label: "Golden hour wildflowers",
    swatch: "orange",
    occasion: "Just because",
    prompt: "Cinematic pink cosmos and wildflowers in a meadow at sunset with golden sunflare, optical lens flare and dreamy bokeh — just because",
  },
  {
    label: "Photo bouquet",
    swatch: "photo",
    occasion: "I love you",
    prompt: "A photo bouquet of our memories with red roses",
  },
  {
    label: "Aegean blue bouquet",
    swatch: "blue",
    occasion: "Just because",
    prompt: DEFAULT_PROMPT,
  },
  {
    label: "Glowing lotus pond",
    swatch: "night",
    occasion: "I love you",
    prompt: "A lotus pond with fireflies and red butterflies",
  },
  {
    label: "Under the sea",
    swatch: "sea",
    occasion: "Just because",
    prompt: "Ocean blue and turquoise lotuses under the sea with fish and bubbles",
  },
  // (Additional ready-made scenes, browsable by group inside “More prompt ideas”.)
  {
    label: "Dandelion field at sunset",
    swatch: "orange",
    occasion: "Just because",
    prompt: "A field of dandelions at sunset with flying dandelion feathers",
  },
  {
    label: "Single dandelion in the wind",
    swatch: "white",
    occasion: "Just because",
    prompt: "A single dandelion blowing in the wind",
  },
  {
    label: "Moonlit wish dandelion",
    swatch: "night",
    occasion: "I miss you",
    prompt: "A single dandelion by moonlight under the stars",
  },
  {
    label: "Violet moonlit dandelions",
    swatch: "lavender",
    occasion: "I miss you",
    prompt: "Violet dandelions in a meadow by moonlight with flying feathers",
  },
  {
    label: "WALL-E & EVE with flying dandelions",
    swatch: "night",
    occasion: "I love you",
    prompt: "Wall-E and Eve with flying dandelions by moonlight",
  },
  {
    label: "Kitten & orange stripes",
    swatch: "orange",
    occasion: "Just because",
    prompt: "A big kitten with orange roses in orange stripes",
  },
  {
    label: "Watercolor sunflowers",
    swatch: "yellow",
    occasion: "Let’s celebrate",
    prompt: "Watercolor sunflowers in a meadow",
  },
  // (Additional ready-made scenes, also available in “More prompt ideas”.)
  {
    label: "Painted sunset with EVE",
    swatch: "orange",
    occasion: "Just because",
    prompt: "Eve waving at sunset",
  },
  {
    label: "WALL-E & EVE by moonlight",
    swatch: "night",
    occasion: "I love you",
    prompt: "Wall-E giving Eve a red rose under the stars",
  },
  {
    label: "Blocky couple & kitten",
    swatch: "blocky",
    occasion: "I love you",
    prompt: "A blocky couple and a kitten in a meadow of sunflowers",
  },
  {
    label: "Kawaii bunny & kitten",
    swatch: "bunny",
    occasion: "Just because",
    prompt: "A blocky bunny and a kitten with pink tulips in a glass vase",
  },
  {
    label: "Paper cone bouquet",
    swatch: "pink",
    occasion: "Happy birthday",
    prompt: "A paper cone bouquet of pink roses and tulips",
  },
  {
    label: "Rose hat box",
    swatch: "red",
    occasion: "Happy anniversary",
    prompt: "Red roses in a black hat box with a gold ribbon",
  },
  {
    label: "Heart box",
    swatch: "pink",
    occasion: "I love you",
    prompt: "A heart box of pink and red roses",
  },
  {
    label: "Snowman with a bouquet",
    swatch: "red",
    occasion: "I love you",
    prompt: "A snowman with a bouquet of red roses, melting for you",
  },
  {
    label: "Toon snowman Christmas gift",
    swatch: "red",
    occasion: "Merry Christmas",
    prompt: "A mesh toon snowman Christmas gift with red roses",
  },
  {
    label: "Mesh toon heart box",
    swatch: "pink",
    occasion: "I love you",
    prompt: "A mesh toon heart box of pink and red roses",
  },
  {
    label: "Blush pink bouquet",
    swatch: "pink",
    occasion: "Just because",
    prompt: "Pink roses with pink wrapping and a pink satin ribbon",
  },
  {
    label: "Daisy branch",
    swatch: "white",
    occasion: "Just because",
    prompt: "Three white daisies on one branching stem",
  },
  {
    label: "Teddy bear & chocolates",
    swatch: "teddy",
    occasion: "I love you",
    prompt: "Red roses with a teddy bear and chocolates",
  },
  {
    label: "Pop-up paper book",
    swatch: "book",
    occasion: "Just because",
    prompt: "Pink tulips in a pop-up book with paper cranes",
  },
  {
    label: "Toon dollhouse room",
    swatch: "room",
    occasion: "I love you",
    prompt: "Red roses in a toon room with a teddy bear",
  },
  {
    label: "Waterfall pop-up book",
    swatch: "nature",
    occasion: "Just because",
    prompt: "White roses beneath a waterfall in a pop-up book",
  },
  {
    label: "Red roses & hearts",
    swatch: "red",
    occasion: "I love you",
    prompt: "Two dozen deep red roses wrapped in red paper with a red satin ribbon and floating hearts at sunset",
  },
  {
    label: "Peonies in a glass vase",
    swatch: "pink",
    occasion: "Just because",
    prompt: "Soft pink peonies and roses in a glass vase with falling petals",
  },
  {
    label: "Lotus pond & koi",
    swatch: "blue",
    occasion: "Thank you",
    prompt: "Ocean blue lotuses on a still pond with koi fish and a butterfly",
  },
  {
    label: "Moonlit lilies & fireflies",
    swatch: "night",
    occasion: "I miss you",
    prompt: "White lilies by moonlight with fireflies and stars",
  },
  {
    label: "Waterfall sanctuary",
    swatch: "lavender",
    occasion: "Get well soon",
    prompt: "Lavender irises beneath a waterfall in the mist with a bluebird",
  },
  {
    label: "Sunflower meadow",
    swatch: "yellow",
    occasion: "Let’s celebrate",
    prompt: "Golden sunflowers and daisies in a meadow with butterflies",
  },
  {
    label: "Surprise gift box",
    swatch: "pink",
    occasion: "Happy birthday",
    prompt: "Unboxing a surprise bouquet of pink cherry blossoms and roses with an explosion of petals and confetti",
  },
];
/** The showpiece scenes, shown as chips wherever a scene can be started. */
const featuredRecipes = starterRecipes.filter(recipe => recipe.featured);

/** The example anyone can open: a real-looking gift, simple and elegant: one red gumamela opening on a moonlit pond, fireflies rising. */
const exampleGift: GiftData = {
  version: 1, gift: "roses", mood: "I love you", to: "Bea", from: "Migs", recipient: "partner",
  message: "In case I don’t say it enough, life is a little lovelier with you in it. Thank you for every ordinary day that you made feel special.", bouquet: "blush",
  flowers: "Red gumamela on a still pond with fireflies",
  note: { paper: "cream", font: "hand", ink: "navy", align: "left", size: "m" },
};

/** How long typing has to pause before the 3D scene regrows. */
const TYPING_SETTLE_MS = 950;

/**
 * Gifts wrapped on this device lately but not sent yet. Wrapping the very same gift again before it's sent (after
 * closing the send window, or a refresh) reuses its first record instead of saving another copy. Once a gift is sent it
 * is forgotten here, so making another gift after that, even the same one, is a new gift with its own link.
 * Kept well under the 6 hours an unsent gift lasts before it's deleted.
 */
const WRAPS_KEY = "aphrodite_wraps";
const SENT_WRAPS_KEY = "aphrodite_sent_wraps";
const REUSE_MS = 5 * 60 * 60 * 1000;
const SENT_REUSE_MS = 10 * 60 * 1000;
type Wrap = { f: string; tx: string; at: number };
const fingerprint = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `${(h >>> 0).toString(36)}${text.length.toString(36)}`;
};
const recentWraps = (): Wrap[] => {
  try { return (JSON.parse(window.localStorage.getItem(WRAPS_KEY) || "[]") as Wrap[]).filter(w => Date.now() - w.at < REUSE_MS); } catch { return []; }
};
const recentSentWraps = (): Wrap[] => {
  try { return (JSON.parse(window.localStorage.getItem(SENT_WRAPS_KEY) || "[]") as Wrap[]).filter(w => Date.now() - w.at < SENT_REUSE_MS); } catch { return []; }
};
/** The link this exact gift was already wrapped under, if it was, lately, on this device. */
const wrappedBefore = (encoded: string) => recentWraps().find(w => w.f === fingerprint(encoded))?.tx ?? null;
/** The link this exact unchanged gift was JUST sent under within the last 10 minutes (prevents double-charging sends!). */
const sentBefore = (encoded: string) => recentSentWraps().find(w => w.f === fingerprint(encoded))?.tx ?? null;
const rememberWrap = (encoded: string, tx: string) => {
  const f = fingerprint(encoded);
  if (recentWraps().some(w => w.f === f)) return;
  try { window.localStorage.setItem(WRAPS_KEY, JSON.stringify([{ f, tx, at: Date.now() }, ...recentWraps()].slice(0, 10))); } catch { /* optional */ }
};
const rememberSentWrap = (encoded: string, tx: string) => {
  const f = fingerprint(encoded);
  try {
    const others = recentSentWraps().filter(w => w.f !== f && w.tx !== tx);
    window.localStorage.setItem(SENT_WRAPS_KEY, JSON.stringify([{ f, tx, at: Date.now() }, ...others].slice(0, 10)));
  } catch { /* optional */ }
};

/** A gift has been sent: clear from pending wraps (sent wraps dedup keeps accidental identical double-clicks safe for 10 min). */
const forgetWrap = (tx: string) => {
  try { window.localStorage.setItem(WRAPS_KEY, JSON.stringify(recentWraps().filter(w => w.tx !== tx))); } catch { /* optional */ }
};

/** A gift waiting to send while its sender buys a pass on PayMongo's checkout. */
const PASS_GIFT_KEY = "aphrodite_pass_gift";

// Only the server can mark a gift as paid; it checks the VIP code or asks PayPal before unlocking.
async function requestUnlock(body: Record<string, string>): Promise<{ status?: string; ref?: string }> {
  const res = await fetch("/api/unlock", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await res.json().catch(() => ({}))) as { status?: string; ref?: string; error?: string };
  if (!res.ok) throw new Error(payload.error || "Could not unlock this gift. Please try again.");
  return payload;
}

export default function Home() {
  // Prices by the visitor's country (dollars; pesos only where they're offered).
  const pricing = usePricing();
  useLanguage();
  const [prompt, setPrompt] = useState("");
  const [mood, setMood] = useState<Occasion>(moods[0]);
  const [gift, setGift] = useState<GiftData["gift"]>("roses");
  const [to, setTo] = useState("");
  const [from, setFrom] = useState("");
  const [message, setMessage] = useState("");
  // null = the sender hasn't touched the line, so it follows their names ("Dear Maya," / "With love, Julle").
  const [greeting, setGreeting] = useState<string | null>(null);
  const [signoff, setSignoff] = useState<string | null>(null);
  const [noteStyle, setNoteStyle] = useState<NoteStyle>(defaultNoteStyle);
  // Who the gift is for (null: not said). It sets the note's tone and closing line, and which occasions come first.
  const [forWhom, setForWhom] = useState<Recipient | null>(null);
  const [allOccasions, setAllOccasions] = useState(false);
  const [replayRequest, setReplayRequest] = useState(0);
  const [senderEmail, setSenderEmail] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [step, setStep] = useState(0);
  // What's inside the gift: flowers only, or flowers with a photo collage (a pass feature; photos live in the
  // sender's own Google Drive).
  const [contents, setContents] = useState<"flowers" | "collage">("flowers");
  const [localPhotos, setLocalPhotos] = useState<LocalPhoto[]>([]);
  const [collageLayout, setCollageLayout] = useState<CollageLayout>("tucked");
  const [viewing, setViewing] = useState<{ photos: ShownPhoto[]; index: number } | null>(null);
  const [driveReady, setDriveReady] = useState(false);
  const [savingPhotos, setSavingPhotos] = useState<{ done: number; total: number } | null>(null);
  // A song that plays when they open the gift: a YouTube link, or the sender's own song file (saved to their Google
  // Drive when it's sent, like their photos).
  const [song, setSong] = useState<StudioSong | null>(null);
  const [songLink, setSongLink] = useState("");
  const [songProblem, setSongProblem] = useState("");
  const [songChecking, setSongChecking] = useState(false);
  const [savingSong, setSavingSong] = useState(false);
  const songInput = useRef<HTMLInputElement>(null);
  const [motion, setMotion] = useState(false);
  const [preview, setPreview] = useState<"example" | "personal" | null>(null);
  // While the preview's full-screen 3D view is open, the dialog drops its centering (its translate would otherwise
  // shift the full-screen view half off the screen).
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [guideTab, setGuideTab] = useState(0);
  const [wrapped, setWrapped] = useState(false);
  const [wrapping, setWrapping] = useState(false);
  const [recipientLoading, setRecipientLoading] = useState(false);
  const [link, setLink] = useState("");
  const [encodedPayload, setEncodedPayload] = useState("");
  const [txId, setTxId] = useState("");
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [editingStatus, setEditingStatus] = useState<"unlocked" | "pending" | null>(null);
  const [emailDraft, setEmailDraft] = useState("");
  const [gmailDraft, setGmailDraft] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [autoCopiedNotice, setAutoCopiedNotice] = useState(false);
  const [savingShareKeepsake, setSavingShareKeepsake] = useState<"png" | "html" | null>(null);
  const [shareKeepsakeDone, setShareKeepsakeDone] = useState<"png" | "html" | null>(null);
  const [recipient, setRecipient] = useState<GiftData | null>(null);
  const [linkError, setLinkError] = useState("");
  const [ready, setReady] = useState(false);
  const [localLink, setLocalLink] = useState(false);
  const [stageMode, setStageMode] = useState<"inline" | "from-inline" | "fullscreen" | "to-inline">("inline");
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [slotRect, setSlotRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);

  // Payment, PayMongo, Firebase Realtime & Developer Bypass State
  const [paymentUnlocked, setPaymentUnlocked] = useState(false);
  const [devModeActive, setDevModeActive] = useState(false);
  const [verifiedRefId, setVerifiedRefId] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const { user, account } = useAccount();
  const [pricingPlan, setPricingPlan] = useState<PlanId>("year");
  // The gift being sent on the free trial or a pass, so it's only sent once.
  const sendingFor = useRef("");
  const [devCodeOpen, setDevCodeOpen] = useState(false);
  const [devCodeInput, setDevCodeInput] = useState("");
  const [devCode, setDevCode] = useState("");
  const [realtimeRecord, setRealtimeRecord] = useState<RealtimeGiftRecord | null>(null);

  const stageSlotRef = useRef<HTMLDivElement>(null);
  const [heroInView, setHeroInView] = useState(true);
  const stageTimer = useRef<number | null>(null);
  const isFullscreen = stageMode !== "inline";
  const [cleanView, setCleanView] = useState(false);
  const [snapDone, setSnapDone] = useState(false);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [ambienceOn, setAmbienceOn] = useState(false);
  const ambienceRef = useRef<SceneAmbience | null>(null);
  const [rotateHint, setRotateHint] = useState(false);
  const stageModeRef = useRef(stageMode);
  useEffect(() => { stageModeRef.current = stageMode; }, [stageMode]);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const composerScrollRef = useRef<HTMLDivElement>(null);
  const previousStep = useRef(step);
  const bouquet = bouquetFromPrompt(prompt);
  // The scene regrows once typing pauses, so every keystroke doesn't rebuild the flowers.
  const [settled, setSettled] = useState(prompt);
  // Typing waits until they've stopped for a moment, so the 3D scene doesn't rebuild (or drop a new gift box) on every
  // pause mid-sentence. Picking a sample, a random scene or an idea, and "Grow it" / Enter, grow right away.
  useEffect(() => { const t = setTimeout(() => setSettled(prompt), TYPING_SETTLE_MS); return () => clearTimeout(t); }, [prompt]);
  const buildMeadowPrompt = (words: string, mix: MeadowTextMix, finish?: PetalFinish) => {
    const mixPhrase: Record<MeadowTextMix, string> = {
      wild: "a wild meadow",
      clover: "a clover meadow",
      blueFescue: "blue fescue",
      foxtail: "a foxtail meadow",
      autumnSedge: "autumn sedge",
    };
    const finishPhrase: Record<PetalFinish, string> = {
      broken: "with broken petals",
      flame: "with flame petals",
      autumn: "with autumn petals",
      kintsugi: "with kintsugi petals",
      frosted: "with frosted petals",
      galaxy: "with galaxy petals",
      marbled: "with marbled petals",
      pressed: "with pressed petals",
      randomized: "with randomized petal textures",
    };
    const clean = words.trim();
    const base = clean ? `Flowers spelling "${clean}" in ${mixPhrase[mix]}` : `Name in flowers in ${mixPhrase[mix]}`;
    return finish ? `${base} ${finishPhrase[finish]}` : base;
  };
  const growNow = (text: string) => { setPrompt(text); setSettled(text); };
  const spec = useMemo(() => flowerSpec(settled.trim() ? settled : DEFAULT_PROMPT, mood, to.trim()), [settled, mood, to]);
  const ambienceKind = useMemo(() => ambienceForSpec(spec), [spec]);
  useEffect(() => {
    const onCinemaState = (ev: Event) => {
      setCinemaMode(Boolean((ev as CustomEvent<{ enabled?: boolean }>).detail?.enabled));
    };
    window.addEventListener("aphrodite:cinema-state", onCinemaState);
    return () => window.removeEventListener("aphrodite:cinema-state", onCinemaState);
  }, []);
  useEffect(() => {
    if (!ambienceOn) {
      ambienceRef.current?.stop();
      return;
    }
    if (!ambienceRef.current) ambienceRef.current = new SceneAmbience();
    ambienceRef.current.start(ambienceKind);
  }, [ambienceOn, ambienceKind]);
  useEffect(() => () => { ambienceRef.current?.dispose(); ambienceRef.current = null; }, []);
  const scene = describeSpec(spec);
  const growing = settled !== prompt;
  // The backdrop follows the sky first (night, sunset, dawn), then the weather, then the feeling.
  const backdrop = spec.sky !== "day" ? spec.sky : spec.weather.some(w => w !== "mist") ? "overcast" : spec.mood;
  const activeNote = message.trim();
  const noteWords = useMemo(() => countWords(activeNote), [activeNote]);
  // Before they hold a pass, the note is measured against the smallest one.
  const wordLimit = account?.active ? account.wordLimit : PLANS.month.words;
  const noteOverPass = Boolean(account?.active) && noteWords > wordLimit;
  const recipientName = to.trim() || "someone special";
  const senderName = from.trim() || "someone who loves you";
  const greetingLine = greeting ?? `Dear ${recipientName},`;
  const signoffLine = signoff ?? `${closingFor(forWhom ?? undefined)} ${from.trim() || "you"}`;
  const words = giftWords(forWhom ?? undefined);
  const noteName = words.note;
  // The occasions that suit this person first; the one chosen always shows, even if it's further down the list.
  const occasionList = useMemo(() => {
    const all = occasionsFor(forWhom ?? undefined);
    if (allOccasions) return all;
    const first = all.slice(0, FIRST_OCCASIONS);
    return first.includes(mood) ? first : [...first, mood];
  }, [forWhom, allOccasions, mood]);
  const surprise = Boolean(spec.unbox || spec.bursts?.length || spec.effects.includes("glass"));
  // The photo step sits between the note and wrapping, only for a gift with photos.
  const withPhotos = contents === "collage";
  const PHOTOS_STEP = withPhotos ? 2 : -1, WRAP_STEP = withPhotos ? 3 : 2;
  const hasPhotoPass = devModeActive || Boolean(account?.active && account.photoLimit > 0);
  const photoLimit = devModeActive ? COLLAGE_MAX : account?.active && account.photoLimit ? account.photoLimit : PLANS.month.photos;
  const layoutUsed = spec.collage?.layout ?? collageLayout;
  const shownPhotos = useMemo<ShownPhoto[]>(() => localPhotos.map(p => ({ url: p.sceneUrl, full: p.fullUrl, ratio: p.ratio, caption: p.caption.trim(),
    ...(p.videoUrl ? { video: p.videoUrl } : p.saved?.video ? { video: driveMediaUrl(p.saved.video) } : {}) })), [localPhotos]);
  // Captions settle before the 3D scene redraws them, so typing one doesn't rebuild the collage on every key.
  const [scenePhotos, setScenePhotos] = useState<ShownPhoto[]>([]);
  useEffect(() => { const t = setTimeout(() => setScenePhotos(shownPhotos), 700); return () => clearTimeout(t); }, [shownPhotos]);
  // A photo bouquet is made of photos: until the sender adds their own, the preview shows it with the site's sample
  // photos (only here, in the studio; a gift is never sent with them unless they're chosen in the photo step).
  const samplePreview = useMemo<ShownPhoto[]>(() => sampleLocalPhotos(6).map(p => ({ url: p.sceneUrl, full: p.fullUrl, ratio: p.ratio, caption: p.caption })), []);
  const ownPhotos = withPhotos && scenePhotos.length > 0;
  const previewPhotos = ownPhotos ? scenePhotos : (spec.setting === "photobouquet" || Boolean(spec.collage?.layout) || spec.heroTree?.hangingPhotos) ? samplePreview : [];
  const studioCollage = useMemo(() => (previewPhotos.length ? { layout: layoutUsed, photos: previewPhotos } : null), [previewPhotos, layoutUsed]);
  const viewStudioPhoto = useCallback((index: number) => setViewing({ photos: withPhotos && shownPhotos.length ? shownPhotos : previewPhotos, index }), [withPhotos, shownPhotos, previewPhotos]);
  const noteFields = useMemo(() => ({
    ...(greeting !== null ? { greeting } : {}),
    ...(signoff !== null ? { signoff } : {}),
    note: noteStyle,
    ...(forWhom ? { recipient: forWhom } : {}),
  }), [greeting, signoff, noteStyle, forWhom]);
  const data = useMemo<GiftData>(() => ({
    version: 1, gift, mood, bouquet, ...(prompt.trim() ? { flowers: prompt.trim().slice(0, 300) } : {}),
    to: to.trim() || "you", from: senderName,
    message: activeNote, ...noteFields,
  }), [gift, mood, bouquet, prompt, to, senderName, activeNote, noteFields]);
  const styleNote = (patch: Partial<NoteStyle>) => setNoteStyle(current => ({ ...current, ...patch }));
  /** A pasted YouTube link: checked with YouTube (that it exists and may play on other sites), and its title kept. */
  async function addSongLink(text = songLink) {
    setSongProblem("");
    const found = readYoutubeLink(text);
    if (!found) { setSongProblem(t("That doesn’t look like a YouTube link. Copy it from the Share button on YouTube.")); return; }
    setSongChecking(true);
    try {
      const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${found.id}`)}`);
      if (res.status === 401 || res.status === 403) { setSongProblem(t("This video’s owner doesn’t let it play outside YouTube. Try another link.")); return; }
      if (res.status === 400 || res.status === 404) { setSongProblem(t("That YouTube video couldn’t be found. It may be private or removed.")); return; }
      const info = (res.ok ? await res.json() : {}) as { title?: string };
      setSong({ kind: "youtube", id: found.id, start: found.start, title: (info.title ?? "").slice(0, SONG_NAME_MAX) });
      setSongLink("");
    } catch {
      // (YouTube unreachable from here: the song is kept, untitled.)
      setSong({ kind: "youtube", id: found.id, start: found.start, title: "" });
      setSongLink("");
    } finally { setSongChecking(false); }
  }
  const releaseSong = (current: StudioSong | null) => { if (current?.kind === "file" && current.url.startsWith("blob:")) URL.revokeObjectURL(current.url); };
  function chooseSongFile(file: File) {
    setSongProblem("");
    try { checkSongFile(file); } catch (e) { setSongProblem((e as Error).message); return; }
    setSong(current => { releaseSong(current); return { kind: "file", name: songName(file.name), url: URL.createObjectURL(file), file }; });
  }
  const removeSong = () => { setSong(current => { releaseSong(current); return null; }); setSongProblem(""); };
  // How the preview plays it: from this device, or from YouTube.
  const previewSong = useMemo<ShownMusic | undefined>(() => (song ? (song.kind === "youtube" ? { kind: "youtube", id: song.id, start: song.start, title: song.title } : { kind: "file", url: song.url, name: song.name }) : undefined), [song]);
  const restoreNote = (d: GiftData) => {
    setGreeting(d.greeting ?? null);
    setSignoff(d.signoff ?? null);
    setNoteStyle(d.note ?? defaultNoteStyle);
    setForWhom(d.recipient ?? null);
    if (d.music) setSong("youtube" in d.music ? { kind: "youtube", id: d.music.youtube, start: d.music.start ?? 0, title: d.music.title ?? "" } : { kind: "file", name: d.music.name ?? "", url: driveMediaUrl(d.music.drive), saved: d.music.drive });
    if (d.collage) {
      setContents("collage");
      setCollageLayout(d.collage.layout);
      setLocalPhotos(d.collage.photos.map((p, i) => ({
        key: `saved${i}`, sceneUrl: photoUrl(p.src), fullUrl: photoUrl(p.full ?? p.src, p.full ? "full" : "scene"), ratio: p.ratio ?? 1, caption: p.caption ?? "",
        saved: { src: p.src, full: p.full ?? p.src, ...(p.video ? { video: p.video } : {}) },
      })));
    }
  };

  // Helper to update link + email drafts and auto-copy to clipboard
  const applyUnlockedRecipientUrl = useCallback(async (finalLink: string, giftObj: GiftData, finalRefId: string) => {
    const recipientTx = new URL(finalLink).searchParams.get("tx");
    if (recipientTx) {
      forgetWrap(recipientTx);
      try { rememberSentWrap(encodeGift(giftObj), recipientTx); } catch { /* optional */ }
    }
    const shareUrl = recipientTx ? buildRecipientUrl(finalLink, recipientTx) : finalLink;
    setLink(shareUrl);
    setVerifiedRefId(finalRefId);
    const hasBothEmails = Boolean(senderEmail.trim() && recipientEmail.trim());
    setEmailDraft(
      hasBothEmails
        ? createEmailDraft({ gift: giftObj, link: shareUrl, senderEmail, recipientEmail })
        : ""
    );
    setGmailDraft(createGmailDraft({ gift: giftObj, link: shareUrl, senderEmail, recipientEmail }));
    setPaymentUnlocked(true);
    setPaymentError("");
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setAutoCopiedNotice(true);
    } catch {
      /* Browser may require user gesture if triggered asynchronously */
    }
  }, [senderEmail, recipientEmail]);

  // The guide pages (/flowers/…, /flower-meanings) link here as /?occasion=…&flowers=…#create: open the studio with
  // that occasion and scene. Gift links (?tx, ?id) win, and the query is dropped so a refresh or share stays clean.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("tx") || params.has("id")) return;
    const occasion = params.get("occasion");
    const flowers = params.get("flowers")?.trim().slice(0, 300) ?? "";
    if (!flowers && !occasion) return;
    window.history.replaceState(null, "", "/#create");
    const frame = requestAnimationFrame(() => {
      if (occasion && (moods as readonly string[]).includes(occasion)) setMood(occasion as Occasion);
      if (flowers) { setPrompt(flowers); setSettled(flowers); }
      document.getElementById("create")?.scrollIntoView();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  // Load a sent or pending gift into the studio for editing (?edit=APH-... or clicking "Edit" in the Account dropdown).
  const loadGiftForEdit = useCallback(async (targetTxId: string) => {
    const clean = targetTxId.trim();
    if (!clean) return;
    try {
      const record = await fetchGiftRecordRealtime(clean);
      if (!record) { setError(t("This gift could not be found or has expired.")); return; }
      const restored = record.gift ? validateGift(record.gift) : record.encodedGift ? decodeGift(record.encodedGift) : null;
      if (!restored) { setError(t("This gift could not be loaded for editing.")); return; }
      setRecipient(null);
      setTo(restored.to);
      setFrom(restored.from);
      setMessage(restored.message);
      setMood((moods as readonly string[]).includes(restored.mood) ? (restored.mood as Occasion) : moods[0]);
      if (restored.flowers) { setPrompt(restored.flowers); setSettled(restored.flowers); }
      setSenderEmail(record.senderEmail || "");
      setRecipientEmail(record.recipientEmail || "");
      setContents("flowers");
      setLocalPhotos([]);
      setSong(null);
      restoreNote(restored);
      setEditingTxId(clean);
      setEditingStatus(record.status === "unlocked" ? "unlocked" : "pending");
      setWrapped(false);
      setError("");
      setStep(0);
      requestAnimationFrame(() => document.getElementById("create")?.scrollIntoView({ behavior: "smooth" }));
    } catch {
      setError(t("Could not load that gift right now. Please try again."));
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const editParam = params.get("edit")?.trim();
    if (editParam && !params.has("tx") && !params.has("id")) {
      window.history.replaceState(null, "", "/#create");
      void loadGiftForEdit(editParam);
    }
    const onEditEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ txId?: string }>).detail;
      if (detail?.txId) void loadGiftForEdit(detail.txId);
    };
    window.addEventListener("aphrodite:edit-gift", onEditEvent);
    return () => window.removeEventListener("aphrodite:edit-gift", onEditEvent);
  }, [loadGiftForEdit]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setMotion(!query.matches);
    const onMotion = () => setMotion(!query.matches);
    query.addEventListener("change", onMotion);

    // Check saved developer bypass or ?dev= URL query parameter
    try {
      const params = new URLSearchParams(window.location.search);
      window.localStorage.removeItem("aphrodite_dev_unlocked"); // old, trust-the-browser flag
      const savedCode = params.get("dev") || params.get("vip") || window.localStorage.getItem(DEV_BYPASS_STORAGE_KEY) || "";
      if (savedCode) {
        requestUnlock({ action: "vip-check", code: savedCode })
          .then(() => {
            try { window.localStorage.setItem(DEV_BYPASS_STORAGE_KEY, savedCode); } catch { /* ignore */ }
            setDevCode(savedCode);
            setDevModeActive(true);
          })
          .catch(() => {
            try { window.localStorage.removeItem(DEV_BYPASS_STORAGE_KEY); } catch { /* ignore */ }
          });
      }

      // Check if returning from PayMongo Checkout (?paymongo_tx=APH-...)
      const paymongoCancelled = params.has("paymongo_cancel");
      const paymongoReturnTx = params.get("paymongo_tx") || params.get("paymongo_cancel");
      const savedSessionId = window.localStorage.getItem("aphrodite_paymongo_session") || "";
      const savedRecipientUrl = paymongoReturnTx ? buildRecipientUrl(window.location.href, paymongoReturnTx) : "";
      const savedEncodedGift = window.localStorage.getItem("aphrodite_paymongo_gift") || "";

      if (paymongoReturnTx) {
        if (paymongoCancelled) setPaymentError(t("Checkout was cancelled. Your gift is saved here; you can try again."));
        setTxId(paymongoReturnTx);
        if (savedRecipientUrl) setLink(savedRecipientUrl);
        if (savedEncodedGift) {
          setEncodedPayload(savedEncodedGift);
          try {
            const restored = decodeGift(savedEncodedGift);
            setTo(restored.to);
            setFrom(restored.from);
            setMessage(restored.message);
            restoreNote(restored);
            setMood(restored.mood as Occasion);
            if (restored.flowers) setPrompt(restored.flowers);
          } catch { /* ignore */ }
        }
        setWrapped(true);
        if (savedSessionId && !paymongoCancelled) {
          fetch(`/api/paymongo?sessionId=${encodeURIComponent(savedSessionId)}&txId=${encodeURIComponent(paymongoReturnTx)}`)
            .then(r => r.json() as Promise<{ status?: string; paymentId?: string; error?: string }>)
            .then(res => {
              if (res?.status === "paid" && savedRecipientUrl) {
                const restoredGift = savedEncodedGift ? decodeGift(savedEncodedGift) : data;
                applyUnlockedRecipientUrl(savedRecipientUrl, restoredGift, res.paymentId || paymongoReturnTx);
              } else {
                setPaymentError(res.error || t("Payment is not confirmed yet. Please check your checkout before trying again."));
              }
            })
            .catch(() => setPaymentError(t("We could not check your payment. Please try again shortly.")));
        }
      }

      // Back from buying a pass with a gift waiting: bring the gift back; it sends once the pass is confirmed.
      if (params.has("paymongo_pass") || params.has("paymongo_pass_cancel") || params.has("polar_pass") || params.has("polar_pass_cancel") || params.has("hitpay_pass")) {
        const saved = JSON.parse(window.localStorage.getItem(PASS_GIFT_KEY) || "null") as { txId?: string; encoded?: string; senderEmail?: string; recipientEmail?: string } | null;
        window.localStorage.removeItem(PASS_GIFT_KEY);
        if (saved?.txId && saved.encoded) {
          markGiftWaiting();
          const restored = decodeGift(saved.encoded);
          setTo(restored.to); setFrom(restored.from); setMessage(restored.message); restoreNote(restored);
          setMood(restored.mood as Occasion);
          if (restored.flowers) setPrompt(restored.flowers);
          setSenderEmail(saved.senderEmail || ""); setRecipientEmail(saved.recipientEmail || "");
          setEncodedPayload(saved.encoded);
          setTxId(saved.txId);
          setLink(buildRecipientUrl(window.location.href, saved.txId));
          setWrapped(true);
          if (params.has("paymongo_pass_cancel") || params.has("polar_pass_cancel") || (params.has("hitpay_pass") && params.get("status") === "canceled")) setPaymentError(t("Checkout was cancelled. Your gift is saved here; you can choose a pass again."));
        }
      }
    } catch { /* localStorage optional */ }

    const read = async () => {
      setReady(false);
      setRecipient(null);
      setLinkError("");
      const params = new URLSearchParams(window.location.search);
      const txParam = params.get("tx") || params.get("id") || "";
      const hasHashGift = window.location.hash.startsWith("#gift=");
      setRecipientLoading(Boolean(txParam || hasHashGift));

      if (txParam) {
        try {
          const record = await trackRecipientOpenRealtime(txParam);
          if (!record) {
            setLinkError("This gift could not be found. Its link may have expired, or it may be incomplete. Ask the sender to send it again.");
          } else if (record.expiresAt && record.expiresAt <= Date.now()) {
            setLinkError("This gift’s link has expired. Gifts stay open for a limited time; ask the sender to send you a fresh one.");
          } else if (record.status !== "unlocked") {
            setLinkError("This gift isn’t ready yet. Ask the sender to finish wrapping it, then open the link again.");
          } else if (record.gift) {
            setRecipient(validateGift(record.gift));
          } else if (record.encodedGift) {
            setRecipient(decodeGift(record.encodedGift));
          } else if (hasHashGift) {
            // Very old paid links kept the gift in the URL; the paid ID above is what makes it trustworthy.
            setRecipient(decodeGift(window.location.hash.slice(6)));
          }
        } catch (e) {
          setLinkError(e instanceof Error && e.message.startsWith("This gift") ? e.message : "Could not load this gift link right now.");
        }
      } else if (hasHashGift) {
        setLinkError("This gift link is missing its ID. Ask the sender for a fresh link.");
      }
      setRecipientLoading(false);
      setReady(true);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => {
      window.removeEventListener("hashchange", read);
      query.removeEventListener("change", onMotion);
    };
  }, []);

  // Pause the WebGL canvas when scrolled completely off-screen so GPU stays cool and mobile never evicts contexts!
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") {
      setHeroInView(true);
      return;
    }
    const heroEl = stageSlotRef.current;
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.target === heroEl) setHeroInView(entry.isIntersecting);
        }
      },
      { rootMargin: "220px 0px", threshold: 0.01 },
    );
    if (heroEl) observer.observe(heroEl);
    return () => observer.disconnect();
  }, [ready, recipient]);

  // Real-time Firebase listener for the active wrapped gift transaction
  useEffect(() => {
    if (!wrapped || !txId) return;
    const unsubscribe = subscribeToGiftRealtime(txId, record => {
      setRealtimeRecord(record);
      if (record.status === "unlocked" && !paymentUnlocked) {
        const finalUrl = record.recipientUrl || link;
        applyUnlockedRecipientUrl(finalUrl, record.gift || data, record.paymentRef || record.txId);
      }
    });
    return () => unsubscribe();
  }, [wrapped, txId, paymentUnlocked, link, data, applyUnlockedRecipientUrl]);

  // A wrapped gift sends as soon as its sender can send: right away on their free trial or pass (with sends left), or
  // the moment they sign in, buy a pass from the send dialog, or their sends refill. A note too long for their pass
  // waits for a bigger one.
  useEffect(() => {
    if (!wrapped || paymentUnlocked || !txId || devModeActive || !account?.canSend || noteOverPass || sendingFor.current === txId) return;
    sendingFor.current = txId;
    const url = link || buildRecipientUrl(window.location.href, txId);
    const gift = encodedPayload ? decodeGift(encodedPayload) : data;
    accountRequest<{ ref: string }>({ action: "send", txId })
      .then(result => {
        window.dispatchEvent(new CustomEvent("aphrodite:gifts-updated"));
        return applyUnlockedRecipientUrl(url, gift, result.ref);
      })
      .catch(err => {
        // Refused for now (trial over, no sends left): it tries again once they can send.
        if ([402, 429].includes((err as { status?: number }).status ?? 0)) sendingFor.current = "";
        setPaymentError(t("{0} Your gift is saved with ID {1}.", { 0: (err as Error).message, 1: txId }));
      });
  }, [wrapped, paymentUnlocked, txId, devModeActive, account, noteOverPass, link, encodedPayload, data, applyUnlockedRecipientUrl]);

  /** Keeps the gift being sent across a trip to PayMongo's checkout. */
  function savePendingGift() {
    try { window.localStorage.setItem(PASS_GIFT_KEY, JSON.stringify({ txId, encoded: encodedPayload, senderEmail, recipientEmail })); } catch { /* optional */ }
  }

  useEffect(() => {
    if (!ready || recipient || linkError) return;
    type Context = { registerTool: (tool: unknown, options: { signal: AbortSignal }) => unknown };
    const context = (document as Document & { modelContext?: Context }).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    try {
      Promise.resolve(context.registerTool({
        name: "configure_gift",
        description: "Stage a personal digital gift in the visible Aphrodite studio. Does not send email or create a link.",
        inputSchema: {
          type: "object", additionalProperties: false,
          properties: {
            version: { const: 1 }, gift: { enum: ["roses", "surprise", "stars"] },
            mood: { enum: [...moods] }, to: { type: "string", maxLength: 40 },
            from: { type: "string", maxLength: 40 }, message: { type: "string", maxLength: MESSAGE_MAX },
            greeting: { type: "string", maxLength: NOTE_LINE_MAX, description: "The note's opening line, e.g. “Hey you,”. Omit for “Dear <to>,”; empty for none." },
            signoff: { type: "string", maxLength: NOTE_LINE_MAX, description: "The note's closing line, e.g. “Yours, always — J”. Omit for “With love, <from>”; empty for none." },
            note: {
              type: "object", additionalProperties: false,
              properties: { paper: { enum: [...notePapers] }, font: { enum: [...noteFonts] }, ink: { enum: [...noteInks] }, align: { enum: [...noteAligns] }, size: { enum: [...noteSizes] } },
              required: ["paper", "font", "ink", "align", "size"],
            },
            bouquet: { enum: [...palettes] },
            flowers: { type: "string", maxLength: 300, description: "A free-form flower description, e.g. “deep red lotuses on a pond”, or “unboxing a surprise box of roses with an explosion of petals”." },
            recipient: { enum: [...recipients], description: "Who the gift is for. Sets the note's tone and default closing line." },
          },
          required: ["version", "gift", "mood", "to", "from", "message"],
        },
        annotations: { readOnlyHint: false, untrustedContentHint: false },
        execute: async (input: unknown) => {
          const d = validateGift(input);
          setGift(d.gift); setMood(d.mood as Occasion); setTo(d.to); setFrom(d.from); setMessage(d.message); restoreNote(d);
          setPrompt(d.flowers ?? `${{ blush: "Pink", rouge: "Red", ivory: "Ivory", lavender: "Lavender", azure: "Ocean blue" }[d.bouquet ?? "blush"]} roses, just for ${d.to}.`);
          setStep(1); setError("");
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          document.getElementById("create")?.scrollIntoView();
          return { staged: true, gift: d.gift };
        },
      }, { signal: lifecycle.signal })).catch(() => { });
    } catch { /* Browser agent support is optional. */ }
    return () => lifecycle.abort();
  }, [ready, recipient, linkError]);

  // A creator / VIP passcode accepted anywhere (the pass window, the photo step) turns on free sending here.
  useEffect(() => {
    const on = (e: Event) => {
      const code = (e as CustomEvent<string>).detail;
      setDevCode(code); setDevModeActive(true); setError(""); setPaymentError("");
    };
    window.addEventListener(CREATOR_EVENT, on);
    return () => window.removeEventListener(CREATOR_EVENT, on);
  }, []);

  useEffect(() => {
    if (previousStep.current !== step) {
      composerScrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
      stepHeading.current?.focus({ preventScroll: true });
    }
    previousStep.current = step;
  }, [step]);

  function openFullscreen() {
    if (stageTimer.current) window.clearTimeout(stageTimer.current);
    // On a phone the whole screen goes to the flowers: the browser's bars hide, and the ideas start folded away.
    enterImmersive();
    if (window.matchMedia("(max-width: 760px), (orientation: landscape) and (max-height: 560px)").matches) setDockCollapsed(true);
    // A phone held upright gets one hint a visit to turn it: the flowers fill a sideways screen.
    let hinted = true;
    try { hinted = window.sessionStorage.getItem(ROTATE_HINT_KEY) === "1"; } catch { /* (no storage: show it) */ hinted = false; }
    const upright = window.matchMedia("(pointer: coarse) and (orientation: portrait) and (max-width: 760px)").matches;
    if (upright && !hinted) { try { window.sessionStorage.setItem(ROTATE_HINT_KEY, "1"); } catch { /* optional */ } }
    setRotateHint(upright && !hinted);
    const el = stageSlotRef.current;
    if (el && motion) {
      const r = el.getBoundingClientRect();
      setSlotRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      setStageMode("from-inline");
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setStageMode("fullscreen"));
      });
    } else {
      setStageMode("fullscreen");
    }
  }

  function closeFullscreen() {
    if (stageTimer.current) window.clearTimeout(stageTimer.current);
    setRotateHint(false);
    setCleanView(false);
    leaveImmersive();
    const el = stageSlotRef.current;
    if (el && motion) {
      const r = el.getBoundingClientRect();
      setSlotRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      setStageMode("to-inline");
      stageTimer.current = window.setTimeout(() => {
        setStageMode("inline");
      }, 480);
    } else {
      setStageMode("inline");
    }
  }

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !ideasOpen && !preview && !wrapped) {
        e.preventDefault();
        closeFullscreen();
      } else if ((e.key === "h" || e.key === "H") && !ideasOpen && !preview && !wrapped) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") {
          e.preventDefault();
          setCleanView(v => !v);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    // The phone's back gesture (or the browser's own exit) leaves full screen: the preview follows it back.
    const stopWatching = onImmersiveExit(() => { if (stageModeRef.current === "fullscreen") closeFullscreen(); });
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      stopWatching();
    };
  }, [isFullscreen, ideasOpen, preview, wrapped, motion]);

  function goToStep(next: number) { setStep(next); setError(""); }

  function canSelectStep(targetStep: number) {
    if (targetStep === 0 || targetStep === 1 || targetStep <= step) return true;
    const noteDone = Boolean(prompt.trim() && to.trim() && from.trim() && message.trim());
    if (targetStep === 2) return noteDone;
    if (targetStep === WRAP_STEP) return noteDone && localPhotos.length > 0;
    return false;
  }

  function jumpToNoteEditor() {
    setSettled(prompt);
    if (!prompt.trim()) setPrompt(DEFAULT_PROMPT);
    setGift("roses");
    goToStep(1);
    if (isFullscreen) {
      closeFullscreen();
      window.setTimeout(() => {
        document.getElementById("create")?.scrollIntoView({ behavior: motion ? "smooth" : "auto" });
      }, motion ? 240 : 0);
    } else {
      requestAnimationFrame(() => document.getElementById("create")?.scrollIntoView({ behavior: motion ? "smooth" : "auto" }));
    }
  }

  function jumpToStudio() {
    setSettled(prompt);
    if (step === 0 && prompt.trim()) {
      setGift("roses");
      goToStep(1);
    }
  }

  async function submitStep(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (wrapping) return;
    if (step === 0) {
      if (!prompt.trim()) { setError(t("Tell us a little about the flowers you have in mind.")); return; }
      setGift("roses"); goToStep(1); return;
    }
    try {
      const validatedNote = validateGift({
        version: 1,
        gift,
        mood,
        bouquet,
        ...(prompt.trim() ? { flowers: prompt.trim().slice(0, 300) } : {}),
        to,
        from,
        message,
        ...noteFields,
      });
      if (step === 1) { goToStep(withPhotos ? PHOTOS_STEP : WRAP_STEP); return; }
      if (step === PHOTOS_STEP) {
        if (!localPhotos.length) { setError(t("Add at least one photo, or choose “Flowers only” in the note step.")); return; }
        if (localPhotos.length > photoLimit) { setError(t("This collage holds {0} photos. Remove {1} to continue.", { 0: photoLimit, 1: localPhotos.length - photoLimit })); return; }
        goToStep(WRAP_STEP); return;
      }
      // Photos (and the song file) are saved to the sender's own Google Drive (only what isn't there yet), then the gift
      // keeps their IDs.
      const driveTitle = `For ${to.trim() || "someone special"} · ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
      let collage: Collage | undefined;
      if (withPhotos) {
        if (!localPhotos.length) { setError(t("Add at least one photo, or choose “Flowers only” in the note step.")); goToStep(PHOTOS_STEP); return; }
        if (localPhotos.length > photoLimit) { setError(t("This collage holds {0} photos.", { 0: photoLimit })); goToStep(PHOTOS_STEP); return; }
        let photos = localPhotos;
        const unsaved = photos.filter(p => !p.saved);
        if (unsaved.length) {
          if (!devModeActive && !user) { openSignIn("Sign in to send your photos with a pass."); return; }
          if (!hasPhotoPass) { setError(t("Photo collages come with a pass. Choose one to send your photos.")); openPlans(); return; }
          setWrapping(true);
          if (!driveConnected()) await connectDrive();
          setDriveReady(true);
          const saved = new Map<string, { src: string; full: string; video?: string }>();
          await saveToDrive(unsaved.map(p => ({ key: p.key, scene: p.scene!, full: p.full!, ...(p.video ? { video: p.video } : {}) })), {
            title: driveTitle,
            onSaved: (key, ids) => { saved.set(key, ids); setLocalPhotos(current => current.map(p => (p.key === key ? { ...p, saved: ids } : p))); },
            onProgress: (done, total) => setSavingPhotos({ done, total }),
          });
          photos = photos.map(p => (p.saved ? p : { ...p, saved: saved.get(p.key) }));
        }
        collage = { layout: layoutUsed, photos: collagePhotos(photos) };
      }

      let music: GiftMusic | undefined;
      if (song?.kind === "youtube") music = { youtube: song.id, ...(song.start ? { start: song.start } : {}), ...(song.title ? { title: song.title } : {}) };
      else if (song?.kind === "file") {
        let id = song.saved;
        if (!id) {
          if (!devModeActive && !user) { openSignIn("Sign in to send your song with a pass."); return; }
          if (!hasPhotoPass) { setError(t("Song files come with a pass. Choose one to send your song, or use a YouTube link.")); openPlans(); return; }
          if (!song.file) { setError(t("Choose your song file again.")); return; }
          setWrapping(true);
          if (!driveConnected()) await connectDrive();
          setDriveReady(true);
          setSavingSong(true);
          id = await saveSongToDrive(song.file, { title: driveTitle, fileName: song.file.name });
          const savedId = id;
          setSong(current => (current?.kind === "file" && current.url === song.url ? { ...current, saved: savedId } : current));
        }
        music = { drive: id, ...(song.name ? { name: song.name } : {}) };
      }
      const validated = collage || music ? validateGift({ ...validatedNote, ...(collage ? { collage } : {}), ...(music ? { music } : {}) }) : validatedNote;
      setWrapping(true);
      setError("");
      const encoded = encodeGift(validated);

      // Editing an existing gift from "Sent flowers": update it in-place without spending another send!
      if (editingTxId) {
        const res = await accountRequest<{ status: string; giftStatus?: "unlocked" | "pending" }>({
          action: "update-gift",
          txId: editingTxId,
          gift: validated,
        });
        window.dispatchEvent(new CustomEvent("aphrodite:gifts-updated"));
        const trackedUrl = buildRecipientUrl(window.location.href, editingTxId);
        const parsedUrl = new URL(trackedUrl);
        const hasBothEmails = Boolean(senderEmail.trim() && recipientEmail.trim());
        const draft = hasBothEmails ? createEmailDraft({ gift: validated, link: trackedUrl, senderEmail, recipientEmail }) : "";
        const gmail = createGmailDraft({ gift: validated, link: trackedUrl, senderEmail, recipientEmail });
        setEncodedPayload(encoded);
        setTxId(editingTxId);
        setLocalLink(["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsedUrl.hostname));
        setLink(trackedUrl);
        setEmailDraft(draft);
        setGmailDraft(gmail);
        setCopied(false);
        setAutoCopiedNotice(false);
        setError("");
        setPaymentError("");
        setWrapped(true);
        if (res.giftStatus === "unlocked" || editingStatus === "unlocked") {
          await applyUnlockedRecipientUrl(trackedUrl, validated, editingTxId);
        } else {
          setPaymentUnlocked(false);
          setVerifiedRefId("");
        }
        setEditingTxId(null);
        setEditingStatus(null);
        return;
      }

      // If the exact unchanged gift was already sent in the last 10 minutes on this device, reopen its unlocked link
      // instead of creating a duplicate gift and charging another pass send!
      const alreadySentTx = sentBefore(encoded);
      if (alreadySentTx) {
        const existingUrl = buildRecipientUrl(window.location.href, alreadySentTx);
        const parsedExisting = new URL(existingUrl);
        setEncodedPayload(encoded);
        setTxId(alreadySentTx);
        setLocalLink(["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsedExisting.hostname));
        setWrapped(true);
        await applyUnlockedRecipientUrl(existingUrl, validated, `pass-${alreadySentTx}`);
        return;
      }

      // The same gift wrapped again keeps its first link (and record); only a changed gift is saved anew.
      const again = wrappedBefore(encoded);
      const newTxId = again ?? generateGiftTransactionId("APH");
      const trackedUrl = buildRecipientUrl(window.location.href, newTxId);
      const parsedUrl = new URL(trackedUrl);

      const hasBothEmails = Boolean(senderEmail.trim() && recipientEmail.trim());
      const draft = hasBothEmails
        ? createEmailDraft({ gift: validated, link: trackedUrl, senderEmail, recipientEmail })
        : "";
      const gmail = createGmailDraft({ gift: validated, link: trackedUrl, senderEmail, recipientEmail });

      // Confirm persistence before making the short link available.
      const now = Date.now();
      if (!again) await saveGiftRecordRealtime({
        txId: newTxId,
        status: "pending",
        paymentMethod: "pass",
        paymentRef: "",
        amountUsd: "0.00",
        recipientUrl: trackedUrl,
        encodedGift: encoded,
        senderEmail,
        recipientEmail,
        createdAt: now,
        unlockedAt: null,
        openedAt: null,
        openCount: 0,
        recipientStatus: "waiting",
      });
      // Track under the signed-in user's account right away so unpaid gifts also appear with hours remaining until paid.
      if (user) {
        accountRequest({ action: "track-gift", txId: newTxId })
          .then(() => window.dispatchEvent(new CustomEvent("aphrodite:gifts-updated")))
          .catch(() => {});
      }
      rememberWrap(encoded, newTxId);

      setEncodedPayload(encoded);
      setTxId(newTxId);
      setLocalLink(["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsedUrl.hostname));
      setLink(trackedUrl);
      setEmailDraft(draft);
      setGmailDraft(gmail);
      setCopied(false);
      setAutoCopiedNotice(false);
      setError("");
      setPaymentError("");

      setPaymentUnlocked(false);
      setVerifiedRefId("");
      setWrapped(true);
      if (devModeActive) {
        try {
          await requestUnlock({ action: "vip", txId: newTxId, code: devCode });
          await applyUnlockedRecipientUrl(trackedUrl, validated, newTxId);
        } catch (err) {
          setPaymentError((err as Error).message);
        }
      }
    } catch (e) {
      if (e instanceof DriveError && e.reconnect) setDriveReady(false);
      setError((e as Error).message);
    }
    finally { setWrapping(false); setSavingPhotos(null); setSavingSong(false); }
  }

  async function activateDevBypass(code: string) {
    setPaymentError("");
    setPaymentSubmitting(true);
    try {
      await requestUnlock({ action: "vip", txId, code });
      try { window.localStorage.setItem(DEV_BYPASS_STORAGE_KEY, code); } catch { /* ignore */ }
      setDevCode(code);
      setDevModeActive(true);
      setDevCodeOpen(false);
      setDevCodeInput("");
      await applyUnlockedRecipientUrl(buildRecipientUrl(window.location.href, txId), data, txId);
    } catch (err) {
      setPaymentError((err as Error).message);
    } finally {
      setPaymentSubmitting(false);
    }
  }

  function disableDevBypass() {
    try { window.localStorage.removeItem(DEV_BYPASS_STORAGE_KEY); } catch { /* ignore */ }
    setDevCode("");
    setDevModeActive(false);
    setPaymentUnlocked(false);
    setAutoCopiedNotice(false);
  }

  function applyDevCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (devCodeInput.trim()) activateDevBypass(devCodeInput.trim());
  }

  function growFromDock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSettled(prompt);
  }

  function chooseRecipe(recipe: typeof starterRecipes[number]) {
    growNow(recipe.prompt);
    setMood(recipe.occasion);
    setError("");
  }

  function typePrompt(value: string) {
    setPrompt(value);
    setError("");
  }

  async function copyLink() {
    if (!paymentUnlocked) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); setError(""); }
    catch { setError(t("Select the gift link below and copy it manually.")); }
  }

  async function downloadWrappedKeepsake(kind: "png" | "html") {
    if (savingShareKeepsake) return;
    setSavingShareKeepsake(kind);
    try {
      const targetGift = encodedPayload ? decodeGift(encodedPayload) : data;
      const shareCollage = withPhotos && shownPhotos.length ? { layout: layoutUsed, photos: shownPhotos } : undefined;
      if (kind === "png") await downloadGiftKeepsakePng(targetGift, scene.title);
      else await downloadGiftKeepsakeHtml(targetGift, scene.title, shareCollage);
      setShareKeepsakeDone(kind);
      window.setTimeout(() => setShareKeepsakeDone(cur => (cur === kind ? null : cur)), 2200);
    } catch { /* ignore */ }
    finally { setSavingShareKeepsake(null); }
  }

  const isRecipientView = recipientLoading || (ready && Boolean(recipient || linkError));
  const header = (
    <header className="site-header">
      <div className={`nav-shell page-width${isRecipientView ? " is-recipient-nav" : ""}`}>
        <a className="wordmark" href="/" translate="no" aria-label={t("Aphrodite home")}><img className="brand-mark" src="/favicon.svg" alt="" width={36} height={36} />{t("aphrodite")}<span className="brand-dot">.</span></a>
        {!isRecipientView ? (
          <>
            <nav aria-label={t("Main navigation")} className="nav-links">
              <a href="/#how">{t("How it works")}</a>
              <a href="/#pricing">{t("Pricing")}</a>
              <button type="button" onClick={() => setPreview("example")}>{t("See an example")}</button>
            </nav>
            <div className="nav-actions">
              {devModeActive && (
                <button
                  type="button"
                  className="dev-badge-pill"
                  onClick={disableDevBypass}
                  title={t("Creator Bypass is ON (free sending). Click to turn off and test sign-in and passes.")}
                >
                  <Unlock size={12} /> <span className="dev-badge-full">{t("Dev Free Mode · ON")}</span><span className="dev-badge-short">{t("Dev ON")}</span>
                </button>
              )}
              <button type="button" className="nav-mobile-example" onClick={() => setPreview("example")} aria-label={t("See an example gift")}>
                <Play size={11} fill="currentColor" aria-hidden="true" /> {t("Example")}
              </button>
              <AccountButton />
              <LanguageMenu />
            </div>
          </>
        ) : (
          <a href="/" className="nav-recipient-cta">{t("Create your own bloom")}{" "}<ArrowRight size={14} /></a>
        )}
      </div>
    </header>
  );

  if (isRecipientView) return (
    <div className="app-shell">{header}<main className="recipient-page">
      {recipientLoading ? <div className="sealed-gift" role="status"><Flower2 size={36} /><h1>{t("Opening your gift…")}</h1><p>{t("Gathering your flowers and love note.")}</p></div> : recipient ? <><GiftReveal data={recipient} motion={motion} /><label className="motion-control"><Switch checked={motion} onCheckedChange={setMotion} /> {t("Gentle motion")}</label><a className="text-button" href="/">{t("Pass a little love along")}{" "}<ArrowRight size={16} /></a></> : <div className="sealed-gift broken-gift"><Heart size={36} /><h1>{t("This gift needs a fresh link.")}</h1><p role="alert">{linkError}</p><a className="primary-button" href="/">{t("Create a gift")}{" "}<ArrowRight size={16} /></a></div>}
    </main></div>
  );

  return (
    <div className="app-shell">{header}
      <main>
        <section className="hero-studio-section" id="create" aria-labelledby="hero-title">
          <div className="page-width">
            <div className="hero-studio-head">
              <div className="hero-studio-copy">
                <h1 id="hero-title">{t("Send your loved ones")} <em>{t("a little bloom.")}</em></h1>
                <p className="hero-studio-sub">{t("Describe the flowers and setting you want, watch your digital bouquet grow in 3D, then send it online with a personal love note.")}</p>
              </div>
              <div className="hero-studio-meta">
                <button type="button" className="example-button" onClick={() => setPreview("example")}><span><Play size={11} fill="currentColor" /></span> {t("See a full example with note")}</button>
                <span className="hero-footnote"><Heart size={13} strokeWidth={1.6} /> {t("Free to design ·")}{" "}{pricing.sale.active ? <span className="hero-sale-inline"><em className="sale-mini-pill">{pricing.sale.label}</em>{" "}<span>Passes from <s className="price-strike">${pricing.regularUsd.month}</s> <strong>${pricing.usd.month}</strong>{pricing.local && <> or <s className="price-strike">{pricing.local.regularPrices.month}</s> <strong>{pricing.local.prices.month}</strong></>}</span></span> : sendCostLine(t, pricing)}</span>
              </div>
            </div>

            <div className="studio-layout is-hero-studio">
              <aside className={`bouquet-preview mood-${backdrop}`} aria-label={t("Your digital bouquet and love note preview")}>
                <div className="hero-stage-slot is-studio-stage" ref={stageSlotRef}>
                  {isFullscreen && <div className={`stage-scrim${stageMode === "fullscreen" ? " is-active" : ""}`} onClick={closeFullscreen} aria-hidden="true" />}
                  <div
                    className={`hero-stage${isFullscreen ? " is-fullscreen" : ""}${isFullscreen && !dockCollapsed ? " has-open-dock" : ""}${cleanView ? " is-clean-view" : ""}${spec.style === "vangogh" && spec.sky !== "night" ? " is-impressionism-gallery" : ""} is-${stageMode}`}
                    data-mood={backdrop}
                    style={slotRect && isFullscreen ? ({
                      "--slot-top": `${slotRect.top}px`,
                      "--slot-left": `${slotRect.left}px`,
                      "--slot-width": `${slotRect.width}px`,
                      "--slot-height": `${slotRect.height}px`,
                    } as CSSProperties) : undefined}
                  >
                    <div className="stage-backdrop" aria-hidden="true">{(["tender", "apology", "longing", "passion", "joy", "gratitude", "serene", "night", "sunset", "dawn", "overcast"] as const).map(m => <span key={m} className={`mood-layer mood-${m}`} />)}<span className="stage-ring" /><span className="stage-ring" /></div>
                    <div className="hero-scene"><GiftScene gift={gift} motion={motion} spec={spec} stage="hero" active={preview === null && (isFullscreen || heroInView)} replayRequest={replayRequest} collage={studioCollage} onPhoto={viewStudioPhoto} typing={growing} sceneTitle={scene.title} carvedLabel={to.trim() && from.trim() ? `${to.trim()[0].toUpperCase()} ♥ ${from.trim()[0].toUpperCase()}` : undefined} /></div>
                    <div className="stage-label glass" aria-live="polite">
                      <span>{growing ? t("Growing…") : t("3D Gift Preview")}</span>
                      <strong>{scene.title}</strong>
                      <em>{t("Occasion ·")}{" "}{t(mood)}</em>
                    </div>
                    <div className="stage-top-actions">
                      {surprise && motion && (
                        <button type="button" className="stage-expand-btn glass stage-replay-btn" aria-label={t("Replay the surprise")} onClick={() => setReplayRequest(n => n + 1)}>
                          <RotateCcw size={14} strokeWidth={1.8} /><span>{t("Replay surprise")}</span>
                        </button>
                      )}
                      {stageMode === "fullscreen" && (
                        <button type="button" className="stage-continue-btn" onClick={jumpToNoteEditor}>
                          <span className="stage-continue-full">{t("Write your love note")}</span><span className="stage-continue-short">{t("Note")}</span>{" "}<ArrowRight size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        className={`stage-expand-btn glass stage-eye-btn${cinemaMode ? " is-active" : ""}`}
                        onClick={() => {
                          const next = !cinemaMode;
                          setCinemaMode(next);
                          window.dispatchEvent(new CustomEvent("aphrodite:cinema", { detail: { enabled: next } }));
                        }}
                        aria-pressed={cinemaMode}
                        aria-label={cinemaMode ? t("Stop cinema orbit") : t("Cinema auto-orbit")}
                        title={cinemaMode ? t("Stop cinema orbit") : t("Cinema auto-orbit")}
                      >
                        <Orbit size={15} strokeWidth={1.8} />
                      </button>
                      <button
                        type="button"
                        className={`stage-expand-btn glass stage-eye-btn${ambienceOn ? " is-active" : ""}`}
                        onClick={() => setAmbienceOn(v => !v)}
                        aria-pressed={ambienceOn}
                        aria-label={ambienceOn ? t("Mute scene ambience") : t("Play scene ambience")}
                        title={ambienceOn ? t("Mute scene ambience") : t("Play scene ambience")}
                      >
                        {ambienceOn ? <Volume2 size={15} strokeWidth={1.8} /> : <VolumeX size={15} strokeWidth={1.8} />}
                      </button>
                      <button
                        type="button"
                        className="stage-expand-btn glass stage-eye-btn"
                        onClick={() => {
                          window.dispatchEvent(new CustomEvent("aphrodite:snapshot", { detail: { title: scene.title } }));
                          setSnapDone(true);
                          window.setTimeout(() => setSnapDone(false), 1800);
                        }}
                        aria-label={t("Save postcard snapshot")}
                        title={t("Save postcard snapshot")}
                      >
                        {snapDone ? <Check size={15} strokeWidth={2} /> : <Camera size={15} strokeWidth={1.8} />}
                      </button>
                      <button
                        type="button"
                        className={`stage-expand-btn glass stage-eye-btn${cleanView ? " is-active" : ""}`}
                        onClick={() => setCleanView(v => !v)}
                        aria-pressed={cleanView}
                        aria-label={cleanView ? t("Show controls") : t("Hide controls")}
                        title={cleanView ? t("Show controls") : t("Hide controls")}
                      >
                        {cleanView ? <EyeOff size={15} strokeWidth={1.8} /> : <Eye size={15} strokeWidth={1.8} />}
                      </button>
                      <button
                        type="button"
                        className="stage-expand-btn glass"
                        onClick={stageMode === "fullscreen" ? closeFullscreen : openFullscreen}
                        aria-label={stageMode === "fullscreen" ? t("Exit full screen preview") : t("Open full screen preview")}
                      >
                        {stageMode === "fullscreen" ? (
                          <><Minimize2 size={15} strokeWidth={1.8} /><span>{t("Exit full screen")}</span><kbd>{t("Esc")}</kbd></>
                        ) : (
                          <><Maximize2 size={15} strokeWidth={1.8} /><span>{t("Full screen")}</span></>
                        )}
                      </button>
                    </div>
                    {isFullscreen && (
                      <div className={`stage-dock glass${dockCollapsed ? " is-collapsed" : ""}${stageMode === "fullscreen" ? " is-visible" : ""}`}>
                        <div className="stage-dock-bar">
                          <form className="hero-prompt stage-dock-prompt" onSubmit={growFromDock}>
                            <label className="sr-only" htmlFor="fullscreen-prompt">{t("Describe their flowers")}</label>
                            <Flower2 size={18} strokeWidth={1.4} aria-hidden="true" />
                            <ScrollHint className="prompt-field" watch={prompt}><input id="fullscreen-prompt" autoComplete="off" maxLength={300} value={prompt} onChange={event => typePrompt(event.target.value)} placeholder={`${DEFAULT_PROMPT}…`} /></ScrollHint>
                            <button className="primary-button" type="submit">{t("Grow it")}{" "}<ArrowRight size={16} /></button>
                          </form>
                          <button
                            type="button"
                            className="stage-dock-toggle"
                            onClick={() => setDockCollapsed(v => !v)}
                            aria-expanded={!dockCollapsed}
                            aria-label={dockCollapsed ? t("Show flower ideas and options") : t("Hide flower ideas and options")}
                            title={dockCollapsed ? t("Show ideas") : t("Hide ideas")}
                          >
                            {dockCollapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                          </button>
                        </div>
                        {!dockCollapsed && (
                          <div className="stage-dock-body">
                            <ScrollHint><div className="palette-chips" role="group" aria-label={t("Sample flower scenes")}>
                              {featuredRecipes.map(recipe => (
                                <button type="button" key={recipe.label} aria-pressed={prompt === recipe.prompt} onClick={() => chooseRecipe(recipe)}>
                                  <span className={`swatch swatch-${recipe.swatch}`} aria-hidden="true" />
                                  {t(recipe.label)}
                                </button>
                              ))}
                              <button type="button" className="chip-action" onClick={() => growNow(randomSample(prompt))}>
                                <Shuffle size={13} strokeWidth={1.8} aria-hidden="true" /> {t("Surprise me")}
                              </button>
                              <button type="button" className="chip-action" onClick={() => setIdeasOpen(true)}>
                                <LayoutGrid size={13} strokeWidth={1.8} aria-hidden="true" /> {t("Describe Ideas")}
                              </button>
                            </div></ScrollHint>
                          </div>
                        )}
                      </div>
                    )}
                    {isFullscreen && (
                      <div className="love-note glass">
                        <div className="note-card-header">
                          <span className="note-to">{greetingLine}</span>
                          <span className="note-mood-pill">{t(mood)}</span>
                        </div>
                        <p className="note-card-body">{noteExcerpt(activeNote, 400) || t("Your words, your way.")}</p>
                        <div className="note-signature">
                          <span>{signoffLine}</span>
                          <button type="button" className="note-edit-trigger" onClick={jumpToNoteEditor}>
                            <Feather size={12} /> {message.trim() ? t("Edit note") : t("Personalize")}
                          </button>
                        </div>
                      </div>
                    )}
                    {rotateHint && stageMode === "fullscreen" && (
                      <button type="button" className="rotate-hint glass" title={t("Close")} onClick={() => setRotateHint(false)} onAnimationEnd={event => { if (event.animationName === "rotate-hint-life") setRotateHint(false); }}>
                        <Smartphone className="rotate-hint-phone" size={18} strokeWidth={1.7} aria-hidden="true" />
                        <span role="status">{t("Turn your phone sideways for a bigger view")}</span>
                        <X size={14} strokeWidth={2} aria-hidden="true" />
                      </button>
                    )}
                    <span className="drag-chip glass" aria-hidden="true"><Rotate3D size={14} strokeWidth={1.6} /> {stageMode === "fullscreen" ? <span><span className="hint-mouse">{t("Drag to orbit · Scroll to zoom · Double-click to reset")}</span><span className="hint-touch">{t("Drag to orbit · Pinch to zoom")}</span><span className="tap-hint-inline">{spec.setting === "bouquet" && !spec.bare && !spec.popup && spec.wrapShape !== "lying" && !spec.surface ? t("Pull the ribbon bow · Click a flower to hold it") : t("Tap the flowers")}</span></span> : <span><span className="hint-mouse">{t("Drag to look around")}</span><span className="hint-touch">{t("Swipe sideways to look around")}</span></span>}</span>
                  </div>
                </div>
                <div className="preview-caption">
                  <p>{scene.title}<span><Rotate3D size={13} /> <span className="hint-mouse">{t("Move over the 3D scene to look around")}</span><span className="hint-touch">{t("Drag the 3D scene to look around")}</span></span></p>
                  <label className="motion-control"><Switch checked={motion} onCheckedChange={setMotion} /> {t("Gentle motion")}</label>
                </div>

                <div className="studio-love-note" aria-label={t("Attached love note preview")}>
                  <div className="studio-love-note-top">
                    <span className="studio-note-kicker"><Heart size={12} strokeWidth={1.8} /> {t("ATTACHED")}{" "}{noteName.toUpperCase()} · {mood.toUpperCase()}</span>
                    {step !== 1 && (
                      <button type="button" className="studio-note-edit-btn" onClick={() => goToStep(1)}>
                        <Feather size={12} /> {message.trim() ? t("Edit note") : t("Write your note")}
                      </button>
                    )}
                  </div>
                  <LoveNote greeting={greetingLine} message={noteExcerpt(activeNote)} signoff={signoffLine} style={noteStyle} placeholder={t("Your words will appear here, exactly as they’ll see them.")} className="is-studio" />
                  {activeNote.length > LONG_NOTE && <p className="studio-note-more">{t("Showing the start. They’ll read all")}{" "}{formatWords(noteWords)} {t("words in the full note.")}</p>}
                </div>
              </aside>

              <div className="composer">
                {editingTxId && (
                  <div className="editing-gift-banner" role="status">
                    <span>
                      {editingStatus === "unlocked"
                        ? t("Editing your sent gift ({0}) · saving updates your existing link.", { 0: to.trim() || editingTxId })
                        : t("Editing your unpaid gift ({0}) · save & pay to unlock its link.", { 0: to.trim() || editingTxId })}
                    </span>
                    <button type="button" onClick={() => { setEditingTxId(null); setEditingStatus(null); }}>{t("Cancel")}</button>
                  </div>
                )}
                <ol className="composer-progress" aria-label={t("Gift creation progress")}>
                  {["The flowers", `Your ${noteName}`, ...(withPhotos ? ["Photos"] : []), "Wrap & unlock"].map((label, index) => {
                    const reachable = canSelectStep(index);
                    return (
                      <li
                        key={label}
                        className={index === step ? "current" : index < step ? "complete" : reachable ? "reachable" : ""}
                        aria-current={index === step ? "step" : undefined}
                      >
                        <button
                          type="button"
                          className="step-trigger"
                          disabled={!reachable}
                          onClick={() => reachable && goToStep(index)}
                        >
                          <span className="step-badge">{index < step ? <Check size={12} /> : `0${index + 1}`}</span>
                          {t(label)}
                        </button>
                      </li>
                    );
                  })}
                </ol>
                <form className="composer-form" onSubmit={submitStep}>
                  <div className="composer-scroll" ref={composerScrollRef}>
                    {step === 0 && <div className="form-step">
                      <p className="step-kicker">{t("STEP 01 · THE 3D SCENE")}</p>
                      <h3 ref={stepHeading} tabIndex={-1}>{t("Describe the flowers & setting")}</h3>
                      <p className="step-description">{t("Type any combination of flowers, colors, place, time of day, and creatures—then write the love note that goes with it.")}</p>
                      <div className="prompt-field-head">
                        <label className="input-label" htmlFor="flower-prompt">{t("Your scene description")}</label>
                        <div className="studio-guide-actions">
                          <button type="button" onClick={() => growNow(randomSample(prompt))}><Shuffle size={12} /> {t("Random scene")}</button>
                          <button type="button" onClick={() => setIdeasOpen(true)}><LayoutGrid size={12} /> {t("Browse")}{" "}{Math.floor(allSamples.length / 10) * 10}{t("+ describe ideas")}</button>
                        </div>
                      </div>
                      <textarea id="flower-prompt" required maxLength={300} value={prompt} onChange={event => typePrompt(event.target.value)} placeholder={`${DEFAULT_PROMPT}…`} rows={2} aria-describedby="prompt-help" />
                      {spec.setting === "meadowtext" && spec.meadowText && (
                        <div className="meadow-text-editor" aria-label={t("Customize blooming flower text")}>
                          <label className="meadow-text-label" htmlFor="meadow-words-input">
                            {t("Name, date, or short sentence to bloom in flowers")}
                          </label>
                          <input
                            id="meadow-words-input"
                            type="text"
                            maxLength={60}
                            value={spec.meadowText.usesRecipient ? to : spec.meadowText.text}
                            placeholder={t("e.g. Nura, I love you, Happy 2027…")}
                            onChange={event => {
                              const nextWords = event.target.value;
                              typePrompt(buildMeadowPrompt(nextWords, spec.meadowText!.mix, spec.petalFinish));
                            }}
                          />
                          <div className="meadow-editor-row">
                            <span className="meadow-editor-sub">{t("Meadow")}</span>
                            <div className="meadow-editor-pills" role="group" aria-label={t("Meadow grass")}>
                              {([
                                ["wild", "Wild meadow"],
                                ["clover", "Clover"],
                                ["blueFescue", "Blue fescue"],
                                ["foxtail", "Foxtail"],
                                ["autumnSedge", "Autumn sedge"],
                              ] as const).map(([mixId, label]) => (
                                <button
                                  key={mixId}
                                  type="button"
                                  aria-pressed={spec.meadowText!.mix === mixId}
                                  onClick={() => growNow(buildMeadowPrompt(spec.meadowText!.usesRecipient ? "" : spec.meadowText!.text, mixId, spec.petalFinish))}
                                >
                                  {t(label)}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="meadow-editor-row">
                            <span className="meadow-editor-sub">{t("Petal texture")}</span>
                            <div className="meadow-editor-pills" role="group" aria-label={t("Flower petal texture")}>
                              {([
                                [undefined, "Botanical"],
                                ["broken", "Broken"],
                                ["flame", "Flame"],
                                ["kintsugi", "Kintsugi"],
                                ["autumn", "Autumn"],
                                ["frosted", "Frosted"],
                                ["galaxy", "Galaxy"],
                                ["marbled", "Marbled"],
                                ["pressed", "Pressed"],
                              ] as const).map(([fin, label]) => (
                                <button
                                  key={label}
                                  type="button"
                                  aria-pressed={spec.petalFinish === fin}
                                  onClick={() => growNow(buildMeadowPrompt(spec.meadowText!.usesRecipient ? "" : spec.meadowText!.text, spec.meadowText!.mix, fin))}
                                >
                                  {t(label)}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                      <div className="palette-chips studio-chips is-featured-row" role="group" aria-label={t("Featured flower scenes")}>
                        {featuredRecipes.map(recipe => (
                          <button type="button" key={recipe.label} aria-pressed={prompt === recipe.prompt} onClick={() => chooseRecipe(recipe)}>
                            <span className={`swatch swatch-${recipe.swatch}`} aria-hidden="true" />
                            {t(recipe.label)}
                          </button>
                        ))}
                        <button type="button" className="chip-action" onClick={() => growNow(randomSample(prompt))}>
                          <Shuffle size={12} strokeWidth={1.8} aria-hidden="true" /> {t("Surprise me")}
                        </button>
                        <button type="button" className="chip-action" onClick={() => setIdeasOpen(true)}>
                          <LayoutGrid size={12} strokeWidth={1.8} aria-hidden="true" /> {t("Describe Ideas")}
                        </button>
                      </div>
                      <div className="composer-accordions" id="prompt-help">
                        <ComposerSection
                          title={t("Scene building blocks")}
                          summary={t(promptGuide[guideTab].label)}
                          icon={<Sparkles size={14} strokeWidth={1.8} />}
                          defaultOpen
                        >
                          <ScrollHint><div className="guide-tabs" role="tablist" aria-label={t("What you can describe")}>
                            {promptGuide.map((item, index) => (
                              <button
                                type="button"
                                key={item.label}
                                role="tab"
                                id={`guide-tab-${index}`}
                                aria-selected={guideTab === index}
                                aria-controls="guide-panel"
                                tabIndex={guideTab === index ? 0 : -1}
                                onClick={() => setGuideTab(index)}
                                onKeyDown={event => {
                                  const move = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
                                  if (!move) return;
                                  event.preventDefault();
                                  const next = (index + move + promptGuide.length) % promptGuide.length;
                                  setGuideTab(next);
                                  document.getElementById(`guide-tab-${next}`)?.focus();
                                }}
                              >
                                {t(item.label)}
                              </button>
                            ))}
                          </div></ScrollHint>
                          <div className="guide-panel" role="tabpanel" id="guide-panel" aria-labelledby={`guide-tab-${guideTab}`}>
                            <p>{t(promptGuide[guideTab].hint)} <span>{t("Tap to add.")}</span></p>
                            <div className="guide-phrases">
                              {promptGuide[guideTab].examples.map(phrase => {
                                const added = prompt.toLowerCase().includes(phrase.toLowerCase());
                                return (
                                  <button type="button" key={phrase} aria-pressed={added} onClick={() => typePrompt(togglePhrase(prompt, phrase).slice(0, 300))}>
                                    {added ? <Check size={11} aria-hidden="true" /> : <Plus size={11} aria-hidden="true" />}{phrase}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </ComposerSection>
                      </div>
                    </div>}
                    {step === 1 && <div className="form-step">
                      <p className="step-kicker">{t("STEP 02 · THE")}{" "}{noteName.toUpperCase()}</p>
                      <h3 ref={stepHeading} tabIndex={-1}>{t("Write the note they’ll keep.")}</h3>
                      <p className="step-description">{t("Write your words below, then open any section to add photos, a song, or customize paper & ink.")}</p>
                      <div className="note-names">
                        <label className="input-label">{t("To")}<input autoComplete="off" required maxLength={40} value={to} onChange={event => setTo(event.target.value)} placeholder={t("Their name")} /></label>
                        <label className="input-label">{t("From")}<input autoComplete="name" required maxLength={40} value={from} onChange={event => setFrom(event.target.value)} placeholder={t("Your name")} /></label>
                      </div>
                      <div className={`love-letter-sheet ${noteClassName(noteStyle)}`}>
                        <label className="letter-line">
                          <span className="sr-only">{t("Opening line")}</span>
                          <input
                            className="note-paper-greeting"
                            autoComplete="off"
                            maxLength={NOTE_LINE_MAX}
                            value={greeting ?? (to.trim() ? `Dear ${to.trim()},` : "")}
                            onChange={event => setGreeting(event.target.value)}
                            placeholder={t("Opening line, or leave it blank")}
                          />
                        </label>
                        <label className="letter-body-label">
                          <span className="sr-only">{t("Your love note")}</span>
                          <textarea
                            className="note-paper-body"
                            required
                            maxLength={MESSAGE_MAX}
                            rows={5}
                            value={message}
                            onChange={event => setMessage(event.target.value)}
                            placeholder={t("Write anything you want: a memory, an inside joke, a poem, or just three words.")}
                          />
                          <span className={`character-count${noteWords > wordLimit ? " is-over" : ""}`}>
                            {formatWords(noteWords)} / {formatWords(wordLimit)} {t("words")}
                            {noteWords > MESSAGE_WORDS_MAX ? t(" · the most any pass holds is {0}", { 0: formatWords(MESSAGE_WORDS_MAX) })
                              : noteWords > wordLimit ? t(" · needs the {0} pass", { 0: t(PLANS[planForWords(noteWords)].label) }) : ""}
                          </span>
                        </label>
                        <label className="letter-line">
                          <span className="sr-only">{t("Closing line")}</span>
                          <input
                            className="note-paper-signoff"
                            autoComplete="off"
                            maxLength={NOTE_LINE_MAX}
                            value={signoff ?? (from.trim() ? `${closingFor(forWhom ?? undefined)} ${from.trim()}` : "")}
                            onChange={event => setSignoff(event.target.value)}
                            placeholder={t("Closing line, or leave it blank")}
                          />
                        </label>
                      </div>
                      {!message.trim() && (
                        <button type="button" className="starter-link" onClick={() => setMessage(starterLine(mood, forWhom ?? undefined))}>
                          <Sparkles size={12} /> {t("Stuck? Start from a “")}{t(mood)}{t("” line")}
                        </button>
                      )}
                      <div className="composer-accordions">
                        <ComposerSection
                          title={t("Photos & gift format")}
                          icon={<Images size={14} strokeWidth={1.8} />}
                          summary={withPhotos ? (localPhotos.length ? t("{0} photos", { 0: localPhotos.length }) : t("Photo collage")) : t("Flowers only")}
                          hasValue={withPhotos}
                        >
                          <div className="contents-choice" role="radiogroup" aria-label={t("What’s inside the gift")}>
                            <button type="button" role="radio" aria-checked={!withPhotos} className={`contents-option${!withPhotos ? " is-active" : ""}`} onClick={() => setContents("flowers")}>
                              <Flower2 size={18} strokeWidth={1.5} aria-hidden="true" />
                              <strong>{t("Flowers only")}</strong>
                              <span>{t("Your 3D flowers and")}{" "}{t(noteName)}</span>
                            </button>
                            <button type="button" role="radio" aria-checked={withPhotos} className={`contents-option${withPhotos ? " is-active" : ""}`} onClick={() => setContents("collage")}>
                              <Images size={18} strokeWidth={1.5} aria-hidden="true" />
                              <strong>{t("Flowers & photo collage")}{" "}<small className="pass-tag">{t("PASS")}</small></strong>
                              <span>{t("Up to")}{" "}{photoLimit} {t("of your photos with the flowers")}</span>
                            </button>
                          </div>
                        </ComposerSection>

                        <ComposerSection
                          title={t("Background song")}
                          icon={<Music2 size={14} strokeWidth={1.8} />}
                          summary={song ? (song.kind === "youtube" ? song.title || t("YouTube song") : song.name || t("Uploaded song")) : t("Optional")}
                          hasValue={Boolean(song)}
                        >
                          <div className="song-field">
                            <p className="composer-section-hint">{t("Plays when they open your gift — paste a YouTube link or upload an audio file.")}</p>
                            {song ? (
                              <div className="song-chosen">
                                {song.kind === "youtube"
                                  // eslint-disable-next-line @next/next/no-img-element
                                  ? <img className="song-thumb" src={youtubeThumb(song.id)} alt="" />
                                  : <span className="song-thumb is-file" aria-hidden="true"><Music2 size={18} strokeWidth={1.6} /></span>}
                                <span className="song-chosen-text">
                                  <strong>{song.kind === "youtube" ? song.title || t("YouTube song") : song.name || t("Your song")}</strong>
                                  <span>{song.kind === "youtube" ? t("From YouTube{0}", { 0: song.start ? ` · ${t("starts at {0}", { 0: `${Math.floor(song.start / 60)}:${String(song.start % 60).padStart(2, "0")}` })}` : "" }) : song.saved ? t("In your Google Drive") : hasPhotoPass ? t("Saved to your Google Drive when you send") : t("Song files come with a pass")}</span>
                                </span>
                                <button type="button" className="song-remove" onClick={removeSong} aria-label={t("Remove the song")}><X size={14} /></button>
                                {song.kind === "file" && <audio className="song-try" src={song.url} controls preload="none" />}
                              </div>
                            ) : (
                              <div className="song-inputs">
                                <div className="song-link">
                                  <Link2 size={15} strokeWidth={1.7} aria-hidden="true" />
                                  <ScrollHint className="prompt-field" watch={songLink}><input type="url" inputMode="url" value={songLink} onChange={e => { setSongLink(e.target.value); setSongProblem(""); }}
                                    onPaste={e => { const text = e.clipboardData.getData("text"); if (readYoutubeLink(text)) { e.preventDefault(); setSongLink(text); addSongLink(text); } }}
                                    onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addSongLink(); } }}
                                    placeholder={t("Paste a YouTube link")} aria-label={t("YouTube link for the song")} /></ScrollHint>
                                  <button type="button" className="secondary-button" onClick={() => addSongLink()} disabled={!songLink.trim() || songChecking}>{songChecking ? t("Checking…") : t("Add")}</button>
                                </div>
                                <span className="song-or">{t("or")}</span>
                                <button type="button" className="secondary-button song-upload" onClick={() => songInput.current?.click()}><Music2 size={15} /> {t("Upload a song")}</button>
                                <input ref={songInput} type="file" accept={SONG_ACCEPT} hidden onChange={e => { const f = e.target.files?.[0]; if (f) chooseSongFile(f); e.target.value = ""; }} />
                              </div>
                            )}
                            {songProblem && <p className="form-error" role="alert">{songProblem}</p>}
                          </div>
                        </ComposerSection>

                        <ComposerSection
                          title={t("Occasion & tone")}
                          icon={<Heart size={14} strokeWidth={1.8} />}
                          summary={forWhom ? `${t(recipientLabels[forWhom])} · ${t(mood)}` : t(mood)}
                          hasValue={Boolean(forWhom) || mood !== moods[0]}
                        >
                          <div className="recipient-Section">
                            <span className="input-label"><span className="label-row">{t("Who is it for?")}{" "}<small className="optional-tag">{t("Sets the tone of the note")}</small></span></span>
                            <div className="occasion-pills recipient-pills" role="group" aria-label={t("Who the gift is for")}>
                              {recipients.map(value => (
                                <button
                                  type="button"
                                  key={value}
                                  className={`occasion-pill${forWhom === value ? " is-active" : ""}`}
                                  aria-pressed={forWhom === value}
                                  onClick={() => setForWhom(current => (current === value ? null : value))}
                                >
                                  {t(recipientLabels[value])}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="occasion-Section">
                            <span className="input-label"><span className="label-row">{t("Occasion")}{" "}<small className="optional-tag">{t("Sets the scene’s mood")}</small></span></span>
                            <div className="occasion-pills" role="group" aria-label={t("Occasion")}>
                              {occasionList.map(value => (
                                <button
                                  type="button"
                                  key={value}
                                  className={`occasion-pill${mood === value ? " is-active" : ""}`}
                                  aria-pressed={mood === value}
                                  onClick={() => setMood(value)}
                                >
                                  {t(value)}
                                </button>
                              ))}
                              <button type="button" className="occasion-pill occasion-more" aria-expanded={allOccasions} onClick={() => setAllOccasions(v => !v)}>
                                {allOccasions ? t("Fewer occasions") : t("More occasions ({0})", { 0: moods.length - FIRST_OCCASIONS })}
                              </button>
                            </div>
                          </div>
                        </ComposerSection>

                        <ComposerSection
                          title={t("Paper, writing & ink")}
                          icon={<Feather size={14} strokeWidth={1.8} />}
                          summary={`${t(paperLabels[noteStyle.paper])} · ${t(fontLabels[noteStyle.font])}`}
                          hasValue={noteStyle.paper !== defaultNoteStyle.paper || noteStyle.font !== defaultNoteStyle.font || noteStyle.ink !== defaultNoteStyle.ink || noteStyle.align !== defaultNoteStyle.align || noteStyle.size !== defaultNoteStyle.size}
                        >
                          <div className="note-design" role="group" aria-label={t("Note design")}>
                            <div className="note-design-row">
                              <span className="note-design-label">{t("Paper")}</span>
                              <div className="note-design-options">
                                {notePapers.map(paper => (
                                  <button type="button" key={paper} className={`paper-swatch swatch-paper-${paper}`} aria-pressed={noteStyle.paper === paper} onClick={() => styleNote({ paper })}>
                                    {t(paperLabels[paper])}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="note-design-row">
                              <span className="note-design-label">{t("Writing")}</span>
                              <div className="note-design-options">
                                {noteFonts.map(font => (
                                  <button type="button" key={font} className={`font-chip font-${font}`} aria-pressed={noteStyle.font === font} onClick={() => styleNote({ font })}>
                                    {t(fontLabels[font])}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="note-design-row">
                              <span className="note-design-label">{t("Ink")}</span>
                              <div className="note-design-options">
                                {noteInks.map(ink => (
                                  <button type="button" key={ink} className={`ink-dot ink-dot-${ink}`} aria-pressed={noteStyle.ink === ink} aria-label={t("{0} ink", { 0: t(inkLabels[ink]) })} title={t(inkLabels[ink])} onClick={() => styleNote({ ink })}>
                                    {ink === "auto" ? t("Auto") : null}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="note-design-row">
                              <span className="note-design-label">{t("Layout")}</span>
                              <div className="note-design-options">
                                {noteAligns.map(align => {
                                  const Icon = alignIcons[align];
                                  return (
                                    <button type="button" key={align} className="icon-chip" aria-pressed={noteStyle.align === align} aria-label={t("Align {0}", { 0: align })} title={t("Align {0}", { 0: align })} onClick={() => styleNote({ align })}>
                                      <Icon size={14} strokeWidth={1.8} />
                                    </button>
                                  );
                                })}
                                <span className="note-design-divider" aria-hidden="true" />
                                {noteSizes.map(size => (
                                  <button type="button" key={size} className="icon-chip" aria-pressed={noteStyle.size === size} aria-label={t("{0} text", { 0: t(sizeLabels[size]) })} title={t("{0} text", { 0: t(sizeLabels[size]) })} onClick={() => styleNote({ size })}>
                                    {size.toUpperCase()}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        </ComposerSection>
                      </div>
                    </div>}
                    {step === PHOTOS_STEP && (
                      <CollageStep photos={localPhotos} setPhotos={setLocalPhotos} layout={collageLayout} setLayout={setCollageLayout} wordsLayout={spec.collage?.layout}
                        limit={photoLimit} signedIn={Boolean(user) || devModeActive} hasPass={hasPhotoPass} onView={viewStudioPhoto}
                        driveReady={driveReady} setDriveReady={setDriveReady} stepLabel="STEP 03" headingRef={stepHeading} />
                    )}
                    {step === WRAP_STEP && <div className="form-step">
                      <p className="step-kicker">{t("STEP 0")}{WRAP_STEP + 1} {t("· WRAP & SEND")}</p><h3 ref={stepHeading} tabIndex={-1}>{t("From")}{" "}{from.trim() || t("you")} {t("to")}{" "}{to.trim() || t("them")}.</h3><p className="step-description">{t("Wrap your gift to create its shareable link right away, or optionally pre-fill an email draft below.")}</p>
                      <div className="delivery-note">
                        <CreditCard size={19} strokeWidth={1.4} />
                        <p>
                          {devModeActive
                            ? t("Creator / VIP Bypass is active — your tracked gift link & Gmail send will unlock and copy for free.")
                            : noteOverPass ? noteTooLongMessage(noteWords, wordLimit)
                              : account?.canSend ? t("Sending is on: {0} · {1}.", { 0: accessLabel(account).toLowerCase(), 1: describeSends(account) })
                                : account ? sendBlockedMessage(account, Date.now(), t)
                                  : t("Sign in to send. {0}", { 0: sendCostLine(t, pricing) })}
                          <span>
                            {devModeActive
                              ? t("You can toggle Creator Bypass off anytime in the top bar or inside the checkout modal.")
                              : account?.canSend ? t("Your link is created and copied the moment you wrap it, and stays open for {0}.", { 0: account.giftDays === 1 ? t("1 day") : t("{0} days", { 0: account.giftDays }) })
                                : t("Wrapping saves your gift. Its link is created and copied as soon as you can send.")}
                          </span>
                        </p>
                      </div>
                      {withPhotos && localPhotos.length > 0 && (
                        <div className="delivery-note">
                          <Images size={19} strokeWidth={1.4} />
                          <p>
                            {localPhotos.every(p => p.saved) ? (localPhotos.length === 1 ? t("Your photo is ready to go with the gift.") : t("Your {0} photos are ready to go with the gift.", { 0: localPhotos.length })) : (localPhotos.length === 1 ? t("Your photo will be saved to your Google Drive, in “Aphrodite gifts”, when you wrap the gift.") : t("Your {0} photos will be saved to your Google Drive, in “Aphrodite gifts”, when you wrap the gift.", { 0: localPhotos.length }))}
                            <span>{t(collageLabels[layoutUsed].name)} {t("· they’re shown from your Drive, and only to people with the gift’s link.")}</span>
                          </p>
                        </div>
                      )}
                      {song && (
                        <div className="delivery-note">
                          <Music2 size={19} strokeWidth={1.4} />
                          <p>
                            {song.kind === "youtube" ? t("Your song plays from YouTube when they open the gift.") : song.saved ? t("Your song is ready to go with the gift.") : t("Your song will be saved to your Google Drive, in “Aphrodite gifts”, when you wrap the gift.")}
                            <span>{song.kind === "youtube" ? song.title || t("YouTube song") : song.name || t("Your song")}</span>
                          </p>
                        </div>
                      )}
                      <div className="composer-accordions">
                        <ComposerSection
                          title={t("Pre-fill email draft")}
                          icon={<Mail size={14} strokeWidth={1.8} />}
                          summary={(senderEmail.trim() || recipientEmail.trim()) ? t("Added") : t("Optional")}
                          hasValue={Boolean(senderEmail.trim() || recipientEmail.trim())}
                        >
                          <p className="composer-section-hint">{t("Add optional emails if you want a ready-to-send Gmail or Mail draft after wrapping.")}</p>
                          <label className="input-label"><span className="label-row">{t("Your email")}{" "}<small className="optional-tag">{t("Optional")}</small></span><input type="email" autoComplete="email" maxLength={254} value={senderEmail} onChange={event => setSenderEmail(event.target.value)} placeholder={t("you@example.com")} /></label>
                          <label className="input-label"><span className="label-row">{t("Their email")}{" "}<small className="optional-tag">{t("Optional")}</small></span><input type="email" autoComplete="off" maxLength={254} value={recipientEmail} onChange={event => setRecipientEmail(event.target.value)} placeholder={t("someone.special@example.com")} /></label>
                        </ComposerSection>
                      </div>
                      <button type="button" className="preview-button" onClick={() => setPreview("personal")}><Play size={13} /> {t("Preview how they will unwrap your flowers")}{withPhotos && localPhotos.length ? t(", photos") : ""} {t("&")}{" "}{t(noteName)} <ArrowRight size={14} /></button>
                    </div>}
                  </div>
                  <div className="composer-footer">
                    {error && !wrapped && <p className="form-error" role="alert">{error}</p>}
                    <div className="form-actions">{step > 0 && <button type="button" className="back-button" onClick={() => goToStep(step - 1)} aria-label={t("Previous step")}><ArrowLeft size={18} /></button>}<button className="primary-button" type="submit" disabled={wrapping} aria-busy={wrapping}>{savingPhotos ? t("Saving photos to your Drive… {0}/{1}", { 0: savingPhotos.done, 1: savingPhotos.total }) : savingSong ? t("Saving your song to your Drive…") : wrapping ? t("Saving your gift…") : step === 0 ? t("Next: Write your {0}", { 0: noteName }) : step === 1 ? (withPhotos ? t("Next: Add your photos") : t("Next: Wrap your gift")) : step === PHOTOS_STEP ? t("Next: Wrap your gift") : editingTxId ? (editingStatus === "unlocked" ? t("Save changes to my gift") : t("Save & finish unlocking")) : devModeActive ? t("Wrap my love gift (Dev Free)") : user ? t("Wrap & send my gift") : t("Wrap my gift & sign in to send")}<ArrowRight size={16} /></button></div>
                    <p className="composer-footnote">{step === WRAP_STEP ? t("{0} via Card · Apple Pay · Google Pay · Alipay · PayPal · GCash · Maya · QR Ph.", { 0: FREE_GIFT_ENABLED ? t("First gift free, then passes") : t("Passes") }) : t("Free to design in 3D · {0}", { 0: sendCostLine(t, pricing) })}</p>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </section>

        <section className="how-section page-width" id="how" aria-labelledby="how-title">
          <div className="how-heading"><p className="eyebrow">{t("FLOWERS & A LOVE NOTE")}</p><h2 id="how-title">{t("It starts with a thought.")}<br /><em>{t("It ends with your words.")}</em></h2></div>
          <ol className="how-steps">
            <li><span className="step-number">01</span><h3>{t("Dream up their 3D scene")}</h3><p>{t("Combine any flowers, colors, setting, sky, and creatures. Watch it grow in real time for free.")}</p></li>
            <li><span className="step-number">02</span><h3>{t("Write your love note")}</h3><p>{t("Pair your flowers with a heartfelt letter. Start from an occasion or write every word yourself.")}</p></li>
            <li><span className="step-number">03</span><h3>{t("Sign in & send")}</h3><p>{FREE_GIFT_ENABLED ? t("Your first gift is on us. After that, a pass from ${0} lets you send more, with links that stay open longer.", { 0: pricing.usd.month }) : t("Choose a pass from ${0} and send your gift, with a link that stays open for days.", { 0: pricing.usd.month })}</p></li>
          </ol>
        </section>

        <section className="pricing-section page-width" id="pricing" aria-labelledby="pricing-title">
          <div className="pricing-heading">
            <p className="eyebrow">
              {pricing.sale.active
                ? <span className="pricing-sale-eyebrow"><Sparkles size={12} strokeWidth={2} aria-hidden="true" /> CHRISTMAS SALE · UP TO {Math.max(...timedPlanIds.map(id => planSalePct(id, pricing.usd, pricing.regularUsd)))}% OFF</span>
                : t("SIMPLE PRICING")}
            </p>
            {FREE_GIFT_ENABLED ? (
              <>
                <h2 id="pricing-title">{t("Your first gift is free.")}<br /><em>{t("Then keep the love going.")}</em></h2>
                <p>{t("Designing is always free. Sign in for one free gift per account. Its link stays open for")}{" "}{TRIAL.giftDays} {t("days from sending. After that one gift, choose a pass from $")}{pricing.usd.month}{pricing.local && <> {t("or")}{" "}{pricing.local.prices.month}</>} {t("to send more. Bigger passes keep links open for up to")}{" "}{LONGEST_GIFT_DAYS} {t("days. No subscriptions, nothing renews by itself.")}</p>
              </>
            ) : (
              <>
                <h2 id="pricing-title">{t("Choose your pass.")}<br /><em>{pricing.sale.active ? "Holiday prices are live." : t("Keep the love going.")}</em></h2>
                {/* (On a phone, the short version: each pass card below says the rest.) */}
                <p>
                  <span className="pricing-intro-long">
                    {t("Designing is always free. To send a gift, choose a pass from ")}{pricing.sale.active && <><s className="price-strike">${pricing.regularUsd.month}</s>{" "}</>}<strong>${pricing.usd.month}</strong>{pricing.local && <> {t("or")}{" "}{pricing.sale.active && <><s className="price-strike">{pricing.local.regularPrices.month}</s>{" "}</>}<strong>{pricing.local.prices.month}</strong></>}{t(", with room for")}{" "}{formatWords(PLANS.month.words)} {t("words in every note. Bigger passes hold up to")}{" "}{formatWords(MESSAGE_WORDS_MAX)} {t("words and keep links open for up to")}{" "}{LONGEST_GIFT_DAYS} {t("days. No subscriptions, nothing renews by itself.")}
                  </span>
                  <span className="pricing-intro-short">
                    {t("Designing is always free. Pay once to send, from ")}{pricing.sale.active && <><s className="price-strike">${pricing.regularUsd.month}</s>{" "}</>}<strong>${pricing.usd.month}</strong>{pricing.local && <> {t("or")}{" "}{pricing.sale.active && <><s className="price-strike">{pricing.local.regularPrices.month}</s>{" "}</>}<strong>{pricing.local.prices.month}</strong></>}{t(". No subscriptions.")}
                  </span>
                </p>
              </>
            )}
          </div>
          <div className="pricing-body">
            {FREE_GIFT_ENABLED && (
              <div className="trial-card">
                <span className="plan-card-label">{t("Your first gift")}</span>
                <strong className="plan-card-price">{t("Free")}</strong>
                <span className="plan-card-note">{describeLimits(TRIAL)} {t("· once per account")}</span>
                {user
                  ? <p className="trial-card-status">{accessLabel(account) || t("Signed in")}</p>
                  : <button type="button" className="secondary-button" onClick={() => openSignIn()}>{t("Sign in & start free")}</button>}
              </div>
            )}
            <PlanCards value={pricingPlan} onChange={setPricingPlan} />
            <button type="button" className="primary-button pricing-cta" onClick={() => openPlans(pricingPlan)}>
              {pricingPlan === "lifetime" ? t("Become a lifetime supporter") : t("Get the {0} pass", { 0: t(PLANS[pricingPlan].label) })}
              {" · "}
              {pricing.sale.active && planSalePct(pricingPlan, pricing.usd, pricing.regularUsd) > 0 && <s className="pricing-cta-strike">${pricing.regularUsd[pricingPlan]}</s>}
              {" "}${pricing.usd[pricingPlan]}
              <ArrowRight size={16} />
            </button>
            <details className="support-note">
              <summary><Heart size={15} strokeWidth={1.6} aria-hidden="true" /><strong>{t("Aphrodite is a small, independent project.")}</strong><span className="support-note-more">{t("Why passes?")}<ChevronDown size={14} aria-hidden="true" /></span></summary>
              <p>{t("Growing your flowers and keeping your links open costs real money in servers every month. Every pass is really a donation that keeps the site alive for everyone, and the lifetime pass most of all. If Aphrodite made someone smile, thank you for helping it stay.")}</p>
            </details>
          </div>
        </section>

        <section className="faq-section page-width" id="faq" aria-labelledby="faq-title">
          <div>
            <p className="eyebrow">{t("GOOD TO KNOW")}</p>
            <h2 id="faq-title">{t("Sending digital flowers,")}{" "}<em>{t("answered.")}</em></h2>
          </div>
          <div className="faq-list">
            {faqs.map(faq => (
              <details key={faq.question}>
                <summary>{t(faq.question)}<ChevronDown size={16} strokeWidth={1.6} aria-hidden="true" /></summary>
                <p>{t(faq.question === COST_QUESTION ? costAnswer(pricing) : faq.answer)}</p>
              </details>
            ))}
          </div>
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: homeSchema() }} />
        </section>

        <section className="closing-note page-width"><Heart size={22} strokeWidth={1} /><p>{t("You don’t need a reason.")}<br /><em>{t("Just someone.")}</em></p><a href="#create" onClick={jumpToStudio}>{t("Send a little love")}{" "}<ArrowRight size={15} /></a></section>
      </main>
      <footer className="site-footer page-width">
        <div className="footer-top">
          <div className="footer-brand">
            <a className="footer-wordmark" href="/" translate="no">{t("aphrodite.")}</a>
            <p>{t("For the people who make life beautiful.")}</p>
          </div>
          <nav aria-label={t("Footer")}>
            <Link href={HUB_PATH}>{t("Occasions")}</Link>
            <Link href={MEANINGS_PATH}>{t("Flower meanings")}</Link>
            <Link href="/refund-policy">Return, Refund, and Cancellation Policy</Link>
            <Link href="/terms">Terms and Conditions</Link>
            <Link href="/privacy">Privacy Policy</Link>
            <Link href="/data-deletion">{t("Data deletion")}</Link>
          </nav>
        </div>
        <div className="footer-compliance">
          <span>&copy; 2026 Aphrodite</span>
          <span className="footer-sep" aria-hidden="true">&middot;</span>
          <address>PMS Bldg Brgy 186 Tala, Caloocan City, Philippines, NCR</address>
          <span className="footer-sep" aria-hidden="true">&middot;</span>
          <a href="mailto:mythicalxenon12@gmail.com">mythicalxenon12@gmail.com</a>
        </div>
        <p className="footer-credits">
          {t("3D models:")}{" "}{modelCredits.map((m, i) => <span key={m.title}>{i > 0 && (i === modelCredits.length - 1 ? t(" and ") : ", ")}“<a href={m.url} target="_blank" rel="noopener noreferrer">{m.title}</a>{t("” by")}{" "}<a href={m.authorUrl} target="_blank" rel="noopener noreferrer">{m.author}</a></span>)}{t(", licensed")}{" "}<a href={LICENSE.url} target="_blank" rel="noopener noreferrer">{LICENSE.name}</a> {t("and optimized for the web.")}{" "}{TRADEMARKS}
        </p>
      </footer>

      {viewing && <PhotoViewer photos={viewing.photos} start={viewing.index} onClose={() => setViewing(null)} />}
      <Dialog open={preview !== null} onOpenChange={open => { if (!open) { setPreview(null); setPreviewExpanded(false); } }}><DialogContent className={previewExpanded ? "gift-dialog is-expanded inset-0 top-0 left-0 translate-x-0 translate-y-0" : "gift-dialog"}><DialogTitle className="sr-only">{preview === "example" ? t("An example love gift") : t("Preview your love gift")}</DialogTitle><DialogDescription className="sr-only">{t("Open the gift to see the flowers and personal note.")}</DialogDescription><GiftReveal data={preview === "example" ? exampleGift : data} motion={motion} photos={preview === "personal" && withPhotos && shownPhotos.length ? { layout: layoutUsed, photos: shownPhotos } : undefined} music={preview === "personal" ? previewSong : undefined} onExpandedChange={setPreviewExpanded} /></DialogContent></Dialog>
      <PromptIdeas open={ideasOpen} onOpenChange={setIdeasOpen} onPick={text => { growNow(text); setIdeasOpen(false); }} />

      <Dialog open={wrapped} onOpenChange={setWrapped}>
        <DialogContent className="share-dialog">
          {!paymentUnlocked ? (
            <>
              <div className="share-seal is-locked"><Lock size={24} strokeWidth={1.5} /></div>
              <p className="eyebrow">{t("ONE LAST STEP")}</p>
              <DialogTitle>{t("Send {0}’s bloom & note", { 0: to.trim() || t("their") })}</DialogTitle>
              <DialogDescription>
                {devModeActive ? t("Unlocking with your creator passcode…")
                  : user === null ? t("Sign in to send it. {0}", { 0: sendCostLine(t, pricing) })
                    : !account ? t("Checking your account…")
                      : noteOverPass ? t("{0} Your gift is saved and sends as soon as you can.", { 0: noteTooLongMessage(noteWords, wordLimit) })
                        : account.canSend ? t("Sending with your {0}…", { 0: account.source === "pass" ? t("pass") : t("free gift") })
                          : t("{0} Your gift is saved and sends as soon as you can.", { 0: sendBlockedMessage(account, Date.now(), t) })}
              </DialogDescription>

              <div className="locked-gift-preview" aria-label={t("Gift summary")}>
                <div className="locked-gift-row">
                  <span>{t("Love Note & 3D Scene")}</span>
                  <strong>{t("For")}{" "}{to.trim() || t("them")} · {scene.title}</strong>
                </div>
              </div>

              {!devModeActive && user === null && <SignInButtons />}
              {!devModeActive && user && account && (!account.canSend || noteOverPass) && account.tier !== "lifetime" && <PassCheckout initialPlan={planForWords(noteWords)} onPurchased={() => { /* the gift sends as the account updates */ }} beforeRedirect={savePendingGift} />}

              {paymentError && <p className="form-error" role="alert">{paymentError}</p>}

              <div className="dev-bypass-footer">
                {!devCodeOpen ? (
                  <button type="button" className="dev-code-trigger" onClick={() => { setDevCodeOpen(true); setPaymentError(""); }}>
                    <KeyRound size={12} /> {t("Creator / VIP Passcode?")}
                  </button>
                ) : (
                  <form className="dev-code-form" onSubmit={applyDevCode}>
                    <input
                      type="password"
                      value={devCodeInput}
                      onChange={e => { setDevCodeInput(e.target.value); setPaymentError(""); }}
                      placeholder={t("Enter creator passcode…")}
                      aria-label={t("Creator or VIP passcode")}
                    />
                    <button type="submit" className="secondary-button" disabled={paymentSubmitting}>{t("Unlock")}</button>
                  </form>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="share-seal"><Heart size={25} strokeWidth={1.3} /></div>
              <div className="unlocked-banner">
                <ShieldCheck size={14} />
                <span>
                  {devModeActive
                    ? t("Creator VIP Bypass Active · Unlocked & Synced")
                    : t("Sent with your {0} · Unlocked", { 0: verifiedRefId.startsWith("pass-") ? t("pass") : verifiedRefId.startsWith("trial-") ? t("free gift") : t("payment") })}
                </span>
                {devModeActive && (
                  <button type="button" className="dev-relock-link" onClick={disableDevBypass}>
                    {t("Test Paywall")}
                  </button>
                )}
              </div>

              {autoCopiedNotice && (
                <div className="auto-copied-banner" role="status">
                  <Check size={14} />
                  <span>{t("Gift link copied to your clipboard!")}</span>
                </div>
              )}

              <p className="eyebrow">{t("A LITTLE PIECE OF YOUR HEART")}</p>
              <DialogTitle>{t("All wrapped up for")}{" "}{to.trim()}.</DialogTitle>
              <DialogDescription>
                {emailDraft
                  ? t("Your gift link is ready! Send it via Gmail, your email app, or paste the copied link directly.")
                  : t("Your gift link is already copied — paste it into Messenger, iMessage, WhatsApp, Instagram, or Gmail.")}
              </DialogDescription>

              {emailDraft && <div className="email-summary"><span>{t("To")}{" "}<strong>{recipientEmail.trim()}</strong></span><span>{t("Reply contact")}{" "}<strong>{senderEmail.trim()}</strong></span></div>}
              {localLink && <p className="local-link-note">{t("This is a local preview. Use your deployed Vercel URL so your recipient can open their gift on another device.")}</p>}
              <label className="input-label share-link-label">{t("Short gift link")}<input readOnly value={link} onFocus={event => event.target.select()} /></label>
              <button type="button" className="primary-button" onClick={copyLink}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? t("Recipient URL copied!") : t("Copy recipient URL")}</button>
              <div className="share-divider"><span>{t("or send via email")}</span></div>
              <div className="share-email-actions">
                <a className="secondary-button" href={gmailDraft} target="_blank" rel="noopener noreferrer">
                  <Mail size={16} /> {t("Open in Gmail")}{" "}<ExternalLink size={13} />
                </a>
                {emailDraft && (
                  <a className="secondary-button" href={emailDraft}>
                    <Mail size={16} /> {t("Open Mail App")}{" "}<ArrowRight size={14} />
                  </a>
                )}
              </div>
              <div className="share-divider"><span>{t("keep a forever copy")}</span></div>
              <div className="keepsake-actions is-share">
                <button type="button" className="keepsake-btn is-primary" disabled={savingShareKeepsake !== null} onClick={() => downloadWrappedKeepsake("png")}>
                  {shareKeepsakeDone === "png" ? <Check size={14} /> : <Download size={14} />}
                  <span>{savingShareKeepsake === "png" ? t("Saving card…") : shareKeepsakeDone === "png" ? t("Saved!") : t("Download keepsake (PNG)")}</span>
                </button>
                <button type="button" className="keepsake-btn" disabled={savingShareKeepsake !== null} onClick={() => downloadWrappedKeepsake("html")}>
                  {shareKeepsakeDone === "html" ? <Check size={14} /> : <FileText size={14} />}
                  <span>{savingShareKeepsake === "html" ? t("Saving 3D gift…") : shareKeepsakeDone === "html" ? t("Saved!") : t("Save 3D gift (.html)")}</span>
                </button>
              </div>
              <p className="share-note">{t("When")}{" "}{to.trim() || t("your recipient")} {t("opens this link, your 3D flowers & love note are revealed.")}{realtimeRecord?.expiresAt ? <> {t("The link stays open until")}{" "}<strong>{new Date(realtimeRecord.expiresAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</strong>{t(", then the gift is deleted (downloaded keepsakes stay yours forever).")} </> : null}</p>
              {!devModeActive && account?.tier === "trial" && realtimeRecord?.expiresAt && (
                <div className="keep-open-card">
                  <Clock3 size={16} aria-hidden="true" />
                  <div>
                    <p><strong>{t("This link closes")}{" "}{describeWait(realtimeRecord.expiresAt)}.</strong> {t("Get a pass before then and this gift stays open for up to")}{" "}{LONGEST_GIFT_DAYS} {t("days, so")}{" "}{to.trim() || t("they")} {t("can open it again and again. You’ll be able to send more gifts too.")}</p>
                    <button type="button" className="primary-button" onClick={() => { setWrapped(false); openPlans("year"); }}>{t("Keep it open longer · from $")}{pricing.usd.month} <ArrowRight size={15} /></button>
                  </div>
                </div>
              )}
              {error && <p className="form-error" role="alert">{error}</p>}
              <span className="sr-only" role="status">{copied ? t("Gift link copied to clipboard.") : ""}</span>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
