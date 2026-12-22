// Shared PBR Material Registry for all 12 Low-Poly Christmas Dioramas.
// Memoized once and marked `userData.shared = true` so switching scenes or unmounting never duplicates
// materials, never leaks GPU memory, and keeps draw calls low across the entire Aphrodite 3D engine.
import * as THREE from "three";
import { paint } from "../flora";

export interface ChristmasDioramaMaterials {
  snow: THREE.MeshStandardMaterial;
  snowShadow: THREE.MeshStandardMaterial;
  earth: THREE.MeshStandardMaterial;
  earthDark: THREE.MeshStandardMaterial;
  cobblestone: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  warmTimber: THREE.MeshStandardMaterial;
  darkLog: THREE.MeshStandardMaterial;
  plankWood: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  gingerbread: THREE.MeshStandardMaterial;
  gingerbreadDark: THREE.MeshStandardMaterial;
  frosting: THREE.MeshStandardMaterial;
  festiveRed: THREE.MeshStandardMaterial;
  festiveGreen: THREE.MeshStandardMaterial;
  pineDark: THREE.MeshStandardMaterial;
  pineMid: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  darkIron: THREE.MeshStandardMaterial;
  ice: THREE.MeshStandardMaterial;
  waterStream: THREE.MeshPhysicalMaterial;
  amberGlow: THREE.MeshStandardMaterial;
  fireGlow: THREE.MeshStandardMaterial;
  fireCoreGlow: THREE.MeshStandardMaterial;
  starGlow: THREE.MeshStandardMaterial;
  candyStripe: THREE.MeshStandardMaterial;
  awningOrange: THREE.MeshStandardMaterial;
  awningRed: THREE.MeshStandardMaterial;
  rugRed: THREE.MeshStandardMaterial;
  chalkboard: THREE.MeshStandardMaterial;
  smoke: THREE.MeshStandardMaterial;
  blueGift: THREE.MeshStandardMaterial;
  tealGift: THREE.MeshStandardMaterial;
  yellowGift: THREE.MeshStandardMaterial;
  purpleGift: THREE.MeshStandardMaterial;
  pinkGumdrop: THREE.MeshStandardMaterial;
  mintGumdrop: THREE.MeshStandardMaterial;
  orangeGumdrop: THREE.MeshStandardMaterial;
  furTan: THREE.MeshStandardMaterial;
  furCream: THREE.MeshStandardMaterial;
  antler: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  coatBlue: THREE.MeshStandardMaterial;
  coatYellow: THREE.MeshStandardMaterial;
  bakeryGold: THREE.MeshStandardMaterial;
  leather: THREE.MeshStandardMaterial;
}

