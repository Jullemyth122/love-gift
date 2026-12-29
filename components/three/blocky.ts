// Blocky characters: our own pixel-art people, a boy and a girl, built in code from boxes the way voxel games draw
// them. Square heads with 8×8 pixel faces, a box body, block arms and legs on pivots, and a second, slightly larger
// "outer layer" for hair, hats and helmets, with the gaps left see-through. Every skin is our own design, painted pixel
// by pixel below: the boy in a hoodie with headphones, as a gardener, or as a knight; the girl in a flower dress with a
// flower crown, as an artist in a beret, or as an astronaut. And cute costumes of our own: a bunny-ear hoodie, a
// floppy-eared puppy hoodie, a little devil hoodie, a bear hoodie, a frog hoodie, a strawberry dress, starry pajamas with
// a nightcap, and a witch with a pointed hat and a cape.
//
// They stand beside the flowers holding one blocky flower in the scene's color, breathe, look round at you, a butterfly,
// the flowers or each other, wave now and then, and give a happy little hop.
import * as THREE from "three";
import { smooth } from "./flora";
import type { Critter } from "./creatures";

export type BlockyBody = "boy" | "girl";
export const blockySkins = ["hoodie", "gardener", "knight", "flower-dress", "artist", "astronaut", "bunny", "puppy", "devil", "bear", "frog", "strawberry", "pajamas", "witch"] as const;
export type BlockySkin = (typeof blockySkins)[number];
/** Who wears each skin (the girl's arms are a pixel slimmer). */
export const skinBody: Record<BlockySkin, BlockyBody> = {
  hoodie: "boy", gardener: "boy", knight: "boy", "flower-dress": "girl", artist: "girl", astronaut: "girl",
  bunny: "girl", puppy: "boy", devil: "girl", bear: "boy", frog: "boy", strawberry: "girl", pajamas: "boy", witch: "girl",
};

/** Height in scene units: as tall as the snowman and a bit, so they read as people beside giant flowers. */
export const BLOCKY_HEIGHT = 1.12;
const PX = BLOCKY_HEIGHT / 32;

/* ---------- Pixels ---------- */

type RGBA = [number, number, number, number];
const CLEAR: RGBA = [0, 0, 0, 0];
const hex = (h: string, a = 255): RGBA => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), a];
/** A small, fixed variation per pixel, so a flat color reads as cloth or skin rather than plastic. */
function grain(c: RGBA, x: number, y: number, salt: number, amount = 0.05): RGBA {
  if (!c[3]) return c;
  const n = Math.sin((x * 12.9898 + y * 78.233 + salt * 37.719) * 0.731) * 43758.5453;
  const k = 1 + ((n - Math.floor(n)) - 0.5) * 2 * amount;
  return [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k), c[3]];
}

type Face = "front" | "back" | "left" | "right" | "top" | "bottom";
/** A face's color at (x, y) in pixels, x from the left and y from the top as you look at that face from outside. */
type Painter = (face: Face, x: number, y: number, w: number, h: number) => RGBA;
/** The parts every body has, the riders some skins add (hat layer, skirt, brim, plume), and any extra pieces of their own. */
type Part = string;

/* ---------- Skins ---------- */

type FaceSpec = { skin: string; hair: string; eye: string; brow?: string; lashes?: boolean; blush?: boolean; mouth?: string; hairFront: (x: number, y: number) => boolean };
type FacePainter = Painter & { faceSpec?: FaceSpec };

/** An extra piece a skin adds (ears, horns, a hat's cone, a cape): its box in pixels, where on its host it sits, tilted. */
type Extra = { part: string; host: "head" | "body"; size: [number, number, number]; centre: [number, number, number]; tilt?: [number, number, number] };
type Skin = { body: BlockyBody; parts: Partial<Record<Part, FacePainter>>; extras?: Extra[] };

/** The face shared by every skin: warm friendly eyes, soft brows, subtle nose, gentle smile. Also carries `faceSpec` for the crisp 16×16 animated face overlay. */
function face(f: FaceSpec): FacePainter {
  const skin = hex(f.skin), hair = hex(f.hair), shade = hex(f.skin).map((v, i) => (i < 3 ? v * 0.92 : v)) as RGBA;
  const painter: FacePainter = (side, x, y, w, h) => {
    if (side === "top") return hair;
    if (side === "bottom") return skin;
    if (side === "back") return y < h - 1 ? hair : skin;
    if (side === "left" || side === "right") {
      // Hair over the top and back half; an ear in the middle.
      const backward = side === "left" ? x : w - 1 - x; // 0 at the front edge
      if (y < 3 || backward > 4 || (backward > 2 && y < 6)) return hair;
      if (backward === 3 && (y === 4 || y === 5)) return shade;
      return skin;
    }
    if (f.hairFront(x, y)) return hair;
    if (y === 4) {
      if (x === 1 || x === 6) return hex("#f9f9f6");
      if (x === 2 || x === 5) return hex(f.eye);
    }
    if (y === 6 && (x === 3 || x === 4)) return hex(f.mouth ?? "#a66256");
    return skin;
  };
  painter.faceSpec = f;
  return painter;
}

/** Plain or patterned box faces: one color, with optional rows and pixels painted over it. */
const fill = (c: string, over?: (face: Face, x: number, y: number, w: number, h: number) => string | null): Painter =>
  (face, x, y, w, h) => { const o = over?.(face, x, y, w, h); return o === "clear" ? CLEAR : hex(o ?? c); };

/** A hood pulled up: its color over the top, back and sides, open round the face, with a trim round the opening. */
const hood = (c: string, trim = c): Painter => (side, x, y, w, h) => {
  if (side === "bottom") return CLEAR;
  if (side === "front") return y <= 1 ? hex(y === 1 ? trim : c) : (x === 0 || x === w - 1) && y < h - 1 ? hex(trim) : CLEAR;
  return hex(c);
};
/** A hoodie: its color, a front pocket and a darker hem, with a belly patch or an emblem painted over. */
const hoodie = (c: string, dark: string, over?: (x: number, y: number) => string | null) => fill(c, (side, x, y) => {
  if (side === "front") { const o = over?.(x, y); if (o) return o; if (y >= 7 && y <= 9 && x >= 2 && x <= 5) return dark; }
  return y >= 11 ? dark : null;
});
/** A sleeve with a cuff, and the hand. */
const sleeve = (c: string, cuff: string, skin: string) => fill(c, (_, __, y) => (y === 9 ? cuff : y >= 10 ? skin : null));
/** Legs in their color, shoes (and socks) at the bottom. */
const legs = (c: string, shoe: string, sock?: string) => fill(c, (_, __, y) => (y >= 10 ? shoe : sock && y === 9 ? sock : null));
/** A pixel heart on a front: two lobes narrowing to a point. */
const heart = (x: number, y: number) => (y === 3 && (x === 1 || x === 2 || x === 5 || x === 6)) || (y === 4 && x >= 1 && x <= 6) || (y === 5 && x >= 2 && x <= 5) || (y === 6 && (x === 3 || x === 4));

