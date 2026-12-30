/**
 * Where the glass cube of scripts/hero-cube.ts lives: the dotted structure it comes out of, its path
 * and its shape. "wall" is the home hero; "pyramid" is the About hero.
 */
import type { Vec } from "../lib/isometric";

export interface LatticeCell {
  c: Vec;
  /** Continuous outline instead of dots. */
  solid: boolean;
}

export interface CubeScene {
  /** Half the width of the structure's cubes, which sit on a pitch of 1. */
  latticeHalf: number;
  cells: () => LatticeCell[];
  /** The cube's path, from inside the structure to its resting point. */
  start: Vec;
  end: Vec;
  /** The surface it comes out of: what is still behind it is cut, not faded. */
  clip: { axis: number; min: number };
  /** Scene point that hangs from the slot, on wide and on narrow screens. */
  origin: { wide: Vec; small: Vec };
  /** Horizontal place of that point inside the slot (0..1). */
  anchorX: { wide: number; small: number };
  /** Size in pixels of one cell for a slot of this size. */
  unit: (width: number, height: number) => number;
  /** Top of the buttons inside the slot; `rest` is the cube's resting point there. */
  controlsTop: (rest: number, unit: number, slotHeight: number) => number;
  /** How far the cube reaches on each axis from its core, [towards -, towards +]. */
  extents: [number, number][];
  /** A single color for the whole cube, instead of one per face. */
  singleColor: boolean;
  /** "scrambled": comes out scrambled and sorts itself. "solved": comes out whole, breaks up and sorts itself. */
  entrance: "scrambled" | "solved";
  /** Which part of the structure is faded so it doesn't compete with the copy. */
  fade: "above-on-small" | "behind-copy";
}

const HALF = 0.42;

/** Where the cube's 3×3 socket sits in the wall, in cells (+x = right along the wall, +y = up). */
const SOCKET: Vec = [1, 1, 0];

function wallCells(): LatticeCell[] {
  const cells: LatticeCell[] = [];
  for (let i = -80; i <= 80; i++) {
    for (let j = -2; j <= 60; j++) {
      if (Math.abs(i - SOCKET[0]) <= 1 && Math.abs(j - SOCKET[1]) <= 1) continue;
      cells.push({ c: [i, j, -0.5], solid: false });
    }
  }
  return cells;
}

const wall: CubeScene = {
  latticeHalf: HALF,
  cells: wallCells,
  start: [SOCKET[0], SOCKET[1], -1.5],
  // Just clear of the wall: the back of the cube ends a little in front of it.
  end: [SOCKET[0], SOCKET[1], 1.55],
  clip: { axis: 2, min: -0.5 + HALF - 0.01 },
  origin: { wide: [0, 0, 1.55], small: [SOCKET[0], SOCKET[1], 1.55] },
  anchorX: { wide: 0.5, small: 0.5 },
  unit: (w, h) => Math.min(w, h - 36) / 6.6,
  controlsTop: (rest, unit) => rest + 2.75 * unit,
  extents: [
    [1.5, 1.5],
    [1.5, 1.5],
    [1.5, 1.5],
  ],
  singleColor: false,
  entrance: "scrambled",
  fade: "above-on-small",
};

/** Smaller cubes than the wall's, so each terrace shows through the gaps of the one above it. */
const TERRACE_HALF = 0.385;
/** Height of the top terrace's cubes; every ring outwards sits one step lower. */
const TOP = 4.5;
const SOLID_LEVEL = 1.5;
const RINGS = 18;

function pyramidCells(): LatticeCell[] {
  const cells: LatticeCell[] = [];
  for (let i = -RINGS; i <= RINGS; i++) {
    for (let k = -RINGS; k <= RINGS; k++) {
      const ring = Math.max(Math.abs(i), Math.abs(k));
      if (ring <= 1) continue; // the shaft
      // Solid outlines inside the shaft would tangle with the cube, which floats in front of them.
      const shaftWall = (i === -2 && Math.abs(k) <= 1) || (k === -2 && Math.abs(i) <= 1);
      for (const y of [TOP - ring, TOP - ring - 1]) {
        cells.push({ c: [i, y, k], solid: y === SOLID_LEVEL && !shaftWall });
      }
    }
  }
  return cells;
}

const pyramid: CubeScene = {
  latticeHalf: TERRACE_HALF,
  cells: pyramidCells,
  start: [0, 1.5, 0],
  end: [0, 5.5, 0],
  clip: { axis: 1, min: TOP - 2 + TERRACE_HALF - 0.01 },
  origin: { wide: [0, 2.35, 0], small: [0, 2.35, 0] },
  anchorX: { wide: 0.4, small: 0.5 },
  unit: (w, h) => Math.min(w / 11.2, h / 11.6),
  controlsTop: (_rest, _unit, slotHeight) => slotHeight - 52,
  // A mirror cube: same mechanism as a Rubik's cube, but its layers have different thicknesses.
  extents: [
    [1.05, 1.95],
    [0.8, 2.2],
    [1.25, 1.75],
  ],
  singleColor: true,
  entrance: "solved",
  fade: "behind-copy",
};

export const cubeScenes = { wall, pyramid };
export type CubeSceneName = keyof typeof cubeScenes;
