// Real places to set the flowers down: a wooden table, a marble café table, the bed, a sunny window sill (indoors, each
// with its room's wall behind); a picnic blanket on the grass, the beach with the sea behind, a garden bench (outdoors).
// Built from simple shapes with painted and shader-drawn surfaces. In floor space: y = 0 is where the flowers rest (the
// table top, the blanket, the sand), facing +z (the viewer).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { paint, printTexture, random } from "./flora";
import type { Surface } from "@/lib/flower-spec";

export type SurroundingsSet = {
  object: THREE.Group;
  /** Indoors: a room's wall behind (its color, for the light all round), no sky to be seen. */
  indoor: boolean;
  wall?: string;
  /** The ground under it all outdoors (sand at the beach, grass otherwise), and how far below the flowers it lies. */
  ground?: string; groundDrop?: number;
  /** It brings its own land (an open field's hills and meadow): the plain flat ground under the scene is hidden. */
  land?: true;
  /** Where the key light comes from, in floor space (the window behind, the sun to one side). */
  key: THREE.Vector3;
  update?(t: number): void;
};

/** Planks of oiled wood, their grain running across, a seam between each. */
function woodTexture(tone: string) {
  const rnd = random(31);
  const map = paint(1024, (g, s) => {
    const base = new THREE.Color(tone);
    const planks = 5;
    for (let p = 0; p < planks; p++) {
      const y0 = (p / planks) * s, h = s / planks, shade = 0.88 + rnd() * 0.22;
      g.fillStyle = `#${base.clone().multiplyScalar(shade).getHexString()}`; g.fillRect(0, y0, s, h);
      // Grain: long wavering streaks, darker and lighter, with the odd knot.
      for (let k = 0; k < 70; k++) {
        const y = y0 + rnd() * h, dark = rnd() > 0.45;
        g.strokeStyle = dark ? `rgba(40,22,10,${0.05 + rnd() * 0.12})` : `rgba(255,236,205,${0.04 + rnd() * 0.08})`;
        g.lineWidth = 0.6 + rnd() * 2.2;
        g.beginPath(); g.moveTo(0, y);
        for (let x = 0; x <= s; x += 32) g.lineTo(x, y + Math.sin(x * 0.006 + k) * 3 + Math.sin(x * 0.021 + k * 2) * 1.2);
        g.stroke();
      }
      if (rnd() > 0.5) {
        const kx = rnd() * s, ky = y0 + h * (0.3 + rnd() * 0.4);
        for (let r = 14; r > 2; r -= 3) { g.strokeStyle = `rgba(60,32,14,${0.12})`; g.lineWidth = 1.5; g.beginPath(); g.ellipse(kx, ky, r * 2.2, r, 0, 0, Math.PI * 2); g.stroke(); }
      }
      g.fillStyle = "rgba(30,16,8,0.55)"; g.fillRect(0, y0, s, 2.5); // the seam
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

/** Fine woven cloth: linen's soft slub, or a blanket's weave. */
function weaveTexture(color: string) {
  const rnd = random(7);
  const map = paint(512, (g, s) => {
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    for (let i = 0; i < s; i += 2) {
      g.fillStyle = `rgba(0,0,0,${0.02 + rnd() * 0.03})`; g.fillRect(0, i, s, 1);
      g.fillStyle = `rgba(255,255,255,${0.02 + rnd() * 0.04})`; g.fillRect(i, 0, 1, s);
    }
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.04})`; g.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 30, 1); }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

/** A sheet of cloth lying on the ground: soft folds and wrinkles, its edges settling down a little. */
function cloth(width: number, depth: number, fold: number, seed: number) {
  const g = new THREE.PlaneGeometry(width, depth, 96, 72).rotateX(-Math.PI / 2);
  const p = g.attributes.position, rnd = random(seed), k = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const edge = Math.max(Math.abs(x) / (width / 2), Math.abs(z) / (depth / 2));
    const y = fold * (Math.sin(x * 2.1 + k[0]) * Math.sin(z * 1.7 + k[1]) * 0.6 + Math.sin(x * 5.3 + z * 3.1 + k[2]) * 0.25 + Math.sin(z * 7.7 - x * 2.2 + k[3]) * 0.12)
      * THREE.MathUtils.smoothstep(edge, 0.35, 0.8) - THREE.MathUtils.smoothstep(edge, 0.9, 1) * 0.02;
    p.setY(i, y);
  }
  g.computeVertexNormals();
  return g;
}

const shadowed = (mesh: THREE.Mesh) => { mesh.receiveShadow = true; return mesh; };

/** The room's wall: warm plaster, a faint mottle, a skirting board along its foot. */
function wall(color: string, z: number, below: number) {
  const group = new THREE.Group();
  const plaster = paint(256, (g, s) => {
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    const rnd = random(19);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "0,0,0"},${rnd() * 0.025})`; g.beginPath(); g.arc(rnd() * s, rnd() * s, 2 + rnd() * 10, 0, Math.PI * 2); g.fill(); }
  });
  plaster.wrapS = plaster.wrapT = THREE.RepeatWrapping; plaster.repeat.set(6, 3);
  const face = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(40, 18), new THREE.MeshStandardMaterial({ map: plaster, roughness: 0.92 })));
  face.position.set(0, 9 - below, z); group.add(face);
  return group;
}