function skinFor(name: BlockySkin): Skin {
  switch (name) {
    case "hoodie": {
      const red = "#c8343c", dark = "#9e2630", jeans = "#2f4a7a";
      return {
        body: "boy",
        parts: {
          head: face({ skin: "#e9b48f", hair: "#4a2e1f", eye: "#2f6fb5", hairFront: (x, y) => y < 2 || (y === 2 && (x < 3 || x === 7)) }),
          // Headphones: a band over the top, round cups over the ears.
          hat: (side, x, y, w) => {
            if (side === "top") return x === 3 || x === 4 ? hex("#1f2329") : CLEAR;
            if (side === "left" || side === "right") {
              const back = side === "left" ? x : w - 1 - x;
              if (y < 3 && (back === 4)) return hex("#1f2329");
              if (y >= 3 && y <= 6 && back >= 3 && back <= 6) return (y === 3 || y === 6 || back === 3 || back === 6) ? hex("#1f2329") : hex("#39c6d4");
            }
            return CLEAR;
          },
          body: fill(red, (side, x, y) => {
            if (side === "front") {
              if (y === 0 && x >= 2 && x <= 5) return dark;
              if ((x === 2 || x === 5) && y >= 1 && y <= 3) return "#f2f2f2"; // the hood's drawstrings
              if (y >= 7 && y <= 9 && x >= 1 && x <= 6) return y === 7 ? "#b02b35" : dark;
            }
            if (side === "back" && y <= 3 && x >= 1 && x <= 6) return dark;
            if (y >= 11) return dark;
            return null;
          }),
          armR: fill(red, (_, __, y) => (y === 9 ? dark : y >= 10 ? "#e9b48f" : null)),
          armL: fill(red, (_, __, y) => (y === 9 ? dark : y >= 10 ? "#e9b48f" : null)),
          legR: fill(jeans, (side, x, y) => (y === 11 ? "#8c9096" : y >= 9 ? "#f4f4f2" : side === "front" && x === 3 ? "#26406b" : null)),
          legL: fill(jeans, (side, x, y) => (y === 11 ? "#8c9096" : y >= 9 ? "#f4f4f2" : side === "front" && x === 0 ? "#26406b" : null)),
        },
      };
    }
    case "gardener": {
      const green = "#4f8a3c", straw = "#e3be62";
      const tee = (y: number) => (y <= 3 ? "#f4f2ec" : "#e2a77e");
      return {
        body: "boy",
        parts: {
          head: face({ skin: "#e2a77e", hair: "#c99a4a", eye: "#3f7a3a", brow: "#9c7434", hairFront: (x, y) => y < 2 || (y === 2 && x !== 3 && x !== 4 && x !== 5) }),
          // A straw hat: the crown over the head (a red band round it), the brim its own box.
          hat: (side, x, y) => {
            if (side === "top") return (x + y) % 3 === 0 ? hex("#c9a24a") : hex(straw);
            if (side === "bottom") return CLEAR;
            if (y <= 1) return (x + y) % 3 === 0 ? hex("#c9a24a") : hex(straw);
            if (y === 2) return hex("#c0392b");
            return CLEAR;
          },
          brim: (side, x, y) => (side === "bottom" ? hex("#b8933f") : (x * 7 + y * 3) % 5 === 0 ? hex("#c9a24a") : hex(straw)),
          body: fill(green, (side, x, y) => {
            if (side === "front") {
              if (y <= 2) return x === 1 || x === 2 || x === 5 || x === 6 ? green : "#f4f2ec";
              if (y === 3 && (x === 1 || x === 6)) return "#f2c14e";
              if (y >= 5 && y <= 7 && x >= 2 && x <= 5) return y === 5 ? "#3d7030" : "#447a35";
            }
            if (side === "back" && y <= 2) return x === 2 || x === 5 ? green : "#f4f2ec";
            if ((side === "left" || side === "right") && y <= 2) return "#f4f2ec";
            return null;
          }),
          armR: fill("#e2a77e", (_, __, y) => tee(y)),
          armL: fill("#e2a77e", (_, __, y) => tee(y)),
          legR: fill(green, (_, __, y) => (y >= 10 ? "#6b4226" : y === 9 ? "#56351e" : null)),
          legL: fill(green, (_, __, y) => (y >= 10 ? "#6b4226" : y === 9 ? "#56351e" : null)),
        },
      };
    }
    case "knight": {
      const steel = "#b8c0c8", dark = "#7d8791", blue = "#2c4f9e";
      const plate = (_: Face, x: number, y: number) => ((x + y * 2) % 7 === 0 ? "#d7dde3" : null);
      return {
        body: "boy",
        parts: {
          head: face({ skin: "#d9a07a", hair: "#2b2220", eye: "#5a3a22", hairFront: (x, y) => y < 2 }),
          // An open-faced helmet: crown, cheek guards and a nose bar, with rivets.
          hat: (side, x, y, w, h) => {
            if (side === "bottom") return CLEAR;
            if (side === "top") return x === 4 ? hex(dark) : hex(steel);
            if (side === "front") {
              if (y <= 2) return y === 2 && (x === 1 || x === 6) ? hex(dark) : hex(steel);
              if (x === 0 || x === 7) return hex(steel);
              if ((x === 3 || x === 4) && y === 3) return hex(dark);
              return CLEAR;
            }
            return y === h - 1 ? hex(dark) : x === w - 1 && side !== "back" ? hex(dark) : hex(steel);
          },
          plume: fill("#c0392b", (_, x, y) => ((x + y) % 2 ? "#e0533e" : null)),
          body: fill(steel, (side, x, y) => {
            if (side === "front") {
              if (y === 8) return "#6b4226";
              if (y >= 1 && x >= 1 && x <= 6) {
                // A heart on the tabard: two lobes, then narrowing to a point.
                const heart = (y === 3 && (x === 1 || x === 2 || x === 5 || x === 6)) || (y === 4 && x >= 1 && x <= 6) || (y === 5 && x >= 2 && x <= 5) || (y === 6 && (x === 3 || x === 4));
                return heart ? "#f06292" : blue;
              }
            }
            if (side === "back" && y >= 1 && y <= 10 && x >= 1 && x <= 6) return y === 8 ? "#6b4226" : blue;
            return plate(side, x, y);
          }),
          armR: fill(steel, (side, x, y) => (y === 5 ? dark : y >= 10 ? "#5d666f" : plate(side, x, y))),
          armL: fill(steel, (side, x, y) => (y === 5 ? dark : y >= 10 ? "#5d666f" : plate(side, x, y))),
          legR: fill(steel, (side, x, y) => (y === 5 ? dark : y >= 10 ? "#4a525a" : plate(side, x, y))),
          legL: fill(steel, (side, x, y) => (y === 5 ? dark : y >= 10 ? "#4a525a" : plate(side, x, y))),
        },
      };
    }
    case "flower-dress": {
      const pink = "#f08fb0", deep = "#d9688f", hair = "#8a3b24", skin = "#f1c4a5";
      const dots = (x: number, y: number) => (x * 3 + y * 5) % 7 === 0;
      return {
        body: "girl",
        parts: {
          head: face({ skin, hair, eye: "#3f8a5a", brow: "#5e2817", lashes: true, blush: true, mouth: "#c4566a", hairFront: (x, y) => y < 2 || (y === 2 && (x <= 2 || x >= 6)) || ((x === 0 || x === 7) && y < 7) }),
          // A crown of little flowers: pink and white blooms with yellow hearts among green leaves.
          hat: (side, x, y) => {
            if (side === "top" || side === "bottom") return CLEAR;
            if (y !== 1 && y !== 2) return side === "back" && y >= 3 ? hex(hair) : CLEAR;
            const k = (x + (side === "left" ? 2 : side === "right" ? 5 : side === "back" ? 3 : 0)) % 4;
            if (y === 1) return k === 1 ? hex("#ffffff") : k === 3 ? hex("#ff8fb8") : hex("#5f9e4a");
            return k === 1 || k === 3 ? hex("#f6d24a") : hex("#4c8a3c");
          },
          // Long hair falls down her back over the dress.
          body: fill(pink, (side, x, y) => {
            if (side === "back" && y <= 7) return hair;
            if (side === "front" && y === 0 && x >= 2 && x <= 5) return "#ffffff";
            if (y === 6) return deep;
            if (dots(x, y)) return "#ffffff";
            return null;
          }),
          skirt: fill(pink, (side, x, y) => (y === 4 ? deep : dots(x + 1, y) ? "#ffffff" : side === "bottom" ? "clear" : null)),
          armR: fill(skin, (_, __, y) => (y <= 2 ? (y === 2 ? deep : pink) : null)),
          armL: fill(skin, (_, __, y) => (y <= 2 ? (y === 2 ? deep : pink) : null)),
          legR: fill(skin, (_, __, y) => (y >= 10 ? "#e46a93" : y === 9 ? "#ffffff" : null)),
          legL: fill(skin, (_, __, y) => (y >= 10 ? "#e46a93" : y === 9 ? "#ffffff" : null)),
        },
      };
    }
    case "artist": {
      const sweater = "#b9a3e3", stripe = "#8f78c9", skin = "#c98e6a", hair = "#1d1a1f";
      return {
        body: "girl",
        parts: {
          head: face({ skin, hair, eye: "#4a2c1c", lashes: true, blush: true, mouth: "#a8455a", hairFront: (x, y) => y < 3 || ((x === 0 || x === 7) && y < 6) }),
          // A red beret, worn tilted: over the top and down one side, with a little nub.
          hat: (side, x, y) => {
            if (side === "top") return hex("#c73a3a");
            if (side === "bottom") return CLEAR;
            if (y === 0) return hex("#c73a3a");
            if (y === 1 && (side === "right" || (side === "front" && x <= 4) || side === "back")) return hex("#a83030");
            return CLEAR;
          },
          plume: fill("#c73a3a"),
          body: fill(sweater, (_, __, y) => (y === 3 || y === 7 ? stripe : y >= 11 ? stripe : null)),
          skirt: fill("#3f5f8f", (side, x, y) => (side === "bottom" ? "clear" : y === 0 ? "#2f4a72" : x % 3 === 0 && y > 0 ? "#4a6c9c" : null)),
          armR: fill(sweater, (_, __, y) => (y === 3 || y === 7 ? stripe : y >= 10 ? skin : null)),
          armL: fill(sweater, (_, __, y) => (y === 3 || y === 7 ? stripe : y >= 10 ? skin : null)),
          legR: fill("#26232b", (_, __, y) => (y >= 10 ? "#6b4226" : null)),
          legL: fill("#26232b", (_, __, y) => (y >= 10 ? "#6b4226" : null)),
        },
      };
    }
    case "astronaut": {
      const suit = "#f1f2f4", orange = "#f08a2c", grey = "#9aa1aa", skin = "#f0c19c";
      return {
        body: "girl",
        parts: {
          head: face({ skin, hair: "#5a3420", eye: "#3b6fb0", lashes: true, blush: true, mouth: "#c4566a", hairFront: (x, y) => y < 2 || (y === 2 && (x < 2 || x > 5)) }),
          // The helmet: a white shell round an open face, an orange stripe, a little antenna light on top.
          hat: (side, x, y, w, h) => {
            if (side === "bottom") return CLEAR;
            if (side === "top") return x === 5 && y === 3 ? hex("#ff4d4d") : hex(suit);
            if (side === "front") return y === 0 || y === h - 1 || x === 0 || x === w - 1 ? hex(y === 0 ? orange : suit) : CLEAR;
            return y === 1 ? hex(orange) : hex(suit);
          },
          body: fill(suit, (side, x, y) => {
            if (side === "front" && y >= 2 && y <= 4 && x >= 2 && x <= 5) return y === 3 && x === 2 ? "#ff4d4d" : y === 3 && x === 3 ? "#4dd06a" : y === 3 && x === 4 ? "#4d9bff" : "#5d6670";
            if (y === 7) return orange;
            if (side === "back" && y >= 1 && y <= 6 && x >= 1 && x <= 6) return grey; // the backpack
            return null;
          }),
          armR: fill(suit, (_, __, y) => (y === 8 ? orange : y >= 9 ? grey : null)),
          armL: fill(suit, (_, __, y) => (y === 8 ? orange : y >= 9 ? grey : null)),
          legR: fill(suit, (_, __, y) => (y === 5 ? grey : y >= 9 ? "#7d858f" : null)),
          legL: fill(suit, (_, __, y) => (y === 5 ? grey : y >= 9 ? "#7d858f" : null)),
        },
      };
    }
    case "bunny": {
      const pink = "#f7a8c4", deep = "#e58aad", skin = "#f6d0b5";
      const ear: Painter = (side, x, y, _w, h) => hex(side === "front" && x === 1 && y >= 1 && y < h - 1 ? "#ffc8da" : pink);
      return {
        body: "girl",
        parts: {
          head: face({ skin, hair: "#a0673f", eye: "#6a4a8a", lashes: true, blush: true, mouth: "#d0607a", hairFront: (x, y) => y < 2 || (y === 2 && (x < 2 || x > 5)) }),
          hat: hood(pink, "#ffffff"),
          earL: ear, earR: ear,
          body: hoodie(pink, deep, (x, y) => (y >= 3 && y <= 6 && x >= 2 && x <= 5 ? "#ffffff" : null)),
          skirt: fill(pink, (side, _, y) => (side === "bottom" ? "clear" : y === 4 ? "#ffffff" : null)),
          armR: sleeve(pink, deep, skin), armL: sleeve(pink, deep, skin),
          legR: legs("#ffffff", pink), legL: legs("#ffffff", pink),
        },
        extras: [
          { part: "earL", host: "head", size: [3, 7, 1], centre: [2.2, 11.8, 0], tilt: [0, 0, -0.12] },
          { part: "earR", host: "head", size: [3, 7, 1], centre: [-2.2, 11.8, 0], tilt: [0, 0, 0.12] },
        ],
      };
    }
    case "puppy": {
      const cream = "#fbf6ee", blue = "#7fbde6", skin = "#efc19c";
      const paw = (x: number, y: number) => ((y === 2 && (x === 3 || x === 4)) || (y === 3 && (x === 2 || x === 5)) || ((y === 4 || y === 5) && (x === 3 || x === 4)) ? blue : null);
      const ear = fill("#eadbc6", (_, __, y, ___, h) => (y >= h - 1 ? "#d6c2a7" : null));
      return {
        body: "boy",
        parts: {
          head: face({ skin, hair: "#7a5232", eye: "#2f5f9e", hairFront: (x, y) => y < 2 || (y === 2 && x < 3) }),
          hat: hood(cream, "#b9dcf2"),
          earL: ear, earR: ear,
          body: hoodie(cream, "#d9cbb6", paw),
          armR: sleeve(cream, "#b9dcf2", skin), armL: sleeve(cream, "#b9dcf2", skin),
          legR: legs(blue, "#ffffff"), legL: legs(blue, "#ffffff"),
        },
        extras: [
          { part: "earL", host: "head", size: [1, 6, 3], centre: [5.2, 4.6, 0.3], tilt: [0, 0, 0.14] },
          { part: "earR", host: "head", size: [1, 6, 3], centre: [-5.2, 4.6, 0.3], tilt: [0, 0, -0.14] },
        ],
      };
    }
    case "devil": {
      const black = "#26232b", purple = "#8e4fd0", skin = "#f3cdb4";
      const horn = fill(purple, (_, __, y) => (y === 0 ? "#b78af0" : null));
      return {
        body: "girl",
        parts: {
          head: face({ skin, hair: "#2b1f33", eye: "#7354c4", lashes: true, blush: true, mouth: "#bf6678", hairFront: (x, y) => y < 2 || (y === 2 && (x < 3 || x > 4)) }),
          hat: hood(black, "#7b3fa0"),
          hornL: horn, hornR: horn,
          body: hoodie(black, "#1a181e", (x, y) => (heart(x, y) ? "#ff6fae" : null)),
          skirt: fill("#7b3fa0", (side, _, y) => (side === "bottom" ? "clear" : y === 4 ? black : null)),
          armR: sleeve(black, "#7b3fa0", skin), armL: sleeve(black, "#7b3fa0", skin),
          legR: legs(black, purple), legL: legs(black, purple),
        },
        extras: [
          { part: "hornL", host: "head", size: [1, 3, 1], centre: [2.6, 9.6, 1.4], tilt: [0, 0, -0.35] },
          { part: "hornR", host: "head", size: [1, 3, 1], centre: [-2.6, 9.6, 1.4], tilt: [0, 0, 0.35] },
        ],
      };
    }
    case "bear": {
      const brown = "#8a5a35", tan = "#e0b48a", skin = "#d9a07a";
      const ear = fill(brown, (side, x, y) => (side === "front" && x === 1 && y === 1 ? tan : null));
      return {
        body: "boy",
        parts: {
          head: face({ skin, hair: "#3b2518", eye: "#3b2518", hairFront: (x, y) => y < 2 }),
          hat: hood(brown, "#c9935f"),
          earL: ear, earR: ear,
          body: hoodie(brown, "#6e4528", (x, y) => (y >= 3 && y <= 8 && x >= 2 && x <= 5 ? tan : null)),
          armR: sleeve(brown, "#6e4528", skin), armL: sleeve(brown, "#6e4528", skin),
          legR: legs("#5b4636", "#2c2420"), legL: legs("#5b4636", "#2c2420"),
        },
        extras: [
          { part: "earL", host: "head", size: [3, 3, 1], centre: [3, 9.4, 0] },
          { part: "earR", host: "head", size: [3, 3, 1], centre: [-3, 9.4, 0] },
        ],
      };
    }
    case "frog": {
      const green = "#5cbf4a", skin = "#e8b48f";
      const eye: Painter = (side, x, y) => (side === "front" ? hex(x === 1 && y === 1 ? "#1d1a1f" : "#ffffff") : hex(green));
      return {
        body: "boy",
        parts: {
          head: face({ skin, hair: "#3b2a1c", eye: "#3a6e2a", hairFront: (x, y) => y < 2 || (y === 2 && x > 4) }),
          hat: hood(green, "#3f9a35"),
          eyeL: eye, eyeR: eye,
          body: hoodie(green, "#3f9a35", (x, y) => (y >= 3 && y <= 6 && x >= 2 && x <= 5 ? "#d8f08a" : null)),
          armR: sleeve(green, "#3f9a35", skin), armL: sleeve(green, "#3f9a35", skin),
          legR: legs("#3f7f8f", "#f2d24a"), legL: legs("#3f7f8f", "#f2d24a"),
        },
        extras: [
          { part: "eyeL", host: "head", size: [3, 3, 2], centre: [2.1, 9.4, 1.4] },
          { part: "eyeR", host: "head", size: [3, 3, 2], centre: [-2.1, 9.4, 1.4] },
        ],
      };
    }
    case "strawberry": {
      const red = "#e2364a", hair = "#2b1d1a", skin = "#f1c4a5";
      const seeds = (x: number, y: number, k = 0) => (x * 3 + y * 5) % 6 === k;
      return {
        body: "girl",
        parts: {
          head: face({ skin, hair, eye: "#6b3a2a", lashes: true, blush: true, mouth: "#c4384a", hairFront: (x, y) => y < 2 || (y === 2 && x !== 3 && x !== 4) || ((x === 0 || x === 7) && y < 7) }),
          // Her hair falls down her back under a leafy cap with a little stem.
          hat: (side, _, y) => (side === "back" && y >= 3 ? hex(hair) : CLEAR),
          leaf: fill("#4fae4a", (_, x, y) => ((x + y) % 4 === 0 ? "#3f8f3a" : null)),
          stem: fill("#3f8f3a"),
          body: fill(red, (side, x, y) => (side === "front" && y === 0 && x >= 2 && x <= 5 ? "#ffffff" : seeds(x, y) ? "#f6d24a" : null)),
          skirt: fill(red, (side, x, y) => (side === "bottom" ? "clear" : y === 4 ? "#ffffff" : seeds(x, y, 1) ? "#f6d24a" : null)),
          armR: fill(skin, (_, __, y) => (y <= 2 ? (y === 2 ? "#ffffff" : red) : null)),
          armL: fill(skin, (_, __, y) => (y <= 2 ? (y === 2 ? "#ffffff" : red) : null)),
          legR: legs(skin, red, "#ffffff"), legL: legs(skin, red, "#ffffff"),
        },
        extras: [
          { part: "leaf", host: "head", size: [10, 1, 10], centre: [0, 8.9, 0] },
          { part: "stem", host: "head", size: [1, 2, 1], centre: [0, 10.4, 0] },
        ],
      };
    }
    case "pajamas": {
      const navy = "#2c3a7a", star = "#f6d24a", skin = "#e9b48f";
      const stars = (x: number, y: number) => ((x * 5 + y * 3) % 7 === 0 ? star : null);
      const cap = fill(navy, (_, x, y) => stars(x, y));
      return {
        body: "boy",
        parts: {
          head: face({ skin, hair: "#6b4226", eye: "#2f6fb5", hairFront: (x, y) => y < 3 && !(y === 2 && x > 2 && x < 6) }),
          // A nightcap: over the top, a white band round it, its tail flopping over to one side, a pompom.
          hat: (side, _, y) => (side === "bottom" ? CLEAR : side === "top" ? hex(navy) : y === 0 ? hex(navy) : y === 1 ? hex("#ffffff") : CLEAR),
          cap1: cap, cap2: cap, cap3: cap, pom: fill("#ffffff"),
          body: fill(navy, (side, x, y) => (side === "front" && x === 3 && y % 3 === 1 ? "#ffffff" : side === "front" && y === 2 && x === 5 ? "#fff3b0" : stars(x, y))),
          armR: fill(navy, (_, x, y) => (y >= 10 ? skin : stars(x, y))), armL: fill(navy, (_, x, y) => (y >= 10 ? skin : stars(x, y))),
          legR: fill(navy, (_, x, y) => (y >= 10 ? "#8a5a35" : stars(x, y))), legL: fill(navy, (_, x, y) => (y >= 10 ? "#8a5a35" : stars(x, y))),
        },
        extras: [
          { part: "cap1", host: "head", size: [7, 2, 7], centre: [0, 9.3, 0] },
          { part: "cap2", host: "head", size: [5, 2, 5], centre: [1, 11, 0], tilt: [0, 0, -0.3] },
          { part: "cap3", host: "head", size: [3, 2, 3], centre: [2.4, 12.3, 0], tilt: [0, 0, -0.7] },
          { part: "pom", host: "head", size: [2, 2, 2], centre: [3.9, 12.7, 0] },
        ],
      };
    }
    case "witch": {
      const black = "#2a2330", purple = "#8e4fd0", gold = "#f6d24a", hair = "#b18ad9", skin = "#f1d0b8";
      const hat = fill(black, (_, __, y, ___, h) => (y === h - 1 ? purple : null));
      return {
        body: "girl",
        parts: {
          head: face({ skin, hair, eye: "#4b8a5e", brow: "#8a64b8", lashes: true, blush: true, mouth: "#c4566a", hairFront: (x, y) => y < 2 || (y === 2 && (x <= 2 || x >= 5)) || ((x === 0 || x === 7) && y < 7) }),
          hat: (side, _, y) => (side === "back" && y >= 3 ? hex(hair) : side === "top" || y === 0 ? hex(black) : CLEAR),
          brim: fill(black), cone1: hat, cone2: fill(black), cone3: fill(black), tip: fill(black),
          cape: fill("#3b2a5c", side => (side === "front" ? "#6a3fa0" : null)),
          body: fill(purple, (side, x, y) => (y === 6 ? gold : side === "front" && y === 1 && (x === 3 || x === 4) ? gold : null)),
          skirt: fill(purple, (side, x, y) => (side === "bottom" ? "clear" : y === 4 ? "#6a3fa0" : (x + y) % 5 === 0 ? gold : null)),
          armR: fill(purple, (_, __, y) => (y >= 10 ? skin : null)), armL: fill(purple, (_, __, y) => (y >= 10 ? skin : null)),
          legR: fill(black, (_, __, y) => (y >= 10 ? black : y % 2 === 0 ? purple : null)), legL: fill(black, (_, __, y) => (y >= 10 ? black : y % 2 === 0 ? purple : null)),
        },
        extras: [
          { part: "cone1", host: "head", size: [7, 3, 7], centre: [0, 10, 0] },
          { part: "cone2", host: "head", size: [5, 3, 5], centre: [0.4, 12.6, -0.3], tilt: [-0.12, 0, -0.1] },
          { part: "cone3", host: "head", size: [3, 3, 3], centre: [1.2, 15, -0.8], tilt: [-0.25, 0, -0.3] },
          { part: "tip", host: "head", size: [1, 2, 1], centre: [2.1, 16.7, -1.3], tilt: [-0.4, 0, -0.55] },
          { part: "cape", host: "body", size: [9, 12, 1], centre: [0, 5.6, -2.6] },
        ],
      };
    }
  }
}

