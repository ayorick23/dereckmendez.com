/**
 * Voxel models of the character select (scripts/persona.ts): the character, his outfit for each
 * interest and the props around him. Plain data and geometry; nothing here draws.
 */
import type { PersonaModeId } from "../data/persona";
import type { Vec } from "../lib/isometric";

export type Color = [number, number, number];
export type PartName = "legL" | "legR" | "body" | "head" | "tail" | "armL" | "armR" | "ball";

export interface Box {
  c: Vec;
  h: Vec;
  color: Color;
  /** One color per face, in DIRS order. */
  faces?: Color[];
  /** Faces covered by a neighbour, in DIRS order. */
  hidden?: boolean[];
  /** Radius of the stud on top (building bricks). */
  stud?: number;
}

export interface Voxel {
  part: PartName;
  /** Center and half size, in world units. */
  c: Vec;
  h: number;
  color: Color;
  hidden: boolean[];
  /** Fixed random number, so each voxel flies its own way when the character bursts. */
  seed: number;
}

/** Face directions, in the order used by `faces` and `hidden`. */
export const DIRS: Vec[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/** World size of a body voxel; the head and the fine details use voxels half this size. */
export const VOXEL = 0.176;

const SKIN: Color = [226, 168, 130];
const SKIN_SHADE: Color = [206, 146, 110];
const LIPS: Color = [186, 104, 96];
const HAIR: Color = [34, 30, 33];
const HAIR_LIGHT: Color = [56, 49, 51];
const EYE: Color = [40, 27, 24];
const SWEATER: Color = [44, 48, 60];
const SHIRT: Color = [240, 242, 246];
const DARK: Color = [22, 24, 30];
const JEANS: Color = [58, 84, 140];
const RED: Color = [226, 58, 70];
const SHOE: Color = [246, 247, 250];
const SOLE: Color = [206, 211, 221];
const TAN: Color = [196, 142, 84];
const GREEN: Color = [38, 150, 104];
const GREEN_DARK: Color = [28, 118, 82];

/** Deterministic noise in 0..1. */
export function noise(n: number) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

type Range = [number, number];

class Sculpture {
  private layers = new Map<string, { part: PartName; size: number; cells: Map<string, { p: Vec; color: Color }> }>();

  constructor(private scale: 1 | 2) {}

  /** Fills a block of voxels; both ends of every range are included. */
  fill(part: PartName, x: Range, y: Range, z: Range, color: Color | ((x: number, y: number, z: number) => Color)) {
    let layer = this.layers.get(part);
    if (!layer) this.layers.set(part, (layer = { part, size: VOXEL / this.scale, cells: new Map() }));
    for (let i = x[0]; i <= x[1]; i++) {
      for (let j = y[0]; j <= y[1]; j++) {
        for (let k = z[0]; k <= z[1]; k++) {
          layer.cells.set(`${i},${j},${k}`, {
            p: [i, j, k],
            color: typeof color === "function" ? color(i, j, k) : color,
          });
        }
      }
    }
  }

  carve(part: PartName, x: Range, y: Range, z: Range) {
    const cells = this.layers.get(part)?.cells;
    for (let i = x[0]; i <= x[1]; i++) {
      for (let j = y[0]; j <= y[1]; j++) for (let k = z[0]; k <= z[1]; k++) cells?.delete(`${i},${j},${k}`);
    }
  }

  /** Only the voxels with a face in the open. */
  voxels(): Voxel[] {
    const out: Voxel[] = [];
    for (const { part, size, cells } of this.layers.values()) {
      for (const { p, color } of cells.values()) {
        const hidden = DIRS.map((d) => cells.has(`${p[0] + d[0]},${p[1] + d[1]},${p[2] + d[2]}`));
        if (hidden.every(Boolean)) continue;
        // Depth 0 is the middle of the body voxels, so the finer grid starts half a body voxel behind.
        const c: Vec = [(p[0] + 0.5) * size, (p[1] + 0.5) * size, (p[2] + 0.5) * size - VOXEL / 2];
        out.push({ part, c, h: size / 2, color, hidden, seed: noise(p[0] * 3.1 + p[1] * 7.7 + p[2] * 13.3) });
      }
    }
    return out;
  }
}

/** The head, on the fine grid: 16 wide, chin at y = 28, face looking towards +z. */
function sculptHead(s: Sculpture, headband: boolean) {
  const FACE = 8;
  s.fill("head", [-8, 7], [28, 47], [-6, FACE], SKIN);
  // A softer jaw.
  for (const x of [-8, 7]) s.carve("head", [x, x], [28, 29], [-6, FACE]);

  s.fill("head", [-3, 2], [32, 32], [FACE, FACE], LIPS);
  s.fill("head", [-1, 0], [35, 38], [FACE + 1, FACE + 1], SKIN_SHADE);

  // Eyes, with thick eyebrows above.
  for (const x of [-6, 3]) {
    s.fill("head", [x, x + 2], [38, 40], [FACE, FACE], SHIRT);
    s.fill("head", [x + 1, x + 1], [38, 40], [FACE, FACE], EYE);
    s.fill("head", [x - 1, x + 3], [43, 43], [FACE, FACE], HAIR);
  }

  // Medium-length hair, parted in the middle and falling to both sides of the face.
  const strands = (x: number, y: number, z: number) =>
    noise(x * 5 + z * 11 + Math.floor(y / 5)) > 0.72 ? HAIR_LIGHT : HAIR;
  s.fill("head", [-9, 8], [32, 49], [-8, -5], strands);
  s.fill("head", [-9, 8], [47, 50], [-8, FACE], strands);
  s.fill("head", [-7, 6], [51, 51], [-6, FACE - 2], strands);
  for (const side of [-1, 1]) {
    const at = (d: number) => (side < 0 ? -1 - d : d);
    const span = (a: number, b: number): Range => (side < 0 ? [at(b), at(a)] : [at(a), at(b)]);
    s.fill("head", span(8, 9), [35, 49], [-7, 4], strands);
    // The fringe opens from the parting: each strand starts lower the further out it falls.
    const fringe = [47, 46, 46, 45, 45, 44, 43, 41, 37, 36];
    fringe.forEach((from, d) => s.fill("head", span(d, d), [from, 49], [FACE + 1, FACE + 1], strands));
    s.fill("head", span(8, 9), [38, 49], [5, FACE], strands);
  }
  s.carve("head", [-1, 0], [50, 51], [2, FACE]);

  if (headband) {
    for (const z of [-9, FACE + 2]) s.fill("head", [-11, 10], [45, 46], [z, z], RED);
    for (const x of [-11, 10]) s.fill("head", [x, x], [45, 46], [-9, FACE + 2], RED);
    s.fill("tail", [-1, 2], [41, 45], [-12, -10], RED);
    s.fill("tail", [0, 1], [33, 40], [-14, -13], RED);
  }
}

type ArmPose = "down" | "front" | "up";

function sculptBody(s: Sculpture, mode: PersonaModeId) {
  const fighting = mode === "fighting";
  const hiking = mode === "mountains";
  const stance = fighting ? 2 : 0;
  const wide = fighting ? 1 : 0;
  const leg = (part: "legL" | "legR", x: number, z: number) => {
    s.fill(part, [x, x + 2], [2, 6], [z - 1, z + 1], JEANS);
    s.fill(part, [x, x + 2], [1, 1], [z - 1, z + 2], SHOE);
    s.fill(part, [x, x + 2], [0, 0], [z - 1, z + 2], SOLE);
  };
  leg("legL", -4 - wide, stance);
  leg("legR", 1 + wide, -stance);
  s.fill("body", [-4, 3], [7, 13], [-1, 1], SWEATER);
  s.fill("body", [-4, 3], [7, 7], [-1, 1], fighting ? RED : DARK);

  const arm = (part: "armL" | "armR", x: number, pose: ArmPose) => {
    const w: Range = [x, x + 1];
    if (pose === "down") {
      s.fill(part, w, [8, 13], [-1, 1], SWEATER);
      s.fill(part, w, [6, 7], [-1, 1], SKIN);
      return;
    }
    s.fill(part, w, [11, 13], [-1, 1], SWEATER);
    if (pose === "front") {
      s.fill(part, w, [10, 11], [0, 5], SWEATER);
      s.fill(part, w, [10, 11], [6, 7], SKIN);
      return;
    }
    const out: Range = x < 0 ? [x - 2, x - 1] : [x + 2, x + 3];
    s.fill(part, out, [12, 16], [-1, 1], SWEATER);
    s.fill(part, out, [17, 18], [-1, 1], SKIN);
  };

  if (fighting) {
    // Guard up: gloves in front and the right hand ready to jab.
    for (const x of [-6, 4]) s.fill("body", [x, x + 1], [9, 13], [-1, 1], SWEATER);
    s.fill("armL", [-6, -5], [10, 11], [0, 4], SWEATER);
    s.fill("armL", [-6, -4], [10, 12], [5, 7], RED);
    s.fill("armR", [4, 5], [10, 11], [-3, 3], SWEATER);
    s.fill("armR", [3, 5], [10, 12], [4, 6], RED);
    s.fill("ball", [-2, 1], [9, 12], [8, 11], RED);
    s.fill("ball", [-3, 2], [10, 11], [9, 10], [255, 120, 110]);
    s.fill("ball", [-1, 0], [10, 11], [7, 12], [255, 190, 150]);
  } else {
    arm("armL", -6, mode === "rubik" ? "front" : "down");
    arm("armR", 4, mode === "rubik" ? "front" : mode === "mountains" ? "down" : "up");
  }
  if (hiking) {
    s.fill("body", [-3, 2], [8, 14], [-5, -2], GREEN);
    s.fill("body", [-2, 1], [9, 11], [-6, -6], GREEN_DARK);
    s.fill("body", [-4, 3], [15, 15], [-4, -3], TAN);
    for (const x of [-3, 2]) s.fill("body", [x, x], [9, 13], [2, 2], GREEN);
  }
}

/** White collar over a black shirt, in the V of the sweater. */
function sculptCollar(s: Sculpture) {
  const Z = 4;
  for (let row = 0; row < 5; row++) {
    const y = 27 - row;
    const half = 4 - row;
    s.fill("body", [-1 - half, half], [y, y], [Z, Z], DARK);
    for (const x of [-1 - half - 1, half + 1]) s.fill("body", [x, x], [y, y], [Z, Z], SHIRT);
    if (row < 3) for (const x of [-1 - half, half]) s.fill("body", [x, x], [y, y], [Z, Z], SHIRT);
  }
}

export function sculptCharacter(mode: PersonaModeId): Voxel[] {
  const coarse = new Sculpture(1);
  sculptBody(coarse, mode);
  const fine = new Sculpture(2);
  sculptHead(fine, mode === "fighting");
  sculptCollar(fine);
  return [...coarse.voxels(), ...fine.voxels()];
}

// ---- Props ---------------------------------------------------------------------------------------

export const TOY_COLORS: Color[] = [
  [239, 77, 86],
  [255, 138, 80],
  [236, 240, 246],
  [255, 211, 106],
  [62, 210, 150],
  [70, 150, 240],
];

/** Snowy peaks behind the character. */
export function sculptMountains(): Box[] {
  const SIZE = 0.3;
  const EDGE = 2.4;
  const peaks = [
    { x: -1.9, z: -1.3, height: 3.3, radius: 1.5 },
    { x: 0.1, z: -2.1, height: 2.2, radius: 1.2 },
    { x: -2.2, z: 0.6, height: 1.7, radius: 1 },
  ];
  const boxes: Box[] = [];
  const steps = Math.round((EDGE * 2) / SIZE);
  for (let i = 0; i <= steps; i++) {
    for (let k = 0; k <= steps; k++) {
      const x = i * SIZE - EDGE;
      const z = k * SIZE - EDGE;
      const slope = Math.max(...peaks.map((p) => p.height * (1 - Math.hypot(x - p.x, z - p.z) / p.radius)), 0);
      const levels = Math.round((slope + (slope > 0 ? (noise(i * 7 + k * 31) - 0.5) * 0.3 : 0)) / SIZE);
      for (let y = Math.max(0, levels - 3); y < levels; y++) {
        const snow = levels * SIZE > 1.95 && y >= levels - 2;
        const color: Color = snow ? [238, 243, 250] : y * SIZE > 0.75 ? [122, 130, 146] : [46, 150, 104];
        boxes.push({ c: [x, (y + 0.5) * SIZE, z], h: [SIZE / 2, SIZE / 2, SIZE / 2], color });
      }
    }
  }
  return boxes;
}

/** The note graph around the character: the first node rests on his hand. */
export const noteNodes: Vec[] = [
  [1.35, 3.25, 0],
  [2.3, 4.3, -0.4],
  [0.9, 5.05, -0.9],
  [2.7, 2.9, 0.7],
  [-1.2, 4.85, 0.1],
  [-2.2, 3.7, 0.4],
  [-2.5, 2.3, -0.2],
  [2.9, 1.9, -0.6],
];
export const noteLinks: [number, number][] = [
  [0, 1],
  [0, 2],
  [0, 3],
  [2, 4],
  [4, 5],
  [5, 6],
  [1, 2],
  [3, 7],
  [1, 3],
];

/** Where each building brick lands, in order: column and level. */
export const brickSpots: { x: number; level: number; z: number }[] = [0, 1, 2].flatMap((level) =>
  [
    { x: 1.6, z: -0.3 },
    { x: 2.35, z: -0.3 },
    { x: 1.6, z: 0.45 },
    { x: 2.35, z: 0.45 },
  ]
    .filter(({ x }) => level < 2 || x > 2)
    .map((spot) => ({ ...spot, level })),
);
