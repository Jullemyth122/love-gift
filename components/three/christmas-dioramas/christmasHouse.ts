// 100% Procedural Vibrant Cozy Christmas House Interior for Aphrodite's Gingerbread Baking Table.
// Zero external textures or meshes: procedurally builds warm sunlit/firelit apricot-cream plaster walls,
// honey-oak wainscoting, planked hardwood floor with festive woven rug, exposed timber ceiling beams,
// twinkling overhead fairy-light garlands, a paned winter window with live falling snow outside,
// a stone Christmas fireplace with real-time GPU volumetric fire + hanging stockings, bakery wall shelves,
// a decorated corner Christmas tree, and drifting golden sunlit dust motes.
import * as THREE from "three";
import { paint, random } from "../flora";
import type { SurroundingsSet } from "../surroundings";
import { createProceduralFire } from "./proceduralFire";

export interface ChristmasHouseOptions {
  night: boolean;
  sunset?: boolean;
  seed?: number;
  /** Hide the secondary corner cone tree when a grand centerpiece Botanical Holiday Tree is mounted in the room. */
  hideCornerTree?: boolean;
}

function makeWoodPlankTex(baseHex: string, seed = 41) {
  const rnd = random(seed);
  const map = paint(512, (g, s) => {
    const base = new THREE.Color(baseHex);
    const planks = 6;
    for (let p = 0; p < planks; p++) {
      const y0 = (p / planks) * s;
      const h = s / planks;
      const shade = 0.88 + rnd() * 0.22;
      g.fillStyle = `#${base.clone().multiplyScalar(shade).getHexString()}`;
      g.fillRect(0, y0, s, h);
      for (let k = 0; k < 42; k++) {
        const y = y0 + rnd() * h;
        g.strokeStyle = rnd() > 0.5 ? `rgba(55,28,12,${0.06 + rnd() * 0.10})` : `rgba(255,235,200,${0.05 + rnd() * 0.08})`;
        g.lineWidth = 0.8 + rnd() * 1.8;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= s; x += 32) {
          g.lineTo(x, y + Math.sin(x * 0.012 + k) * 2.5);
        }
        g.stroke();
      }
      g.fillStyle = "rgba(38,20,10,0.45)";
      g.fillRect(0, y0, s, 2.2);
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function makeFestiveRugTex() {
  const map = paint(512, (g, s) => {
    // Vibrant crimson-red woven base
    g.fillStyle = "#b8242e";
    g.fillRect(0, 0, s, s);
    // Warm gold & emerald woven border bands
    g.strokeStyle = "#f2c14e";
    g.lineWidth = 18;
    g.strokeRect(24, 24, s - 48, s - 48);
    g.strokeStyle = "#1c6b3a";
    g.lineWidth = 14;
    g.strokeRect(48, 48, s - 96, s - 96);
    g.strokeStyle = "#fff5e4";
    g.lineWidth = 6;
    g.strokeRect(64, 64, s - 128, s - 128);
    // Cozy Scandinavian diamond & star weave motif in center
    g.strokeStyle = "rgba(255,244,224,0.34)";
    g.lineWidth = 5;
    for (let y = 96; y <= s - 96; y += 64) {
      for (let x = 96; x <= s - 96; x += 64) {
        g.beginPath();
        g.moveTo(x, y - 18);
        g.lineTo(x + 18, y);
        g.lineTo(x, y + 18);
        g.lineTo(x - 18, y);
        g.closePath();
        g.stroke();
      }
    }
    // Subtle textile weave grain
    for (let i = 0; i < s; i += 4) {
      g.fillStyle = "rgba(0,0,0,0.04)";
      g.fillRect(0, i, s, 1);
      g.fillStyle = "rgba(255,255,255,0.03)";
      g.fillRect(i, 0, 1, s);
    }
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function makeWindowVistaTex(night: boolean, sunset: boolean) {
  const map = paint(512, (g, s) => {
    const grad = g.createLinearGradient(0, 0, 0, s);
    if (night) {
      grad.addColorStop(0, "#10224a");
      grad.addColorStop(0.58, "#284c88");
      grad.addColorStop(1, "#7ca6d8");
    } else if (sunset) {
      grad.addColorStop(0, "#4c4a8a");
      grad.addColorStop(0.45, "#e07a68");
      grad.addColorStop(1, "#ffd89b");
    } else {
      grad.addColorStop(0, "#5c9be0");
      grad.addColorStop(0.62, "#a8d4f8");
      grad.addColorStop(1, "#eef7ff");
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);

    // Glowing moon or crisp winter sun
    const cx = s * 0.72, cy = s * 0.24;
    const halo = g.createRadialGradient(cx, cy, 4, cx, cy, 88);
    halo.addColorStop(0, night ? "rgba(255,250,224,0.95)" : "rgba(255,252,230,0.98)");
    halo.addColorStop(0.28, night ? "rgba(210,232,255,0.45)" : "rgba(255,232,175,0.55)");
    halo.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = halo;
    g.fillRect(0, 0, s, s);

    // Rolling snow-draped winter hills outside
    g.fillStyle = night ? "#94b3d8" : "#eef6ff";
    g.beginPath();
    g.moveTo(0, s * 0.72);
    g.quadraticCurveTo(s * 0.28, s * 0.62, s * 0.56, s * 0.70);
    g.quadraticCurveTo(s * 0.82, s * 0.76, s, s * 0.66);
    g.lineTo(s, s);
    g.lineTo(0, s);
    g.closePath();
    g.fill();

    // Distant snow-frosted evergreen pine silhouettes
    const drawPine = (px: number, py: number, sc: number) => {
      g.fillStyle = night ? "#1b433c" : "#226640";
      for (let t = 0; t < 3; t++) {
        const w = (38 - t * 8) * sc;
        const yTop = py - (88 - t * 22) * sc;
        const yBot = py - (50 - t * 22) * sc;
        g.beginPath();
        g.moveTo(px, yTop);
        g.lineTo(px - w, yBot);
        g.lineTo(px + w, yBot);
        g.closePath();
        g.fill();
        // Snow cap on pine tip
        g.fillStyle = night ? "#d8e8fa" : "#ffffff";
        g.beginPath();
        g.moveTo(px, yTop);
        g.lineTo(px - w * 0.45, yTop + (yBot - yTop) * 0.42);
        g.lineTo(px + w * 0.45, yTop + (yBot - yTop) * 0.42);
        g.closePath();
        g.fill();
        g.fillStyle = night ? "#1b433c" : "#226640";
      }
    };
    drawPine(s * 0.16, s * 0.84, 1.05);
    drawPine(s * 0.34, s * 0.80, 0.78);
    drawPine(s * 0.82, s * 0.84, 0.96);
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/**
 * Builds a complete, 100% procedural cozy Christmas house kitchen/hearth room surrounding
 * the zoomed-in Gingerbread Baking Table (room floor at y = 0, walls encircling 360°).
 */
export function buildProceduralChristmasHouse(options: ChristmasHouseOptions): SurroundingsSet {
  const { night, sunset = false, seed = 1301 } = options;
  const rnd = random(seed);
  const group = new THREE.Group();
  group.name = "proceduralChristmasHouse";

  // Room dimensions (generous enough for 360° orbit + rich background depth)
  const W = 10.6;
  const D = 9.8;
  const H = 4.9;
  const backZ = -4.2;
  const frontZ = backZ + D; // +5.6

  // Vibrant sunlit / candlelit warm peach-cream plaster palette (energetic & cozy, echoing the reference!)
  const wallHex = night ? "#ecc4a4" : sunset ? "#f7cfb0" : "#fae0c8";
  const wallMat = new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.88 });
  const trimMat = new THREE.MeshStandardMaterial({ color: "#fff5e8", roughness: 0.62 });
  const oakTex = makeWoodPlankTex("#b57644", seed + 1);
  oakTex.repeat.set(3.2, 1.2);
  const wainscotMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.68 });
  const beamMat = new THREE.MeshStandardMaterial({ color: "#734224", roughness: 0.78 });
  const floorTex = makeWoodPlankTex("#945a30", seed + 5);
  floorTex.repeat.set(4.5, 4.5);
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.56 });
  const pineMat = new THREE.MeshStandardMaterial({ color: "#1d7a3c", roughness: 0.72, flatShading: true });
  const pineBrightMat = new THREE.MeshStandardMaterial({ color: "#28994b", roughness: 0.68, flatShading: true });
  const redMat = new THREE.MeshStandardMaterial({ color: "#dc2630", roughness: 0.45, flatShading: true });
  const goldMat = new THREE.MeshStandardMaterial({ color: "#f6c43a", roughness: 0.28, metalness: 0.65, flatShading: true });
  // Rich cobblestone/hearthstone masonry albedo & bump texture for the fireplace!
  const hearthStoneTex = paint(256, (g, s) => {
    g.fillStyle = "#8a7e72";
    g.fillRect(0, 0, s, s);
    const r2 = random(seed + 77);
    const rows = 8;
    const rh = s / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 4 + (r % 2);
      const cw = s / cols;
      const off = (r % 2) * cw * 0.48;
      for (let c = -1; c <= cols; c++) {
        const lum = 186 + Math.floor(r2() * 44);
        const warm = Math.floor(r2() * 14);
        g.fillStyle = `rgb(${lum},${lum - 10 - warm},${lum - 22 - warm})`;
        g.beginPath();
        g.roundRect(c * cw + off + 3, r * rh + 3, cw - 6, rh - 6, 6);
        g.fill();
      }
    }
  });
  hearthStoneTex.wrapS = hearthStoneTex.wrapT = THREE.RepeatWrapping;
  hearthStoneTex.repeat.set(1.5, 2.2);
  hearthStoneTex.colorSpace = THREE.SRGBColorSpace;
  const stoneMat = new THREE.MeshStandardMaterial({
    map: hearthStoneTex,
    bumpMap: hearthStoneTex,
    bumpScale: 0.035,
    roughness: 0.88,
  });
  const stoneDarkMat = new THREE.MeshStandardMaterial({ color: "#8c7f72", bumpMap: hearthStoneTex, bumpScale: 0.025, roughness: 0.90 });
  const sootMat = new THREE.MeshStandardMaterial({ color: "#1d1a1c", roughness: 0.92 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: "#fff0b0",
    emissive: new THREE.Color("#ffbf4a"),
    emissiveIntensity: night ? 2.1 : 1.5,
    roughness: 0.2,
  });

  // 1. Hardwood Kitchen Floor & Vibrant Woven Christmas Rug
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.4, D + 0.4).rotateX(-Math.PI / 2), floorMat);
  floorMesh.position.set(0, 0, backZ + D * 0.5);
  floorMesh.receiveShadow = true;
  floorMesh.userData.quietInk = true;
  group.add(floorMesh);

  const rugTex = makeFestiveRugTex();
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(3.85, 0.024, 2.75),
    new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.92 }),
  );
  rug.position.set(0, 0.012, 0.05);
  rug.receiveShadow = true;
  rug.userData.quietInk = true;
  group.add(rug);

  // 2. Encircling Cozy Room Walls + Warm Honey-Oak Wainscoting + Baseboard & Crown Molding
  const addWall = (w: number, h: number, pos: [number, number, number], rotY: number) => {
    const wg = new THREE.Group();
    wg.position.set(pos[0], pos[1], pos[2]);
    wg.rotation.y = rotY;
    const upper = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
    upper.position.y = h * 0.5;
    upper.receiveShadow = true;
    upper.userData.quietInk = true;
    wg.add(upper);

    // Warm honey-oak lower wainscoting paneling (y = 0..1.25)
    const wain = new THREE.Mesh(new THREE.BoxGeometry(w, 1.24, 0.06), wainscotMat);
    wain.position.set(0, 0.62, 0.02);
    wain.receiveShadow = true;
    wain.userData.quietInk = true;
    wg.add(wain);

    // Cream chair rail, baseboard & ceiling crown molding
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.09), trimMat);
    rail.position.set(0, 1.26, 0.03);
    wg.add(rail);
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.09), trimMat);
    base.position.set(0, 0.07, 0.03);
    wg.add(base);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.12), trimMat);
    crown.position.set(0, h - 0.08, 0.04);
    wg.add(crown);
    group.add(wg);
  };

  addWall(W, H, [0, 0, backZ], 0);
  addWall(D, H, [-W * 0.5, 0, backZ + D * 0.5], Math.PI * 0.5);
  addWall(D, H, [W * 0.5, 0, backZ + D * 0.5], -Math.PI * 0.5);
  addWall(W, H, [0, 0, frontZ], Math.PI);

  // Warm cream ceiling + exposed timber beams + draped glowing fairy-light swags!
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.4, D + 0.4).rotateX(Math.PI / 2), trimMat);
  ceil.position.set(0, H, backZ + D * 0.5);
  ceil.userData.quietInk = true;
  group.add(ceil);

  const twinklingBulbs: { mesh: THREE.Mesh; phase: number }[] = [];
  for (const bz of [-3.0, -1.1, 0.9, 2.9]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.24, 0.22), beamMat);
    beam.position.set(0, H - 0.16, bz);
    group.add(beam);
  }

  // Festive evergreen pine & twinkling fairy-light garlands draped across the back wall upper frieze!
  const addGarlandSwag = (p0: THREE.Vector3, p1: THREE.Vector3, sag: number, bulbs: number, yPine = true) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const p = p0.clone().lerp(p1, u);
      p.y -= Math.sin(u * Math.PI) * sag;
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, yPine ? 0.075 : 0.014, 6, false), yPine ? pineMat : beamMat);
    group.add(tube);
    for (let b = 1; b <= bulbs; b++) {
      const u = b / (bulbs + 1);
      const p = curve.getPoint(u);
      const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), bulbMat);
      bulb.position.set(p.x, p.y - 0.075, p.z + 0.05);
      bulb.userData.noAO = true;
      bulb.userData.noInk = true;
      group.add(bulb);
      twinklingBulbs.push({ mesh: bulb, phase: b * 1.37 + p0.x });
      if (yPine && b % 2 === 1) {
        const berry = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 0), redMat);
        berry.position.set(p.x, p.y + 0.02, p.z + 0.07);
        group.add(berry);
      }
    }
  };

  addGarlandSwag(new THREE.Vector3(-4.8, 4.18, backZ + 0.14), new THREE.Vector3(-1.6, 4.18, backZ + 0.14), 0.34, 6);
  addGarlandSwag(new THREE.Vector3(-1.6, 4.18, backZ + 0.14), new THREE.Vector3(1.6, 4.18, backZ + 0.14), 0.38, 6);
  addGarlandSwag(new THREE.Vector3(1.6, 4.18, backZ + 0.14), new THREE.Vector3(4.8, 4.18, backZ + 0.14), 0.34, 6);

  // 3. Large Procedural Paned Christmas Kitchen Window on Back-Left Wall (`x = -2.15`) + Live Snow Outside!
  const winGroup = new THREE.Group();
  winGroup.position.set(-2.20, 2.48, backZ + 0.06);
  const winW = 2.20, winH = 1.95;

  const vistaTex = makeWindowVistaTex(night, sunset);
  const vistaMat = new THREE.MeshBasicMaterial({ map: vistaTex });
  const vista = new THREE.Mesh(new THREE.PlaneGeometry(winW - 0.14, winH - 0.14), vistaMat);
  vista.position.z = 0.02;
  vista.userData.noAO = true;
  vista.userData.quietInk = true;
  winGroup.add(vista);

  // Live animated falling snow specks right inside the window vista!
  const winSnowCount = 55;
  const winSnowPos = new Float32Array(winSnowCount * 3);
  const winSnowMeta: { x: number; y: number; speed: number; phase: number }[] = [];
  for (let i = 0; i < winSnowCount; i++) {
    const sx = (rnd() - 0.5) * (winW - 0.24);
    const sy = (rnd() - 0.5) * (winH - 0.24);
    winSnowPos[i * 3 + 0] = sx;
    winSnowPos[i * 3 + 1] = sy;
    winSnowPos[i * 3 + 2] = 0.04;
    winSnowMeta.push({ x: sx, y: sy, speed: 0.28 + rnd() * 0.32, phase: rnd() * Math.PI * 2 });
  }
  const winSnowGeo = new THREE.BufferGeometry();
  winSnowGeo.setAttribute("position", new THREE.BufferAttribute(winSnowPos, 3));
  const winSnowMat = new THREE.PointsMaterial({
    color: "#ffffff",
    size: 0.055,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const winSnow = new THREE.Points(winSnowGeo, winSnowMat);
  winSnow.userData.noAO = true;
  winSnow.userData.noInk = true;
  winGroup.add(winSnow);

  // Crisp cream wooden window frame, cross mullions & thick sill
  const frameBar = (w: number, h: number, d: number, x: number, y: number, z = 0.07) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), trimMat);
    m.position.set(x, y, z);
    winGroup.add(m);
  };
  frameBar(winW + 0.16, 0.12, 0.14, 0, winH * 0.5);
  frameBar(winW + 0.28, 0.13, 0.24, 0, -winH * 0.5, 0.11); // sill
  frameBar(0.12, winH, 0.14, -winW * 0.5, 0);
  frameBar(0.12, winH, 0.14, winW * 0.5, 0);
  frameBar(0.065, winH - 0.10, 0.08, 0, 0, 0.065);
  frameBar(winW - 0.10, 0.065, 0.08, 0, 0.10, 0.065);

  // Draped pleated festive velvet curtains flanking the window + wooden curtain rod
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, winW + 1.05, 8).rotateZ(Math.PI * 0.5), beamMat);
  rod.position.set(0, winH * 0.5 + 0.16, 0.16);
  winGroup.add(rod);
  const velvetMat = new THREE.MeshStandardMaterial({ color: "#b61c28", roughness: 0.78 });
  for (const sx of [-1, 1]) {
    for (let fold = 0; fold < 3; fold++) {
      const fx = sx * (winW * 0.5 + 0.12 + fold * 0.115);
      const curt = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, winH + 0.36, 8), velvetMat);
      curt.position.set(fx, -0.02, 0.16 + (fold % 2) * 0.02);
      curt.rotation.z = sx * -0.025;
      winGroup.add(curt);
    }
    // Gold braided curtain tieback sash
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.024, 6, 12).rotateX(Math.PI * 0.5), goldMat);
    tie.position.set(sx * (winW * 0.5 + 0.22), -0.35, 0.18);
    winGroup.add(tie);
    const finial = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 1), goldMat);
    finial.position.set(sx * (winW * 0.5 + 0.54), winH * 0.5 + 0.16, 0.16);
    winGroup.add(finial);
  }
  // Evergreen holiday wreath with scarlet bow centered right on the window!
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.085, 6, 12), pineBrightMat);
  wreath.position.set(0, 0.12, 0.14);
  winGroup.add(wreath);
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.08), redMat);
  bow.position.set(0, 0.42, 0.21);
  winGroup.add(bow);
  group.add(winGroup);

  // 4. Cozy Procedural Stone Christmas Hearth & Fireplace on Back-Right Wall (`x = +2.45`) with Real Volumetric Fire!
  const hearth = new THREE.Group();
  hearth.position.set(2.55, 0, backZ + 0.42);
  // Stone hearth plinth, flanking stone columns, upper chimney breast & dark firebox
  const hBase = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.20, 0.96), stoneDarkMat);
  hBase.position.set(0, 0.10, 0.10);
  hearth.add(hBase);
  for (const sx of [-0.76, 0.76]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.72, 0.74), stoneMat);
    col.position.set(sx, 0.98, 0);
    hearth.add(col);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.44, 0.76), stoneMat);
  lintel.position.set(0, 1.74, 0);
  hearth.add(lintel);
  const breast = new THREE.Mesh(new THREE.BoxGeometry(1.68, 2.95, 0.62), stoneMat);
  breast.position.set(0, 3.42, -0.06);
  hearth.add(breast);
  // Open recessed brick firebox chamber (back wall + side liners, leaving front completely open for the crackling flames!)
  const fBack = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.32, 0.08), sootMat);
  fBack.position.set(0, 0.86, -0.30);
  const fFloor = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.05, 0.64), sootMat);
  fFloor.position.set(0, 0.22, -0.01);
  // Warm glowing firebrick backplate bounce behind the flames!
  const hearthGlowPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.88),
    new THREE.MeshBasicMaterial({ color: "#ff7a1c", transparent: true, opacity: night ? 0.38 : 0.28 }),
  );
  hearthGlowPlate.position.set(0, 0.68, -0.25);
  hearthGlowPlate.userData.noAO = true;
  hearth.add(fBack, fFloor, hearthGlowPlate);
  // Warm timber mantel shelf + lush evergreen mantel garland with twinkling fairy lights + candles + stockings!
  const mantel = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.15, 0.90), beamMat);
  mantel.position.set(0, 1.98, 0.06);
  hearth.add(mantel);
  for (let gi = 0; gi < 11; gi++) {
    const u = gi / 10;
    const gx = (u - 0.5) * 2.15;
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), gi % 2 === 0 ? pineMat : pineBrightMat);
    puff.scale.set(1.3, 0.85, 0.9);
    puff.position.set(gx, 2.09, 0.42 + Math.sin(u * Math.PI) * 0.04);
    hearth.add(puff);
    if (gi % 2 === 1) {
      const mBulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), bulbMat);
      mBulb.position.set(gx, 2.10, 0.52);
      mBulb.userData.noAO = true;
      hearth.add(mBulb);
      twinklingBulbs.push({ mesh: mBulb, phase: gi * 1.3 });
    }
  }
  // Ornate gold-framed winter holiday painting centered on the chimney breast above the mantel!
  const frameOuter = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.78, 0.06), goldMat);
  frameOuter.position.set(0, 2.86, 0.27);
  const painting = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.62), new THREE.MeshBasicMaterial({ map: vistaTex }));
  painting.position.set(0, 2.86, 0.305);
  painting.userData.noAO = true;
  hearth.add(frameOuter, painting);
  for (const sx of [-0.88, 0.88]) {
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.068, 0.28, 8), trimMat);
    candle.position.set(sx, 2.19, 0.14);
    hearth.add(candle);
    const cFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), bulbMat);
    cFlame.scale.set(0.7, 1.5, 0.7);
    cFlame.position.set(sx, 2.38, 0.14);
    cFlame.userData.noAO = true;
    hearth.add(cFlame);
    twinklingBulbs.push({ mesh: cFlame, phase: sx * 4.1 });
  }
  for (const [k, sx] of [-0.54, 0.0, 0.54].entries()) {
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.09), trimMat);
    cuff.position.set(sx, 1.84, 0.46);
    hearth.add(cuff);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.30, 0.08), k === 1 ? pineBrightMat : redMat);
    leg.position.set(sx, 1.65, 0.46);
    hearth.add(leg);
    const toe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.09), k === 1 ? pineBrightMat : redMat);
    toe.position.set(sx + 0.05, 1.52, 0.46);
    hearth.add(toe);
  }
  // Crossed hearth firewood logs + REAL-TIME GPU PROCEDURAL VOLUMETRIC FIRE inside the fireplace!
  for (const [lx, lr] of [[-0.14, 0.36], [0.14, -0.36], [0.0, 0.08]] as const) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.72, 7).rotateZ(Math.PI * 0.5), beamMat);
    log.position.set(lx, 0.28, 0.04);
    log.rotation.y = lr;
    hearth.add(log);
  }
  const hearthFire = createProceduralFire({
    scale: 1.08,
    sparks: 24,
    smoke: false,
    emberBed: true,
    wind: [0, 0],
    seed: 13.7,
  });
  hearthFire.group.position.set(0, 0.26, 0.06);
  hearth.add(hearthFire.group);

  // Warm crackling fireplace accent light illuminating the room, tree & peonies
  const fireLight = new THREE.PointLight("#ff9436", night ? 3.5 : 2.35, 11.5, 1.75);
  fireLight.position.set(0, 0.95, 0.82);
  hearth.add(fireLight);
  group.add(hearth);

  // 5. Cozy Kitchen Bakery Wall Shelf behind the table (`x = 0.22, y = 2.35, z = backZ + 0.18`)
  const shelf = new THREE.Group();
  shelf.position.set(0.22, 2.32, backZ + 0.22);
  const plank = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.09, 0.38), wainscotMat);
  shelf.add(plank);
  for (const sx of [-0.62, 0.62]) {
    const brk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.30), beamMat);
    brk.position.set(sx, -0.15, -0.02);
    shelf.add(brk);
  }
  // Colorful vibrant ceramic kitchen jars (Flour, Sugar, Cocoa) + bright candy jar on shelf
  const jarColors = ["#e83c48", "#22a699", "#f4b942", "#fff5e4"];
  for (let ji = 0; ji < 4; ji++) {
    const jx = -0.56 + ji * 0.37;
    const jh = ji % 2 === 0 ? 0.34 : 0.28;
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.12, jh, 9),
      new THREE.MeshStandardMaterial({ color: jarColors[ji], roughness: 0.32, flatShading: true }),
    );
    jar.position.set(jx, 0.045 + jh * 0.5, 0.02);
    shelf.add(jar);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.055, 9), beamMat);
    lid.position.set(jx, 0.045 + jh + 0.025, 0.02);
    shelf.add(lid);
  }
  group.add(shelf);

  // 6. Vibrant Corner Decorated Christmas Tree in Back-Left Corner (`x = -3.85, z = -3.05`) + Gifts!
  if (!options.hideCornerTree) {
  const cornerTree = new THREE.Group();
  cornerTree.position.set(-3.85, 0, backZ + 1.15);
  const cTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.55, 7), beamMat);
  cTrunk.position.y = 0.27;
  cornerTree.add(cTrunk);
  const ornColors = [redMat, goldMat, new THREE.MeshStandardMaterial({ color: "#2d8cff", roughness: 0.26, flatShading: true }), trimMat];
  for (let ti = 0; ti < 4; ti++) {
    const r = 1.02 - ti * 0.21;
    const th = 0.92 - ti * 0.10;
    const ty = 0.95 + ti * 0.64;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, th, 9), ti % 2 === 0 ? pineMat : pineBrightMat);
    cone.position.y = ty;
    cornerTree.add(cone);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + ti * 0.7;
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 0), ornColors[(ti + k) % ornColors.length]);
      orb.position.set(Math.cos(a) * r * 0.78, ty - th * 0.28, Math.sin(a) * r * 0.78);
      cornerTree.add(orb);
    }
  }
  const cStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), bulbMat);
  cStar.position.y = 3.42;
  cStar.userData.noAO = true;
  cornerTree.add(cStar);
  // Colorful wrapped presents tucked beneath the corner tree
  for (const [gx, gz, gw, gh, mat] of [
    [-0.45, 0.55, 0.44, 0.36, redMat],
    [0.42, 0.48, 0.38, 0.42, goldMat],
    [0.05, 0.78, 0.36, 0.30, pineBrightMat],
  ] as const) {
    const gift = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gw), mat);
    gift.position.set(gx, gh * 0.5, gz);
    gift.rotation.y = gx * 0.9;
    cornerTree.add(gift);
  }
  group.add(cornerTree);
  }

  // 7. Energetic Warm Golden Kitchen Sparkle Motes drifting softly in the room air!
  const moteCount = 44;
  const motePos = new Float32Array(moteCount * 3);
  const moteMeta: { x: number; y: number; z: number; speed: number; phase: number }[] = [];
  for (let i = 0; i < moteCount; i++) {
    const mx = (rnd() - 0.5) * 6.4;
    const my = 0.65 + rnd() * 3.1;
    const mz = -3.4 + rnd() * 5.2;
    motePos[i * 3 + 0] = mx;
    motePos[i * 3 + 1] = my;
    motePos[i * 3 + 2] = mz;
    moteMeta.push({ x: mx, y: my, z: mz, speed: 0.14 + rnd() * 0.22, phase: rnd() * Math.PI * 2 });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: "#ffe49e",
    size: 0.045,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.userData.noAO = true;
  motes.userData.noInk = true;
  group.add(motes);

  // Warm overhead sunlit/festive fill bounce so the kitchen feels bright, lively & joyful!
  const warmFill = new THREE.PointLight("#ffe6c4", night ? 1.85 : 2.35, 14, 1.5);
  warmFill.position.set(-1.6, 3.65, 2.2);
  group.add(warmFill);

  return {
    object: group,
    indoor: true,
    wall: wallHex,
    land: true,
    groundDrop: 0,
    key: new THREE.Vector3(-2.6, 5.4, 3.8),
    update(t: number) {
      hearthFire.update(t);
      fireLight.intensity = (night ? 3.2 : 1.9) * (0.88 + 0.12 * Math.sin(t * 8.2) + 0.06 * Math.sin(t * 15.1));
      // Energetic twinkling fairy-light garlands
      for (const b of twinklingBulbs) {
        const sc = 0.86 + 0.24 * Math.sin(t * 4.2 + b.phase);
        b.mesh.scale.setScalar(sc);
      }
      // Gentle falling winter snow outside the kitchen window
      const sp = winSnowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < winSnowCount; i++) {
        const m = winSnowMeta[i];
        const y = ((m.y - t * m.speed + winH * 0.5) % (winH - 0.22) + (winH - 0.22)) % (winH - 0.22) - (winH - 0.22) * 0.5;
        const x = m.x + Math.sin(t * 1.4 + m.phase) * 0.08;
        sp.setXYZ(i, x, y, 0.04);
      }
      sp.needsUpdate = true;
      // Floating warm golden dust motes in the kitchen air
      const mp = moteGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        const m = moteMeta[i];
        const y = 0.65 + ((m.y - 0.65 + t * m.speed) % 3.1);
        const x = m.x + Math.sin(t * 0.85 + m.phase) * 0.16;
        const z = m.z + Math.cos(t * 0.72 + m.phase) * 0.12;
        mp.setXYZ(i, x, y, z);
      }
      mp.needsUpdate = true;
    },
  };
}
