// Handcrafted AAA Procedural 3D Papercraft Inside-the-House Christmas Living Room.
// Full enclosed 4-wall + wood-beamed ceiling folded-paper interior (ZERO outside blue void from any angle!):
//  · Honey-oak plank cardstock floor + fringed braided holiday rug + sunlit window floor pool by day
//  · Full wainscoted holiday wallpaper on all 4 walls + paneled ceiling + 5 walnut rafters + hanging Moravian paper stars
//  · Grand paned cottage bay window overlooking a 3D layered snowy winter landscape that responds to Sunny Day (with
//    angled volumetric golden sunbeams streaming across the room!), Golden Sunset, and Starry Moonlit Night
//  · Box-folded brick fireplace rising to the ceiling with carved mantel, firewood basket, animated origami fire,
//    glowing candles, 3 patterned stockings, floral mantel garland & lush 3D floral wreath
//  · Towering 3.85u origami Christmas tree with gold tinsel, InstancedMesh twinkling fairy lights, floral ornaments,
//    glowing star topper, ruffled tree skirt & 10 ribboned folded-paper gifts
//  · Distinct handcrafted Boy & Girl folded-paper characters (Girl: long flowing wavy layered hair, bangs, eyelashes,
//    festive hair bow, A-line Nordic holiday sweater-dress & fur-trimmed boots; Boy: tousled hair, Nordic knit sweater,
//    scarf, trousers & steaming hot cocoa; Couple adds a gently bobbing cut-paper heart between them!)
//  · Adorable animated folded-paper tabby cat (on fringed cushion) & golden retriever puppy (floppy 3D ears & wagging tail)
//  · Wingback armchair with draped knit plaid throw + ottoman, pleated floor lamp, coffee table with vase of the user's
//    named flowers + gingerbread cookies + cocoa, tall bookshelf with snow globe, framed floral art & wall clock
//  · Performance-first: ALL 70 fairy bulbs in 1 InstancedMesh, window snow in 1 InstancedMesh, hearth dust in 1 InstancedMesh,
//    only 2 finite PointLights, crisp 512px procedural paper stock textures!
import * as THREE from "three";
import type { FlowerSpec } from "@/lib/flower-spec";
import {
  createPaperMaterial,
  foldedBoxTube,
  foldedGiftBox,
  getPaperStock,
  makeCard,
  mixHex,
  paperShape,
  prng,
  rgbaHex,
  shadePaper,
  type CardPaintFn,
  type Pt2,
} from "./paperKit";
import {
  makePaperCampfire3D,
  makePaperFlowerCluster,
  makePaperHeroGiftBox3D,
  makePaperHeartStems3D,
  makePaperTree3D,
  paintPaperBlossom,
  type PaperPalette,
} from "./papercraftAssets";

function circlePts(radius: number, n = 16): Pt2[] {
  const pts: Pt2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([Math.cos(a) * radius, Math.sin(a) * radius + radius]);
  }
  return pts;
}

/** Clean 3D folded cardstock box with distinct front & side artwork (inset sides -> ZERO corner Z-fighting!). */
function makeFoldedCabinet(
  w: number,
  h: number,
  d: number,
  opts: { seed: number; baseColorHint: string; frontPaint: CardPaintFn; sidePaint: CardPaintFn; lidPaint?: CardPaintFn },
): THREE.Group {
  const g = new THREE.Group();
  const t = 0.032;
  const base = { thickness: t, baseColorHint: opts.baseColorHint, folds: ["bottom", "left", "right"] as ("bottom" | "left" | "right")[] };
  const front = makeCard(paperShape.rect(w, h), { ...base, seed: opts.seed, paint: opts.frontPaint });
  front.position.z = d * 0.5;
  const back = makeCard(paperShape.rect(w, h), { ...base, seed: opts.seed + 1, paint: opts.sidePaint });
  back.position.z = -d * 0.5;
  back.rotation.y = Math.PI;
  const innerD = Math.max(0.04, d - t * 1.15);
  const sideR = makeCard(paperShape.rect(innerD, h), { ...base, seed: opts.seed + 2, paint: opts.sidePaint });
  sideR.position.x = w * 0.5 - t * 0.54;
  sideR.rotation.y = Math.PI * 0.5;
  const sideL = makeCard(paperShape.rect(innerD, h), { ...base, materials: sideR.material as THREE.MeshLambertMaterial[], paint: opts.sidePaint });
  sideL.position.x = -(w * 0.5 - t * 0.54);
  sideL.rotation.y = -Math.PI * 0.5;
  g.add(front, back, sideR, sideL);
  if (opts.lidPaint) {
    const lid = makeCard(paperShape.rect(w - 0.01, innerD), {
      thickness: t * 0.85,
      seed: opts.seed + 3,
      back: "kraft",
      folds: [],
      baseColorHint: opts.baseColorHint,
      paint: opts.lidPaint,
    });
    lid.rotation.x = -Math.PI / 2;
    lid.position.set(0, h - t * 0.45, innerD * 0.5);
    g.add(lid);
  }
  return g;
}

// ---------------------------------------------------------------------------
// 1. Enclosed Folded-Paper House Interior Shell (Floor, Fringed Rug, 4 Walls,
//    Full Wood-Beamed Ceiling, Hanging Moravian Stars & Sunny/Night Bay Window)
// ---------------------------------------------------------------------------
function makeHardwoodFloorAndRug(pal: PaperPalette, seed: number): THREE.Group {
  const g = new THREE.Group();
  const stock = getPaperStock();

  // Crisp 512×512 honey-oak herringbone/plank cardstock floor (4x lower VRAM, super sharp!)
  const W = 512;
  const H = 512;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const r = prng(seed);

  const grad = ctx.createRadialGradient(W * 0.5, H * 0.42, 30, W * 0.5, H * 0.5, W * 0.68);
  grad.addColorStop(0, pal.night ? "#9e6d42" : pal.sunset ? "#b57c4b" : "#b8875a");
  grad.addColorStop(0.62, pal.night ? "#784e2e" : pal.sunset ? "#8e5c34" : "#93663e");
  grad.addColorStop(1, pal.night ? "#4c2e19" : pal.sunset ? "#623c20" : "#6b4728");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const rows = 22;
  const rowH = H / rows;
  for (let i = 0; i < rows; i++) {
    const y = i * rowH;
    const toneShift = (r() - 0.5) * 0.14;
    ctx.fillStyle = rgbaHex(shadePaper("#8f5e36", toneShift), 0.26);
    ctx.fillRect(0, y, W, rowH - 1.5);
    ctx.fillStyle = "rgba(38, 19, 8, 0.36)";
    ctx.fillRect(0, y, W, 1.5);
    ctx.fillStyle = "rgba(255, 234, 200, 0.14)";
    ctx.fillRect(0, y + 1.5, W, 1);
    const offset = (i % 3) * 90 + Math.floor(r() * 45);
    for (let x = offset; x < W; x += 155) {
      ctx.fillStyle = "rgba(38, 19, 8, 0.32)";
      ctx.fillRect(x, y, 1.5, rowH);
    }
  }

  // Realistic soft golden sunlit patch streaming onto the rich oak floor from the bay window during Day/Sunset!
  if (!pal.night) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const sg = ctx.createLinearGradient(W * 0.14, H * 0.22, W * 0.48, H * 0.58);
    sg.addColorStop(0, pal.sunset ? "rgba(245, 176, 108, 0.24)" : "rgba(255, 236, 190, 0.22)");
    sg.addColorStop(0.65, pal.sunset ? "rgba(235, 158, 92, 0.08)" : "rgba(255, 226, 174, 0.07)");
    sg.addColorStop(1, "rgba(255, 230, 180, 0)");
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(W * 0.12, H * 0.16);
    ctx.lineTo(W * 0.48, H * 0.32);
    ctx.lineTo(W * 0.42, H * 0.64);
    ctx.lineTo(W * 0.08, H * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.globalAlpha = 0.22;
  ctx.drawImage(stock.sheet, 0, 0, W, H);
  ctx.globalAlpha = 1;

  const floorTex = new THREE.CanvasTexture(c);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.anisotropy = 4;

  const floorMat = createPaperMaterial({
    map: floorTex,
    normalMap: stock.normalMap,
    normalScale: 0.44,
  });
  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(20.6, 0.18, 22.8), floorMat);
  floorMesh.position.set(0, -0.09, 6.1);
  floorMesh.receiveShadow = true;
  g.add(floorMesh);

  // Layered Cut-Paper Braided Holiday Rug with scalloped cream fringe border!
  const rugCanvas = document.createElement("canvas");
  rugCanvas.width = 512;
  rugCanvas.height = 512;
  const rctx = rugCanvas.getContext("2d")!;
  rctx.clearRect(0, 0, 512, 512);

  // Outer soft fringe scallops
  rctx.fillStyle = "#f4e8ce";
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    rctx.beginPath();
    rctx.arc(256 + Math.cos(a) * 243, 256 + Math.sin(a) * 176, 8.5, 0, Math.PI * 2);
    rctx.fill();
  }

  const rings: [number, string][] = [
    [240, "#f5e9d0"],
    [222, pal.crimson],
    [192, "#205139"],
    [168, "#f7edd7"],
    [140, shadePaper(pal.crimson, 0.08)],
    [104, pal.flowerGold],
    [72, "#24573e"],
    [40, "#f5e9d0"],
  ];
  for (const [rad, col] of rings) {
    rctx.fillStyle = col;
    rctx.beginPath();
    rctx.ellipse(256, 256, rad, rad * 0.72, 0, 0, Math.PI * 2);
    rctx.fill();
    rctx.strokeStyle = "rgba(48, 28, 16, 0.24)";
    rctx.lineWidth = 2.6;
    rctx.setLineDash([8, 6]);
    rctx.stroke();
    rctx.setLineDash([]);
  }
  rctx.globalAlpha = 0.22;
  rctx.drawImage(stock.sheet, 0, 0, 512, 512);
  rctx.globalAlpha = 1;

  const rugTex = new THREE.CanvasTexture(rugCanvas);
  rugTex.colorSpace = THREE.SRGBColorSpace;
  const rugMat = createPaperMaterial({
    map: rugTex,
    normalMap: stock.normalMap,
    normalScale: 0.44,
  });
  rugMat.transparent = true;
  rugMat.alphaTest = 0.25;
  rugMat.polygonOffset = true;
  rugMat.polygonOffsetFactor = -2;
  rugMat.polygonOffsetUnits = -2;

  const rug = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 4.35), rugMat);
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.014, 0.08);
  rug.receiveShadow = true;
  g.add(rug);

  return g;
}

function makeWallMaterial(pal: PaperPalette, panelsCount: number): THREE.MeshLambertMaterial {
  const stock = getPaperStock();
  const W = 512;
  const H = 512;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;

  // Realistic warm linen-oatmeal wallpaper in Day/Sunset (never washed-out pure white!), cozy amber-parchment at Night
  const wallTop = pal.night ? "#d2be9e" : pal.sunset ? "#d9bc9b" : "#d9c8ae";
  const wallMid = pal.night ? "#bda686" : pal.sunset ? "#c8a785" : "#cab79a";
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, wallMid);
  grad.addColorStop(0.55, wallTop);
  grad.addColorStop(1, shadePaper(wallMid, -0.12));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Elegant Regency vertical stripes & delicate golden diamond damask motifs
  for (let x = 0; x < W; x += 32) {
    ctx.fillStyle = pal.night ? "rgba(158, 124, 84, 0.17)" : "rgba(154, 122, 82, 0.18)";
    ctx.fillRect(x, 0, 12, H * 0.72);
  }
  ctx.fillStyle = pal.night ? "rgba(218, 172, 80, 0.28)" : "rgba(178, 134, 56, 0.26)";
  for (let y = 34; y < H * 0.68; y += 52) {
    for (let x = 16 + ((Math.round(y / 52)) % 2) * 16; x < W; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x + 3.2, y);
      ctx.lineTo(x, y + 4);
      ctx.lineTo(x - 3.2, y);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Deep realistic cedar/walnut wood wainscoting (bottom 28% of wall)
  const wainY = H * 0.72;
  ctx.fillStyle = pal.night ? "#734b30" : pal.sunset ? "#7e5234" : "#845839";
  ctx.fillRect(0, wainY, W, H - wainY);
  // Chair rail molding
  ctx.fillStyle = pal.night ? "#52321d" : "#5e3a22";
  ctx.fillRect(0, wainY - 8, W, 12);
  ctx.fillStyle = "rgba(255, 240, 212, 0.28)";
  ctx.fillRect(0, wainY - 8, W, 3);
  // Recessed wainscoting panels
  const pw = W / Math.max(4, panelsCount);
  for (let i = 0; i < panelsCount; i++) {
    ctx.strokeStyle = "rgba(48, 25, 12, 0.36)";
    ctx.lineWidth = 3.5;
    ctx.strokeRect(i * pw + 9, wainY + 13, pw - 18, H - wainY - 34);
    ctx.strokeStyle = "rgba(255, 240, 212, 0.22)";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(i * pw + 13, wainY + 17, pw - 26, H - wainY - 42);
  }
  // Baseboard & crown molding
  ctx.fillStyle = pal.night ? "#4b2c18" : "#613c22";
  ctx.fillRect(0, H - 20, W, 20);
  ctx.fillRect(0, 0, W, 22);
  ctx.fillStyle = "rgba(255, 240, 214, 0.28)";
  ctx.fillRect(0, 22, W, 3);

  ctx.globalAlpha = 0.22;
  ctx.drawImage(stock.sheet, 0, 0, W, H);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return createPaperMaterial({
    map: tex,
    normalMap: stock.normalMap,
    normalScale: 0.38,
  });
}