/* ---------- Boxes ---------- */

/** Each part's size in pixels (w across, h tall, d deep) and where it sits: a pivot, and the box's centre from it. */
function layout(body: BlockyBody, skin: Skin) {
  const arm = body === "girl" ? 3 : 4;
  const parts: { part: Part; size: [number, number, number]; pivot: [number, number, number]; centre: [number, number, number]; grow?: number; tilt?: [number, number, number]; host?: "head" | "body" }[] = [
    { part: "head", size: [8, 8, 8], pivot: [0, 24, 0], centre: [0, 4, 0] },
    { part: "hat", size: [8, 8, 8], pivot: [0, 24, 0], centre: [0, 4, 0], grow: 0.55 },
    { part: "body", size: [8, 12, 4], pivot: [0, 12, 0], centre: [0, 6, 0] },
    { part: "armR", size: [arm, 12, 4], pivot: [-(4 + arm / 2), 22, 0], centre: [0, -4, 0] },
    { part: "armL", size: [arm, 12, 4], pivot: [4 + arm / 2, 22, 0], centre: [0, -4, 0] },
    { part: "legR", size: [4, 12, 4], pivot: [-2, 12, 0], centre: [0, -6, 0] },
    { part: "legL", size: [4, 12, 4], pivot: [2, 12, 0], centre: [0, -6, 0] },
  ];
  if (skin.parts.skirt) parts.push({ part: "skirt", size: [9, 5, 6], pivot: [0, 12, 0], centre: [0, -1.5, 0] });
  if (skin.parts.brim) parts.push({ part: "brim", size: [13, 1, 13], pivot: [0, 24, 0], centre: [0, 5.6, 0] });
  if (skin.parts.plume) parts.push({ part: "plume", size: body === "girl" ? [2, 1, 2] : [2, 4, 6], pivot: [0, 24, 0], centre: body === "girl" ? [0.5, 9.1, 0] : [0, 10, -0.5] });
  for (const e of skin.extras ?? []) parts.push({ part: e.part, size: e.size, pivot: e.host === "head" ? [0, 24, 0] : [0, 12, 0], centre: e.centre, tilt: e.tilt, host: e.host });
  return parts.filter(p => skin.parts[p.part]);
}

