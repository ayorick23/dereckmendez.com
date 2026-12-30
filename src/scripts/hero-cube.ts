/**
 * Hero cube: a glass cube that slides out of a dotted isometric structure, solves itself and then
 * turns slowly; it can be dragged freely and scrambled/sorted with two buttons. The structure, the
 * path and the cube's shape come from its scene (scripts/cube-scenes.ts): a Rubik's cube out of a
 * wall on the home page, a mirror cube out of a pyramid on the About page.
 *
 * Canvas 2D with true isometric projection (30° axes, verticals at 90°) and no perspective, so
 * pieces keep their shape while turning (ADR 0007: no Three.js). Each piece is drawn as one rounded
 * cube: the hull of its inner box grown by a circle, with its faces painted inside that outline over
 * a blurred copy of the wall (frosted glass).
 */

import { add, ap, boxFace, depthOf, mul, rot, scl, sub, VIEW, type Mat, type Pt, type Vec } from "../lib/isometric";
import { cubeScenes, type CubeSceneName } from "./cube-scenes";

interface Cubie {
  home: Vec;
  pos: Vec;
  rot: Mat;
}

interface Move {
  axis: number;
  layer: number;
  dir: number;
}

interface Clip {
  axis: number;
  min: number;
}

const ID: Mat = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** Half of a piece: 0.84 wide on a pitch of 1, so the gaps show. */
const HALF = 0.42;
/** World radius of the rounded edges. */
const ROUND = 0.11;
const SCRAMBLE_MOVES = 18;
/** Fewer turns when it breaks up in front of the visitor. */
const BREAK_UP_MOVES = 12;
/** How far the pieces spread apart in the exploded view (1 = touching grid). */
const EXPLODE_SPREAD = 0.55;
const LONG_PRESS_MS = 450;
/** Phones: the cube's canvas is capped at this pixel density and the idle spin at 30 fps. */
const SMALL_MAX_DPR = 1.5;
const SMALL_FRAME_MS = 1000 / 30;
/** Arcs of the rounded outlines become straight segments of at most this angle. */
const ARC_STEP = Math.PI / 12;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const roundMat = (m: Mat): Mat => m.map((n) => Math.round(n));
const roundVec = (v: Vec): Vec => [Math.round(v[0]), Math.round(v[1]), Math.round(v[2])];

const SCREEN_RIGHT: Vec = [VIEW[0], VIEW[1], VIEW[2]];
const SCREEN_UP: Vec = [VIEW[3], VIEW[4], VIEW[5]];

type Quat = [number, number, number, number];

function matToQuat(m: Mat): Quat {
  const tr = m[0] + m[4] + m[8];
  let q: Quat;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    q = [0.25 * s, (m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s];
  } else if (m[0] > m[4] && m[0] > m[8]) {
    const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2;
    q = [(m[7] - m[5]) / s, 0.25 * s, (m[1] + m[3]) / s, (m[2] + m[6]) / s];
  } else if (m[4] > m[8]) {
    const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2;
    q = [(m[2] - m[6]) / s, (m[1] + m[3]) / s, 0.25 * s, (m[5] + m[7]) / s];
  } else {
    const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2;
    q = [(m[3] - m[1]) / s, (m[2] + m[6]) / s, (m[5] + m[7]) / s, 0.25 * s];
  }
  return q;
}

function quatToMat([w, x, y, z]: Quat): Mat {
  return [
    1 - 2 * (y * y + z * z),
    2 * (x * y - w * z),
    2 * (x * z + w * y),
    2 * (x * y + w * z),
    1 - 2 * (x * x + z * z),
    2 * (y * z - w * x),
    2 * (x * z - w * y),
    2 * (y * z + w * x),
    1 - 2 * (x * x + y * y),
  ];
}

/** Turns orientation a into b by t (0..1) along the shortest way. */
function slerpMat(a: Mat, b: Mat, t: number): Mat {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const qa = matToQuat(a);
  let qb = matToQuat(b);
  let d = qa[0] * qb[0] + qa[1] * qb[1] + qa[2] * qb[2] + qa[3] * qb[3];
  if (d < 0) {
    qb = qb.map((v) => -v) as Quat;
    d = -d;
  }
  let k0 = 1 - t;
  let k1 = t;
  if (d < 0.9995) {
    const th = Math.acos(d);
    k0 = Math.sin((1 - t) * th) / Math.sin(th);
    k1 = Math.sin(t * th) / Math.sin(th);
  }
  const q = qa.map((v, i) => v * k0 + qb[i] * k1) as Quat;
  const n = Math.hypot(...q);
  return quatToMat(q.map((v) => v / n) as Quat);
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function axisRotation(k: Vec, t: number): Mat {
  const c = Math.cos(t);
  const s = Math.sin(t);
  const v = 1 - c;
  const [x, y, z] = k;
  return [
    c + x * x * v,
    x * y * v - z * s,
    x * z * v + y * s,
    y * x * v + z * s,
    c + y * y * v,
    y * z * v - x * s,
    z * x * v - y * s,
    z * y * v + x * s,
    c + z * z * v,
  ];
}

function parseColor(value: string): [number, number, number, number] {
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return [0, 0, 0, 1];
  probe.fillStyle = value;
  const out = probe.fillStyle;
  if (out.startsWith("#")) {
    const n = parseInt(out.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const m = out.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 1];
  return [m[0], m[1], m[2], m[3] ?? 1];
}

const rgba = (c: number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const mixWhite = (c: number[], k: number) => c.slice(0, 3).map((v) => Math.round(v + (255 - v) * k));

function clipPolygon(pts: Vec[], clip: Clip): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const ina = a[clip.axis] >= clip.min;
    const inb = b[clip.axis] >= clip.min;
    if (ina) out.push(a);
    if (ina !== inb) {
      const t = (clip.min - a[clip.axis]) / (b[clip.axis] - a[clip.axis]);
      out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]);
    }
  }
  return out;
}