function makeCeilingMaterial(pal: PaperPalette): THREE.MeshLambertMaterial {
  const stock = getPaperStock();
  const W = 256;
  const H = 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = pal.night ? "#b0997c" : pal.sunset ? "#cfb394" : "#d8c7ae";
  ctx.fillRect(0, 0, W, H);
  // Subtle tongue-and-groove ceiling wood planks
  for (let y = 0; y < H; y += 24) {
    ctx.fillStyle = "rgba(92, 58, 32, 0.14)";
    ctx.fillRect(0, y, W, 2);
  }
  ctx.globalAlpha = 0.20;
  ctx.drawImage(stock.sheet, 0, 0, W, H);
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return createPaperMaterial({
    map: tex,
    normalMap: stock.normalMap,
    normalScale: 0.3,
  });
}

/** 3D Glowing Folded-Paper Moravian Christmas Star hanging gracefully from the ceiling beams! */
function makeMoravianStar3D(colorHex: string, scale = 0.26): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex).multiplyScalar(1.38) });
  const cordMat = new THREE.MeshBasicMaterial({ color: "#7a5330" });
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.45, 5), cordMat);
  cord.position.y = 0.22;
  g.add(cord);

  const spikeGeo = new THREE.ConeGeometry(0.068 * scale / 0.26, 0.28 * scale / 0.26, 4);
  const dirs: [number, number, number][] = [
    [0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1],
    [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0],
    [0, 0.7, 0.7], [0, 0.7, -0.7],
  ];
  const up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3();
  for (const [dx, dy, dz] of dirs) {
    const spike = new THREE.Mesh(spikeGeo, mat);
    v.set(dx, dy, dz).normalize();
    spike.quaternion.setFromUnitVectors(up, v);
    spike.position.copy(v).multiplyScalar(0.11 * scale / 0.26);
    g.add(spike);
  }
  return g;
}