function makeStripeTexture(c1: string, c2: string, diagonal = false, repeatX = 2, repeatY = 1) {
  const tex = paint(128, (g, s) => {
    g.fillStyle = c1;
    g.fillRect(0, 0, s, s);
    g.fillStyle = c2;
    if (diagonal) {
      for (let i = -s; i < s * 2; i += 32) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i + 16, 0);
        g.lineTo(i + 16 - s, s);
        g.lineTo(i - s, s);
        g.closePath();
        g.fill();
      }
    } else {
      for (let x = 0; x < s; x += 32) g.fillRect(x, 0, 16, s);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.userData.shared = true;
  return tex;
}

function makeRugTexture() {
  const tex = paint(256, (g, s) => {
    g.fillStyle = "#9d222d";
    g.fillRect(0, 0, s, s);
    g.strokeStyle = "#e6b85c";
    g.lineWidth = 10;
    g.strokeRect(18, 18, s - 36, s - 36);
    g.strokeStyle = "#f4e5c4";
    g.lineWidth = 4;
    g.strokeRect(34, 34, s - 68, s - 68);
    g.fillStyle = "#c93842";
    g.fillRect(52, 52, s - 104, s - 104);
  });
  tex.userData.shared = true;
  return tex;
}

function makeChalkboardTexture() {
  const tex = paint(128, (g, s) => {
    g.fillStyle = "#263038";
    g.fillRect(0, 0, s, s);
    g.strokeStyle = "rgba(255,250,240,0.8)";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(22, 34); g.lineTo(106, 34);
    g.moveTo(28, 56); g.lineTo(94, 56);
    g.moveTo(24, 78); g.lineTo(102, 78);
    g.moveTo(34, 98); g.lineTo(86, 98);
    g.stroke();
  });
  tex.userData.shared = true;
  return tex;
}

const std = (params: THREE.MeshStandardMaterialParameters) => {
  const m = new THREE.MeshStandardMaterial({ flatShading: true, ...params });
  m.userData.shared = true;
  return m;
};

let cached: ChristmasDioramaMaterials | null = null;

/** Returns the single memoized shared PBR material registry for all 12 Christmas dioramas. */
export function getChristmasDioramaMaterials(): ChristmasDioramaMaterials {
  if (cached) return cached;

  const ice = new THREE.MeshStandardMaterial({
    color: "#95d3f6",
    roughness: 0.36,
    metalness: 0.06,
    envMapIntensity: 0.65,
    transparent: true,
    opacity: 0.88,
    flatShading: true,
  });
  ice.userData.shared = true;

  const waterStream = new THREE.MeshPhysicalMaterial({
    color: "#6bbbe8",
    roughness: 0.14,
    metalness: 0.05,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.84,
    flatShading: true,
  });
  waterStream.userData.shared = true;

  cached = {
    snow: std({ color: "#eef4fc", roughness: 0.9, metalness: 0 }),
    snowShadow: std({ color: "#d8e5f5", roughness: 0.92, metalness: 0 }),
    earth: std({ color: "#7b563b", roughness: 0.95, metalness: 0 }),
    earthDark: std({ color: "#583c28", roughness: 0.96, metalness: 0 }),
    cobblestone: std({ color: "#8891a2", roughness: 0.88, metalness: 0.04 }),
    stone: std({ color: "#9ba3b0", roughness: 0.88, metalness: 0.04 }),
    stoneDark: std({ color: "#6f7785", roughness: 0.9, metalness: 0.05 }),
    warmTimber: std({ color: "#9c6438", roughness: 0.84, metalness: 0 }),
    darkLog: std({ color: "#5e3b24", roughness: 0.86, metalness: 0 }),
    plankWood: std({ color: "#b7824e", roughness: 0.8, metalness: 0 }),
    plaster: std({ color: "#eadcc6", roughness: 0.9, metalness: 0 }),
    brick: std({ color: "#a44535", roughness: 0.88, metalness: 0 }),
    gingerbread: std({ color: "#a86432", roughness: 0.84, metalness: 0 }),
    gingerbreadDark: std({ color: "#834820", roughness: 0.86, metalness: 0 }),
    frosting: std({ color: "#fcfaf5", roughness: 0.82, metalness: 0 }),
    festiveRed: std({ color: "#cb2431", roughness: 0.54, metalness: 0.05 }),
    festiveGreen: std({ color: "#236e3b", roughness: 0.62, metalness: 0.04 }),
    pineDark: std({ color: "#1d5734", roughness: 0.84, metalness: 0 }),
    pineMid: std({ color: "#2d7145", roughness: 0.82, metalness: 0 }),
    gold: std({ color: "#e8bc4b", roughness: 0.28, metalness: 0.78 }),
    brass: std({ color: "#d5a13d", roughness: 0.32, metalness: 0.74 }),
    darkIron: std({ color: "#292f3a", roughness: 0.46, metalness: 0.52 }),
    ice,
    waterStream,
    amberGlow: std({
      color: "#ffbe68",
      emissive: new THREE.Color("#ffaa44"),
      emissiveIntensity: 2.1,
      roughness: 0.35,
      toneMapped: false,
    }),
    fireGlow: std({
      color: "#ff8c2c",
      emissive: new THREE.Color("#ff6a18"),
      emissiveIntensity: 2.35,
      roughness: 0.4,
      toneMapped: false,
    }),
    fireCoreGlow: std({
      color: "#fff09c",
      emissive: new THREE.Color("#ffd04a"),
      emissiveIntensity: 2.5,
      roughness: 0.3,
      toneMapped: false,
    }),
    starGlow: std({
      color: "#ffe47a",
      emissive: new THREE.Color("#ffbf3c"),
      emissiveIntensity: 2.4,
      roughness: 0.25,
      toneMapped: false,
    }),
    candyStripe: std({ map: makeStripeTexture("#faf6f0", "#d12432", true, 1, 2), roughness: 0.38 }),
    awningOrange: std({ map: makeStripeTexture("#fbf6ee", "#e07a32", false, 3, 1), roughness: 0.78 }),
    awningRed: std({ map: makeStripeTexture("#fbf6ee", "#c82634", false, 3, 1), roughness: 0.78 }),
    rugRed: std({ map: makeRugTexture(), roughness: 0.88 }),
    chalkboard: std({ map: makeChalkboardTexture(), roughness: 0.9 }),
    smoke: std({ color: "#eef3fa", roughness: 0.95, transparent: true, opacity: 0.85 }),
    blueGift: std({ color: "#3478c6", roughness: 0.55 }),
    tealGift: std({ color: "#2d9c92", roughness: 0.55 }),
    yellowGift: std({ color: "#f0be3c", roughness: 0.55 }),
    purpleGift: std({ color: "#8c4ec4", roughness: 0.55 }),
    pinkGumdrop: std({ color: "#eb6b97", roughness: 0.48 }),
    mintGumdrop: std({ color: "#55c98e", roughness: 0.48 }),
    orangeGumdrop: std({ color: "#f28c38", roughness: 0.48 }),
    furTan: std({ color: "#9f6c45", roughness: 0.86 }),
    furCream: std({ color: "#e5d1b5", roughness: 0.88 }),
    antler: std({ color: "#5f432e", roughness: 0.86 }),
    skin: std({ color: "#f2c6a2", roughness: 0.78 }),
    coatBlue: std({ color: "#3568a8", roughness: 0.72 }),
    coatYellow: std({ color: "#e0a532", roughness: 0.72 }),
    bakeryGold: std({ color: "#c9853b", roughness: 0.78 }),
    leather: std({ color: "#7d452a", roughness: 0.78 }),
  };
  return cached;
}