/** Paints every face of every part into one small texture, and gives each box the UVs of its faces in it. */
function build(skin: Skin) {
  const parts = layout(skin.body, skin);
  const faces: Face[] = ["left", "right", "top", "bottom", "front", "back"]; // BoxGeometry's order: +x, -x, +y, -y, +z, -z
  const S = 256;
  const data = new Uint8Array(S * S * 4);
  let cx = 0, cy = 0, row = 0;
  const geometries: Partial<Record<Part, THREE.BoxGeometry>> = {};
  const salt = skin.body === "girl" ? 7 : 3;
  for (const p of parts) {
    const [w, h, d] = p.size, grow = p.grow ?? 0;
    const g = new THREE.BoxGeometry((w + grow * 2) * PX, (h + grow * 2) * PX, (d + grow * 2) * PX);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    faces.forEach((f, i) => {
      const fw = f === "left" || f === "right" ? d : w, fh = f === "top" || f === "bottom" ? d : h;
      if (cx + fw > S) { cx = 0; cy += row + 1; row = 0; }
      const paint = skin.parts[p.part]!;
      for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
        const c = grain(paint(f, x, y, fw, fh), x + cx, y + cy, salt);
        const o = ((S - 1 - (cy + y)) * S + cx + x) * 4;
        data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = c[3];
      }
      // (BoxGeometry's corners per face: (0,1) (1,1) (0,0) (1,0), u to the right and v up as seen from outside.)
      for (let k = 0; k < 4; k++) {
        const u = uv.getX(i * 4 + k), v = uv.getY(i * 4 + k);
        uv.setXY(i * 4 + k, (cx + u * fw) / S, 1 - (cy + (1 - v) * fh) / S);
      }
      cx += fw + 1; row = Math.max(row, fh);
    });
    if (p.tilt) { g.rotateX(p.tilt[0]); g.rotateY(p.tilt[1]); g.rotateZ(p.tilt[2]); }
    g.translate(p.centre[0] * PX, p.centre[1] * PX, p.centre[2] * PX);
    geometries[p.part] = g;
  }
  const texture = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  texture.magFilter = texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  const faceSpec = skin.parts.head?.faceSpec ?? null;
  return { parts, geometries, texture, faceSpec };
}

/** A blocky flower to hold: a stem with a leaf, a head of petals in the flowers' color, a yellow heart. */
function blockyFlower(color: string) {
  const group = new THREE.Group();
  const leafy = new THREE.MeshStandardMaterial({ color: "#3f8f3a", roughness: 0.8 });
  const petals = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
  const heart = new THREE.MeshStandardMaterial({ color: "#f6d24a", roughness: 0.7 });
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w * PX, h * PX, d * PX), m);
    mesh.position.set(x * PX, y * PX, z * PX); mesh.castShadow = true; group.add(mesh);
  };
  box(1, 9, 1, 0, 4.5, 0, leafy);
  box(2, 1, 1, 1, 4, 0, leafy);
  box(3, 3, 3, 0, 10, 0, petals);
  for (const [x, z] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) box(1, 1, 1, x, 10, z, petals);
  box(1, 1, 1, 0, 10, 1.6, heart);
  box(1, 1, 1, 0, 11.6, 0, heart);
  return group;
}