/** Grand Frosted Paper Cottage Bay Window looking out into Sunny Winter Day, Golden Sunset, or Starry Night! */
function makeSnowyWindowUnit(pal: PaperPalette, seed: number): { group: THREE.Group; update: (t: number) => void } {
  const g = new THREE.Group();
  const winW = 2.45;
  const winH = 2.25;

  // 1. Exterior layered winter panorama inside the recessed window frame
  const skyCard = makeCard(paperShape.rect(winW, winH), {
    thickness: 0.04,
    seed: seed + 1,
    back: "kraft",
    noShadow: true,
    baseColorHint: pal.night ? "#1a2954" : pal.sunset ? "#e08c63" : "#7eb6e6",
    glowColor: pal.night ? "#a8ccff" : pal.sunset ? "#ffc67a" : "#fff0be",
    glowIntensity: pal.night ? 0.65 : pal.sunset ? 0.55 : 0.62,
    paint(P) {
      const topCol = pal.night ? "#0f193c" : pal.sunset ? "#4b386c" : "#4a92dc";
      const botCol = pal.night ? "#2d4882" : pal.sunset ? "#f7ad7c" : "#d8eeff";
      P.gradient(botCol, topCol, true);

      // Radiant Sun (Day/Sunset) OR Glowing Full Moon + Twinkling Stars (Night)
      if (pal.night) {
        P.glowPane((ctx) => {
          ctx.beginPath();
          ctx.arc(0.54, winH * 0.76, 0.25, 0, Math.PI * 2);
          ctx.fill();
        }, "#fff5c8");
        P.glowPane((ctx) => {
          for (const [sx, sy, sr] of [
            [-0.82, 1.88, 0.032], [-0.36, 1.98, 0.026], [0.06, 1.78, 0.024],
            [-0.64, 1.56, 0.022], [0.88, 1.74, 0.030], [-0.14, 1.48, 0.020],
            [-0.92, 1.32, 0.024], [0.22, 2.04, 0.026],
          ] as const) {
            ctx.beginPath();
            ctx.arc(sx, sy, sr, 0, Math.PI * 2);
            ctx.fill();
          }
        }, "#fff7dc");
      } else {
        // Bright Winter Sun + soft golden atmospheric halo + puffy snowy clouds!
        P.glowPane((ctx) => {
          ctx.beginPath();
          ctx.arc(0.42, winH * 0.76, pal.sunset ? 0.30 : 0.28, 0, Math.PI * 2);
          ctx.fill();
        }, pal.sunset ? "#ffd58a" : "#fff9d6");
        // Soft sunlit winter paper clouds
        P.layer((ctx) => {
          ctx.fillStyle = pal.sunset ? "#ffe0c8" : "#ffffff";
          for (const [cx, cy, cr] of [
            [-0.72, 1.74, 0.16], [-0.52, 1.78, 0.20], [-0.32, 1.74, 0.15],
            [0.62, 1.44, 0.14], [0.80, 1.48, 0.17], [0.95, 1.44, 0.13],
          ] as const) {
            ctx.beginPath();
            ctx.arc(cx, cy, cr, 0, Math.PI * 2);
            ctx.fill();
          }
        }, { depth: 0.4, shadow: 0.2 });
      }

      // Distant snow-capped Alpine paper mountains
      P.layer((ctx) => {
        ctx.fillStyle = pal.night ? "#1f355e" : pal.sunset ? "#846796" : "#89b3dc";
        ctx.beginPath();
        ctx.moveTo(-winW * 0.52, 0);
        ctx.lineTo(-0.78, 1.18);
        ctx.lineTo(-0.18, 0.68);
        ctx.lineTo(0.32, 1.12);
        ctx.lineTo(0.88, 0.86);
        ctx.lineTo(winW * 0.52, 0.64);
        ctx.lineTo(winW * 0.52, 0);
        ctx.closePath();
        ctx.fill();
      }, { depth: 0.55, shadow: 0.4 });

      // Rolling snowy hills
      P.layer((ctx) => {
        ctx.fillStyle = pal.night ? "#2d4978" : pal.sunset ? "#e6b8a2" : "#dfeefb";
        ctx.beginPath();
        ctx.moveTo(-winW * 0.52, 0);
        ctx.quadraticCurveTo(-0.42, 0.92, 0.36, 0.62);
        ctx.quadraticCurveTo(0.92, 0.86, winW * 0.52, 0.52);
        ctx.lineTo(winW * 0.52, 0);
        ctx.closePath();
        ctx.fill();
      }, { depth: 0.65, shadow: 0.42 });

      // Snow-dusted evergreen pines outside the cottage
      P.layer((ctx) => {
        ctx.fillStyle = pal.night ? "#183932" : "#256648";
        for (const [tx, th] of [[-0.86, 0.96], [-0.48, 0.78], [0.16, 0.86], [0.64, 1.02], [0.96, 0.76]] as const) {
          ctx.beginPath();
          ctx.moveTo(tx, 0.26 + th);
          ctx.lineTo(tx - 0.21, 0.26);
          ctx.lineTo(tx + 0.21, 0.26);
          ctx.closePath();
          ctx.fill();
        }
      }, { depth: 0.7, shadow: 0.45 });

      // Crisp white foreground snowdrift
      P.layer((ctx) => {
        ctx.fillStyle = pal.night ? "#cdddf4" : "#ffffff";
        ctx.beginPath();
        ctx.moveTo(-winW * 0.52, 0);
        ctx.quadraticCurveTo(0, 0.46, winW * 0.52, 0.30);
        ctx.lineTo(winW * 0.52, 0);
        ctx.closePath();
        ctx.fill();
      }, { depth: 0.82, shadow: 0.35, lip: 1.0 });
    },
  });
  skyCard.position.set(0, 0, 0.05);
  g.add(skyCard);

  // 2. ONE InstancedMesh for 22 gentle falling snowflakes strictly outside the glass (1 draw call!)
  const flakeCount = 22;
  const flakeGeo = new THREE.OctahedronGeometry(0.025, 0);
  const flakeMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const flakeInst = new THREE.InstancedMesh(flakeGeo, flakeMat, flakeCount);
  flakeInst.frustumCulled = false;
  const fr = prng(seed + 44);
  const flakeSeeds = Array.from({ length: flakeCount }, () => ({
    x: (fr() - 0.5) * (winW - 0.24),
    speed: 0.20 + fr() * 0.16,
    phase: fr() * 10,
    sc: 0.7 + fr() * 0.65,
  }));
  const flDummy = new THREE.Object3D();
  g.add(flakeInst);

  // 3. Chunky 3D Folded Cream Timber Window Frame + 6-Pane Cross Mullions + Wide Sill
  const stock = getPaperStock();
  const frameMat = createPaperMaterial({
    color: "#f6ecda",
    map: stock.map,
    normalMap: stock.normalMap,
    normalScale: 0.35,
  });
  const sillMat = createPaperMaterial({
    color: "#6b4328",
    map: stock.map,
    normalMap: stock.normalMap,
    normalScale: 0.38,
  });
  const barD = 0.12;
  const barT = 0.11;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(winW + barT * 2 + 0.16, barT + 0.04, barD + 0.04), frameMat);
  topBar.position.set(0, winH + barT * 0.5, 0.12);
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(winW + barT * 2 + 0.28, 0.13, barD + 0.16), sillMat);
  botBar.position.set(0, -0.05, 0.16);
  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(barT, winH, barD), frameMat);
  leftBar.position.set(-winW * 0.5 - barT * 0.5, winH * 0.5, 0.11);
  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(barT, winH, barD), frameMat);
  rightBar.position.set(winW * 0.5 + barT * 0.5, winH * 0.5, 0.11);
  const midV = new THREE.Mesh(new THREE.BoxGeometry(0.062, winH, 0.06), frameMat);
  midV.position.set(0, winH * 0.5, 0.12);
  const midH1 = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.058, 0.06), frameMat);
  midH1.position.set(0, winH * 0.36, 0.12);
  const midH2 = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.058, 0.06), frameMat);
  midH2.position.set(0, winH * 0.68, 0.12);
  g.add(topBar, botBar, leftBar, rightBar, midV, midH1, midH2);

  // Cute miniature potted flower resting on the window sill!
  const sillPot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.085, 0.15, 7),
    createPaperMaterial({ color: "#b56042", map: stock.map }),
  );
  sillPot.position.set(0.58, 0.09, 0.20);
  const sillBloom = makePaperFlowerCluster(pal, 0.17, seed + 55, true);
  sillBloom.position.set(0.58, 0.16, 0.20);
  g.add(sillPot, sillBloom);

  // 4. Folded Burgundy Paper Curtains tied back with golden paper ribbons + valance
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.030, winW + 1.05, 8), sillMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, winH + 0.24, 0.23);
  g.add(rod);

  for (const side of [-1, 1] as const) {
    const curtainPts: Pt2[] = [
      [-0.26, 0], [0.24, 0], [0.18, 0.82], [0.11, 1.08],
      [0.26, 1.76], [0.30, 2.54], [-0.28, 2.54], [-0.26, 1.3],
    ];
    const curtain = makeCard(curtainPts, {
      thickness: 0.048,
      seed: seed + side * 7,
      back: "mirror",
      noShadow: true,
      baseColorHint: pal.crimson,
      paint(P) {
        P.gradient(shadePaper(pal.crimson, -0.22), pal.crimson, true);
        P.ink((ctx) => {
          ctx.strokeStyle = rgbaHex(shadePaper(pal.crimson, -0.45), 0.55);
          ctx.lineWidth = 0.028;
          for (const fx of [-0.12, 0.0, 0.12]) {
            ctx.beginPath();
            ctx.moveTo(fx, 0.05);
            ctx.lineTo(fx * 0.65, 2.48);
            ctx.stroke();
          }
        });
        P.layer((ctx) => {
          ctx.fillStyle = pal.flowerGold;
          ctx.fillRect(-0.24, 1.02, 0.48, 0.12);
        }, { depth: 0.75, shadow: 0.65, lip: 1.0 });
      },
    });
    curtain.position.set(side * (winW * 0.5 + 0.18), -0.10, 0.23);
    if (side === -1) curtain.scale.x = -1;
    g.add(curtain);
  }

  // 5. Delicate Natural Golden Sunbeams streaming diagonally into the room on Sunny Day / Sunset (subtle & realistic, never milky!)
  if (!pal.night) {
    const beamC = document.createElement("canvas");
    beamC.width = 128;
    beamC.height = 128;
    const bctx = beamC.getContext("2d")!;
    const bg = bctx.createLinearGradient(0, 0, 0, 128);
    bg.addColorStop(0, pal.sunset ? "rgba(255, 198, 128, 0.14)" : "rgba(255, 242, 198, 0.12)");
    bg.addColorStop(0.55, pal.sunset ? "rgba(255, 182, 112, 0.045)" : "rgba(255, 236, 184, 0.04)");
    bg.addColorStop(1, "rgba(255, 240, 200, 0.0)");
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, 128, 128);
    const beamTex = new THREE.CanvasTexture(beamC);
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    for (const [bx, bz, w] of [[-0.55, 1.35, 0.95], [0.55, 1.45, 0.95]] as const) {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.6), beamMat);
      shaft.position.set(bx, winH * 0.34, bz);
      shaft.rotation.set(-0.78, 0.06, 0);
      shaft.userData.noAO = true;
      shaft.userData.noInk = true;
      g.add(shaft);
    }
  }

  return {
    group: g,
    update(t: number) {
      for (let i = 0; i < flakeCount; i++) {
        const fl = flakeSeeds[i];
        const u = ((t * fl.speed + fl.phase) % 1 + 1) % 1;
        flDummy.position.set(
          fl.x + Math.sin(t * 1.4 + fl.phase) * 0.06,
          winH - 0.12 - u * (winH - 0.24),
          0.095,
        );
        flDummy.scale.setScalar(fl.sc);
        flDummy.rotation.set(t + fl.phase, t * 0.7, 0);
        flDummy.updateMatrix();
        flakeInst.setMatrixAt(i, flDummy.matrix);
      }
      flakeInst.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Box-Folded Stone & Brick Christmas Fireplace with Firewood Basket, Animated Fire, Stockings, Candles & Wreath! */
function makePaperFireplace3D(pal: PaperPalette, seed: number): { group: THREE.Group; update: (t: number) => void } {
  const g = new THREE.Group();
  const stock = getPaperStock();

  // 1. Wide Stone Hearth Base Platform (solid cardstock top!)
  const hearth = foldedBoxTube(2.95, 0.18, 1.04, {
    seed: seed + 1,
    baseColorHint: "#9e9285",
    paint(P) {
      P.gradient("#857a6e", "#aca092", true);
    },
    lidPaint(P) {
      P.gradient("#988d80", "#bab0a2", true);
    },
  });
  hearth.position.set(0, 0, 0.12);
  g.add(hearth);

  // 2. Main Brick/Stone Chimney Breast rising seamlessly all the way into the 6.6u ceiling beam!
  const breast = makeFoldedCabinet(2.55, 6.55, 0.80, {
    seed: seed + 5,
    baseColorHint: "#a85d46",
    frontPaint(P) {
      P.gradient("#8a4733", "#b8684e", true);
      const brickH = 0.22;
      const brickW = 0.44;
      for (let row = 0; row < 30; row++) {
        const y = row * brickH;
        const off = (row % 2) * (brickW * 0.5);
        for (let x = -1.32 + off; x < 1.32; x += brickW) {
          const shade = ((row * 7 + Math.round(x * 10)) % 3 - 1) * 0.08;
          P.layer((ctx) => {
            ctx.fillStyle = shadePaper("#ad5e45", shade);
            ctx.fillRect(x + 0.025, y + 0.025, brickW - 0.05, brickH - 0.05);
          }, { depth: 0.4, shadow: 0.35, lip: 0.65 });
        }
      }
      // Dark arched firebox opening
      P.layer((ctx) => {
        ctx.fillStyle = "#1e100a";
        ctx.beginPath();
        ctx.moveTo(-0.60, 0.16);
        ctx.lineTo(-0.60, 1.02);
        ctx.quadraticCurveTo(0, 1.40, 0.60, 1.02);
        ctx.lineTo(0.60, 0.16);
        ctx.closePath();
        ctx.fill();
      }, { depth: 0.9, shadow: 0.8 });
      // Cream limestone keystone arch border
      P.ink((ctx) => {
        ctx.strokeStyle = "#e6d8c0";
        ctx.lineWidth = 0.095;
        ctx.beginPath();
        ctx.moveTo(-0.64, 0.16);
        ctx.lineTo(-0.64, 1.02);
        ctx.quadraticCurveTo(0, 1.42, 0.64, 1.02);
        ctx.lineTo(0.64, 0.16);
        ctx.stroke();
      });
    },
    sidePaint(P) {
      P.gradient("#7d402d", "#9f553f", true);
    },
  });
  breast.position.set(0, 0.04, 0);
  g.add(breast);

  // 3. Carved Walnut Mantelpiece Shelf (solid cardstock top!)
  const mantel = foldedBoxTube(2.82, 0.18, 0.98, {
    seed: seed + 9,
    baseColorHint: "#653e23",
    paint(P) {
      P.gradient("#4b2c17", "#7c4f2e", true);
    },
    lidPaint(P) {
      P.gradient("#5a361d", "#875634", true);
    },
  });
  mantel.position.set(0, 1.66, 0.10);
  g.add(mantel);

  // 4. Stacked Birch Firewood Basket tucked neatly on the left side of the hearth!
  const basketMat = createPaperMaterial({ color: "#8c5c32", map: stock.map, normalMap: stock.normalMap, normalScale: 0.4 });
  const logBark = createPaperMaterial({ color: "#5e3d24", map: stock.map });
  const logEnd = createPaperMaterial({ color: "#e8cfa6", map: stock.map });
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.24, 8), basketMat);
  basket.position.set(-1.12, 0.30, 0.38);
  basket.castShadow = true;
  g.add(basket);
  for (const [lx, ly, lz, rz] of [[-1.18, 0.42, 0.34, 0.2], [-1.06, 0.44, 0.40, -0.18], [-1.12, 0.48, 0.38, 0.08]] as const) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.32, 6), [logBark, logEnd, logEnd]);
    log.position.set(lx, ly, lz);
    log.rotation.set(Math.PI / 2, 0, rz);
    g.add(log);
  }

  // 5. Animated Cut-Paper Fire inside the firebox!
  const fire = makePaperCampfire3D(pal, seed + 14);
  fire.group.scale.setScalar(0.68);
  fire.group.position.set(0, 0.18, 0.40);
  g.add(fire.group);

  // 6. Lush Cut-Paper Evergreen Garland + User's Named Flowers along the Mantel!
  const garlandPts: Pt2[] = [];
  for (let i = 0; i <= 18; i++) {
    const u = i / 18;
    const x = -1.34 + u * 2.68;
    const sag = Math.sin(u * Math.PI * 3) * 0.08;
    garlandPts.push([x, 0.12 - Math.abs(sag) + 0.22]);
  }
  for (let i = 18; i >= 0; i--) {
    const u = i / 18;
    const x = -1.34 + u * 2.68;
    const sag = Math.sin(u * Math.PI * 3) * 0.10;
    garlandPts.push([x, 0.02 - Math.abs(sag)]);
  }
  const garland = makeCard(garlandPts, {
    thickness: 0.044,
    seed: seed + 22,
    back: "mirror",
    baseColorHint: pal.pineMid,
    glowColor: "#ffe28a",
    glowIntensity: pal.night ? 1.65 : 1.1,
    paint(P) {
      P.gradient(pal.pineDark, pal.pineLight, true);
      P.glowPane((ctx) => {
        for (let x = -1.16; x <= 1.16; x += 0.29) {
          ctx.beginPath();
          ctx.arc(x, 0.15 + Math.sin(x * 4) * 0.04, 0.038, 0, Math.PI * 2);
          ctx.fill();
        }
      }, "#ffdf80");
      for (let i = 0; i < 5; i++) {
        const bs = pal.bloomStyles[i % pal.bloomStyles.length];
        const fx = -0.96 + i * 0.48;
        paintPaperBlossom(P, fx, 0.17, 0.12, bs.color, bs.center, 5, i * 0.7, bs);
      }
    },
  });
  garland.position.set(0, 1.60, 0.60);
  g.add(garland);

  // 7. Three Detailed Patterned Folded-Paper Christmas Stockings hanging below the mantel!
  const stockColors = [pal.crimson, pal.pineMid, mixHex(pal.crimson, "#a52a45", 0.35)];
  const stockXs = [-0.78, 0.0, 0.78];
  const stockings: THREE.Mesh[] = [];
  stockXs.forEach((sx, si) => {
    const stPts: Pt2[] = [
      [-0.13, 0.50], [0.13, 0.50], [0.12, 0.19], [0.24, 0.10],
      [0.22, 0.01], [0.06, 0.0], [-0.12, 0.08], [-0.13, 0.36],
    ];
    const st = makeCard(stPts, {
      thickness: 0.038,
      seed: seed + 30 + si * 5,
      back: "mirror",
      baseColorHint: stockColors[si],
      paint(P) {
        P.gradient(shadePaper(stockColors[si], -0.2), stockColors[si], true);
        // Knit holiday stripes on the stocking body
        P.layer((ctx) => {
          ctx.fillStyle = rgbaHex(pal.cream, 0.78);
          ctx.fillRect(-0.12, 0.28, 0.24, 0.036);
          ctx.fillRect(-0.12, 0.18, 0.24, 0.028);
        }, { depth: 0.4, shadow: 0.25 });
        // Fluffy cream fur cuff at top
        P.layer((ctx) => {
          ctx.fillStyle = pal.cream;
          ctx.fillRect(-0.16, 0.40, 0.32, 0.12);
        }, { depth: 0.75, shadow: 0.65, lip: 1.0 });
        // Contrast gold heel & toe patch
        P.layer((ctx) => {
          ctx.fillStyle = pal.flowerGold;
          ctx.beginPath();
          ctx.arc(0.17, 0.06, 0.075, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.5, shadow: 0.45 });
      },
    });
    st.position.set(sx, 1.14, 0.60);
    st.rotation.z = (si - 1) * 0.06;
    g.add(st);
    stockings.push(st);
  });

  // 8. Glowing Pillar Candles on the Mantel + Lush 3D Floral Wreath on the Chimney Breast!
  const candleMat = createPaperMaterial({ color: "#fbf3e0", map: stock.map, normalMap: stock.normalMap, normalScale: 0.3 });
  const brassMat = createPaperMaterial({ color: "#cfa54c", map: stock.map });
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffe47a").multiplyScalar(1.4) });
  const candleFlames: THREE.Mesh[] = [];
  for (const [cx, ch] of [[-1.12, 0.36], [-0.90, 0.26], [0.92, 0.28], [1.12, 0.38]] as const) {
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.045, 8), brassMat);
    holder.position.set(cx, 1.86, 0.32);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, ch, 8), candleMat);
    body.position.set(cx, 1.88 + ch * 0.5, 0.32);
    body.castShadow = true;
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.095, 6), flameMat);
    fl.position.set(cx, 1.88 + ch + 0.05, 0.32);
    g.add(holder, body, fl);
    candleFlames.push(fl);
  }

  // Ornate Floral Christmas Wreath hung proudly above the mantel
  const wreathPts: Pt2[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rad = 0.64 + (i % 2) * 0.07;
    wreathPts.push([Math.cos(a) * rad, Math.sin(a) * rad + 0.70]);
  }
  const wreath = makeCard(wreathPts, {
    thickness: 0.056,
    seed: seed + 60,
    back: "mirror",
    baseColorHint: pal.pineMid,
    glowColor: "#ffe28a",
    glowIntensity: pal.night ? 1.55 : 1.05,
    paint(P) {
      P.gradient(pal.pineDark, pal.pineLight, true);
      P.layer((ctx) => {
        ctx.fillStyle = "#9d533d";
        ctx.beginPath();
        ctx.arc(0, 0.70, 0.29, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.75, shadow: 0.7 });
      P.glowPane((ctx) => {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 0.46, 0.70 + Math.sin(a) * 0.46, 0.038, 0, Math.PI * 2);
          ctx.fill();
        }
      }, "#ffe28a");
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.2;
        const bs = pal.bloomStyles[i % pal.bloomStyles.length];
        paintPaperBlossom(P, Math.cos(a) * 0.47, 0.70 + Math.sin(a) * 0.47, 0.12, bs.color, bs.center, 5, i, bs);
      }
      // Lush crimson velvet ribbon bow + tails at bottom of wreath
      P.layer((ctx) => {
        ctx.fillStyle = pal.crimson;
        ctx.beginPath();
        ctx.ellipse(-0.16, 0.21, 0.16, 0.09, -0.32, 0, Math.PI * 2);
        ctx.ellipse(0.16, 0.21, 0.16, 0.09, 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-0.08, 0.04, 0.06, 0.18);
        ctx.fillRect(0.02, 0.04, 0.06, 0.18);
      }, { depth: 0.82, shadow: 0.65, lip: 1.0 });
    },
  });
  wreath.position.set(0, 2.48, 0.44);
  g.add(wreath);

  return {
    group: g,
    update(t: number) {
      fire.update(t);
      candleFlames.forEach((fl, i) => {
        fl.scale.y = 0.90 + Math.sin(t * 9.5 + i * 1.9) * 0.16;
        fl.scale.x = 0.95 + Math.cos(t * 7.2 + i * 2.1) * 0.08;
      });
      stockings.forEach((st, i) => {
        st.rotation.z = (i - 1) * 0.06 + Math.sin(t * 1.3 + i * 1.1) * 0.015;
      });
    },
  };
}

