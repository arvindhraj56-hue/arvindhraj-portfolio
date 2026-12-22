import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type Scene3D = {
  root: THREE.Group;
  /** Draws the scene as it is at `t` seconds. */
  update: (t: number) => void;
  labels: { text: string; at: THREE.Vector3 }[];
  /** Width of the view in scene units, and where the camera looks from. */
  width: number;
  from: [number, number, number];
  turn: number;
};

const PINE = "#0b7058", INK = "#12332b", ORANGE = "#e8491d", LEAF = "#8fb8a6", WALL = "#ffffff", GROUND = "#dbe8e3";
const paint = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.75 });

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** An illustration of the LoRa project: sensors around a campus reporting to one gateway. */
export function campus(): Scene3D {
  const root = new THREE.Group();
  const wall = paint(WALL), ink = paint("#a9c4ba"), leaf = paint(LEAF), pole = paint(INK), orange = paint(ORANGE), pine = paint(PINE);

  root.add(mesh(new RoundedBoxGeometry(13, 0.5, 10, 3, 0.2), paint(GROUND), 0, -0.25, 0));
  const path = paint("#f6faf8");
  for (const [w, d, x, z] of [[12.4, 0.7, 0, 1.6], [0.7, 9.4, -2.2, 0], [0.7, 9.4, 3, 0]] as const) {
    const p = mesh(new THREE.BoxGeometry(w, 0.02, d), path, x, 0.012, z);
    p.castShadow = false;
    root.add(p);
  }

  // Buildings: width, height, depth, x, z
  for (const [w, h, d, x, z] of [[3.6, 2, 2, 0.4, -1.2], [2.4, 1.4, 3, -4.6, -2], [2, 2.6, 2, 4.9, -2.4], [2.6, 1.1, 1.8, -4.4, 3.4], [3, 1.4, 1.6, 0.4, 3.6]] as const) {
    root.add(mesh(new RoundedBoxGeometry(w, h, d, 2, 0.06), wall, x, h / 2, z));
    root.add(mesh(new THREE.BoxGeometry(w * 0.9, 0.08, d * 0.86), ink, x, h + 0.02, z));
    for (let y = 0.45; y < h - 0.25; y += 0.55)
      for (let i = 0; i < Math.floor(w / 0.5); i++) {
        const wx = x - w / 2 + (i + 0.5) * (w / Math.floor(w / 0.5));
        root.add(mesh(new THREE.BoxGeometry(0.24, 0.26, 0.03), ink, wx, y, z + d / 2));
      }
  }
  for (const [x, z, s] of [[-1.3, 0.6, 0.45], [-3.2, 0.7, 0.38], [2.1, 0.6, 0.4], [4, 0.7, 0.5], [5.6, 0.5, 0.4], [-5.8, 0.6, 0.45], [4.2, 4.2, 0.5], [5.7, 3.8, 0.4], [-1.4, 4.4, 0.36], [2.3, -3.8, 0.45], [-1.4, -4, 0.4]] as const) {
    root.add(mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.5), ink, x, 0.25, z));
    root.add(mesh(new THREE.IcosahedronGeometry(s, 2), leaf, x, 0.45 + s, z));
  }

  // The gateway mast, on the middle building
  const top = new THREE.Vector3(0.4, 4.6, -1.2);
  root.add(mesh(new THREE.CylinderGeometry(0.06, 0.12, 2.6), pole, top.x, 3.3, top.z));
  root.add(mesh(new THREE.SphereGeometry(0.3, 24, 16), pine, top.x, top.y, top.z));
  const waves = [0, 1, 2].map(() => {
    const w = new THREE.Mesh(new THREE.TorusGeometry(1, 0.018, 8, 72), new THREE.MeshBasicMaterial({ color: PINE, transparent: true }));
    w.rotation.x = Math.PI / 2;
    w.position.copy(top);
    root.add(w);
    return w;
  });

  const spots = [[-5.6, 0, 1.6], [-4.6, 1.44, -2.9], [4.9, 2.64, -2.4], [5.6, 0, 2.2], [1.4, 1.44, 3.6], [-3.2, 0, 4.4], [2.2, 0, -4.4]] as const;
  const links = spots.map(([x, y, z], i) => {
    root.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8), pole, x, y + 0.4, z));
    root.add(mesh(new RoundedBoxGeometry(0.36, 0.3, 0.36, 2, 0.06), orange, x, y + 0.9, z));
    const start = new THREE.Vector3(x, y + 1.05, z);
    const middle = start.clone().lerp(top, 0.5).setY(top.y + 0.7);
    const curve = new THREE.QuadraticBezierCurve3(start, middle, top);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(48)),
      new THREE.LineDashedMaterial({ color: "#5f8478", dashSize: 0.12, gapSize: 0.12 }));
    line.computeLineDistances();
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color: ORANGE }));
    root.add(line, dot);
    return { curve, dot, offset: (i * 0.37) % 1 };
  });

  return {
    root, width: 16.5, from: [9, 8.5, 12], turn: -0.15,
    labels: [{ text: "Gateway", at: new THREE.Vector3(0.4, 5.6, -1.2) }, { text: "Sensor", at: new THREE.Vector3(5.6, 1.7, 2.2) }],
    update(t) {
      for (const l of links) {
        const p = (t * 0.22 + l.offset) % 1;
        l.curve.getPoint(p, l.dot.position);
        l.dot.scale.setScalar(Math.min(1, p * 8, (1 - p) * 8));
      }
      waves.forEach((w, i) => {
        const p = (t * 0.3 + i / 3) % 1;
        w.scale.setScalar(0.4 + p * 1.7);
        w.material.opacity = (1 - p) * 0.7;
      });
    }
  };
}