/* ---------- Faces ---------- */

/** What a face can show: the feelings said in the prompt, and a reaction's smile. */
export type Expression = "neutral" | "happy" | "laugh" | "shy" | "love" | "sad" | "surprised" | "sleepy" | "angry" | "unimpressed" | "playful";

/**
 * Paints a crisp 16×16 pixel-art face (top row first) with genuinely warm, friendly sparkling eyes, soft brows,
 * gentle curved smiles, and zero harsh red eyes. Hair bangs scale 2× from the skin's 8×8 `hairFront` so the hairline
 * stays pixel-aligned with the top/side hair and any hood or helmet.
 */
const FACE_RES = 16;

function mixRGBA(a: RGBA, b: RGBA, k: number): RGBA {
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
    255,
  ];
}

function expressionFace16(spec: FaceSpec, kind: Expression, blink: boolean, salt: number): Uint8Array {
  const out = new Uint8Array(FACE_RES * FACE_RES * 4);
  const skinBase = hex(spec.skin);
  const hairBase = hex(spec.hair);
  const eyeMain = hex(spec.eye);
  const browBase = hex(spec.brow ?? spec.hair);
  const mouthBase = hex(spec.mouth ?? "#b36a5e");

  const browSoft = mixRGBA(browBase, skinBase, 0.30);
  const browFade = mixRGBA(browBase, skinBase, 0.56);
  const eyeDeep = mixRGBA(eyeMain, [18, 18, 30, 255], 0.36);
  const eyePupil = mixRGBA(eyeMain, [14, 15, 26, 255], 0.54);
  const eyeLight = mixRGBA(eyeMain, [236, 246, 255, 255], 0.42);
  const eyePinkGlow = mixRGBA(eyeMain, [255, 214, 232, 255], 0.45);
  const catchlight: RGBA = [255, 255, 255, 255];
  const miniGlint = mixRGBA(eyeLight, catchlight, 0.62);
  const sclera: RGBA = [251, 251, 248, 255];
  const scleraSoft: RGBA = [242, 243, 240, 255];
  const lashLine = mixRGBA(browBase, [26, 20, 22, 255], 0.32);
  const lashSoft = mixRGBA(lashLine, skinBase, 0.36);
  const noseTint = mixRGBA(skinBase, [156, 98, 76, 255], 0.14);
  const blushSoft = mixRGBA(skinBase, [244, 154, 168, 255], spec.blush ? 0.34 : 0.16);
  const blushWarm = mixRGBA(skinBase, [244, 134, 156, 255], 0.48);
  const mouthCorner = mixRGBA(skinBase, mouthBase, 0.50);
  const mouthDeep = mixRGBA(mouthBase, [120, 44, 56, 255], 0.38);
  const tongue: RGBA = [242, 136, 150, 255];
  const teeth: RGBA = [252, 250, 246, 255];
  const tear: RGBA = [132, 204, 248, 255];
  const tearGlint: RGBA = [226, 246, 255, 255];

  const isHair = (x: number, y: number) => spec.hairFront(x >> 1, y >> 1);
  const set = (x: number, y: number, c: RGBA, respectHair = true) => {
    if (x < 0 || x >= FACE_RES || y < 0 || y >= FACE_RES) return;
    if (respectHair && isHair(x, y)) return;
    out.set(c, (y * FACE_RES + x) * 4);
  };

  // 1. Base skin + 2x-aligned hair bangs with subtle cloth/skin grain
  for (let y = 0; y < FACE_RES; y++) {
    for (let x = 0; x < FACE_RES; x++) {
      const hair = isHair(x, y);
      const base = hair ? hairBase : skinBase;
      const g = grain(base, x >> 1, y >> 1, salt, hair ? 0.05 : 0.024);
      out.set(g, (y * FACE_RES + x) * 4);
    }
  }

  // Soft helper routines
  const drawFriendlyBrows = (y = 5) => {
    set(3, y, browFade); set(4, y, browSoft); set(5, y, browSoft);
    set(10, y, browSoft); set(11, y, browSoft); set(12, y, browFade);
  };

  const drawSparkleEye = (side: "L" | "R", opts?: { shiftX?: number; tall?: boolean; starry?: boolean }) => {
    const dx = opts?.shiftX ?? 0;
    const ox = (side === "L" ? 3 : 10) + dx; // 3px iris origin
    const scX = (side === "L" ? 2 : 13) + dx; // outer sclera column
    const topY = opts?.tall ? 6 : 7;

    // Soft outer sclera (rounded top corner: no hard rectangular corner)
    if (opts?.tall) set(scX, 7, sclera);
    set(scX, 8, sclera);
    set(scX, 9, scleraSoft);

    // Optional delicate outer lash hint (warm soft brown, never harsh)
    if (spec.lashes && !opts?.tall) {
      set(scX, 7, lashSoft);
    }

    // Glossy 3×3 (or 3×4 when surprised) friendly iris
    if (opts?.tall) {
      set(ox, 6, eyeDeep); set(ox + 1, 6, eyeDeep); set(ox + 2, 6, eyeDeep);
    }
    set(ox, topY === 6 ? 7 : 7, catchlight);
    set(ox + 1, 7, eyeDeep);
    set(ox + 2, 7, opts?.starry ? miniGlint : eyeDeep);

    set(ox, 8, eyeMain);
    set(ox + 1, 8, eyePupil);
    set(ox + 2, 8, eyeMain);

    const low = opts?.starry ? eyePinkGlow : eyeLight;
    set(ox, 9, low);
    set(ox + 1, 9, low);
    set(ox + 2, 9, opts?.starry ? catchlight : miniGlint);
  };

  const drawHappyEye = (side: "L" | "R") => {
    // Cheerful curved smiling eye (^ ^)
    if (side === "L") {
      set(2, 9, lashSoft); set(3, 8, lashLine); set(4, 7, lashLine); set(5, 8, lashLine);
    } else {
      set(10, 8, lashLine); set(11, 7, lashLine); set(12, 8, lashLine); set(13, 9, lashSoft);
    }
  };

  const drawClosedEye = (side: "L" | "R", calm = false) => {
    // Gentle peaceful closed eyelid
    if (side === "L") {
      set(2, 8, lashSoft); set(3, calm ? 9 : 8, lashLine); set(4, calm ? 9 : 8, lashLine); set(5, 8, lashLine);
    } else {
      set(10, 8, lashLine); set(11, calm ? 9 : 8, lashLine); set(12, calm ? 9 : 8, lashLine); set(13, 8, lashSoft);
    }
  };

  const drawCheeks = (mode: "soft" | "warm" | "wide") => {
    if (mode === "soft") {
      set(2, 11, blushSoft); set(3, 11, blushSoft);
      set(12, 11, blushSoft); set(13, 11, blushSoft);
    } else if (mode === "warm") {
      set(2, 11, blushWarm); set(3, 11, blushWarm);
      set(12, 11, blushWarm); set(13, 11, blushWarm);
    } else {
      set(2, 10, blushSoft); set(3, 10, blushSoft); set(12, 10, blushSoft); set(13, 10, blushSoft);
      set(2, 11, blushWarm); set(3, 11, blushWarm); set(4, 11, blushSoft);
      set(11, 11, blushSoft); set(12, 11, blushWarm); set(13, 11, blushWarm);
    }
  };

  const drawWarmSmile = (wide = false) => {
    if (wide) {
      set(5, 11, mouthCorner); set(10, 11, mouthCorner);
      set(6, 12, mouthBase); set(7, 12, mouthBase); set(8, 12, mouthBase); set(9, 12, mouthBase);
    } else {
      set(6, 11, mouthCorner); set(9, 11, mouthCorner);
      set(7, 12, mouthBase); set(8, 12, mouthBase);
    }
  };

  // Subtle soft nose hint (row 10, center)
  set(7, 10, noseTint); set(8, 10, noseTint);

  // 2. Expression-specific eyes, brows, cheeks, and mouth
  const forceBlink = blink && !["happy", "laugh", "sleepy", "unimpressed"].includes(kind);

  switch (kind) {
    case "neutral": {
      drawFriendlyBrows(5);
      if (forceBlink) { drawClosedEye("L"); drawClosedEye("R"); }
      else { drawSparkleEye("L"); drawSparkleEye("R"); }
      drawCheeks("soft");
      drawWarmSmile(false);
      break;
    }
    case "happy": {
      drawFriendlyBrows(5);
      drawHappyEye("L"); drawHappyEye("R");
      drawCheeks("warm");
      drawWarmSmile(true);
      break;
    }
    case "laugh": {
      drawFriendlyBrows(4);
      drawHappyEye("L"); drawHappyEye("R");
      drawCheeks("warm");
      set(5, 11, mouthCorner); set(10, 11, mouthCorner);
      set(6, 11, teeth); set(7, 11, teeth); set(8, 11, teeth); set(9, 11, teeth);
      set(6, 12, mouthDeep); set(7, 12, tongue); set(8, 12, tongue); set(9, 12, mouthDeep);
      set(7, 13, mouthDeep); set(8, 13, mouthDeep);
      break;
    }
    case "shy": {
      drawFriendlyBrows(5);
      if (forceBlink) { drawClosedEye("L"); drawClosedEye("R"); }
      else { drawSparkleEye("L", { shiftX: 1 }); drawSparkleEye("R", { shiftX: -1 }); }
      drawCheeks("wide");
      set(7, 12, mouthBase); set(8, 12, mouthCorner);
      break;
    }
    case "love": {
      // Warm sparkling starry eyes + glowing rosy cheeks + beaming smile (NEVER creepy red eyeballs!)
      drawFriendlyBrows(4);
      if (forceBlink) { drawHappyEye("L"); drawHappyEye("R"); }
      else { drawSparkleEye("L", { starry: true }); drawSparkleEye("R", { starry: true }); }
      drawCheeks("wide");
      drawWarmSmile(true);
      set(7, 13, tongue); set(8, 13, tongue);
      break;
    }
    case "sad": {
      // Gentle puppy-dog brows
      set(3, 6, browFade); set(4, 5, browSoft); set(5, 4, browSoft);
      set(10, 4, browSoft); set(11, 5, browSoft); set(12, 6, browFade);
      if (forceBlink) { drawClosedEye("L", true); drawClosedEye("R", true); }
      else { drawSparkleEye("L"); drawSparkleEye("R"); }
      // Tiny sky-blue teardrop
      set(3, 10, tearGlint); set(3, 11, tear);
      set(6, 12, mouthCorner); set(7, 11, mouthBase); set(8, 11, mouthBase); set(9, 12, mouthCorner);
      break;
    }
    case "surprised": {
      drawFriendlyBrows(4);
      if (forceBlink) { drawClosedEye("L"); drawClosedEye("R"); }
      else { drawSparkleEye("L", { tall: true }); drawSparkleEye("R", { tall: true }); }
      drawCheeks("soft");
      set(7, 11, mouthDeep); set(8, 11, mouthDeep);
      set(7, 12, tongue); set(8, 12, tongue);
      set(7, 13, mouthDeep); set(8, 13, mouthDeep);
      break;
    }
    case "sleepy": {
      drawFriendlyBrows(6);
      drawClosedEye("L", true); drawClosedEye("R", true);
      drawCheeks("soft");
      set(7, 12, mouthCorner); set(8, 12, mouthBase);
      break;
    }
    case "angry": {
      // Cute playful pouty brows, still friendly natural colored eyes
      set(3, 5, browSoft); set(4, 5, browSoft); set(5, 6, lashLine);
      set(10, 6, lashLine); set(11, 5, browSoft); set(12, 5, browSoft);
      if (forceBlink) { drawClosedEye("L"); drawClosedEye("R"); }
      else { drawSparkleEye("L"); drawSparkleEye("R"); }
      set(6, 12, mouthBase); set(7, 12, mouthBase); set(8, 12, mouthBase); set(9, 12, mouthBase);
      set(6, 13, mouthCorner); set(9, 13, mouthCorner);
      break;
    }
    case "unimpressed": {
      drawFriendlyBrows(5);
      // Calm half-lidded eyes
      set(2, 8, lashSoft); set(3, 8, lashLine); set(4, 8, lashLine); set(5, 8, lashLine);
      set(10, 8, lashLine); set(11, 8, lashLine); set(12, 8, lashLine); set(13, 8, lashSoft);
      set(2, 9, scleraSoft); set(3, 9, eyeMain); set(4, 9, eyePupil); set(5, 9, eyeMain);
      set(10, 9, eyeMain); set(11, 9, eyePupil); set(12, 9, eyeMain); set(13, 9, scleraSoft);
      set(6, 12, mouthBase); set(7, 12, mouthBase); set(8, 12, mouthBase); set(9, 12, mouthBase);
      break;
    }
    case "playful": {
      drawFriendlyBrows(5);
      if (forceBlink) { drawClosedEye("L"); }
      else { drawSparkleEye("L"); }
      drawHappyEye("R");
      drawCheeks("warm");
      drawWarmSmile(true);
      set(8, 13, tongue);
      break;
    }
  }

  return out;
}

