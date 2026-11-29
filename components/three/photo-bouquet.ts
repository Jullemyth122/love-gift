// The photo bouquet, the way florists make one: the hand-tied bouquet (its flowers, its paper, its bow) with its paper
// rising a little higher behind and at the sides, and the sender's photos set close together in the wrap's mouth,
// fanned gently from the bouquet's heart, nested behind the flowers and framed by the paper.
// Without photos it's the bouquet with a little more paper behind (the `conebouquet` setting).
// Built standing on its own base (y = -2.15).
import * as THREE from "three";
import type { FlowerSpec, Mood } from "@/lib/flower-spec";
import type { ShownPhoto } from "@/lib/collage";
import { bouquet, type Arrangement, type Kit } from "./arrangements";
import { createCollage, type CollageScene, type PhotoSlot } from "./collage";

const CARD_W = 0.62, CARD_H = 0.74;

/** The words for the occasion (the flower box's printed band and the cone cup use them), and the glitter's color. */
export const wordsFor: Record<Mood, { line: string; big: string; word: string; glitter: string }> = {
  passion: { line: "Perfect", big: "TOGETHER", word: "LOVE", glitter: "#c4162e" },
  tender: { line: "Made with", big: "LOVE", word: "LOVE", glitter: "#d0306a" },
  longing: { line: "Missing", big: "YOU", word: "LOVE", glitter: "#b8203f" },
  apology: { line: "I'm so", big: "SORRY", word: "LOVE", glitter: "#b8203f" },
  joy: { line: "Here's to", big: "US", word: "YAY", glitter: "#d9a21b" },
  gratitude: { line: "Thank", big: "YOU", word: "THANKS", glitter: "#c9971c" },
  serene: { line: "Always", big: "YOURS", word: "HOPE", glitter: "#4f74c8" },
};

/** A canvas texture of any shape (paint() makes squares). */
export function canvasTexture(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function photoBouquet(spec: FlowerSpec, kit: Kit): Arrangement {
  // The hand-tied bouquet, its paper a little taller behind to frame the photos.
  const front = bouquet({ ...spec, setting: "bouquet" }, kit, spec.setting === "photobouquet" ? 1.7 : 0.6);
  const group = new THREE.Group();
  group.add(front.group);
  group.updateMatrixWorld(true);

  const flowerBox = new THREE.Box3();
  for (const head of front.blooms) flowerBox.expandByObject(head);
  const sheets: THREE.Object3D[] = [];
  front.group.traverse(o => { if (o.userData.wrapSheet) sheets.push(o); });
  const paperBox = new THREE.Box3();
  for (const s of sheets) paperBox.expandByObject(s);

  /** The paper's nearest face straight behind a point seen from the front, or null if there's none. */
  const ray = new THREE.Raycaster();
  const paperAt = (x: number, y: number) => {
    group.updateMatrixWorld(true);
    const from = group.localToWorld(new THREE.Vector3(x, y, 20)), to = group.localToWorld(new THREE.Vector3(x, y, -20));
    ray.set(from, to.sub(from).normalize());
    const hit = ray.intersectObjects(sheets, false)[0];
    return hit ? group.worldToLocal(hit.point.clone()).z : null;
  };

  /**
   * The photos packed into the wrap's mouth, as florists set them: even rows (3 and 3 for six), centred, each print
   * tipped a little outward and the outer ones a touch lower so the cluster is domed. The bottom row nests just behind
   * the top of the flowers. As big as fit; none covers another; each stands behind the flowers and in front of any
   * paper behind it.
   */
  const layout = (n: number) => {
    const rows = n <= 3 ? 1 : n <= 8 ? 2 : n <= 15 ? 3 : 4;
    const per = Math.ceil(n / rows), GAP = 0.07, WIDTH = 2.5;
    const s = Math.min(1, (WIDTH - GAP * (per - 1)) / (per * CARD_W));
    const w = CARD_W * s, h = CARD_H * s, TIP = 0.09;
    // (A tipped print reaches a little further sideways and up: spaced for that, so none ever touches another.)
    const stepX = w * Math.cos(TIP) + h * Math.sin(TIP) + GAP, stepY = h * Math.cos(TIP) + w * Math.sin(TIP) + GAP;
    const bottom = flowerBox.max.y - 0.35;
    const slots: PhotoSlot[] = [];
    for (let k = 0, placed = 0; k < rows; k++) {
      const count = Math.min(Math.ceil((n - placed) / (rows - k)), n - placed);
      placed += count;
      const half = Math.max(1, (count - 1) / 2);
      for (let i = 0; i < count; i++) {
        const u = (i - (count - 1) / 2) / half;
        const x = (i - (count - 1) / 2) * stepX;
        const y = bottom + h / 2 + k * stepY - 0.12 * u * u * (count > 2 ? 1 : 0);
        const tilt = -TIP * u;
        // Behind the flowers, each row a touch further back; in front of any paper behind it.
        let z = Math.min(flowerBox.max.z - 0.95, -0.5) - k * 0.06;
        for (const [cu, cv] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) {
          const lx = (cu * w) / 2, ly = (cv * h) / 2;
          const pz = paperAt(x + lx * Math.cos(tilt) - ly * Math.sin(tilt), y + lx * Math.sin(tilt) + ly * Math.cos(tilt));
          if (pz !== null) z = Math.max(z, pz + 0.05);
        }
        slots.push({ x, y, z, tilt, scale: s, stick: 0.3 });
      }
    }
    return slots;
  };

  /**
   * Runs the measuring with the bouquet at its own size and place: by the time photos are added the world may be
   * growing it in (scaled to nothing) or moving it.
   */
  const measured = <T,>(work: () => T): T => {
    const parent = group.parent, position = group.position.clone(), quaternion = group.quaternion.clone(), scale = group.scale.clone();
    parent?.remove(group);
    group.position.set(0, 0, 0); group.quaternion.identity(); group.scale.set(1, 1, 1);
    try { return work(); }
    finally {
      group.position.copy(position); group.quaternion.copy(quaternion); group.scale.copy(scale);
      parent?.add(group);
      group.updateMatrixWorld(true);
    }
  };


  const memories = (photos: ShownPhoto[]): CollageScene => {
    const slots = measured(() => layout(photos.length));
    const collage = createCollage(photos, "tucked", { slots, seed: photos.length });
    group.add(collage.object);
    // Its outline, in world units from the floor, for the camera to take in.
    const lift = 2.15 + 0.35;
    const cardsTop = Math.max(...slots.map(c => c.y + (CARD_H * c.scale) * 0.6));
    const reach = Math.max(...slots.map(c => Math.abs(c.x) + CARD_W * c.scale * 0.6));
    const frame = { top: Math.max(paperBox.max.y, cardsTop) + lift, minX: Math.min(paperBox.min.x, -reach), maxX: Math.max(paperBox.max.x, reach), front: 0.7 };
    return {
      ...collage,
      frame,
      dispose() {
        collage.object.removeFromParent(); collage.dispose();
      },
    };
  };

  const top = paperBox.max.y, half = Math.max(-paperBox.min.x, paperBox.max.x, front.view.radius);
  return {
    ...front,
    group,
    view: { ...front.view, above: Math.max(front.view.above, (top + 2.15) * 0.5 + 0.35), radius: Math.max(front.view.radius, half + 0.1), distance: Math.max(front.view.distance, (top + 2.15) * 2.0) },
    top: new THREE.Vector3(0, top, 0),
    memories,
  };
}