// ---------------------------------------------------------------------------
// 2. Hero Indoor Origami Christmas Tree + Batched 3D Twinkling Fairy Lights!
//    Returns bulb world positions so ALL tree & ceiling bulbs render in 1 single InstancedMesh!
// ---------------------------------------------------------------------------
function makeIndoorLitChristmasTree3D(
  pal: PaperPalette,
  height = 3.85,
  seed = 210,
): { group: THREE.Group; bulbPositions: { pos: THREE.Vector3; color: string; phase: number; speed: number }[] } {
  const g = new THREE.Group();

  const baseTree = makePaperTree3D(pal, "decoratedPine", height, seed);
  g.add(baseTree);

  // Ruffled crimson holiday tree skirt with cream trim
  const stock = getPaperStock();
  const skirtMat = createPaperMaterial({ color: pal.crimson, map: stock.map, normalMap: stock.normalMap, normalScale: 0.4 });
  const skirtTrimMat = createPaperMaterial({ color: pal.cream, map: stock.map });
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.96, 0.065, 14), skirtMat);
  skirt.position.y = 0.032;
  skirt.receiveShadow = true;
  const skirtTrim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.025, 6, 18), skirtTrimMat);
  skirtTrim.rotation.x = Math.PI / 2;
  skirtTrim.position.y = 0.035;
  g.add(skirt, skirtTrim);

  // Spiral golden garland cord hugging the origami boughs snugly (zero floating!)
  const bulbColors = ["#ffe178", "#ff6b6b", "#7bf0a8", "#ffeaab", "#7ecaff", "#ffb35e"];
  const totalBulbs = 42;
  const trunkH = height * 0.17;
  const maxR = height * 0.272;
  const spiralTurns = 4.4;

  const wirePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 72; i++) {
    const u = i / 72;
    const y = trunkH + 0.14 + u * (height - trunkH - 0.36);
    const rad = maxR * (1 - u * 0.85) + 0.022;
    const ang = u * Math.PI * 2 * spiralTurns;
    wirePts.push(new THREE.Vector3(Math.cos(ang) * rad, y, Math.sin(ang) * rad));
  }
  const wireCurve = new THREE.CatmullRomCurve3(wirePts);
  const wireGeo = new THREE.TubeGeometry(wireCurve, 64, 0.015, 5, false);
  const wireMat = createPaperMaterial({ color: "#dcb352" });
  g.add(new THREE.Mesh(wireGeo, wireMat));

  const bulbPositions: { pos: THREE.Vector3; color: string; phase: number; speed: number }[] = [];
  for (let i = 0; i < totalBulbs; i++) {
    const u = (i + 0.5) / totalBulbs;
    bulbPositions.push({
      pos: wireCurve.getPoint(u),
      color: bulbColors[i % bulbColors.length],
      phase: i * 0.65,
      speed: 2.0 + (i % 4) * 0.52,
    });
  }

  // Handcrafted cut-paper flower blossoms nestled gently into the front boughs
  const blossomSpots: [number, number, number][] = [
    [0.14, height * 0.33, 0.76],
    [-0.58, height * 0.42, 0.52],
    [0.56, height * 0.50, 0.46],
    [-0.24, height * 0.64, 0.50],
    [0.24, height * 0.75, 0.38],
  ];
  blossomSpots.forEach(([bx, by, bz], idx) => {
    const bs = pal.bloomStyles[idx % pal.bloomStyles.length];
    const bloom = makeCard(circlePts(0.18, 12), {
      thickness: 0.026,
      seed: seed + 160 + idx * 7,
      back: "mirror",
      baseColorHint: bs.color,
      paint(P) {
        paintPaperBlossom(P, 0, 0.18, 0.16, bs.color, bs.center, 5, idx * 0.8, bs);
      },
    });
    bloom.position.set(bx, by, bz);
    bloom.rotation.y = Math.atan2(bx, bz);
    g.add(bloom);
  });

  return { group: g, bulbPositions };
}