/** The feeling said for them, as the face they wear. */
const FEELING_FACE: Record<string, Expression> = {
  happy: "happy", laugh: "laugh", shy: "shy", love: "love", sad: "sad", surprised: "surprised", sleepy: "sleepy", angry: "angry", unimpressed: "unimpressed", playful: "playful",
};

/* ---------- The cast ---------- */

export type BlockyCast = {
  skin: BlockySkin;
  seed: number;
  /** The flowers' own color, for the one they hold. */
  flower: string;
  watch?: () => THREE.Object3D | null | undefined;
  blooms?: THREE.Object3D[];
  friend?: () => THREE.Object3D | null | undefined;
  /** A cat at their feet to bow down to and stroke (its body, as it walks about), or none. */
  pet?: () => THREE.Object3D | null | undefined;
  /** How they feel (a feeling word said beside them): their face shows it, and so does how they stand and move. */
  feeling?: string;
  /**
   * Together with their partner: what they do (`act`), which of the two they are (0: the one on the left, who proposes),
   * where the other is, and, slow dancing, the middle they turn round and how far from it (in their own spot's units).
   */
  pair?: { act: "hands" | "hug" | "kiss" | "dance" | "propose"; role: 0 | 1; partner: () => THREE.Object3D | null | undefined; centre: THREE.Vector3; radius: number };
};

const VIEWER = new THREE.Vector3(0, 0.8, 5);
const RIGHT_AXIS = new THREE.Vector3(1, 0, 0);
/** How long one round of what they do takes, and when in it they wave and hop (seconds). */
const ROUND = 12, WAVE: [number, number] = [3.2, 5.4], HOP: [number, number] = [8.4, 9.3];