function clipSegment(a: Vec, b: Vec, clip: Clip | null): [Vec, Vec] | null {
  if (!clip) return [a, b];
  const ina = a[clip.axis] >= clip.min;
  const inb = b[clip.axis] >= clip.min;
  if (!ina && !inb) return null;
  if (ina && inb) return [a, b];
  const t = (clip.min - a[clip.axis]) / (b[clip.axis] - a[clip.axis]);
  const m: Vec = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  return ina ? [a, m] : [m, b];
}

function convexHull(points: Pt[]): Pt[] {
  const pts = points
    .slice()
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .filter((p, i, arr) => i === 0 || Math.hypot(p[0] - arr[i - 1][0], p[1] - arr[i - 1][1]) > 0.3);
  if (pts.length < 3) return pts;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  const upper: Pt[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** Sutherland-Hodgman against a convex polygon: the piece's faces cut to its rounded outline. */
function clipToConvex(subject: Pt[], clip: Pt[]): Pt[] {
  let area = 0;
  for (let i = 0; i < clip.length; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const sign = area < 0 ? -1 : 1;
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    // A zero-length edge has no direction: its side test would be noise and could cut everything.
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) continue;
    const side = (p: Pt) => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j];
      const q = input[(j + 1) % input.length];
      const sp = side(p);
      const sq = side(q);
      if (sp >= 0) out.push(p);
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        out.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t)]);
      }
    }
  }
  return out;
}