// ---------------------------------------------------------------------------
// 3. Handcrafted 3D Folded-Paper Boy & Girl Characters (Distinct Silhouettes!)
//    · Girl: Lush long flowing wavy layered paper hair behind head & shoulders,
//      side-swept bangs, sparkling eyes with curved eyelashes, festive ribbon hair bow,
//      flared A-line Nordic Christmas sweater-dress, cream leggings & fur-trimmed boots!
//    · Boy: Styled tousled layered paper hair, Nordic knit sweater, scarf, trousers & cocoa!
// ---------------------------------------------------------------------------
function makePaperPerson3D(
  pal: PaperPalette,
  seed: number,
  opts: { gender?: "boy" | "girl"; sweaterColor?: string; hairColor?: string; holdingFlowers?: boolean; scale?: number } = {},
): { group: THREE.Group; animate: (t: number) => void } {
  const g = new THREE.Group();
  const gender = opts.gender ?? "boy";
  const isGirl = gender === "girl";
  const sweater = opts.sweaterColor ?? (isGirl ? "#225c42" : pal.crimson);
  const hair = opts.hairColor ?? (isGirl ? "#3d2215" : "#4a2e1d");
  const legCol = isGirl ? "#efe3cf" : "#2c3d59"; // cozy cream winter tights for girl, navy denim for boy
  const bootCol = isGirl ? "#7a4427" : "#54301b";
  const skin = "#f6ceb3";
  const rosy = "#e98a82";
  const scale = opts.scale ?? 1.0;

  // 1. Legs & Cozy Fur-Trimmed Winter Boots
  const legPts: Pt2[] = isGirl
    ? [[-0.085, 0], [0.11, 0], [0.11, 0.13], [0.075, 0.17], [0.075, 0.56], [-0.075, 0.56]]
    : [[-0.10, 0], [0.13, 0], [0.13, 0.12], [0.09, 0.16], [0.09, 0.58], [-0.09, 0.58]];
  for (const side of [-1, 1] as const) {
    const leg = makeCard(legPts, {
      thickness: 0.074,
      seed: seed + side * 3,
      back: "mirror",
      baseColorHint: legCol,
      paint(P) {
        P.gradient(shadePaper(legCol, -0.14), legCol, true);
        P.layer((ctx) => {
          ctx.fillStyle = bootCol;
          ctx.fillRect(-0.11, 0, 0.24, 0.16);
        }, { depth: 0.65, shadow: 0.55 });
        P.layer((ctx) => {
          ctx.fillStyle = pal.cream;
          ctx.fillRect(-0.095, 0.14, 0.19, 0.055);
        }, { depth: 0.65, shadow: 0.5 });
      },
    });
    leg.position.set(side * (isGirl ? 0.115 : 0.14), 0, 0.01);
    leg.rotation.y = side * 0.10;
    g.add(leg);
  }

  // 2. Torso: Flared A-Line Holiday Sweater Dress (Girl) vs Nordic Knit Sweater (Boy)
  const torsoPts: Pt2[] = isGirl
    ? [
        // Graceful flared pleated A-line holiday sweater-dress (y = 0..0.90, mounted at y = 0.34 -> waist at 0.68, top at 1.24!)
        [-0.36, 0.0], [0.36, 0.0], [0.27, 0.34], [0.22, 0.52], [0.24, 0.78],
        [0.13, 0.90], [-0.13, 0.90], [-0.24, 0.78], [-0.22, 0.52], [-0.27, 0.34],
      ]
    : [
        [-0.27, 0], [0.27, 0], [0.29, 0.34], [0.25, 0.66], [0.14, 0.72],
        [-0.14, 0.72], [-0.25, 0.66], [-0.29, 0.34],
      ];
  const torsoY = isGirl ? 0.34 : 0.52;

  const torsoBack = makeCard(torsoPts, {
    thickness: 0.050,
    seed: seed + 10,
    back: "mirror",
    baseColorHint: shadePaper(sweater, -0.18),
    paint(P) {
      P.gradient(shadePaper(sweater, -0.25), shadePaper(sweater, -0.06), true);
    },
  });
  torsoBack.position.set(0, torsoY, -0.048);

  const torsoFront = makeCard(torsoPts, {
    thickness: 0.056,
    seed: seed + 11,
    back: "mirror",
    baseColorHint: sweater,
    paint(P) {
      P.gradient(shadePaper(sweater, -0.16), sweater, true);
      if (isGirl) {
        // Cozy cream lace & snowflake hem along the bottom of her A-line skirt
        P.layer((ctx) => {
          ctx.fillStyle = pal.cream;
          ctx.fillRect(-0.37, 0.02, 0.74, 0.085);
        }, { depth: 0.65, shadow: 0.45, lip: 0.85 });
        // Delicate gold ribbon sash belt at her cinched waist + bow!
        P.layer((ctx) => {
          ctx.fillStyle = pal.crimson;
          ctx.fillRect(-0.24, 0.44, 0.48, 0.068);
          ctx.beginPath();
          ctx.ellipse(-0.075, 0.475, 0.065, 0.040, -0.25, 0, Math.PI * 2);
          ctx.ellipse(0.075, 0.475, 0.065, 0.040, 0.25, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.75, shadow: 0.6, lip: 0.9 });
        // Nordic knit cream & gold diamond yoke across upper bodice
        P.layer((ctx) => {
          ctx.fillStyle = pal.cream;
          ctx.fillRect(-0.24, 0.63, 0.48, 0.12);
        }, { depth: 0.55, shadow: 0.4 });
        P.layer((ctx) => {
          ctx.fillStyle = pal.flowerGold;
          for (const dx of [-0.14, -0.045, 0.045, 0.14]) {
            ctx.beginPath();
            ctx.moveTo(dx, 0.73);
            ctx.lineTo(dx + 0.036, 0.69);
            ctx.lineTo(dx, 0.65);
            ctx.lineTo(dx - 0.036, 0.69);
            ctx.closePath();
            ctx.fill();
          }
        }, { depth: 0.55, shadow: 0.35 });
        // Soft fluffy cream Peter-Pan collar
        P.layer((ctx) => {
          ctx.fillStyle = pal.cream;
          ctx.beginPath();
          ctx.ellipse(-0.08, 0.84, 0.095, 0.052, 0.25, 0, Math.PI * 2);
          ctx.ellipse(0.08, 0.84, 0.095, 0.052, -0.25, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.75, shadow: 0.55, lip: 0.9 });
      } else {
        // Boy's chunky Nordic diamond holiday sweater + knit scarf
        P.layer((ctx) => {
          ctx.fillStyle = pal.cream;
          ctx.fillRect(-0.29, 0.42, 0.58, 0.15);
          ctx.fillRect(-0.28, 0.03, 0.56, 0.08);
        }, { depth: 0.65, shadow: 0.5, lip: 0.8 });
        P.layer((ctx) => {
          ctx.fillStyle = pal.flowerGold;
          for (const dx of [-0.18, -0.06, 0.06, 0.18]) {
            ctx.beginPath();
            ctx.moveTo(dx, 0.54);
            ctx.lineTo(dx + 0.045, 0.495);
            ctx.lineTo(dx, 0.45);
            ctx.lineTo(dx - 0.045, 0.495);
            ctx.closePath();
            ctx.fill();
          }
        }, { depth: 0.55, shadow: 0.4 });
        P.layer((ctx) => {
          ctx.fillStyle = pal.pineMid;
          ctx.fillRect(-0.18, 0.62, 0.36, 0.11);
          ctx.fillRect(0.04, 0.34, 0.11, 0.30);
        }, { depth: 0.8, shadow: 0.7, lip: 0.9 });
      }
    },
  });
  torsoFront.position.set(0, torsoY, 0.016);
  g.add(torsoBack, torsoFront);

  // 3. Arms
  const armW = isGirl ? 0.072 : 0.085;
  const armPts: Pt2[] = [[-armW, 0], [armW, 0], [armW * 1.1, 0.42], [-armW * 1.1, 0.42]];
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(isGirl ? -0.25 : -0.30, 1.14, 0.03);
  const leftArm = makeCard(armPts, {
    thickness: 0.044,
    seed: seed + 20,
    back: "mirror",
    baseColorHint: sweater,
    paint(P) {
      P.gradient(shadePaper(sweater, -0.18), sweater, true);
      P.layer((ctx) => {
        ctx.fillStyle = pal.cream;
        ctx.fillRect(-armW * 1.1, 0.04, armW * 2.2, 0.068);
      }, { depth: 0.55, shadow: 0.4 });
      P.layer((ctx) => {
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(0, 0.02, 0.060, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.65, shadow: 0.4 });
    },
  });
  leftArm.position.set(0, -0.36, 0);
  leftArmPivot.add(leftArm);
  leftArmPivot.rotation.z = isGirl ? -0.32 : -0.38;
  g.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(isGirl ? 0.25 : 0.30, 1.14, 0.06);
  const rightArm = makeCard(armPts, {
    thickness: 0.044,
    seed: seed + 22,
    back: "mirror",
    baseColorHint: sweater,
    paint(P) {
      P.gradient(shadePaper(sweater, -0.18), sweater, true);
      P.layer((ctx) => {
        ctx.fillStyle = pal.cream;
        ctx.fillRect(-armW * 1.1, 0.04, armW * 2.2, 0.068);
      }, { depth: 0.55, shadow: 0.4 });
      P.layer((ctx) => {
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(0, 0.02, 0.060, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.65, shadow: 0.4 });
    },
  });
  rightArm.position.set(0, -0.36, 0);
  rightArmPivot.add(rightArm);
  rightArmPivot.rotation.z = isGirl ? 0.48 : 0.52;
  g.add(rightArmPivot);

  if (opts.holdingFlowers) {
    const miniBouquet = makePaperFlowerCluster(pal, 0.26, seed + 88, true);
    miniBouquet.position.set(0.04, -0.33, 0.10);
    rightArmPivot.add(miniBouquet);
  } else {
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.062, 0.13, 8),
      createPaperMaterial({ color: pal.cream, map: getPaperStock().map }),
    );
    mug.position.set(0.04, -0.35, 0.10);
    const cocoa = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, 0.02, 8),
      createPaperMaterial({ color: "#522d1a" }),
    );
    cocoa.position.set(0.04, -0.29, 0.10);
    const marsh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.022, 6),
      createPaperMaterial({ color: "#ffffff" }),
    );
    marsh.position.set(0.05, -0.275, 0.11);
    rightArmPivot.add(mug, cocoa, marsh);
  }

  // 4. Head + Expressive Face + Distinct Long Flowing Wavy Hair (Girl) or Tousled Hair (Boy) + Santa Hat!
  // paperKit uses Y-up coordinates (head circle spans y = 0..0.44, center at y = 0.22)!
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.24, 0.03);

  if (isGirl) {
    // Lush cascading long wavy layered paper hair curtain behind head & shoulders!
    const longHairPts: Pt2[] = [
      [-0.31, -0.30], [-0.18, -0.36], [0.0, -0.32], [0.18, -0.36], [0.31, -0.30],
      [0.34, -0.06], [0.29, 0.14], [0.27, 0.34], [0.16, 0.46],
      [-0.16, 0.46], [-0.27, 0.34], [-0.29, 0.14], [-0.34, -0.06],
    ];
    const backHair = makeCard(longHairPts, {
      thickness: 0.056,
      seed: seed + 29,
      back: "mirror",
      baseColorHint: hair,
      paint(P) {
        P.gradient(shadePaper(hair, -0.20), shadePaper(hair, 0.10), true);
        // Soft paper hair wave strands
        P.ink((ctx) => {
          ctx.strokeStyle = rgbaHex(shadePaper(hair, 0.25), 0.35);
          ctx.lineWidth = 0.022;
          for (const hx of [-0.24, -0.14, 0.14, 0.24]) {
            ctx.beginPath();
            ctx.moveTo(hx, 0.36);
            ctx.quadraticCurveTo(hx * 1.15, 0.02, hx * 0.92, -0.28);
            ctx.stroke();
          }
        });
      },
    });
    backHair.position.set(0, 0.0, -0.078);
    headGroup.add(backHair);
  }

  const headPts = circlePts(0.22, 18);
  const headCard = makeCard(headPts, {
    thickness: 0.086,
    seed: seed + 30,
    back: "mirror",
    baseColorHint: skin,
    paint(P) {
      P.gradient(shadePaper(skin, -0.08), skin, true);
      if (isGirl) {
        // Girl's soft side-swept bangs + face-framing side locks strictly framing cheeks & forehead!
        P.layer((ctx) => {
          ctx.fillStyle = hair;
          ctx.beginPath();
          ctx.arc(0, 0.23, 0.228, 0.06, Math.PI - 0.06, false);
          // Sweeping asymmetrical bangs curving across upper forehead (strictly ABOVE eyes at y = 0.22!)
          ctx.lineTo(-0.22, 0.16);
          ctx.quadraticCurveTo(-0.17, 0.28, -0.05, 0.31);
          ctx.quadraticCurveTo(0.08, 0.36, 0.19, 0.26);
          ctx.lineTo(0.22, 0.16);
          ctx.closePath();
          ctx.fill();
        }, { depth: 0.78, shadow: 0.55, lip: 0.9 });
      } else {
        // Boy's clean tousled hair cap above eyes
        P.layer((ctx) => {
          ctx.fillStyle = hair;
          ctx.beginPath();
          ctx.arc(0, 0.23, 0.225, 0.12, Math.PI - 0.12, false);
          ctx.lineTo(-0.21, 0.26);
          ctx.quadraticCurveTo(-0.10, 0.34, 0.0, 0.31);
          ctx.quadraticCurveTo(0.11, 0.35, 0.21, 0.26);
          ctx.closePath();
          ctx.fill();
        }, { depth: 0.75, shadow: 0.55, lip: 0.85 });
      }
      // Warm rosy cheeks
      P.layer((ctx) => {
        ctx.fillStyle = rgbaHex(rosy, isGirl ? 0.72 : 0.58);
        ctx.beginPath();
        ctx.ellipse(-0.105, 0.158, 0.046, 0.028, 0, 0, Math.PI * 2);
        ctx.ellipse(0.105, 0.158, 0.046, 0.028, 0, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.25, shadow: 0.12 });

      // Sparkling eyes (with cute winged eyelashes for Girl!), tiny nose & warm upward smile!
      P.ink((ctx) => {
        ctx.fillStyle = "#26150c";
        ctx.beginPath();
        ctx.arc(-0.072, 0.218, isGirl ? 0.027 : 0.025, 0, Math.PI * 2);
        ctx.arc(0.072, 0.218, isGirl ? 0.027 : 0.025, 0, Math.PI * 2);
        ctx.fill();
        if (isGirl) {
          // Sweet curved feminine upper eyelashes!
          ctx.strokeStyle = "#26150c";
          ctx.lineWidth = 0.015;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(-0.095, 0.234); ctx.lineTo(-0.122, 0.252);
          ctx.moveTo(-0.088, 0.242); ctx.lineTo(-0.108, 0.262);
          ctx.moveTo(0.095, 0.234); ctx.lineTo(0.122, 0.252);
          ctx.moveTo(0.088, 0.242); ctx.lineTo(0.108, 0.262);
          ctx.stroke();
        }
        // Crisp white eye catchlights
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(-0.064, 0.228, 0.010, 0, Math.PI * 2);
        ctx.arc(0.080, 0.228, 0.010, 0, Math.PI * 2);
        ctx.fill();
        // Cute soft nose dot
        ctx.fillStyle = shadePaper(skin, -0.22);
        ctx.beginPath();
        ctx.arc(0, 0.175, 0.014, 0, Math.PI * 2);
        ctx.fill();
        // Happy upward U-smile (rosier tint for Girl!)
        ctx.strokeStyle = isGirl ? "#b54248" : "#7a3428";
        ctx.lineWidth = 0.020;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0.145, 0.052, Math.PI + 0.35, Math.PI * 2 - 0.35, false);
        ctx.stroke();
      });
    },
  });
  headGroup.add(headCard);

  // Cute tilted Santa hat perched cleanly on top of the hair (plus festive ribbon bow for Girl!)
  const hatPts: Pt2[] = isGirl
    ? [[-0.23, 0], [0.23, 0], [0.21, 0.14], [0.28, 0.28], [0.14, 0.39], [-0.06, 0.34], [-0.18, 0.18]]
    : [[-0.24, 0], [0.24, 0], [0.18, 0.18], [0.06, 0.34], [-0.14, 0.40], [-0.28, 0.28], [-0.21, 0.14]];
  const santaHat = makeCard(hatPts, {
    thickness: 0.060,
    seed: seed + 34,
    back: "mirror",
    baseColorHint: pal.crimson,
    paint(P) {
      P.gradient(shadePaper(pal.crimson, -0.18), pal.crimson, true);
      P.layer((ctx) => {
        ctx.fillStyle = pal.cream;
        ctx.fillRect(-0.25, -0.01, 0.50, 0.095);
        ctx.beginPath();
        ctx.arc(isGirl ? 0.25 : -0.25, 0.29, 0.068, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.8, shadow: 0.65, lip: 1.0 });
      if (isGirl) {
        // Adorable festive golden-pink bow & holly clip tucked on her hat brim!
        P.layer((ctx) => {
          ctx.fillStyle = pal.flowerGold;
          ctx.beginPath();
          ctx.ellipse(-0.16, 0.06, 0.075, 0.045, -0.25, 0, Math.PI * 2);
          ctx.ellipse(-0.04, 0.08, 0.075, 0.045, 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = pal.crimson;
          ctx.beginPath();
          ctx.arc(-0.10, 0.07, 0.032, 0, Math.PI * 2);
          ctx.fill();
        }, { depth: 0.85, shadow: 0.65, lip: 1.0 });
      }
    },
  });
  santaHat.position.set(0, 0.35, 0.02);
  headGroup.add(santaHat);
  g.add(headGroup);

  g.scale.setScalar(scale);

  return {
    group: g,
    animate(t: number) {
      headGroup.rotation.z = Math.sin(t * 1.35 + seed) * 0.035;
      leftArmPivot.rotation.z = (isGirl ? -0.32 : -0.38) + Math.sin(t * 1.9 + seed) * 0.09;
      rightArmPivot.rotation.z = (isGirl ? 0.48 : 0.52) + Math.cos(t * 1.4 + seed) * 0.04;
    },
  };
}

// ---------------------------------------------------------------------------
// 4. Handcrafted 3D Folded-Paper Pet Cat & Pet Dog (Adorable Parallel-Card Craft!)
// ---------------------------------------------------------------------------
function makePaperPetCat3D(pal: PaperPalette, seed: number): { group: THREE.Group; animate: (t: number) => void } {
  const g = new THREE.Group();
  const coat = "#e48c44";
  const stripe = "#b55d22";

  const cushion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.42, 0.09, 14),
    createPaperMaterial({ color: pal.pineMid, map: getPaperStock().map, normalMap: getPaperStock().normalMap, normalScale: 0.4 }),
  );
  cushion.position.y = 0.045;
  cushion.receiveShadow = true;
  cushion.castShadow = true;
  g.add(cushion);

  const bodyPts: Pt2[] = [
    [-0.22, 0], [0.22, 0], [0.24, 0.16], [0.18, 0.36],
    [0.12, 0.44], [-0.12, 0.44], [-0.18, 0.36], [-0.24, 0.16],
  ];
  const body = makeCard(bodyPts, {
    thickness: 0.11,
    seed: seed + 1,
    back: "mirror",
    baseColorHint: coat,
    paint(P) {
      P.gradient(shadePaper(coat, -0.14), coat, true);
      P.layer((ctx) => {
        ctx.fillStyle = pal.cream;
        ctx.beginPath();
        ctx.ellipse(0, 0.18, 0.11, 0.15, 0, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.55, shadow: 0.45 });
      P.layer((ctx) => {
        ctx.fillStyle = stripe;
        for (const sy of [0.12, 0.24, 0.34]) {
          ctx.fillRect(-0.23, sy, 0.10, 0.032);
          ctx.fillRect(0.13, sy, 0.10, 0.032);
        }
      }, { depth: 0.4, shadow: 0.3 });
      P.layer((ctx) => {
        ctx.fillStyle = pal.crimson;
        ctx.fillRect(-0.14, 0.38, 0.28, 0.055);
      }, { depth: 0.75, shadow: 0.65, lip: 0.9 });
      P.layer((ctx) => {
        ctx.fillStyle = pal.flowerGold;
        ctx.beginPath();
        ctx.arc(0, 0.37, 0.042, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.85, shadow: 0.7 });
      P.layer((ctx) => {
        ctx.fillStyle = pal.cream;
        ctx.beginPath();
        ctx.ellipse(-0.08, 0.04, 0.06, 0.04, 0, 0, Math.PI * 2);
        ctx.ellipse(0.08, 0.04, 0.06, 0.04, 0, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.65, shadow: 0.5 });
    },
  });
  body.position.set(0, 0.085, 0);
  g.add(body);

  const headPts: Pt2[] = [
    [-0.17, 0.04], [0.17, 0.04], [0.20, 0.18], [0.17, 0.36],
    [0.06, 0.28], [-0.06, 0.28], [-0.17, 0.36], [-0.20, 0.18],
  ];
  const head = makeCard(headPts, {
    thickness: 0.085,
    seed: seed + 4,
    back: "mirror",
    baseColorHint: coat,
    paint(P) {
      P.gradient(shadePaper(coat, -0.10), coat, true);
      P.layer((ctx) => {
        ctx.fillStyle = "#f2a9a2";
        ctx.beginPath();
        ctx.moveTo(-0.15, 0.32); ctx.lineTo(-0.09, 0.26); ctx.lineTo(-0.16, 0.22); ctx.closePath();
        ctx.moveTo(0.15, 0.32); ctx.lineTo(0.09, 0.26); ctx.lineTo(0.16, 0.22); ctx.closePath();
        ctx.fill();
      }, { depth: 0.5, shadow: 0.35 });
      P.layer((ctx) => {
        ctx.fillStyle = stripe;
        ctx.fillRect(-0.04, 0.23, 0.02, 0.05);
        ctx.fillRect(0.02, 0.23, 0.02, 0.05);
      }, { depth: 0.35, shadow: 0.2 });
      P.ink((ctx) => {
        ctx.fillStyle = "#243d2c";
        ctx.beginPath();
        ctx.arc(-0.075, 0.18, 0.026, 0, Math.PI * 2);
        ctx.arc(0.075, 0.18, 0.026, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(-0.068, 0.188, 0.008, 0, Math.PI * 2);
        ctx.arc(0.082, 0.188, 0.008, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#e57f7f";
        ctx.beginPath();
        ctx.arc(0, 0.135, 0.020, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#4d311d";
        ctx.lineWidth = 0.012;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(s * 0.07, 0.13); ctx.lineTo(s * 0.19, 0.145);
          ctx.moveTo(s * 0.07, 0.11); ctx.lineTo(s * 0.18, 0.095);
          ctx.stroke();
        }
      });
    },
  });
  head.position.set(0, 0.455, 0.035);
  g.add(head);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0.16, 0.14, -0.06);
  const tailPts: Pt2[] = [
    [-0.04, 0], [0.05, 0.02], [0.16, 0.16], [0.18, 0.34],
    [0.10, 0.38], [0.06, 0.20], [-0.03, 0.08],
  ];
  const tail = makeCard(tailPts, {
    thickness: 0.034,
    seed: seed + 9,
    back: "mirror",
    baseColorHint: coat,
    paint(P) {
      P.gradient(stripe, coat, true);
      P.layer((ctx) => {
        ctx.fillStyle = pal.cream;
        ctx.beginPath();
        ctx.arc(0.14, 0.35, 0.05, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.5, shadow: 0.3 });
    },
  });
  tailPivot.add(tail);
  g.add(tailPivot);

  return {
    group: g,
    animate(t: number) {
      tailPivot.rotation.z = Math.sin(t * 2.1 + seed) * 0.18;
      head.rotation.z = Math.sin(t * 1.1 + seed) * 0.055;
    },
  };
}

function makePaperPetDog3D(pal: PaperPalette, seed: number): { group: THREE.Group; animate: (t: number) => void } {
  const g = new THREE.Group();
  const fur = "#d8a463";
  const earCol = "#a87138";

  const bodyPts: Pt2[] = [
    [-0.26, 0], [0.26, 0], [0.28, 0.22], [0.21, 0.48],
    [0.14, 0.56], [-0.14, 0.56], [-0.21, 0.48], [-0.28, 0.22],
  ];
  const body = makeCard(bodyPts, {
    thickness: 0.13,
    seed: seed + 1,
    back: "mirror",
    baseColorHint: fur,
    paint(P) {
      P.gradient(shadePaper(fur, -0.14), fur, true);
      P.layer((ctx) => {
        ctx.fillStyle = pal.cream;
        ctx.beginPath();
        ctx.ellipse(0, 0.24, 0.13, 0.19, 0, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.55, shadow: 0.4 });
      P.layer((ctx) => {
        ctx.fillStyle = pal.crimson;
        ctx.beginPath();
        ctx.moveTo(-0.18, 0.50);
        ctx.lineTo(0.18, 0.50);
        ctx.lineTo(0, 0.30);
        ctx.closePath();
        ctx.fill();
      }, { depth: 0.8, shadow: 0.7, lip: 0.9 });
      P.layer((ctx) => {
        ctx.fillStyle = pal.flowerGold;
        ctx.beginPath();
        ctx.arc(0, 0.42, 0.032, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.6, shadow: 0.4 });
      P.layer((ctx) => {
        ctx.fillStyle = shadePaper(fur, 0.14);
        ctx.beginPath();
        ctx.ellipse(-0.11, 0.05, 0.072, 0.048, 0, 0, Math.PI * 2);
        ctx.ellipse(0.11, 0.05, 0.072, 0.048, 0, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.65, shadow: 0.5 });
    },
  });
  g.add(body);

  const headPts: Pt2[] = [
    [-0.19, 0.04], [0.19, 0.04], [0.24, 0.18], [0.22, 0.36],
    [0.10, 0.42], [-0.10, 0.42], [-0.22, 0.36], [-0.24, 0.18],
  ];
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.52, 0.05);
  const head = makeCard(headPts, {
    thickness: 0.10,
    seed: seed + 5,
    back: "mirror",
    baseColorHint: fur,
    paint(P) {
      P.gradient(shadePaper(fur, -0.10), fur, true);
      P.layer((ctx) => {
        ctx.fillStyle = pal.cream;
        ctx.beginPath();
        ctx.ellipse(0, 0.14, 0.115, 0.085, 0, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.6, shadow: 0.45 });
      P.ink((ctx) => {
        ctx.fillStyle = "#26160c";
        ctx.beginPath();
        ctx.arc(-0.085, 0.25, 0.028, 0, Math.PI * 2);
        ctx.arc(0.085, 0.25, 0.028, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(-0.077, 0.258, 0.009, 0, Math.PI * 2);
        ctx.arc(0.093, 0.258, 0.009, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#2b1910";
        ctx.beginPath();
        ctx.ellipse(0, 0.175, 0.038, 0.026, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ea7c82";
        ctx.beginPath();
        ctx.ellipse(0, 0.095, 0.028, 0.036, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    },
  });
  headGroup.add(head);

  const earPts: Pt2[] = [[-0.07, 0], [0.07, 0], [0.09, 0.24], [-0.05, 0.26]];
  for (const side of [-1, 1] as const) {
    const ear = makeCard(earPts, {
      thickness: 0.034,
      seed: seed + 12 + side,
      back: "mirror",
      baseColorHint: earCol,
      paint(P) {
        P.gradient(shadePaper(earCol, -0.18), earCol, true);
      },
    });
    ear.position.set(side * 0.23, 0.12, 0.02);
    ear.rotation.z = side * 0.18;
    headGroup.add(ear);
  }
  g.add(headGroup);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.20, 0.14, -0.07);
  const tailPts: Pt2[] = [
    [-0.05, 0], [0.05, 0.02], [-0.14, 0.26], [-0.21, 0.22],
  ];
  const tail = makeCard(tailPts, {
    thickness: 0.038,
    seed: seed + 18,
    back: "mirror",
    baseColorHint: fur,
    paint(P) {
      P.gradient(earCol, fur, true);
    },
  });
  tailPivot.add(tail);
  g.add(tailPivot);

  return {
    group: g,
    animate(t: number) {
      tailPivot.rotation.z = Math.sin(t * 6.8 + seed) * 0.28;
      headGroup.rotation.z = Math.sin(t * 1.6 + seed) * 0.06;
    },
  };
}

// ---------------------------------------------------------------------------
// 5. Cozy Folded-Paper Furniture (Armchair + Throw Blanket, Floor Lamp,
//    Coffee Table + Vase + Gingerbread Cookies, Bookshelf + Snow Globe & Clock)
// ---------------------------------------------------------------------------
function makePaperArmchair3D(pal: PaperPalette, seed: number): THREE.Group {
  const g = new THREE.Group();
  const fabric = pal.pineMid;
  const fabricDark = shadePaper(fabric, -0.22);

  const legMat = createPaperMaterial({ color: "#54321c", map: getPaperStock().map });
  for (const [lx, lz] of [[-0.44, -0.36], [0.44, -0.36], [-0.44, 0.36], [0.44, 0.36]] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.09), legMat);
    leg.position.set(lx, 0.11, lz);
    leg.castShadow = true;
    g.add(leg);
  }

  const seat = foldedBoxTube(1.10, 0.32, 0.94, {
    seed: seed + 1,
    baseColorHint: fabric,
    paint(P) { P.gradient(fabricDark, fabric, true); },
    lidPaint(P) { P.gradient(fabric, shadePaper(fabric, 0.08), true); },
  });
  seat.position.set(0, 0.20, 0);
  g.add(seat);

  const back = foldedBoxTube(1.10, 0.98, 0.24, {
    seed: seed + 3,
    baseColorHint: fabric,
    paint(P) {
      P.gradient(fabricDark, shadePaper(fabric, 0.06), true);
      P.ink((ctx) => {
        ctx.fillStyle = fabricDark;
        for (const bx of [-0.28, 0, 0.28]) {
          for (const by of [0.32, 0.66]) {
            ctx.beginPath();
            ctx.arc(bx, by, 0.032, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });
    },
    lidPaint(P) { P.gradient(fabricDark, fabric, true); },
  });
  back.position.set(0, 0.44, -0.37);
  g.add(back);

  for (const side of [-1, 1] as const) {
    const arm = foldedBoxTube(0.20, 0.44, 0.90, {
      seed: seed + 6 + side,
      baseColorHint: fabric,
      paint(P) { P.gradient(fabricDark, fabric, true); },
      lidPaint(P) { P.gradient(fabric, shadePaper(fabric, 0.06), true); },
    });
    arm.position.set(side * 0.50, 0.34, 0.02);
    g.add(arm);
  }

  // Tartan throw pillow + folded knit blanket draped over the left arm!
  const pillow = makeCard(paperShape.rect(0.48, 0.44), {
    thickness: 0.09,
    seed: seed + 12,
    back: "mirror",
    baseColorHint: pal.crimson,
    paint(P) {
      P.fill(pal.crimson);
      P.ink((ctx) => {
        ctx.strokeStyle = rgbaHex(pal.flowerGold, 0.72);
        ctx.lineWidth = 0.025;
        ctx.beginPath();
        ctx.moveTo(-0.22, 0.14); ctx.lineTo(0.22, 0.14);
        ctx.moveTo(-0.22, 0.28); ctx.lineTo(0.22, 0.28);
        ctx.moveTo(-0.08, 0.02); ctx.lineTo(-0.08, 0.40);
        ctx.moveTo(0.08, 0.02); ctx.lineTo(0.08, 0.40);
        ctx.stroke();
      });
    },
  });
  pillow.position.set(-0.14, 0.52, -0.14);
  pillow.rotation.set(-0.20, 0.16, 0.08);
  g.add(pillow);

  const blanket = makeCard(paperShape.rect(0.32, 0.52), {
    thickness: 0.042,
    seed: seed + 15,
    back: "mirror",
    baseColorHint: pal.cream,
    paint(P) {
      P.fill(pal.cream);
      P.layer((ctx) => {
        ctx.fillStyle = pal.crimson;
        ctx.fillRect(-0.16, 0.12, 0.32, 0.06);
        ctx.fillRect(-0.16, 0.34, 0.32, 0.06);
      }, { depth: 0.45, shadow: 0.3 });
    },
  });
  blanket.position.set(-0.62, 0.26, 0.12);
  blanket.rotation.y = -Math.PI / 2;
  blanket.rotation.z = 0.06;
  g.add(blanket);

  return g;
}

function makePaperFloorLamp3D(pal: PaperPalette, seed: number): THREE.Group {
  const g = new THREE.Group();
  const stock = getPaperStock();
  const woodMat = createPaperMaterial({ color: "#5c3922", map: stock.map, normalMap: stock.normalMap, normalScale: 0.35 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.08, 10), woodMat);
  base.position.y = 0.04;
  base.castShadow = true;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 2.15, 8), woodMat);
  pole.position.y = 1.10;
  pole.castShadow = true;
  g.add(base, pole);

  const shadeCanvas = document.createElement("canvas");
  shadeCanvas.width = 256;
  shadeCanvas.height = 128;
  const sctx = shadeCanvas.getContext("2d")!;
  const sgrad = sctx.createLinearGradient(0, 0, 0, 128);
  sgrad.addColorStop(0, "#fff6dc");
  sgrad.addColorStop(0.55, "#ffe4a3");
  sgrad.addColorStop(1, "#f2c170");
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 16) {
    sctx.fillStyle = "rgba(130, 76, 30, 0.18)";
    sctx.fillRect(x, 0, 2, 128);
  }
  sctx.fillStyle = pal.crimson;
  sctx.fillRect(0, 0, 256, 8);
  sctx.fillRect(0, 120, 256, 8);

  const shadeTex = new THREE.CanvasTexture(shadeCanvas);
  shadeTex.colorSpace = THREE.SRGBColorSpace;
  const shadeMat = createPaperMaterial({
    map: shadeTex,
    normalMap: stock.normalMap,
    normalScale: 0.35,
    emissive: "#ffd578",
    emissiveIntensity: pal.night ? 1.2 : 0.45,
  });
  shadeMat.flatShading = true;
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.46, 0.58, 8, 1, false), shadeMat);
  shade.position.y = 2.24;
  shade.castShadow = true;
  g.add(shade);

  void seed;
  return g;
}

function makePaperCoffeeTableWithFlowers(pal: PaperPalette, seed: number): THREE.Group {
  const g = new THREE.Group();
  const stock = getPaperStock();
  const woodMat = createPaperMaterial({ color: "#6e4427", map: stock.map, normalMap: stock.normalMap, normalScale: 0.38 });

  const top = foldedBoxTube(1.56, 0.085, 0.88, {
    seed: seed + 1,
    baseColorHint: "#7c4e2e",
    paint(P) { P.gradient("#633b20", "#8b5a37", true); },
    lidPaint(P) { P.gradient("#724628", "#97643e", true); },
  });
  top.position.set(0, 0.44, 0);
  g.add(top);

  for (const [lx, lz] of [[-0.66, -0.34], [0.66, -0.34], [-0.66, 0.34], [0.66, 0.34]] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.08), woodMat);
    leg.position.set(lx, 0.22, lz);
    leg.castShadow = true;
    g.add(leg);
  }

  // Sculpted cream paper vase brimming with the user's named flowers!
  const vaseMat = createPaperMaterial({
    color: "#f4ead6",
    map: stock.map,
    normalMap: stock.normalMap,
    normalScale: 0.35,
  });
  const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.27, 8), vaseMat);
  vase.position.set(-0.26, 0.66, 0.0);
  vase.castShadow = true;
  g.add(vase);

  const vaseFlowers = makePaperFlowerCluster(pal, 0.34, seed + 19, true);
  vaseFlowers.position.set(-0.26, 0.76, 0.0);
  g.add(vaseFlowers);

  // Scalloped cookie plate + gingerbread cookies + red cocoa mug
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.15, 0.03, 12),
    createPaperMaterial({ color: pal.cream, map: stock.map }),
  );
  plate.position.set(0.32, 0.54, 0.06);
  g.add(plate);

  const cookieMat = createPaperMaterial({ color: "#b86f34", map: stock.map });
  for (const [cx, cz] of [[0.26, 0.04], [0.36, 0.10], [0.34, -0.01]] as const) {
    const ck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.022, 8), cookieMat);
    ck.position.set(cx, 0.566, cz);
    g.add(ck);
  }

  const cocoaMug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.06, 0.125, 8),
    createPaperMaterial({ color: pal.crimson, map: stock.map }),
  );
  cocoaMug.position.set(0.58, 0.585, -0.14);
  g.add(cocoaMug);

  return g;
}