/** The CNN from Najar and Naik (2024), Fig. 8. Block heights and depths follow the layer sizes in that figure. */
export function network(): Scene3D {
  const root = new THREE.Group();
  const CELL = 0.34;
  const rest = new THREE.Color("#c3d8d0"), lit = new THREE.Color(PINE);
  const layers: { x: number; material: THREE.MeshStandardMaterial }[] = [];

  function block(x: number, z: number, rows: number, depth: number, color = rest) {
    const material = new THREE.MeshStandardMaterial({ color: color.clone(), roughness: 0.6 });
    const cells = new THREE.InstancedMesh(new RoundedBoxGeometry(0.42, CELL * 0.84, depth, 2, 0.05), material, rows);
    const m = new THREE.Matrix4();
    for (let i = 0; i < rows; i++) cells.setMatrixAt(i, m.makeTranslation(x, (i - (rows - 1) / 2) * CELL, z));
    cells.castShadow = cells.receiveShadow = true;
    root.add(cells);
    layers.push({ x, material });
  }
  const line = new THREE.LineBasicMaterial({ color: "#8aa89d" });
  const link = (a: [number, number], b: [number, number]) =>
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a[0], 0, a[1]), new THREE.Vector3(b[0], 0, b[1])]), line));

  const branches = [-2.1, 0, 2.1];
  block(-6.2, 0, 10, 0.4);
  for (const z of branches) { block(-4.4, z, 10, 1.1); link([-6.2, 0], [-4.4, z]); link([-4.4, z], [-2.6, 0]); }
  block(-2.6, 0, 10, 3.3);
  for (const z of branches) { block(-0.8, z, 10, 1.1); link([-2.6, 0], [-0.8, z]); link([-0.8, z], [1, 0]); }
  block(1, 0, 10, 3.3);
  block(2.6, 0, 6, 1.1);
  block(4, 0, 1, 4.4);
  block(5.1, 0, 1, 1.9);
  link([1, 0], [6.4, 0]);

  // One cube for each of the 11 classes; the predicted one turns orange.
  const outs = Array.from({ length: 11 }, (_, i) => {
    const m = mesh(new RoundedBoxGeometry(0.3, 0.3, 0.3, 2, 0.05), new THREE.MeshStandardMaterial({ color: rest, roughness: 0.6 }), 6.4, (i - 5) * 0.4, 0);
    root.add(m);
    return m;
  });
  const orange = new THREE.Color(ORANGE);

  return {
    root, width: 14.6, from: [5, 5.5, 12], turn: -0.25,
    labels: [
      { text: "10 inputs", at: new THREE.Vector3(-6.2, -2.5, 0) },
      { text: "Two inception blocks", at: new THREE.Vector3(-1.7, 3, 0) },
      { text: "11 classes", at: new THREE.Vector3(6.4, 2.75, 0) }
    ],
    update(t) {
      const cycle = 5;
      const front = -8 + ((t % cycle) / cycle) * 20; // a flow travels through, left to right
      for (const l of layers) l.material.color.copy(rest).lerp(lit, Math.max(0, 1 - Math.abs(front - l.x) / 2));
      const pick = (Math.floor(t / cycle) * 4 + 7) % 11;
      const on = Math.min(1, Math.max(0, front - 6)) * Math.min(1, Math.max(0, (12 - front) / 1.5));
      outs.forEach((o, i) => (o.material as THREE.MeshStandardMaterial).color.copy(rest).lerp(orange, i === pick ? on : 0));
    }
  };
}