export function surroundings(surface: Surface, o: { sky: { top: string; horizon: string }; night: boolean; kit: { water: THREE.Material; marble: THREE.Material } }): SurroundingsSet {
  const group = new THREE.Group();
  switch (surface) {
    case "table": {
      const top = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(20, 18).rotateX(-Math.PI / 2),
        new THREE.MeshPhysicalMaterial({ map: woodTexture("#8a5a36"), roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.35 })));
      (top.material as THREE.MeshPhysicalMaterial).map!.repeat.set(3.2, 2.6);
      top.position.z = 4.5; group.add(top);
      group.add(wall("#ece2d4", -4.4, 1.2));
      return { object: group, indoor: true, wall: "#ece2d4", key: new THREE.Vector3(-4.5, 6, 3.5) };
    }
    case "marble": {
      // A round marble café table, a wooden floor far below it, and the café's warm wall behind.
      const marble = (o.kit.marble as THREE.MeshPhysicalMaterial).clone();
      const top = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.08, 96), marble));
      top.position.y = -0.04; group.add(top);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.045, 10, 96).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: "#b8924a", metalness: 1, roughness: 0.3 }));
      rim.position.y = -0.04; group.add(rim);
      const floor = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(40, 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: woodTexture("#5e3d27"), roughness: 0.6 })));
      (floor.material as THREE.MeshStandardMaterial).map!.repeat.set(5, 4);
      floor.position.y = -2.4; group.add(floor);
      group.add(wall("#c9ae8f", -6.5, 2.4));
      // A row of warm pendant globes far behind, soft in the depth of field.
      for (const x of [-3.6, 0, 3.6]) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd9a0").multiplyScalar(o.night ? 3 : 1.6), toneMapped: false }));
        bulb.position.set(x, 3.6, -5.6); bulb.userData.noAO = true; group.add(bulb);
      }
      return { object: group, indoor: true, wall: "#c9ae8f", key: new THREE.Vector3(-4, 6.5, 2.5) };
    }
    case "bed": {
      const linen = new THREE.MeshPhysicalMaterial({ map: weaveTexture("#f7f4ee"), roughness: 0.9, sheen: 0.6, sheenColor: new THREE.Color("#ffffff"), sheenRoughness: 0.6 });
      linen.map!.repeat.set(6, 6);
      const sheet = shadowed(new THREE.Mesh(cloth(14, 12, 0.07, 3), linen)); sheet.position.z = 2; group.add(sheet);
      // Two plump pillows against the headboard behind.
      for (const x of [-1.6, 1.6]) {
        const pillow = shadowed(new THREE.Mesh(new RoundedBoxGeometry(2.6, 0.7, 1.4, 6, 0.32), linen));
        pillow.position.set(x, 0.3, -3.2); pillow.rotation.x = -0.35; pillow.castShadow = true; group.add(pillow);
      }
      const head = shadowed(new THREE.Mesh(new RoundedBoxGeometry(7.5, 2.6, 0.3, 4, 0.12), new THREE.MeshPhysicalMaterial({ color: "#d8c8b4", roughness: 0.9, sheen: 1, sheenColor: new THREE.Color("#f4ece2") })));
      head.position.set(0, 1.1, -4.1); group.add(head);
      group.add(wall("#efe6dc", -4.4, 1.2));
      return { object: group, indoor: true, wall: "#efe6dc", key: new THREE.Vector3(-5, 5.5, 2) };
    }
    case "window": {
      // A wooden sill in front of a tall window, the day (or the night) outside, its light falling in across the sill.
      const top = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(20, 18).rotateX(-Math.PI / 2),
        new THREE.MeshPhysicalMaterial({ map: woodTexture("#c9a57c"), roughness: 0.5, clearcoat: 0.3 })));
      (top.material as THREE.MeshPhysicalMaterial).map!.repeat.set(3.2, 2.6);
      top.position.z = 4.5; group.add(top);
      const wallMat = new THREE.MeshStandardMaterial({ color: "#f1ebe2", roughness: 0.92 });
      const W = 3.4, H = 3.6, z = -3.6, base = 0.25;
      // The wall round the window opening (four panels), the frame, the cross bars, and the panes of sky.
      for (const [w, h, x, y] of [[40, 18, 0, base + H + 9], [40, 2, 0, base - 1], [(40 - W) / 2, H, -(W + (40 - W) / 2) / 2, base + H / 2], [(40 - W) / 2, H, (W + (40 - W) / 2) / 2, base + H / 2]] as const) {
        const panel = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat)); panel.position.set(x, y, z); group.add(panel);
      }
      const frameMat = new THREE.MeshStandardMaterial({ color: "#fbf8f3", roughness: 0.6 });
      const bar = (w: number, h: number, x: number, y: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), frameMat); b.position.set(x, y, z + 0.02); b.castShadow = true; group.add(b); };
      bar(W + 0.3, 0.16, 0, base); bar(W + 0.3, 0.16, 0, base + H); bar(0.16, H, -W / 2, base + H / 2); bar(0.16, H, W / 2, base + H / 2);
      bar(0.09, H, 0, base + H / 2); bar(W, 0.09, 0, base + H * 0.55);
      const outside = paint(256, (g, s) => {
        const grad = g.createLinearGradient(0, 0, 0, s);
        grad.addColorStop(0, o.sky.top); grad.addColorStop(0.75, o.sky.horizon); grad.addColorStop(1, o.night ? "#1d2440" : "#cfe3c4");
        g.fillStyle = grad; g.fillRect(0, 0, s, s);
      });
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: outside, color: new THREE.Color(1, 1, 1).multiplyScalar(o.night ? 0.9 : 1.5), toneMapped: !o.night }));
      pane.position.set(0, base + H / 2, z - 0.05); pane.userData.noAO = true; group.add(pane);
      // (The sun comes in through the window: from behind and above, so the flowers' shadows fall toward the viewer.)
      return { object: group, indoor: true, wall: "#f1ebe2", key: new THREE.Vector3(-1.6, 5.5, -8) };
    }
    case "picnic": {
      const blanket = new THREE.MeshPhysicalMaterial({ map: printTexture("gingham", "#c8323c"), roughness: 0.92, sheen: 0.6, sheenColor: new THREE.Color("#ffffff"), side: THREE.DoubleSide });
      blanket.map!.repeat.set(4.5, 4);
      const sheet = shadowed(new THREE.Mesh(cloth(4.6, 4.0, 0.035, 11), blanket)); sheet.position.set(0, 0.012, 0.4); sheet.rotation.y = 0.12; group.add(sheet);
      // (The lawn lies a little lower, so the blanket's folds never dip under the grass.)
      return { object: group, indoor: false, ground: "#5b8a3c", groundDrop: 0.07, key: new THREE.Vector3(3.5, 6, 5) };
    }
    case "beach": {
      // The sea: from a little way behind the flowers out to the horizon, low waves and the light on them, a band of
      // wet sand and foam at its edge.
      const water = new THREE.MeshPhysicalMaterial({ color: o.night ? "#0e2440" : "#1f6f93", roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.4, fog: false });
      const ripples = (o.kit.water as THREE.MeshPhysicalMaterial).normalMap;
      if (ripples) { water.normalMap = ripples; water.normalScale.set(0.5, 0.5); }
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(120, 60, 1, 1).rotateX(-Math.PI / 2), water);
      sea.position.set(0, 0.003, -34.6); sea.receiveShadow = true; group.add(sea);
      const wet = new THREE.Mesh(new THREE.PlaneGeometry(120, 2.2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#b99c74", roughness: 0.35, transparent: true, opacity: 0.85 }));
      wet.position.set(0, 0.006, -4.4); wet.receiveShadow = true; group.add(wet);
      const foam = new THREE.Mesh(new THREE.PlaneGeometry(120, 0.35).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.75 }));
      foam.position.set(0, 0.012, -5.3); group.add(foam);
      return {
        object: group, indoor: false, ground: "#e4cfa6", groundDrop: 0, key: new THREE.Vector3(3, 6.5, 4.5),
        update(t) { foam.position.z = -5.3 + Math.sin(t * 0.5) * 0.35; (foam.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(t * 0.5 + 1) * 0.2; },
      };
    }
    case "bench": {
      // A garden bench of weathered slats on iron legs: the flowers lie on its seat, the lawn a seat's height below.
      const slat = new THREE.MeshPhysicalMaterial({ map: woodTexture("#9b7350"), roughness: 0.7 });
      slat.map!.repeat.set(1.2, 0.3);
      for (let i = 0; i < 5; i++) {
        const s = new THREE.Mesh(new RoundedBoxGeometry(4.6, 0.09, 0.3, 3, 0.03), slat); s.position.set(0, -0.045, -0.7 + i * 0.34); s.castShadow = s.receiveShadow = true; group.add(s);
      }
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Mesh(new RoundedBoxGeometry(4.6, 0.26, 0.08, 3, 0.03), slat); s.position.set(0, 0.45 + i * 0.36, -0.95 - i * 0.06); s.rotation.x = -0.18; s.castShadow = s.receiveShadow = true; group.add(s);
      }
      const iron = new THREE.MeshPhysicalMaterial({ color: "#2b2d2c", metalness: 0.6, roughness: 0.45 });
      for (const x of [-2, 2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.0, 0.09), iron); leg.position.set(x, -0.6, 0.5); leg.castShadow = true; group.add(leg);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.2, 0.09), iron); back.position.set(x, 0, -0.95); back.rotation.x = -0.12; back.castShadow = true; group.add(back);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.5), iron); arm.position.set(x, 0.5, -0.2); arm.castShadow = true; group.add(arm);
      }
      return { object: group, indoor: false, ground: "#567f37", groundDrop: 1.1, key: new THREE.Vector3(3.5, 6, 5) };
    }
  }
}