function makePaperBookshelf3D(pal: PaperPalette, seed: number): THREE.Group {
  const g = new THREE.Group();
  const shelf = makeFoldedCabinet(1.65, 2.52, 0.44, {
    seed: seed + 1,
    baseColorHint: "#6f4426",
    frontPaint(P) {
      P.gradient("#5a361d", "#7d4f2e", true);
      const bookCols = [pal.crimson, pal.pineMid, "#355c8c", pal.flowerGold, "#9a4a6e", pal.cream, "#6e4e35"];
      const br = prng(seed + 19);
      for (let row = 0; row < 4; row++) {
        const sy = 0.16 + row * 0.58;
        P.layer((ctx) => {
          ctx.fillStyle = "#3a2112";
          ctx.fillRect(-0.72, sy, 1.44, 0.46);
        }, { depth: 0.7, shadow: 0.65 });
        let bx = -0.68;
        while (bx < 0.60) {
          const bw = 0.075 + br() * 0.055;
          const bh = 0.30 + br() * 0.13;
          const col = bookCols[Math.floor(br() * bookCols.length)];
          if (bx + bw > 0.68) break;
          P.layer((ctx) => {
            ctx.fillStyle = col;
            ctx.fillRect(bx, sy + 0.01, bw - 0.01, bh);
          }, { depth: 0.55, shadow: 0.45, lip: 0.75 });
          bx += bw + 0.008;
        }
      }
    },
    sidePaint(P) { P.gradient("#54311a", "#6f4426", true); },
    lidPaint(P) { P.gradient("#633b20", "#825230", true); },
  });
  g.add(shelf);

  // Tiny glowing snow globe perched proudly on top of the bookshelf!
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.08, 8),
    createPaperMaterial({ color: "#54311a" }),
  );
  base.position.set(-0.32, 2.56, 0.02);
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 8),
    new THREE.MeshStandardMaterial({ color: "#d8eeff", emissive: "#9ecbff", emissiveIntensity: 0.35, roughness: 0.15 }),
  );
  globe.position.set(-0.32, 2.71, 0.02);
  g.add(base, globe);

  return g;
}