function pointInPolygon(x: number, y: number, pts: Pt[]) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function initHeroCube() {
  const cv = document.querySelector<HTMLCanvasElement>("[data-cube-canvas]");
  const bg = document.querySelector<HTMLCanvasElement>("[data-cube-bg]");
  const slot = document.querySelector<HTMLElement>("[data-cube-slot]");
  // The canvases are sized to the whole hero section, not the copy column they sit in.
  const hero = cv?.closest("section");
  const ctx = cv?.getContext("2d");
  const bctx = bg?.getContext("2d");
  const controls = slot?.querySelector<HTMLElement>("[data-cube-controls]");
  const hint = slot?.querySelector<HTMLElement>("[data-cube-hint]");
  const scrambleBtn = slot?.querySelector<HTMLButtonElement>("[data-cube-scramble]");
  const solveBtn = slot?.querySelector<HTMLButtonElement>("[data-cube-solve]");
  if (
    !cv ||
    !bg ||
    !slot ||
    !hero ||
    !ctx ||
    !bctx ||
    !controls ||
    !hint ||
    !scrambleBtn ||
    !solveBtn ||
    cv.dataset.initialized
  )
    return;
  cv.dataset.initialized = "true";
  const scene = cubeScenes[(cv.dataset.cubeScene ?? "wall") as CubeSceneName];

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const controller = new AbortController();
  const { signal } = controller;
  const blurBg = document.createElement("canvas");
  let glassPattern: CanvasPattern | null = null;

  // ---- Layout ----------------------------------------------------------------------------------

  let W = 0;
  let H = 0;
  /** The wall's density (drawn once) and the cube's (redrawn every frame, so capped on phones). */
  let dpr = 1;
  let cubeDpr = 1;
  let small = false;
  let unit = 60;
  let anchor: Pt = [0, 0];
  /** Scene point the drawing hangs from inside the slot. */
  let origin: Vec = scene.origin.wide;

  const project = (p: Vec): Pt => {
    const v = ap(VIEW, sub(p, origin));
    return [anchor[0] + v[0] * unit, anchor[1] - v[1] * unit];
  };

  function resize() {
    const r = hero!.getBoundingClientRect();
    const s = slot!.getBoundingClientRect();
    W = r.width;
    H = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    small = W < 1024;
    cubeDpr = small ? Math.min(dpr, SMALL_MAX_DPR) : dpr;
    bg!.width = Math.round(W * dpr);
    bg!.height = Math.round(H * dpr);
    cv!.width = Math.round(W * cubeDpr);
    cv!.height = Math.round(H * cubeDpr);
    // Leave room below the cube for the buttons.
    const layout = small ? "small" : "wide";
    origin = scene.origin[layout];
    anchor = [s.left - r.left + s.width * scene.anchorX[layout], s.top - r.top + (s.height - 36) / 2];
    unit = scene.unit(s.width, s.height);
    // The buttons follow the cube's resting point, wherever the socket is.
    const [restX, restY] = project(scene.end);
    controls!.style.left = `${restX - (s.left - r.left)}px`;
    controls!.style.top = `${scene.controlsTop(restY - (s.top - r.top), unit, s.height)}px`;
    drawBackground();
    wake();
  }

  // ---- Theme -----------------------------------------------------------------------------------

  const colors = {
    faces: [] as number[][],
    glass: [0, 0, 0, 0.6],
    faceAlpha: 0.55,
    lattice: "",
    solid: "",
    surface: "",
  };
  function readTheme() {
    const st = getComputedStyle(document.documentElement);
    const v = (name: string) => st.getPropertyValue(name).trim();
    // Face order: +x, -x, +y, -y, +z, -z.
    colors.faces = ["--cube-px", "--cube-nx", "--cube-py", "--cube-ny", "--cube-pz", "--cube-nz"].map((n) =>
      parseColor(v(n)),
    );
    colors.glass = parseColor(v("--cube-glass"));
    colors.faceAlpha = parseFloat(v("--cube-face-alpha")) || 0.55;
    colors.lattice = v("--cube-lattice");
    colors.solid = v("--cube-lattice-solid");
    colors.surface = v("--bg");
    drawBackground();
    wake();
  }

  // ---- The dotted structure (static: redrawn on resize and theme change) -----------------------------

  function drawBackground() {
    if (!W || !colors.lattice) return;
    bctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    bctx!.clearRect(0, 0, W, H);
    const margin = unit * 2;
    const cells = scene.cells().filter(({ c }) => {
      const [x, y] = project(c);
      return x > -margin && x < W + margin && y > -margin && y < H + margin;
    });
    cells.sort((a, b) => depthOf(a.c) - depthOf(b.c));
    const half: Vec = [scene.latticeHalf, scene.latticeHalf, scene.latticeHalf];
    bctx!.lineCap = "round";
    bctx!.lineJoin = "round";
    bctx!.fillStyle = colors.surface;
    // Only the three faces turned to the viewer: each cube hides its own back edges.
    const normals: Vec[] = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
    for (const { c, solid } of cells) {
      bctx!.setLineDash(solid ? [] : [0, 6]);
      bctx!.lineWidth = solid ? 1.4 : 1.8;
      bctx!.strokeStyle = solid ? colors.solid : colors.lattice;
      for (const n of normals) {
        const pts = boxFace(c, n, half).map(project);
        bctx!.beginPath();
        pts.forEach((p, i) => (i ? bctx!.lineTo(p[0], p[1]) : bctx!.moveTo(p[0], p[1])));
        bctx!.closePath();
        bctx!.fill();
        bctx!.stroke();
      }
    }
    bctx!.setLineDash([]);

    // On narrow screens the wall rises behind the copy: fade it out up there.
    if (scene.fade === "above-on-small" && small) {
      bctx!.globalCompositeOperation = "destination-in";
      const fadeTo = anchor[1] - unit * 2.5;
      const g = bctx!.createLinearGradient(0, fadeTo - unit * 3, 0, fadeTo);
      g.addColorStop(0, "rgba(0,0,0,0.12)");
      g.addColorStop(1, "rgba(0,0,0,1)");
      bctx!.fillStyle = g;
      bctx!.fillRect(0, 0, W, H);
      bctx!.globalCompositeOperation = "source-over";
    }

    // The structure carries on behind the copy, faded so it never competes with the text.
    if (scene.fade === "behind-copy" && !small) {
      const copy = hero!.querySelector("[data-cube-copy]");
      const copyLeft = copy ? copy.getBoundingClientRect().left - hero!.getBoundingClientRect().left : W;
      const from = anchor[0] + unit * 4.6;
      const g = bctx!.createLinearGradient(from, 0, Math.max(from + 80, copyLeft + 10), 0);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(1, "rgba(0,0,0,0.2)");
      bctx!.globalCompositeOperation = "destination-in";
      bctx!.fillStyle = g;
      bctx!.fillRect(0, 0, W, H);
      bctx!.globalCompositeOperation = "source-over";
    }

    // At the cube's density, so the pattern lands 1:1 on its pixels with no resampling.
    blurBg.width = cv!.width;
    blurBg.height = cv!.height;
    const b2 = blurBg.getContext("2d");
    if (b2) {
      b2.filter = `blur(${Math.round(7 * cubeDpr)}px)`;
      b2.drawImage(bg!, 0, 0, blurBg.width, blurBg.height);
    }
    // Filling each piece with this pattern is far cheaper than clipping to it and copying the wall.
    glassPattern = ctx!.createPattern(blurBg, "no-repeat");
    glassPattern?.setTransform(new DOMMatrix().scale(1 / cubeDpr));
  }

  // ---- The cube ---------------------------------------------------------------------------------

  const cubies: Cubie[] = [];
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) cubies.push({ home: [x, y, z], pos: [x, y, z], rot: ID });
    }
  }

  /** Center of the whole cube seen from its core, where the layers turn. */
  const coreOffset = scene.extents.map(([back, front]) => (front - back) / 2) as Vec;
  /** Each piece's half sizes, and how far its center is from its place in the 3×3×3 grid. */
  const shapes = new Map(
    cubies.map((c) => {
      const offset: Vec = [0, 0, 0];
      const half: Vec = [0, 0, 0];
      c.home.forEach((v, i) => {
        const lo = v < 0 ? -scene.extents[i][0] : v - 0.5;
        const hi = v > 0 ? scene.extents[i][1] : v + 0.5;
        offset[i] = (lo + hi) / 2 - v;
        half[i] = (hi - lo) / 2 - (0.5 - HALF);
      });
      return [c, { offset, half }] as const;
    }),
  );

  function commit(m: Move) {
    const r = roundMat(rot(m.axis, (m.dir * Math.PI) / 2));
    for (const c of cubies) {
      if (c.pos[m.axis] !== m.layer) continue;
      c.pos = roundVec(ap(r, c.pos));
      c.rot = roundMat(mul(r, c.rot));
    }
  }

  function randomMoves(n: number): Move[] {
    const out: Move[] = [];
    let last = -1;
    while (out.length < n) {
      const axis = Math.floor(Math.random() * 3);
      if (axis === last) continue;
      last = axis;
      out.push({ axis, layer: Math.floor(Math.random() * 3) - 1, dir: Math.random() < 0.5 ? 1 : -1 });
    }
    return out;
  }

  let phase: "emerging" | "ready" = "emerging";
  /** Every turn since the cube was last sorted, so "Sort" can rewind them (the user's included). */
  let history: Move[] = [];
  let queue: Move[] = [];
  let current: { move: Move; t: number } | null = null;
  let moveDur = 180;
  let onDone: (() => void) | null = null;
  let emergeT = 0;
  let emergeDelay = 500;
  let model = ID;
  let velX = 0;
  let velY = 0;
  let spin = 0;
  let hovered: Cubie | null = null;
  let drawn: { hull: Pt[]; cubie: Cubie }[] = [];
  let drawnFaces: { pts: Pt[]; cubie: Cubie; ax: number; s: number }[] = [];

  /** A layer the user is turning by hand: follows the pointer, then snaps to a quarter turn. */
  let manual: { axis: number; layer: number; angle: number; perRad: Pt; target: number | null } | null = null;
  let drag: {
    mode: "spin" | "pending" | "layer" | "explode";
    x: number;
    y: number;
    startX: number;
    startY: number;
    t0: number;
    moved: number;
    /** Last pointer position on screen, to turn the exploded cube by how much it moved. */
    lastX: number;
    lastY: number;
    face?: (typeof drawnFaces)[number];
  } | null = null;
  let pointerType = "mouse";
  /** Exploded view: held by a long press, eased in and out. */
  let exploded = false;
  let explode = 0;
  /** Celebration wave after the user sorts the cube by hand; -1 when idle. */
  let celebrateT = -1;
  let turnedByHand = false;
  /** 0 = cube out; 1 = back inside its socket (driven by scrolling past the hero). */
  let retreat = 0;
  let cubeCenter: Pt = [0, 0];

  const vibrate = (pattern: number | number[]) => {
    if (pointerType === "touch") navigator.vibrate?.(pattern);
  };

  /** The hint stays once the cube has come out and sorted itself. */
  function showHint() {
    hint!.style.opacity = "1";
  }

  function celebrate() {
    celebrateT = 0;
    velX += 0.05;
    vibrate([20, 40, 20]);
    wake();
  }

  const isBusy = () => !!current || queue.length > 0 || !!manual;
  const isSolved = () =>
    cubies.every((c) => c.pos.every((v, i) => v === c.home[i]) && c.rot.every((v, i) => v === ID[i]));

  function updateButtons() {
    const locked = phase === "emerging" || isBusy();
    scrambleBtn!.disabled = locked;
    solveBtn!.disabled = locked || history.length === 0;
  }

  function afterTurn() {
    if (isSolved()) {
      if (turnedByHand) celebrate();
      history = [];
      turnedByHand = false;
    }
    if (phase === "ready" && !isBusy()) showHint();
    updateButtons();
  }

  function run(moves: Move[], dur: number, done: () => void) {
    if (reduceMotion || !moves.length) {
      moves.forEach(commit);
      done();
      return;
    }
    queue = moves.slice();
    moveDur = dur;
    onDone = done;
    updateButtons();
    wake();
  }

  function solve() {
    if (phase === "emerging" || isBusy() || !history.length) return;
    const moves = history
      .slice()
      .reverse()
      .map((m) => ({ ...m, dir: -m.dir }));
    history = [];
    turnedByHand = false;
    run(moves, 210, afterTurn);
  }

  // Always available: scrambling an already scrambled cube just mixes it further.
  function scramble() {
    if (phase === "emerging" || isBusy()) return;
    const moves = randomMoves(SCRAMBLE_MOVES);
    history = history.concat(moves);
    turnedByHand = false;
    run(moves, 120, afterTurn);
  }

  /** Entrance of the scenes whose cube comes out whole: it breaks up and puts itself back together. */
  function breakUp() {
    if (isBusy()) return;
    const moves = randomMoves(BREAK_UP_MOVES);
    history = moves.slice();
    run(moves, 170, () => {
      afterTurn();
      setTimeout(solve, 1500);
    });
  }

  function turnBy(dx: number, dy: number) {
    model = mul(axisRotation(SCREEN_RIGHT, dy), mul(axisRotation(SCREEN_UP, dx), model));
  }

  if (scene.entrance === "scrambled") history = randomMoves(SCRAMBLE_MOVES);
  history.forEach(commit);
  if (reduceMotion) {
    // Already out and sorted: no entrance, no self-solving.
    history
      .slice()
      .reverse()
      .forEach((m) => commit({ ...m, dir: -m.dir }));
    history = [];
    emergeT = 1;
    phase = "ready";
    showHint();
  }
  updateButtons();

  scrambleBtn.addEventListener("click", scramble, { signal });
  solveBtn.addEventListener("click", solve, { signal });

  // ---- Pointer: drag a piece to turn its layer, drag anywhere else to turn the whole cube -------

  function hitPiece(x: number, y: number): Cubie | null {
    for (let i = drawn.length - 1; i >= 0; i--) if (pointInPolygon(x, y, drawn[i].hull)) return drawn[i].cubie;
    return null;
  }

  function hitFace(x: number, y: number) {
    for (let i = drawnFaces.length - 1; i >= 0; i--) if (pointInPolygon(x, y, drawnFaces[i].pts)) return drawnFaces[i];
    return null;
  }

  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = cv.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  /** The ring around the cube where a drag turns the whole cube. */
  const inCubeZone = (x: number, y: number) => Math.hypot(x - cubeCenter[0], y - cubeCenter[1]) < unit * 3.4;
  const interactive = () => phase === "ready" && retreat < 0.02;

  function updateCursor(x: number, y: number) {
    if (drag) return;
    const cursor = !interactive() ? "" : hitPiece(x, y) ? "pointer" : inCubeZone(x, y) ? "grab" : "";
    cv!.style.cursor = cursor;
  }

  /**
   * Which layer a drag on a face turns: of the two axes lying in that face, the one whose turning
   * direction on screen best matches the drag. perRad is how far (px) the face moves per radian.
   */
  function pickLayer(face: (typeof drawnFaces)[number], dx: number, dy: number) {
    const nl: Vec = [0, 0, 0];
    nl[face.ax] = face.s;
    const n = roundVec(ap(face.cubie.rot, nl));
    const p = add(face.cubie.pos, scl(n, HALF));
    const len = Math.hypot(dx, dy) || 1;
    let best: { axis: number; layer: number; perRad: Pt; score: number } | null = null;
    for (let a = 0; a < 3; a++) {
      if (n[a] !== 0) continue;
      const e: Vec = [0, 0, 0];
      e[a] = 1;
      const t: Vec = [e[1] * p[2] - e[2] * p[1], e[2] * p[0] - e[0] * p[2], e[0] * p[1] - e[1] * p[0]];
      const v = ap(VIEW, ap(model, t));
      const perRad: Pt = [v[0] * unit, -v[1] * unit];
      const score = Math.abs(perRad[0] * dx + perRad[1] * dy) / ((Math.hypot(perRad[0], perRad[1]) || 1) * len);
      if (!best || score > best.score) best = { axis: a, layer: face.cubie.pos[a], perRad, score };
    }
    return best;
  }

  cv.addEventListener(
    "pointerdown",
    (e) => {
      if (!interactive()) return;
      const [x, y] = local(e);
      const face = isBusy() ? null : hitFace(x, y);
      if (!face && !inCubeZone(x, y)) return;
      pointerType = e.pointerType;
      const base = {
        startX: e.clientX,
        startY: e.clientY,
        t0: performance.now(),
        moved: 0,
        lastX: e.clientX,
        lastY: e.clientY,
      };
      drag = face ? { mode: "pending", x, y, face, ...base } : { mode: "spin", x: e.clientX, y: e.clientY, ...base };
      velX = velY = 0;
      cv.setPointerCapture(e.pointerId);
      cv.style.cursor = "grabbing";
      wake();
    },
    { signal },
  );

  // A touch that starts on a piece turns its layer instead of scrolling the page.
  cv.addEventListener(
    "touchstart",
    (e) => {
      const t = e.touches[0];
      if (t && interactive() && hitFace(...local(t))) e.preventDefault();
    },
    { signal, passive: false },
  );

  cv.addEventListener(
    "pointermove",
    (e) => {
      if (drag) drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY));
      // Held open, the exploded cube still turns with the pointer.
      if (drag?.mode === "explode") {
        velX = (e.clientX - drag.lastX) * 0.009;
        velY = e.pointerType === "touch" ? 0 : (e.clientY - drag.lastY) * 0.009;
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
        turnBy(velX, velY);
        wake();
        return;
      }
      if (drag) {
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
      }
      if (drag?.mode === "spin") {
        velX = (e.clientX - drag.x) * 0.009;
        velY = e.pointerType === "touch" ? 0 : (e.clientY - drag.y) * 0.009;
        drag.x = e.clientX;
        drag.y = e.clientY;
        turnBy(velX, velY);
        wake();
        return;
      }
      if (drag?.face) {
        const [x, y] = local(e);
        const dx = x - drag.x;
        const dy = y - drag.y;
        if (drag.mode === "pending" && Math.hypot(dx, dy) > 6) {
          const pick = pickLayer(drag.face, dx, dy);
          if (pick) {
            manual = { axis: pick.axis, layer: pick.layer, angle: 0, perRad: pick.perRad, target: null };
            drag.mode = "layer";
            updateButtons();
          }
        }
        if (drag.mode === "layer" && manual) {
          const [px, py] = manual.perRad;
          manual.angle = (dx * px + dy * py) / (px * px + py * py || 1);
        }
        wake();
        return;
      }
      if (e.pointerType !== "mouse") return;
      const [x, y] = local(e);
      hovered = interactive() ? hitPiece(x, y) : null;
      updateCursor(x, y);
      wake();
    },
    { signal },
  );

  const endDrag = (e: PointerEvent) => {
    if (drag?.mode === "layer" && manual) manual.target = Math.round(manual.angle / (Math.PI / 2)) * (Math.PI / 2);
    exploded = false;
    drag = null;
    updateCursor(...local(e));
    wake();
  };
  cv.addEventListener("pointerup", endDrag, { signal });
  cv.addEventListener("pointercancel", endDrag, { signal });
  cv.addEventListener(
    "pointerleave",
    () => {
      hovered = null;
      if (!drag) cv.style.cursor = "";
    },
    { signal },
  );

  /** Lands a hand-turned layer on its quarter turn and records it like any other move. */
  function settleManual(dt: number) {
    if (!manual || manual.target === null) return;
    const d = manual.target - manual.angle;
    const step = reduceMotion ? Math.abs(d) : dt * 0.012;
    if (Math.abs(d) > step) {
      manual.angle += Math.sign(d) * step;
      return;
    }
    const turns = Math.round(manual.target / (Math.PI / 2));
    const move: Move = { axis: manual.axis, layer: manual.layer, dir: Math.sign(turns) };
    for (let i = 0; i < Math.abs(turns); i++) {
      commit(move);
      history.push(move);
    }
    manual = null;
    if (turns !== 0) {
      turnedByHand = true;
      vibrate(10);
    }
    afterTurn();
  }

  // ---- Drawing ---------------------------------------------------------------------------------

  /** The hull grown by R, as points: arcs become short segments so faces can be cut to it. */
  function roundedOutline(hull: Pt[], R: number): Pt[] {
    const n = hull.length;
    const cx = hull.reduce((s, p) => s + p[0], 0) / n;
    const cy = hull.reduce((s, p) => s + p[1], 0) / n;
    const normals = hull.map((p, i) => {
      const q = hull[(i + 1) % n];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      let nx = (q[1] - p[1]) / len;
      let ny = -(q[0] - p[0]) / len;
      if (nx * (p[0] - cx) + ny * (p[1] - cy) < 0) {
        nx = -nx;
        ny = -ny;
      }
      return [nx, ny];
    });
    const out: Pt[] = [[hull[0][0] + normals[0][0] * R, hull[0][1] + normals[0][1] * R]];
    for (let i = 0; i < n; i++) {
      const q = hull[(i + 1) % n];
      const n0 = normals[i];
      const n1 = normals[(i + 1) % n];
      out.push([q[0] + n0[0] * R, q[1] + n0[1] * R]);
      const a0 = Math.atan2(n0[1], n0[0]);
      let d = Math.atan2(n1[1], n1[0]) - a0;
      while (d <= -Math.PI) d += 2 * Math.PI;
      while (d > Math.PI) d -= 2 * Math.PI;
      const steps = Math.ceil(Math.abs(d) / ARC_STEP);
      for (let k = 1; k <= steps; k++) {
        const a = a0 + (d * k) / steps;
        out.push([q[0] + Math.cos(a) * R, q[1] + Math.sin(a) * R]);
      }
    }
    // The last arc ends where the outline started.
    out.pop();
    return out;
  }

  function polygon(pts: Pt[]) {
    ctx!.beginPath();
    pts.forEach((q, i) => (i ? ctx!.lineTo(q[0], q[1]) : ctx!.moveTo(q[0], q[1])));
    ctx!.closePath();
  }

  /** Tint of a face: the single-color cube is told apart by a lighter top. */
  function faceColor(f: { sticker: number; up: number }) {
    return scene.singleColor ? mixWhite(colors.faces[0], f.up * 0.34) : colors.faces[f.sticker];
  }

  function drawPiece(c: Cubie, orient: Mat, gridCenter: Vec, a: number, clip: Clip | null) {
    const { offset, half } = shapes.get(c)!;
    const center = add(gridCenter, ap(orient, offset));
    const inner = half.map((v) => v - ROUND);
    const corner = (sx: number, sy: number, sz: number): Vec =>
      add(center, ap(orient, [sx * inner[0], sy * inner[1], sz * inner[2]]));

    // Outline: hull of the inner box (cut at the wall while it slides out), grown by ROUND.
    const innerClip = clip ? { axis: clip.axis, min: clip.min - ROUND - 0.005 } : null;
    const pts: Pt[] = [];
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const v = corner(sx, sy, sz);
          if (sx < 0) addEdge(v, corner(1, sy, sz));
          if (sy < 0) addEdge(v, corner(sx, 1, sz));
          if (sz < 0) addEdge(v, corner(sx, sy, 1));
        }
      }
    }
    function addEdge(p: Vec, q: Vec) {
      const seg = clipSegment(p, q, innerClip);
      if (seg) pts.push(project(seg[0]), project(seg[1]));
    }
    const hull = convexHull(pts);
    if (hull.length < 3) return;

    const faces: { ax: number; s: number; pts: Pt[]; facing: boolean; sticker: number; z: number; up: number }[] = [];
    for (let ax = 0; ax < 3; ax++) {
      for (const s of [1, -1]) {
        const nl: Vec = [0, 0, 0];
        nl[ax] = s;
        const n = ap(orient, nl);
        const z = ap(VIEW, n)[2];
        let world = boxFace([0, 0, 0], nl, half).map((v) => add(center, ap(orient, v)));
        if (clip) world = clipPolygon(world, clip);
        if (world.length < 3) continue;
        const sticker = c.home[ax] === s ? ax * 2 + (s > 0 ? 0 : 1) : -1;
        faces.push({ ax, s, pts: world.map(project), facing: z > 1e-4, sticker, z, up: Math.max(0, n[1]) });
      }
    }
    const front = faces.filter((f) => f.facing);
    const lead = front.filter((f) => f.sticker >= 0).sort((f1, f2) => f2.z - f1.z)[0];
    const edge = lead ? faceColor(lead) : scene.singleColor ? colors.faces[0] : [200, 210, 230];
    const edgeLight = mixWhite(edge, 0.45);
    const R = ROUND * unit;

    // Frosted glass: the blurred wall behind the piece, then its tint.
    const outline = roundedOutline(hull, R);
    polygon(outline);
    if (glassPattern) {
      ctx!.fillStyle = glassPattern;
      ctx!.fill();
    }
    ctx!.fillStyle = rgba(colors.glass, colors.glass[3] * Math.min(1, a));
    ctx!.fill();

    // Flat color: same density on every face, whatever way the piece turns.
    for (const f of front) {
      const pts = clipToConvex(f.pts, outline);
      if (pts.length < 3) continue;
      polygon(pts);
      ctx!.fillStyle =
        f.sticker < 0 ? rgba(colors.glass, Math.min(1, colors.glass[3] * a)) : rgba(faceColor(f), colors.faceAlpha * a);
      ctx!.fill();
    }

    // Rounded inner edges: a soft sheen where two visible faces meet, not a gap.
    ctx!.lineCap = "round";
    for (let i = 0; i < front.length; i++) {
      for (let j = i + 1; j < front.length; j++) {
        const f1 = front[i];
        const f2 = front[j];
        if (f1.ax === f2.ax) continue;
        const t = 3 - f1.ax - f2.ax;
        const end = (sign: number): Vec => {
          const l: Vec = [0, 0, 0];
          l[f1.ax] = f1.s * (half[f1.ax] - ROUND * 0.35);
          l[f2.ax] = f2.s * (half[f2.ax] - ROUND * 0.35);
          l[t] = sign * inner[t];
          return add(center, ap(orient, l));
        };
        const seg = clipSegment(end(-1), end(1), clip);
        if (!seg) continue;
        const [q0, q1] = seg.map(project);
        ctx!.beginPath();
        ctx!.moveTo(q0[0], q0[1]);
        ctx!.lineTo(q1[0], q1[1]);
        ctx!.strokeStyle = rgba([255, 255, 255], 0.1 * a);
        ctx!.lineWidth = R * 0.9;
        ctx!.stroke();
        ctx!.strokeStyle = rgba(edgeLight, 0.55 * a);
        ctx!.lineWidth = 1;
        ctx!.stroke();
      }
    }

    polygon(outline);
    ctx!.strokeStyle = rgba(edge, 0.28 * a);
    ctx!.lineWidth = c === hovered ? 9 : 5;
    ctx!.stroke();
    ctx!.strokeStyle = rgba(edgeLight, 0.9 * a);
    ctx!.lineWidth = 1.2;
    ctx!.stroke();
    drawn.push({ hull, cubie: c });
    if (!clip) for (const f of front) drawnFaces.push({ pts: f.pts, cubie: c, ax: f.ax, s: f.s });
  }

  function draw() {
    ctx!.setTransform(cubeDpr, 0, 0, cubeDpr, 0, 0);
    ctx!.clearRect(0, 0, W, H);
    if (!colors.faces.length) return;

    // On load the cube slides out; scrolling past the hero first squares it up with the wall, then
    // slides it back into its socket (and out again on the way up).
    const settle = easeInOut(clamp01(retreat / 0.35));
    const slideBack = easeInOut(clamp01((retreat - 0.35) / 0.65));
    const te = phase === "emerging" ? easeInOut(Math.min(1, emergeT)) : 1 - slideBack;
    const view = slerpMat(model, ID, settle);
    const spread = 1 + EXPLODE_SPREAD * easeInOut(explode);
    // It turns around the middle of the whole cube, not around its core.
    const core = ap(view, coreOffset);
    const T: Vec = [
      lerp(scene.start[0], scene.end[0], te),
      lerp(scene.start[1], scene.end[1], te),
      lerp(scene.start[2], scene.end[2], te),
    ];
    const clip: Clip | null = te < 1 ? scene.clip : null;
    cubeCenter = project(T);
    const anim = manual
      ? rot(manual.axis, manual.angle)
      : current
        ? rot(current.move.axis, (current.move.dir * Math.PI * easeInOut(current.t)) / 2)
        : null;
    const turningLayer = manual ?? current?.move;

    const pieces = cubies.map((c) => {
      const turning = anim && turningLayer && c.pos[turningLayer.axis] === turningLayer.layer;
      const orient = mul(view, turning ? mul(anim, c.rot) : c.rot);
      const center = add(sub(T, core), ap(view, scl(turning ? ap(anim, c.pos) : c.pos, spread)));
      return { c, orient, center, depth: depthOf(center) };
    });
    pieces.sort((p1, p2) => p1.depth - p2.depth);
    drawn = [];
    drawnFaces = [];
    for (const p of pieces) {
      let a = 1;
      if (hovered) {
        const shared = p.c.pos.filter((v, i) => v === hovered!.pos[i]).length;
        a = p.c === hovered ? 1.45 : shared === 2 ? 1.05 : 0.55;
      }
      if (celebrateT >= 0) {
        // A wave of light crossing the cube corner to corner.
        const w = celebrateT * 2 - (p.c.pos[0] + p.c.pos[1] + p.c.pos[2] + 3) / 6;
        if (w > 0 && w < 1) a *= 1 + 0.9 * Math.sin(w * Math.PI);
      }
      drawPiece(p.c, p.orient, p.center, a, clip);
    }
  }

  // ---- Loop ------------------------------------------------------------------------------------

  let raf = 0;
  let running = false;
  let inView = true;
  let last = 0;
  let drawnRetreat = -1;

  function frame(time: number) {
    // On phones, the slow idle spin alone runs at 30 fps; anything the user does stays at full rate.
    const idleSpinOnly =
      small &&
      phase === "ready" &&
      !current &&
      !queue.length &&
      !drag &&
      !manual &&
      celebrateT < 0 &&
      explode === (exploded ? 1 : 0) &&
      Math.abs(velX) + Math.abs(velY) <= 1e-5 &&
      retreat === drawnRetreat;
    if (idleSpinOnly && last && time - last < SMALL_FRAME_MS) {
      raf = requestAnimationFrame(frame);
      return;
    }
    drawnRetreat = retreat;
    const dt = last ? Math.min(50, time - last) : 16;
    last = time;

    if (phase === "emerging") {
      if (emergeDelay > 0) emergeDelay -= dt;
      else emergeT += dt / 2600;
      if (emergeT >= 1) {
        emergeT = 1;
        phase = "ready";
        updateButtons();
        setTimeout(scene.entrance === "solved" ? breakUp : solve, 600);
      }
    }
    if (!current && queue.length) current = { move: queue.shift()!, t: 0 };
    if (current) {
      current.t += dt / moveDur;
      if (current.t >= 1) {
        commit(current.move);
        current = null;
        if (!queue.length) updateButtons();
        if (!queue.length && onDone) {
          const done = onDone;
          onDone = null;
          done();
        }
      }
    }

    settleManual(dt);
    if (drag && (drag.mode === "pending" || drag.mode === "spin") && drag.moved < 6 && time - drag.t0 > LONG_PRESS_MS) {
      drag.mode = "explode";
      exploded = true;
      velX = velY = 0;
      vibrate(15);
    }
    explode += ((exploded ? 1 : 0) - explode) * Math.min(1, dt * 0.012);
    if (Math.abs(explode - (exploded ? 1 : 0)) < 0.001) explode = exploded ? 1 : 0;
    if (celebrateT >= 0) {
      celebrateT += dt / 1400;
      if (celebrateT > 1) celebrateT = -1;
    }
    if (!drag && Math.abs(velX) + Math.abs(velY) > 1e-5) {
      turnBy(velX, velY);
      velX *= 0.93;
      velY *= 0.93;
    }
    // Slow turn when nobody is touching it; it settles while hovered or dragged.
    const idleTarget = reduceMotion || phase === "emerging" || drag || manual || hovered || retreat > 0 ? 0 : 1;
    spin += (idleTarget - spin) * 0.03;
    if (spin > 0.001) model = mul(rot(1, spin * dt * 0.00016), model);

    draw();

    const busy =
      phase === "emerging" ||
      !!current ||
      queue.length > 0 ||
      spin > 0.001 ||
      !!drag ||
      !!manual ||
      celebrateT >= 0 ||
      explode !== (exploded ? 1 : 0) ||
      Math.abs(velX) + Math.abs(velY) > 1e-5;
    raf = running && busy ? requestAnimationFrame(frame) : 0;
  }

  function wake() {
    if (!running || raf) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  }

  function sync() {
    running = inView && document.visibilityState === "visible";
    if (running) wake();
    else {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  function readScroll() {
    // Measured on the cube's own slot: on phones it sits below the copy, so scrolling down to see
    // it must not send it back yet. It starts once the cube rises past the upper third.
    const s = slot!.getBoundingClientRect();
    const vh = window.innerHeight || 1;
    const next = reduceMotion ? 0 : clamp01((vh * 0.35 - (s.top + s.height / 2)) / (vh * 0.45));
    if (next !== retreat) {
      retreat = next;
      if (retreat > 0.02) hovered = null;
      // The buttons go away with the cube.
      controls!.style.opacity = String(1 - clamp01(retreat * 2.5));
      controls!.style.pointerEvents = retreat > 0.3 ? "none" : "";
      wake();
    }
  }
  window.addEventListener("scroll", readScroll, { signal, passive: true });

  readTheme();
  const themeObserver = new MutationObserver(readTheme);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  const ro = new ResizeObserver(resize);
  ro.observe(hero);
  ro.observe(slot);
  resize();
  readScroll();

  // Past the hero there is nothing to animate.
  const io = new IntersectionObserver(
    (entries) => {
      inView = entries.some((entry) => entry.isIntersecting);
      sync();
    },
    { rootMargin: "100px" },
  );
  io.observe(hero);
  document.addEventListener("visibilitychange", sync, { signal });

  document.addEventListener(
    "astro:before-swap",
    () => {
      controller.abort();
      ro.disconnect();
      io.disconnect();
      themeObserver.disconnect();
      running = false;
      cancelAnimationFrame(raf);
    },
    { once: true },
  );
}