/** A blocky character beside the flowers, facing +z. */
export function blockyCast(cast: BlockyCast, motion = true): Critter {
  const skin = skinFor(cast.skin);
  const { parts, geometries, texture, faceSpec } = build(skin);
  const faceSalt = skin.body === "girl" ? 7 : 3;
  texture.userData.owned = true;
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: cast.skin === "knight" ? 0.45 : 0.85, metalness: cast.skin === "knight" ? 0.35 : 0, alphaTest: 0.5, side: THREE.FrontSide });
  const group = new THREE.Group(), rig = new THREE.Group();
  group.add(rig);
  const joints = new Map<Part, THREE.Group>();
  for (const p of parts) {
    // The hat, brim and plume ride on the head; the skirt on the body.
    const host = p.host ?? (p.part === "hat" || p.part === "brim" || p.part === "plume" ? "head" : p.part === "skirt" ? "body" : null);
    const joint = host ? joints.get(host)! : new THREE.Group();
    if (!host) { joint.position.set(p.pivot[0] * PX, p.pivot[1] * PX, p.pivot[2] * PX); rig.add(joint); joints.set(p.part, joint); }
    // (A rider shares its host's pivot, so it sits at the joint's origin.)
    const mesh = new THREE.Mesh(geometries[p.part]!, material);
    mesh.castShadow = true;
    joint.add(mesh);
  }
  const head = joints.get("head")!, body = joints.get("body")!, armR = joints.get("armR")!, armL = joints.get("armL")!, legR = joints.get("legR")!, legL = joints.get("legL")!;
  // Their face: a crisp 16×16 pixel-art layer over the front of the head (under any hat or helmet) that blinks and
  // shows warm, friendly expressions.
  let faceTex: THREE.DataTexture | null = null, faceKey = "";
  const feel: Expression | undefined = cast.feeling ? FEELING_FACE[cast.feeling] : undefined;
  if (faceSpec) {
    faceTex = new THREE.DataTexture(new Uint8Array(FACE_RES * FACE_RES * 4), FACE_RES, FACE_RES, THREE.RGBAFormat);
    faceTex.magFilter = faceTex.minFilter = THREE.NearestFilter;
    faceTex.generateMipmaps = false;
    faceTex.colorSpace = THREE.SRGBColorSpace;
    faceTex.userData.owned = true;
    const faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(8 * PX, 8 * PX), new THREE.MeshStandardMaterial({
      map: faceTex, roughness: material.roughness, metalness: material.metalness, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    faceMesh.position.set(0, 4 * PX, 4 * PX + 0.02 * PX);
    head.add(faceMesh);
  }
  /** Shows an expression (top row of the 16×16 face first; the texture's rows run bottom up). */
  const showFace = (kind: Expression, blink: boolean) => {
    const key = kind + (blink ? "-" : "");
    if (!faceTex || !faceSpec || key === faceKey) return;
    faceKey = key;
    const painted = expressionFace16(faceSpec, kind, blink, faceSalt), data = faceTex.image.data as Uint8Array;
    const stride = FACE_RES * 4;
    for (let y = 0; y < FACE_RES; y++) data.set(painted.subarray(y * stride, y * stride + stride), (FACE_RES - 1 - y) * stride);
    faceTex.needsUpdate = true;
  };
  // Feelings that keep still: no waving or hopping of their own (a tap still cheers them into one).
  const calm = feel === "sad" || feel === "sleepy" || feel === "shy" || feel === "unimpressed" || feel === "angry" || !!cast.pair;
  // Where the head and arms sit at rest: bowing swings them forward and down about the hips.
  const HIP = new THREE.Vector3(0, 12 * PX, 0);
  const rest = new Map([head, armR, armL].map(j => [j, j.position.clone()]));
  const DOWN = new THREE.Vector3(0, -1, 0), catBack = new THREE.Vector3(), shoulder = new THREE.Vector3(), reach = new THREE.Vector3(), qArm = new THREE.Quaternion(), catScale = new THREE.Vector3();
  /** How far into stroking a cat at their feet they are (0..1), eased; and how deep the bow is. */
  let petting = 0, bowAngle = 0;
  /** Tapped: they react, in turn, with a wave, a kiss blown to you, or a happy hop. */
  let react: { kind: "wave" | "kiss" | "hop"; at: number } | null = null, pokes = 0;
  const REACT_TIME = { wave: 2.2, kiss: 2.2, hop: 0.9 } as const;
  // (Blowing a kiss: the free hand up to the lips, then out toward you.)
  const KISS_LIPS = new THREE.Vector3(-0.42, 0.42, 0.8).normalize(), KISS_OUT = new THREE.Vector3(-0.05, 0.4, 1).normalize(), qKiss = new THREE.Quaternion();
  // The free hand: the left, unless holding hands from the right of the pair, or proposing (the hand toward you holds
  // the ring). The flower, upright, in the other.
  const pair = cast.pair;
  const flip = !!pair && ((pair.act === "hands" && pair.role === 1) || (pair.act === "propose" && pair.role === 0));
  const holdArm = flip ? armL : armR, freeArm = flip ? armR : armL, sgn = flip ? -1 : 1;
  const kissLips = KISS_LIPS.clone().setX(KISS_LIPS.x * sgn), kissOut = KISS_OUT.clone().setX(KISS_OUT.x * sgn);
  const flower = blockyFlower(cast.flower);
  const hand = new THREE.Group();
  hand.position.set(0, -10.5 * PX, 1.2 * PX);
  holdArm.add(hand);
  // Proposing: a little red ring box, open, a gold ring standing in it.
  if (pair?.act === "propose" && pair.role === 0) {
    const ringBox = new THREE.Group();
    const velvet = new THREE.MeshStandardMaterial({ color: "#b3122e", roughness: 0.6 }), gold = new THREE.MeshStandardMaterial({ color: "#f2c94c", roughness: 0.25, metalness: 0.9 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.4 * PX, 1.6 * PX, 2.4 * PX), velvet);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(2.4 * PX, 0.5 * PX, 2.4 * PX), velvet);
    lid.position.set(0, 1.9 * PX, -1.0 * PX); lid.rotation.x = -1.2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7 * PX, 0.22 * PX, 8, 16), gold);
    ring.position.set(0, 1.3 * PX, 0.1 * PX);
    ringBox.add(base, lid, ring);
    ringBox.position.set(0, -12.4 * PX, 0.6 * PX);
    freeArm.add(ringBox);
  }
  /** The two's own clock, shared (their own clocks run from different offsets); and hearts to send up (polled). */
  let heartsDue = false, lastKiss = -1;
  const pairAt = new THREE.Vector3(), selfAt = new THREE.Vector3(), aimAt = new THREE.Vector3();
  hand.add(flower);
  flower.position.set(0, -2 * PX, 0);

  const offset = (cast.seed % 89) * 0.41;
  const gaze = { yaw: 0, pitch: 0, set: false };
  const target = new THREE.Vector3(), local = new THREE.Vector3(), tmp = new THREE.Vector3();
  let last = 0;

  const lookAt = (round: number) => {
    const other = pair && pair.act !== "hands" ? pair.partner() : null;
    if (other) { other.getWorldPosition(target); target.y += BLOCKY_HEIGHT * 0.85 * other.getWorldScale(selfAt).y; return target; }
    const flutter = cast.watch?.();
    if (flutter) return flutter.getWorldPosition(target);
    const pick = round % 3;
    const friend = pick === 1 ? cast.friend?.() : null;
    if (friend) { friend.getWorldPosition(target); target.y += BLOCKY_HEIGHT * 0.85; return target; }
    if (pick === 2 && cast.blooms?.length) return cast.blooms[(round * 7) % cast.blooms.length].getWorldPosition(target);
    return target.copy(VIEWER);
  };

  const span = (u: number, a: number, b: number, c: number, d: number) => smooth(a, b, u) * (1 - smooth(c, d, u));
  const frame = (time: number) => {
    const t = motion ? time + offset : offset;
    const dt = Math.min(0.1, Math.max(0, time - last));
    last = time;
    const k = motion ? t % ROUND : 0;
    // A reaction to a tap, `ru` 0..1 through it.
    const ru = react ? (time - react.at) / REACT_TIME[react.kind] : 2;
    if (ru >= 1) react = null;
    const rk = react?.kind;
    // A little hop: knees bend, up, and down again, arms up for joy.
    const hopU = (k - HOP[0]) / (HOP[1] - HOP[0]);
    const hop = Math.max(hopU > 0 && hopU < 1 && !calm ? Math.sin(hopU * Math.PI) : 0, rk === "hop" ? Math.sin(THREE.MathUtils.clamp(ru, 0, 1) * Math.PI) : 0) * (1 - petting);
    const crouch = hopU > -0.25 && hopU < 1.25 && !calm ? Math.max(0, Math.sin(((hopU + 0.25) / 1.5) * Math.PI * 2)) * 0.25 : 0;
    const breath = Math.sin(t * 2.2) * 0.25;
    rig.position.y = (hop * 4.5 - crouch * 1.2) * PX;
    body.scale.y = 1 + breath * 0.008;
    // Legs: weight on one, then the other; together for the hop.
    const shift = Math.sin(t * 0.6) * 0.04;
    legR.rotation.x = -crouch * 0.6 + shift; legL.rotation.x = -crouch * 0.6 - shift;
    // (Arms and legs sit on pivots at ±x: armR/legR at -x, armL/legL at +x. A z turn of +a swings a hanging limb toward +x,
    // so the right side opens out with a negative turn and the left with a positive one.)
    legR.rotation.z = -0.02; legL.rotation.z = 0.02;
    // The right arm holds the flower out in front, a little higher in the hop (never up into the face).
    const hold = 0.85 + Math.sin(t * 1.1) * 0.05 + hop * 0.15;
    holdArm.rotation.set(-hold, 0, -0.07 * sgn);
    hand.rotation.x = hold; // the flower stays upright
    // The left arm hangs and swings a little at the side, waves now and then (raised up and out beside the head, the
    // hand rocking side to side, never over the face), and swings out for joy in the hop.
    const waveU = (k - WAVE[0]) / (WAVE[1] - WAVE[0]);
    const wave = Math.max(waveU > 0 && waveU < 1 && !calm ? span(waveU, 0, 0.18, 0.82, 1) : 0, rk === "wave" ? span(ru, 0, 0.15, 0.85, 1) : 0) * (1 - petting);
    const rock = Math.sin(t * 9) * 0.28 * Math.max(smooth(0.15, 0.3, waveU) * (1 - smooth(0.7, 0.85, waveU)), rk === "wave" ? smooth(0.12, 0.25, ru) * (1 - smooth(0.75, 0.88, ru)) : 0);
    freeArm.rotation.set(-0.08 + Math.sin(t * 1.3) * 0.06 * (1 - wave) - wave * 0.18 - hop * 0.25, 0, sgn * (0.07 + wave * (2.55 + rock) + hop * 0.9));
    if (rk === "kiss") {
      const lips = smooth(0, 0.28, ru) * (1 - smooth(0.48, 0.62, ru)), out = smooth(0.48, 0.62, ru) * (1 - smooth(0.8, 1, ru));
      freeArm.quaternion.slerp(qKiss.setFromUnitVectors(DOWN, kissLips), lips * (1 - petting));
      freeArm.quaternion.slerp(qKiss.setFromUnitVectors(DOWN, kissOut), out * (1 - petting));
    }
    // The head looks round at what interests it.
    group.updateMatrixWorld(true);
    lookAt(Math.floor(t / ROUND) + (k > 6 ? 1 : 0));
    group.worldToLocal(local.copy(target)).sub(tmp.set(0, 28 * PX, 0));
    const yaw = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -0.75, 0.75);
    const pitch = THREE.MathUtils.clamp(Math.atan2(local.y, Math.hypot(local.x, local.z)), -0.4, 0.45);
    const ease = gaze.set && motion ? 1 - Math.exp(-dt * 3) : 1;
    gaze.yaw += (yaw - gaze.yaw) * ease; gaze.pitch += (pitch - gaze.pitch) * ease; gaze.set = true;
    head.rotation.set(-gaze.pitch, gaze.yaw, Math.sin(t * 0.7) * 0.03 + wave * 0.08);
    // The body turns a little with the head.
    rig.rotation.y = gaze.yaw * 0.25;
    // How they feel shows in how they hold themselves: sad and shy look down, sleepy nods off, love sways, laughing shakes.
    const cheer = rk ? span(ru, 0, 0.1, 0.85, 1) : 0, own = 1 - cheer;
    rig.rotation.z = 0;
    if (feel === "sad") { head.rotation.x += 0.32 * own; }
    else if (feel === "sleepy") { head.rotation.x += (0.28 + 0.14 * Math.max(0, Math.sin(t * 0.7))) * own; head.rotation.z += 0.14 * own; }
    else if (feel === "shy") { head.rotation.x += 0.2 * own; head.rotation.z += 0.16 * own; rig.rotation.y += Math.sin(t * 0.9) * 0.12 * own; }
    else if (feel === "love") { rig.rotation.z = Math.sin(t * 1.6) * 0.045; head.rotation.z += 0.1 + Math.sin(t * 1.6) * 0.05; }
    else if (feel === "laugh") { rig.position.y += Math.abs(Math.sin(t * 13)) * 0.35 * PX * own; head.rotation.x -= 0.12 * own; }
    else if (feel === "happy") { rig.position.y += Math.abs(Math.sin(t * 3.2)) * 0.45 * PX; }
    else if (feel === "surprised") { head.rotation.x -= 0.14 * own; }
    else if (feel === "angry") { head.rotation.x += 0.1 * own; head.rotation.y += Math.sin(t * 9) * 0.08 * span((t % 4) / 4, 0, 0.05, 0.2, 0.25) * own; }
    else if (feel === "unimpressed") { head.rotation.z += 0.12 * own; }
    else if (feel === "playful") { rig.rotation.z = Math.sin(t * 3) * 0.05; }
    // Together. (A tap's reaction takes the free hand for a moment.)
    let pairFace: Expression | null = null;
    const partner = pair?.partner();
    if (pair && partner) {
      const pt = motion ? time : 1.5, me = pair.role, own = rk ? 1 - span(ru, 0, 0.1, 0.85, 1) : 1;
      /** Aims the free hand at a point (in their rig's frame), `w` of the way. */
      const aimFree = (point: THREE.Vector3, w: number) => {
        reach.subVectors(point, freeArm.position).normalize();
        freeArm.quaternion.slerp(qArm.setFromUnitVectors(DOWN, reach), w);
      };
      const toRig = (world: THREE.Vector3) => { rig.updateMatrixWorld(true); return rig.worldToLocal(world); };
      if (pair.act === "hands") {
        // Side by side, the hands between them held, swinging softly together.
        partner.getWorldPosition(pairAt); group.getWorldPosition(selfAt);
        toRig(aimAt.copy(pairAt).add(selfAt).multiplyScalar(0.5));
        aimAt.y = (8.5 + Math.sin(pt * 1.3) * 0.5) * PX; aimAt.z += Math.sin(pt * 1.3) * 1.2 * PX;
        aimFree(aimAt, own);
        pairFace = Math.sin(pt * 0.5 + me) > 0.6 ? "happy" : null;
      } else if (pair.act === "hug") {
        // Arms round each other, one pair round the waist and the other round the shoulders, swaying together.
        partner.getWorldPosition(pairAt); toRig(pairAt);
        const yH = (me ? 19.5 : 14) * PX;
        // (One arm round them; the other keeps the flower up beside them.)
        reach.set(pairAt.x + sgn * 4.8 * PX, yH, pairAt.z - 1.5 * PX).sub(freeArm.position).normalize();
        freeArm.quaternion.slerp(qArm.setFromUnitVectors(DOWN, reach), own);
        rig.rotation.z = Math.sin(pt * 1.1) * 0.035 * (me ? -1 : 1);
        head.rotation.z += (me ? 0.2 : -0.2);
        pairFace = "happy";
        if (Math.floor(pt / 5.5) !== lastKiss && pt % 5.5 > 2.5) { lastKiss = Math.floor(pt / 5.5); if (me === 0) heartsDue = true; }
      } else if (pair.act === "kiss") {
        // Every six seconds the one on the left leans in for a kiss on the cheek; the other tilts their head to it.
        const k = (pt % 6) / 6, lean = span(k, 0.3, 0.42, 0.58, 0.72);
        if (me === 0) { rig.rotation.x = 0.17 * lean; head.rotation.x += 0.08 * lean; }
        else head.rotation.z += -0.26 * lean;
        pairFace = me === 0 ? "love" : lean > 0.3 ? "happy" : "love";
        if (Math.floor(pt / 6) !== lastKiss && k > 0.5) { lastKiss = Math.floor(pt / 6); if (me === 0) heartsDue = true; }
      } else if (pair.act === "dance") {
        // Slow dancing: round and round each other, a hand at the other's shoulder, the flower held up and out.
        const angle = me * Math.PI + pt * 0.5;
        group.position.set(pair.centre.x + Math.sin(angle) * pair.radius, 0, pair.centre.z + Math.cos(angle) * pair.radius);
        group.rotation.y = angle + Math.PI;
        partner.getWorldPosition(pairAt); toRig(pairAt);
        aimFree(aimAt.set(pairAt.x - sgn * 2 * PX, 19 * PX, pairAt.z - 2 * PX), own);
        holdArm.rotation.set(-0.55, 0, -1.05 * sgn);
        const step = Math.sin(pt * 2.6);
        legR.rotation.x = step * 0.16; legL.rotation.x = -step * 0.16;
        rig.position.y += Math.abs(step) * 0.4 * PX;
        rig.rotation.z = step * 0.03;
        pairFace = "love";
      } else if (pair.act === "propose") {
        const k = (pt % 10) / 10;
        if (me === 0) {
          // Down on one knee, the ring held up to her.
          const kneel = smooth(0, 1.4, pt);
          rig.position.y -= 5 * PX * kneel;
          legR.rotation.x = -0.95 * kneel; legL.rotation.x = 1.15 * kneel;
          partner.getWorldPosition(pairAt); toRig(pairAt);
          // (The ring held out toward her, at her waist.)
          aimFree(aimAt.set(pairAt.x * 0.55, 14 * PX, pairAt.z * 0.55 + 6 * PX), kneel * own);
          pairFace = "love";
        } else {
          // Surprised, her hand to her mouth; then yes: heart eyes, a happy hop, hearts.
          const gasp = span(k, 0.08, 0.16, 0.36, 0.42), yes = smooth(0.4, 0.44, k) * (1 - smooth(0.96, 1, k));
          freeArm.quaternion.slerp(qKiss.setFromUnitVectors(DOWN, kissLips), gasp * own);
          rig.position.y += Math.sin(THREE.MathUtils.clamp((k - 0.42) / 0.08, 0, 1) * Math.PI) * 3.5 * PX;
          pairFace = yes > 0.5 ? "love" : gasp > 0.2 ? "surprised" : null;
          if (Math.floor(pt / 10) !== lastKiss && k > 0.43) { lastKiss = Math.floor(pt / 10); heartsDue = true; }
        }
      }
    }

    // The face: a smile for a tap (a love-struck one for a kiss) or a cat to stroke, else how they feel; blinking.
    const blinkAt = ((t + offset * 3) % 4.3), blinkNow = motion && blinkAt < 0.13;
    showFace(rk === "kiss" ? "love" : rk ? "happy" : petting > 0.5 ? "happy" : pairFace ?? feel ?? "neutral", blinkNow);

    // A cat at their feet: they bow down from the hips, look down at it, and stroke its back with the free hand, slowly,
    // from its head toward its tail (the flower stays in the other hand).
    const cat = cast.pet?.();
    petting += ((cat ? 1 : 0) - petting) * (motion ? 1 - Math.exp(-dt * 2.2) : 1);
    if (petting > 0.005) {
      rig.updateMatrixWorld(true);
      let want = bowAngle;
      if (cat) {
        // Its back, in their own frame: about three fifths of the way up a standing cat, stroked along its length.
        cat.getWorldScale(catScale);
        cat.getWorldPosition(catBack);
        catBack.y += 0.28 * catScale.y;
        rig.worldToLocal(catBack);
        catBack.x += Math.sin(t * 2.6) * 0.07;
        // Bowed just deep enough for the hand to reach it (the arm is 12 pixels long, from 10 above the hips; never more than ~35°, so their face still shows).
        const c = THREE.MathUtils.clamp((catBack.y / PX - 12 + 11) / 10, Math.cos(0.62), Math.cos(0.18));
        want = Math.acos(c);
      }
      bowAngle += (want - bowAngle) * (motion ? 1 - Math.exp(-dt * 3) : 1);
      const bow = bowAngle * petting;
      body.rotation.x = bow;
      for (const [joint, at] of rest) joint.position.copy(at).sub(HIP).applyAxisAngle(RIGHT_AXIS, bow).add(HIP);
      // Looking down at it, the head bowed a little further than the body.
      head.rotation.x = -gaze.pitch * (1 - petting) + petting * (bow * 0.75 + 0.12);
      // The free hand: from the shoulder toward the cat's back, rising and falling softly as it strokes.
      if (cat) {
        shoulder.copy(freeArm.position);
        reach.subVectors(catBack, shoulder);
        reach.y += Math.max(0, Math.sin(t * 2.6 + 1.2)) * 0.03;
        qArm.setFromUnitVectors(DOWN, reach.normalize());
        freeArm.quaternion.slerp(qArm, petting);
      }
    } else if (body.rotation.x) {
      body.rotation.x = 0; bowAngle = 0;
      for (const [joint, at] of rest) joint.position.copy(at);
    }
  };
  frame(0);
  return {
    object: group,
    update(t) { frame(t); },
    hearts() { const due = heartsDue; heartsDue = false; return due; },
    poke() {
      const kind = (["wave", "kiss", "hop"] as const)[pokes++ % 3];
      react = { kind, at: last };
      // (Hearts as the kiss leaves the hand, at the top of the hop, or as the wave begins.)
      return kind === "kiss" ? 1.25 : kind === "hop" ? 0.4 : 0.3;
    },
  };
}