// ---------------------------------------------------------------------------
// 6. FULL ENCLOSED COZY INSIDE-THE-HOUSE PAPERCRAFT BUILDER
// ---------------------------------------------------------------------------
export interface CozyPaperHomeResult {
  group: THREE.Group;
  update: (t: number) => void;
  pointLights: { light: THREE.PointLight; base: number; phase: number }[];
}

export function buildPapercraftCozyHomeScene(
  spec: FlowerSpec,
  pal: PaperPalette,
  seed: number,
  promptHint?: string,
): CozyPaperHomeResult {
  const group = new THREE.Group();
  const updaters: ((t: number) => void)[] = [];
  const pointLights: { light: THREE.PointLight; base: number; phase: number }[] = [];
  const r = prng(seed + 77);

  // Performance: max 2 real PointLights inside the room (fireplace warmth + tree glow) for buttery 60 FPS!
  const addWarmLight = (x: number, y: number, z: number, color: string, intensity: number, distance: number) => {
    const pl = new THREE.PointLight(color, intensity, distance, 1.75);
    pl.position.set(x, y, z);
    group.add(pl);
    pointLights.push({ light: pl, base: intensity, phase: r() * Math.PI * 2 });
  };

  // 1. Hardwood Cardstock Floor + Fringed Holiday Rug (+ Sunlit Floor Pool by Day!)
  group.add(makeHardwoodFloorAndRug(pal, seed + 1));

  // 2. GRAND EXPANDED ENCLOSED 4-WALL + FULL BEAMED CEILING ROOM (ZERO outside blue void even at full 1.50x zoom-out!)
  //    Room spans x = [-9.8, +9.8], z = [-4.6, +16.8] (camera freely zooms from 4.7 to 15.2 strictly INSIDE!), y = [0, 7.4]!
  const roomW = 19.6;
  const roomBackZ = -4.6;
  const roomFrontZ = 16.8;
  const roomD = roomFrontZ - roomBackZ; // 21.4
  const roomMidZ = (roomBackZ + roomFrontZ) * 0.5; // +6.1
  const wallH = 7.4;

  const backWallMat = makeWallMaterial(pal, 14);
  const sideWallMat = makeWallMaterial(pal, 12);
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(roomW + 0.5, wallH + 0.2), backWallMat);
  backWall.position.set(0, wallH * 0.5, roomBackZ);
  backWall.receiveShadow = true;
  group.add(backWall);

  // 4th Front Wall behind the camera (interior facing -Z) -> guarantees ZERO blue void from any angle!
  const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(roomW + 0.5, wallH + 0.2), backWallMat);
  frontWall.rotation.y = Math.PI;
  frontWall.position.set(0, wallH * 0.5, roomFrontZ);
  frontWall.receiveShadow = true;
  group.add(frontWall);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(roomD + 0.5, wallH + 0.2), sideWallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-roomW * 0.5, wallH * 0.5, roomMidZ);
  leftWall.receiveShadow = true;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(roomD + 0.5, wallH + 0.2), sideWallMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(roomW * 0.5, wallH * 0.5, roomMidZ);
  rightWall.receiveShadow = true;
  group.add(rightWall);

  // Full Tongue-and-Groove Wood Ceiling (underside faces -Y)
  const ceilMat = makeCeilingMaterial(pal);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(roomW + 0.6, roomD + 0.6), ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, wallH, roomMidZ);
  ceiling.receiveShadow = true;
  group.add(ceiling);

  // 10 Heavy Folded Walnut Ceiling Rafters + 5 Hanging Glowing Moravian Christmas Stars!
  const beamMat = createPaperMaterial({ color: "#57341d", map: getPaperStock().map, normalMap: getPaperStock().normalMap, normalScale: 0.4 });
  for (const bz of [-4.0, -2.2, -0.4, 1.4, 3.2, 5.0, 6.8, 8.6, 10.4, 12.2] as const) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.1, 0.24, 0.24), beamMat);
    beam.position.set(0, wallH - 0.11, bz);
    group.add(beam);
  }
  const hangingStars: THREE.Group[] = [];
  for (const [sx, sy, sz, sc, col] of [
    [-4.85, 5.45, -1.85, 0.26, "#fff2bd"],
    [-2.25, 5.75, -2.15, 0.25, "#ffe494"],
    [0.0, 5.85, -1.75, 0.30, "#fff2bd"],
    [2.35, 5.65, -2.05, 0.25, "#ffe494"],
    [5.05, 5.40, -1.65, 0.26, "#fff2bd"],
  ] as const) {
    const st = makeMoravianStar3D(col, sc);
    st.position.set(sx, sy, sz);
    group.add(st);
    hangingStars.push(st);
  }
  updaters.push((t) => {
    hangingStars.forEach((st, i) => {
      st.rotation.y = t * 0.35 + i * 1.4;
    });
  });

  // 3. Grand Frosted Bay Window on the Back-Left Wall + Cozy Cushioned Window Seat Bench Underneath!
  const windowUnit = makeSnowyWindowUnit(pal, seed + 30);
  windowUnit.group.position.set(-4.15, 1.72, roomBackZ + 0.06);
  group.add(windowUnit.group);
  updaters.push(windowUnit.update);

  // Handcrafted Folded Window Seat Bench with festive holiday cushions below the bay window!
  const bench = foldedBoxTube(2.65, 0.56, 0.86, {
    seed: seed + 39,
    baseColorHint: "#7a4d2d",
    paint(P) { P.gradient("#5d381e", "#875735", true); },
    lidPaint(P) { P.gradient(pal.crimson, shadePaper(pal.crimson, 0.10), true); },
  });
  bench.position.set(-4.15, 0, roomBackZ + 0.52);
  group.add(bench);

  // 4. Hero Center-Back Brick Fireplace with Firewood Basket, Animated Fire, Stockings, Candles & Wreath!
  const fireplace = makePaperFireplace3D(pal, seed + 50);
  fireplace.group.position.set(0.0, 0.0, roomBackZ + 0.45);
  group.add(fireplace.group);
  updaters.push(fireplace.update);
  // Light #1: Warm crackling fireplace hearth light (balanced for crisp realism in Daylight & cozy glow at Night!)
  addWarmLight(0.0, 1.05, -2.85, "#ff993e", pal.night ? 2.30 : 1.05, 11.5);

  // 5. Hero Right-Center: Towering 4.10u Origami Christmas Tree + Batched 3D Twinkling Fairy Lights!
  const tree = makeIndoorLitChristmasTree3D(pal, 4.10, seed + 90);
  tree.group.position.set(3.45, 0.0, -2.45);
  group.add(tree.group);
  // Light #2: Warm glowing Christmas tree / room fill light (gentle realistic bounce in Daylight!)
  addWarmLight(2.95, 2.45, -1.45, pal.night ? "#ffd97d" : "#ffebc2", pal.night ? 2.05 : 0.78, 11.5);

  // ONE SINGLE InstancedMesh for ALL 66 glowing fairy lights (42 tree spiral bulbs + 24 overhead ceiling festoon bulbs!)
  const allBulbs: { pos: THREE.Vector3; base: THREE.Color; phase: number; speed: number; radius: number }[] = [];
  for (const b of tree.bulbPositions) {
    allBulbs.push({
      pos: b.pos.clone().add(tree.group.position),
      base: new THREE.Color(b.color),
      phase: b.phase,
      speed: b.speed,
      radius: 1.0,
    });
  }
  for (let i = 0; i < 28; i++) {
    const u = i / 27;
    const bx = -8.6 + u * 17.2;
    const sag = Math.sin(u * Math.PI * 5) * 0.24;
    const by = 5.65 - Math.abs(sag);
    allBulbs.push({
      pos: new THREE.Vector3(bx, by, -3.15),
      base: new THREE.Color("#ffe38c"),
      phase: i * 0.58,
      speed: 1.9,
      radius: 0.90,
    });
  }
  const bulbGeo = new THREE.SphereGeometry(0.052, 7, 5);
  const bulbMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, allBulbs.length);
  bulbInst.frustumCulled = false;
  bulbInst.userData.noAO = true;
  const bDummy = new THREE.Object3D();
  const bCol = new THREE.Color();
  allBulbs.forEach((b, i) => {
    bDummy.position.copy(b.pos);
    bDummy.scale.setScalar(b.radius);
    bDummy.updateMatrix();
    bulbInst.setMatrixAt(i, bDummy.matrix);
    bulbInst.setColorAt(i, b.base);
  });
  bulbInst.instanceMatrix.needsUpdate = true;
  if (bulbInst.instanceColor) bulbInst.instanceColor.needsUpdate = true;
  group.add(bulbInst);

  const glowMult = pal.night ? 1.55 : 0.98;
  updaters.push((t) => {
    for (let i = 0; i < allBulbs.length; i++) {
      const b = allBulbs[i];
      const wave = 0.65 + 0.35 * Math.sin(t * b.speed + b.phase);
      bCol.copy(b.base).multiplyScalar(glowMult * wave);
      bulbInst.setColorAt(i, bCol);
    }
    if (bulbInst.instanceColor) bulbInst.instanceColor.needsUpdate = true;
  });

  // 12 Crisp 3D Folded-Paper Gift Boxes nestled richly beneath the Christmas tree!
  const gColors = [pal.wrapColor, pal.flowerLead, pal.pineMid, pal.flowerGold, "#355d96", pal.flowerAlt];
  const giftPlacements: [number, number, number, number, number, number][] = [
    [2.32, -1.78, 0.38, 0.34, 0.36, 0.32],
    [2.88, -1.32, 0.44, 0.32, 0.40, -0.22],
    [3.58, -1.26, 0.36, 0.40, 0.36, 0.18],
    [4.22, -1.58, 0.40, 0.30, 0.38, -0.35],
    [2.56, -2.54, 0.32, 0.28, 0.32, 0.45],
    [4.38, -2.38, 0.34, 0.36, 0.34, -0.18],
    [3.26, -0.96, 0.30, 0.26, 0.30, 0.52],
    [2.04, -2.26, 0.30, 0.28, 0.30, -0.40],
    [3.92, -1.04, 0.28, 0.24, 0.28, 0.24],
    [2.64, -0.94, 0.26, 0.24, 0.26, -0.30],
    [4.68, -1.94, 0.32, 0.26, 0.32, 0.28],
    [4.46, -1.08, 0.28, 0.30, 0.28, -0.14],
  ];
  giftPlacements.forEach(([gx, gz, gw, gh, gd, rot], i) => {
    const gb = foldedGiftBox(
      gw, gh, gd,
      gColors[i % gColors.length],
      i % 2 === 0 ? pal.ribbonColor : pal.cream,
      seed + 130 + i * 7,
    );
    gb.position.set(gx, 0, gz);
    gb.rotation.y = rot;
    group.add(gb);
  });

  // 6. Plush Wingback Armchair with Matching Ottoman Footstool, Side Table + Teapot & Floor Lamp (Left Wing!)
  const armchair = makePaperArmchair3D(pal, seed + 170);
  armchair.position.set(-3.65, 0, -1.65);
  armchair.rotation.y = 0.58;
  group.add(armchair);

  // Matching tufted paper ottoman footstool in front of the armchair!
  const ottoman = foldedBoxTube(0.68, 0.34, 0.54, {
    seed: seed + 177,
    baseColorHint: pal.pineMid,
    paint(P) { P.gradient(shadePaper(pal.pineMid, -0.22), pal.pineMid, true); },
    lidPaint(P) { P.gradient(pal.pineMid, shadePaper(pal.pineMid, 0.08), true); },
  });
  ottoman.position.set(-2.98, 0.08, -0.78);
  ottoman.rotation.y = 0.58;
  group.add(ottoman);

  // Round walnut side table with a glowing candle & teapot beside the armchair!
  const sideWood = createPaperMaterial({ color: "#684024", map: getPaperStock().map, normalMap: getPaperStock().normalMap, normalScale: 0.35 });
  const sideTableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 0.06, 12), sideWood);
  sideTableTop.position.set(-4.85, 0.72, -1.15);
  sideTableTop.castShadow = true;
  const sideTableStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.72, 8), sideWood);
  sideTableStem.position.set(-4.85, 0.36, -1.15);
  const sideCandle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.20, 8), createPaperMaterial({ color: pal.cream }));
  sideCandle.position.set(-4.82, 0.85, -1.12);
  const sideFlame = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.08, 6), new THREE.MeshBasicMaterial({ color: "#ffe47a" }));
  sideFlame.position.set(-4.82, 0.99, -1.12);
  group.add(sideTableTop, sideTableStem, sideCandle, sideFlame);

  const floorLamp = makePaperFloorLamp3D(pal, seed + 185);
  floorLamp.position.set(-5.25, 0, -2.55);
  group.add(floorLamp);

  // 7. Tall Folded-Paper Bookshelf (Back-Right Wall!) + Framed Floral Art + Wall Clock + Wooden Holiday Sideboard!
  const bookshelf = makePaperBookshelf3D(pal, seed + 200);
  bookshelf.position.set(5.95, 0, roomBackZ + 0.35);
  group.add(bookshelf);

  // Second Side Wall Bookshelf / Holiday Console on the Right Wall + Framed Art!
  const rightShelf = makePaperBookshelf3D(pal, seed + 209);
  rightShelf.rotation.y = -Math.PI / 2;
  rightShelf.position.set(roomW * 0.5 - 0.34, 0, 0.35);
  group.add(rightShelf);

  // Framed holiday floral painting mounted prominently on the Back-Right Wall above the gifts & tree!
  const frameArt = makeCard(paperShape.rect(1.24, 0.96), {
    thickness: 0.045,
    seed: seed + 215,
    back: "kraft",
    noShadow: true,
    baseColorHint: "#5c3922",
    paint(P) {
      P.fill("#5c3922");
      P.layer((ctx) => {
        ctx.fillStyle = "#f4ead4";
        ctx.fillRect(-0.52, 0.08, 1.04, 0.80);
      }, { depth: 0.5, shadow: 0.4 });
      const bs0 = pal.bloomStyles[0];
      const bs1 = pal.bloomStyles[1 % pal.bloomStyles.length];
      paintPaperBlossom(P, -0.18, 0.50, 0.18, bs0.color, bs0.center, 5, 0.2, bs0);
      paintPaperBlossom(P, 0.20, 0.46, 0.17, bs1.color, bs1.center, 5, 0.9, bs1);
    },
  });
  frameArt.position.set(5.95, 3.65, roomBackZ + 0.06);
  group.add(frameArt);

  // Matching Framed Floral Art on the Left & Right Side Walls (revealed cleanly when zooming out or orbiting!)
  const leftSideArt = frameArt.clone();
  leftSideArt.rotation.y = Math.PI / 2;
  leftSideArt.position.set(-roomW * 0.5 + 0.06, 3.55, 0.45);
  const rightSideArt = frameArt.clone();
  rightSideArt.rotation.y = -Math.PI / 2;
  rightSideArt.position.set(roomW * 0.5 - 0.06, 3.55, 0.35);
  group.add(leftSideArt, rightSideArt);

  // Classic Round Holiday Wall Clock on the Back-Right Wall between Fireplace and Tree!
  const clockCard = makeCard(circlePts(0.32, 18), {
    thickness: 0.04,
    seed: seed + 221,
    back: "kraft",
    noShadow: true,
    baseColorHint: "#5c3922",
    paint(P) {
      P.fill("#5c3922");
      P.layer((ctx) => {
        ctx.fillStyle = "#f7edd7";
        ctx.beginPath();
        ctx.arc(0, 0.32, 0.26, 0, Math.PI * 2);
        ctx.fill();
      }, { depth: 0.5, shadow: 0.35 });
      P.ink((ctx) => {
        ctx.strokeStyle = "#3b2314";
        ctx.lineWidth = 0.020;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0, 0.32); ctx.lineTo(0, 0.49);
        ctx.moveTo(0, 0.32); ctx.lineTo(0.11, 0.38);
        ctx.stroke();
      });
    },
  });
  clockCard.position.set(1.92, 3.68, roomBackZ + 0.06);
  group.add(clockCard);

  // Cute Folded-Paper Holiday Toy Nutcracker standing guard beside the Christmas Tree & Bookshelf!
  const nutPts: Pt2[] = [
    [-0.14, 0], [0.14, 0], [0.16, 0.46], [0.13, 0.66], [0.15, 0.92],
    [-0.15, 0.92], [-0.13, 0.66], [-0.16, 0.46],
  ];
  const nutcracker = makeCard(nutPts, {
    thickness: 0.09,
    seed: seed + 227,
    back: "mirror",
    baseColorHint: pal.crimson,
    paint(P) {
      P.fill("#223254");
      P.layer((ctx) => {
        ctx.fillStyle = pal.crimson;
        ctx.fillRect(-0.16, 0.28, 0.32, 0.30);
        ctx.fillStyle = "#1c1c22";
        ctx.fillRect(-0.15, 0.72, 0.30, 0.22);
        ctx.fillStyle = "#f3cba8";
        ctx.fillRect(-0.12, 0.56, 0.24, 0.17);
        ctx.fillStyle = pal.flowerGold;
        ctx.fillRect(-0.15, 0.38, 0.30, 0.04);
        ctx.fillRect(-0.15, 0.48, 0.30, 0.04);
      }, { depth: 0.65, shadow: 0.45 });
      P.ink((ctx) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(-0.09, 0.55, 0.18, 0.05);
        ctx.fillStyle = "#1b1410";
        ctx.beginPath();
        ctx.arc(-0.05, 0.65, 0.018, 0, Math.PI * 2);
        ctx.arc(0.05, 0.65, 0.018, 0, Math.PI * 2);
        ctx.fill();
      });
    },
  });
  nutcracker.position.set(5.15, 0, -1.65);
  nutcracker.rotation.y = -0.35;
  group.add(nutcracker);

  // 8. Low Folded-Paper Coffee Table with Paper Vase of User's Flowers + Cookies & Cocoa!
  const coffeeTable = makePaperCoffeeTableWithFlowers(pal, seed + 230);
  coffeeTable.position.set(-0.08, 0, -1.32);
  group.add(coffeeTable);

  if (pal.presentDesign) {
    const heroBox = makePaperHeroGiftBox3D(pal, seed + 711);
    heroBox.scale.setScalar(0.68);
    heroBox.position.set(-0.08, 0, 1.48);
    heroBox.rotation.y = -0.22;
    group.add(heroBox);
  }
  if (pal.hasHeartStems) {
    const heart = makePaperHeartStems3D(pal, seed + 733);
    heart.scale.setScalar(0.56);
    heart.position.set(-0.08, 0.52, -1.32);
    group.add(heart);
  }

  // 9. Cozy Folded-Paper People (Boy + Girl Couple with distinct hair/eyelashes/A-line dress + floating paper heart!)
  const hasRobots = spec.creatures.some((c) => c.kind === "robot");
  const askedCouple = Boolean(spec.pair) || spec.creatures.filter((c) => c.kind === "blocky").length >= 2;
  const askedSoloGirl = !askedCouple && Boolean(promptHint && /\b(?:girl|woman|lady|girlfriend|wife|daughter|mom|mother|sister|she|her|queen|princess)\b/i.test(promptHint));

  if (!hasRobots) {
    const person1 = makePaperPerson3D(pal, seed + 260, {
      gender: askedSoloGirl ? "girl" : "boy",
      sweaterColor: pal.crimson,
      hairColor: askedSoloGirl ? "#3e2214" : "#4a2c1a",
      holdingFlowers: askedSoloGirl,
      scale: 1.06,
    });
    person1.group.position.set(askedCouple ? -1.48 : -1.58, 0, -0.78);
    person1.group.rotation.y = 0.32;
    group.add(person1.group);
    updaters.push(person1.animate);

    if (askedCouple) {
      const person2 = makePaperPerson3D(pal, seed + 285, {
        gender: "girl",
        sweaterColor: pal.pineMid,
        hairColor: "#381e12",
        holdingFlowers: true,
        scale: 1.02,
      });
      person2.group.position.set(1.32, 0, -0.70);
      person2.group.rotation.y = -0.34;
      group.add(person2.group);
      updaters.push(person2.animate);

      // Sweet gently floating cut-paper golden-crimson heart hovering between the Boy & Girl couple!
      const heartPts: Pt2[] = [
        [0, 0], [0.16, 0.14], [0.20, 0.28], [0.11, 0.36],
        [0, 0.27], [-0.11, 0.36], [-0.20, 0.28], [-0.16, 0.14],
      ];
      const coupleHeart = makeCard(heartPts, {
        thickness: 0.036,
        seed: seed + 298,
        back: "mirror",
        noShadow: true,
        baseColorHint: pal.crimson,
        glowColor: "#ff9bb0",
        glowIntensity: pal.night ? 1.15 : 0.45,
        paint(P) {
          P.gradient(shadePaper(pal.crimson, -0.15), "#e84b68", true);
        },
      });
      coupleHeart.position.set(-0.08, 1.98, -0.72);
      group.add(coupleHeart);
      updaters.push((t) => {
        coupleHeart.position.y = 1.98 + Math.sin(t * 2.1) * 0.06;
        coupleHeart.rotation.y = Math.sin(t * 1.4) * 0.24;
      });
    }
  }

  // 10. Adorable Animated Folded-Paper Pet Cat & Pet Dog relaxing cleanly in FULL VIEW on the Fringed Holiday Rug!
  const cat = makePaperPetCat3D(pal, seed + 310);
  cat.group.position.set(hasRobots ? -2.15 : -1.16, 0.015, hasRobots ? 0.35 : 0.42);
  cat.group.rotation.y = 0.32;
  group.add(cat.group);
  updaters.push(cat.animate);

  const dog = makePaperPetDog3D(pal, seed + 340);
  dog.group.position.set(hasRobots ? 2.12 : 1.08, 0.015, hasRobots ? 0.42 : 0.48);
  dog.group.rotation.y = -0.34;
  group.add(dog.group);
  updaters.push(dog.animate);

  // Two Potted Cut-Paper Flower Planters framing the expanded left & right living room wings!
  for (const [px, pz, yaw] of [[-5.65, 0.55, 0.45], [5.75, 0.95, -0.45]] as const) {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.20, 0.36, 8),
      createPaperMaterial({ color: "#b56042", map: getPaperStock().map, normalMap: getPaperStock().normalMap, normalScale: 0.4 }),
    );
    pot.position.set(px, 0.18, pz);
    pot.castShadow = true;
    const fl = makePaperFlowerCluster(pal, 0.40, seed + (px < 0 ? 410 : 425), true);
    fl.position.set(px, 0.32, pz);
    fl.rotation.y = yaw;
    group.add(pot, fl);
  }

  // 11. ONE InstancedMesh for 26 Gentle Warm Golden Dust Motes / Sunbeam Sparkles (1 draw call!)
  const moteCount = 26;
  const moteGeo = new THREE.OctahedronGeometry(0.022, 0);
  const moteMat = new THREE.MeshBasicMaterial({ color: "#ffeaa6", transparent: true, opacity: pal.night ? 0.72 : 0.58 });
  const moteInst = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  moteInst.frustumCulled = false;
  moteInst.userData.noAO = true;
  const moteSeeds = Array.from({ length: moteCount }, () => ({
    x0: (r() - 0.5) * 8.4,
    y0: 0.70 + r() * 3.65,
    z0: -2.8 + r() * 4.4,
    phase: r() * Math.PI * 2,
    sp: 0.42 + r() * 0.52,
  }));
  const mDummy = new THREE.Object3D();
  group.add(moteInst);

  updaters.push((t) => {
    for (let i = 0; i < moteCount; i++) {
      const m = moteSeeds[i];
      mDummy.position.set(
        m.x0 + Math.sin(t * m.sp + m.phase) * 0.16,
        m.y0 + Math.cos(t * m.sp * 0.8 + m.phase) * 0.14,
        m.z0,
      );
      mDummy.rotation.set(0, t * 1.4 + m.phase, 0);
      mDummy.updateMatrix();
      moteInst.setMatrixAt(i, mDummy.matrix);
    }
    moteInst.instanceMatrix.needsUpdate = true;
  });

  return {
    group,
    pointLights,
    update(t: number) {
      for (const fn of updaters) fn(t);
    },
  };
}
