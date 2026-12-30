/** Small vector and matrix helpers for the canvas drawings in true isometric projection (no perspective). */

export type Vec = [number, number, number];
export type Mat = number[];
export type Pt = [number, number];

export function rot(axis: number, a: number): Mat {
  const c = Math.cos(a);
  const s = Math.sin(a);
  if (axis === 0) return [1, 0, 0, 0, c, -s, 0, s, c];
  if (axis === 1) return [c, 0, s, 0, 1, 0, -s, 0, c];
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

export function mul(a: Mat, b: Mat): Mat {
  const o = new Array<number>(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  }
  return o;
}

export const ap = (m: Mat, v: Vec): Vec => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scl = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];

/** Isometric view: +x goes down-right at 30°, +z down-left at 30°, +y straight up. */
export const VIEW = mul(rot(0, Math.atan(1 / Math.SQRT2)), rot(1, -Math.PI / 4));
export const depthOf = (p: Vec) => ap(VIEW, p)[2];

const FACE_CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

/** The four corners of a box's face; `n` is the face's unit normal, along one of the axes. */
export function boxFace(center: Vec, n: Vec, half: Vec): Vec[] {
  const a = n.findIndex((x) => x !== 0);
  const b = (a + 1) % 3;
  const c = (a + 2) % 3;
  return FACE_CORNERS.map(([p, q]) => {
    const v: Vec = [center[0], center[1], center[2]];
    v[a] += n[a] * half[a];
    v[b] += p * half[b];
    v[c] += q * half[c];
    return v;
  });
}
