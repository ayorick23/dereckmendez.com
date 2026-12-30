/**
 * Character select of the About page ("Same player, different modes."): a voxel character that
 * bursts into cubes and comes back in the outfit of the chosen interest. Canvas 2D in the same
 * isometric projection as the hero's cube (ADR 0007). It moves in steps, like a sprite.
 */
import { personaModes, type PersonaModeId } from "../data/persona";
import { ap, boxFace, depthOf, rot, VIEW, type Mat, type Pt, type Vec } from "../lib/isometric";
import {
  brickSpots,
  DIRS,
  noise,
  noteLinks,
  noteNodes,
  sculptCharacter,
  sculptMountains,
  TOY_COLORS,
  VOXEL,
  type Box,
  type Color,
  type PartName,
  type Voxel,
} from "./persona-models";

/** The character is redrawn at this pace on purpose: ~12 frames per second, as in a retro game. */
const STEP_MS = 80;
const SWAP_MS = 620;
const JAB_EVERY_MS = 2300;
const POWER_MS = 1100;
const BRICKS_LOOP_MS = 6200;
const PEDESTAL_HALF = 0.385;

const shade = (c: Color, k: number) =>
  `rgb(${c.map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))).join()})`;

export function initPersona() {
  const root = document.querySelector<HTMLElement>("[data-persona]");
  const canvas = root?.querySelector<HTMLCanvasElement>("[data-persona-stage]");
  const ctx = canvas?.getContext("2d");
  if (!root || !canvas || !ctx || root.dataset.initialized) return;
  root.dataset.initialized = "true";

  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-persona-mode]")];
  const texts = [...root.querySelectorAll<HTMLElement>("[data-persona-text]")];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const controller = new AbortController();
  const { signal } = controller;

  // Each outfit is sculpted the first time it is chosen.
  const outfits = new Map<PersonaModeId, Voxel[]>();
  const outfit = (id: PersonaModeId) => {
    let voxels = outfits.get(id);
    if (!voxels) outfits.set(id, (voxels = sculptCharacter(id)));
    return voxels;
  };
  let mountains: Box[] | null = null;

  let mode: PersonaModeId = personaModes[0].id;
  let next: PersonaModeId | null = null;
  let swapAt = -Infinity;
  let powerAt = -Infinity;
  let W = 0;
  let H = 0;
  let dpr = 1;
  let unit = 50;
  let yaw = 0;
  let spin = 0;
  let view: Mat = rot(1, 0);
  let drag: { x: number; moved: number } | null = null;
  let raf = 0;
  let inView = false;
  let drawnStep = -1;
  /** Where the drawing functions paint: the canvas or, while one is being made, a sprite. */
  let pen: CanvasRenderingContext2D = ctx;

  const project = (p: Vec): Pt => {
    const v = ap(VIEW, ap(view, [p[0], p[1] - 1.1, p[2]]));
    // The pedestal turns around its own middle, so taking the height off before turning is safe.
    return [W / 2 + v[0] * unit, H * 0.46 - v[1] * unit];
  };

  const colors = { surface: "", lattice: "", solid: "", accent: "" };
  function readTheme() {
    const style = getComputedStyle(document.documentElement);
    colors.surface = style.getPropertyValue("--bg");
    colors.lattice = style.getPropertyValue("--cube-lattice");
    colors.solid = style.getPropertyValue("--cube-lattice-solid");
    colors.accent = style.getPropertyValue("--accent");
    sprites.clear();
    redraw();
  }

  function trace(pts: Pt[]) {
    pen.beginPath();
    pts.forEach((p, i) => (i ? pen.lineTo(p[0], p[1]) : pen.moveTo(p[0], p[1])));
    pen.closePath();
  }

  /** The faces turned to the viewer, with how light each one is. */
  function visibleFaces() {
    return DIRS.map((n, i) => {
      const w = ap(view, n);
      return { n, i, facing: ap(VIEW, w)[2] > 1e-3, light: w[1] > 0.5 ? 0.18 : w[0] > w[2] ? -0.3 : -0.05 };
    }).filter((f) => f.facing);
  }

  function drawStud(box: Box) {
    const r = box.stud!;
    const y = box.c[1] + box.h[1];
    const up = ap(VIEW, [0, 1, 0]);
    const rx = r * unit;
    const ry = rx * Math.abs(up[2]);
    const base = project([box.c[0], y, box.c[2]]);
    const top = project([box.c[0], y + r * 0.55, box.c[2]]);
    const disc = (p: Pt) => {
      pen.beginPath();
      pen.ellipse(p[0], p[1], rx, ry, 0, 0, Math.PI * 2);
    };
    pen.fillStyle = shade(box.color, -0.2);
    disc(base);
    pen.fill();
    pen.fillRect(base[0] - rx, top[1], rx * 2, base[1] - top[1]);
    pen.fillStyle = shade(box.color, 0.34);
    disc(top);
    pen.fill();
  }

  function drawBoxes(boxes: Box[]) {
    const faces = visibleFaces();
    const order = boxes.map((box) => ({ box, z: depthOf(ap(view, box.c)) })).sort((a, b) => a.z - b.z);
    pen.lineJoin = "round";
    pen.lineWidth = 0.7;
    for (const { box } of order) {
      for (const f of faces) {
        if (box.hidden?.[f.i]) continue;
        trace(boxFace(box.c, f.n, box.h).map(project));
        const fill = shade(box.faces?.[f.i] ?? box.color, f.light);
        pen.fillStyle = fill;
        // The outline in the same color closes the hairline gaps between neighbours.
        pen.strokeStyle = fill;
        pen.fill();
        pen.stroke();
      }
      if (box.stud) drawStud(box);
    }
  }

  /** The hero's structure again: a solid terrace over a dotted one. */
  const pedestal: { c: Vec; solid: boolean }[] = [];
  for (let x = -3; x <= 3; x++) {
    for (let z = -3; z <= 3; z++) {
      const ring = Math.max(Math.abs(x), Math.abs(z));
      if (ring <= 2) pedestal.push({ c: [x, -0.42, z], solid: true });
      if (ring >= 2) pedestal.push({ c: [x, -1.42, z], solid: false });
    }
  }

  function drawPedestal() {
    const faces = visibleFaces();
    const half: Vec = [PEDESTAL_HALF, PEDESTAL_HALF, PEDESTAL_HALF];
    pedestal.sort((a, b) => depthOf(ap(view, a.c)) - depthOf(ap(view, b.c)));
    pen.lineCap = pen.lineJoin = "round";
    pen.fillStyle = colors.surface;
    for (const { c, solid } of pedestal) {
      pen.setLineDash(solid ? [] : [0, 6]);
      pen.lineWidth = solid ? 1.4 : 1.8;
      pen.strokeStyle = solid ? colors.solid : colors.lattice;
      for (const f of faces) {
        trace(boxFace(c, f.n, half).map(project));
        pen.fill();
        pen.stroke();
      }
    }
    pen.setLineDash([]);
  }

  // ---- Sprites ---------------------------------------------------------------------------------
  // Without perspective, moving a part only shifts its drawing: facing the front, each part is
  // painted once and then placed like a sprite. Turning him or bursting needs the real voxels.

  interface Sprite {
    image: HTMLCanvasElement;
    x: number;
    y: number;
  }
  const sprites = new Map<string, Sprite>();

  function sprite(key: string, points: () => Vec[], paint: () => void) {
    const cached = sprites.get(key);
    if (cached) return cached;
    const pts = points().map(project);
    const PAD = 3;
    const x = Math.floor((Math.min(...pts.map((p) => p[0])) - PAD) * dpr) / dpr;
    const y = Math.floor((Math.min(...pts.map((p) => p[1])) - PAD) * dpr) / dpr;
    const image = document.createElement("canvas");
    image.width = Math.ceil((Math.max(...pts.map((p) => p[0])) + PAD - x) * dpr);
    image.height = Math.ceil((Math.max(...pts.map((p) => p[1])) + PAD - y) * dpr);
    pen = image.getContext("2d")!;
    pen.setTransform(dpr, 0, 0, dpr, -x * dpr, -y * dpr);
    paint();
    pen = ctx!;
    const made = { image, x, y };
    sprites.set(key, made);
    return made;
  }

  /** `offset` in world units: how far the part is from where it was painted. */
  function place({ image, x, y }: Sprite, offset: Vec = [0, 0, 0]) {
    const [dx, dy] = ap(VIEW, offset);
    pen.drawImage(image, x + dx * unit, y - dy * unit, image.width / dpr, image.height / dpr);
  }

  const corners = (boxes: { c: Vec; h: Vec }[]) =>
    boxes.flatMap(({ c, h }) =>
      [0, 1, 2, 3, 4, 5, 6, 7].map((n): Vec => [
        c[0] + (n & 1 ? h[0] : -h[0]),
        c[1] + (n & 2 ? h[1] : -h[1]),
        c[2] + (n & 4 ? h[2] : -h[2]),
      ]),
    );
  const pedestalSprite = () =>
    sprite("pedestal", () => corners(pedestal.map(({ c }) => ({ c, h: [0.5, 0.5, 0.5] }))), drawPedestal);

  /** Parts from back to front as seen from the front; the props go between the two groups. */
  const BEHIND_PROPS: PartName[] = ["tail", "legL", "legR", "body", "armL", "head"];
  const BEFORE_PROPS: PartName[] = ["armR", "ball"];

  function placeParts(parts: PartName[], offsets: Record<PartName, Vec>, throwing: boolean) {
    for (const part of parts) {
      if (part === "ball" && !throwing) continue;
      const key = `${mode}-${part}`;
      let image = sprites.get(key);
      if (!image) {
        const boxes = outfit(mode)
          .filter((v) => v.part === part)
          .map((v): Box => ({ c: v.c, h: [v.h, v.h, v.h], color: v.color, hidden: v.hidden }));
        if (!boxes.length) continue;
        image = sprite(
          key,
          () => corners(boxes),
          () => drawBoxes(boxes),
        );
      }
      place(image, offsets[part].map((v) => v * VOXEL) as Vec);
    }
  }

  function drawSprites(now: number, power: number) {
    const offsets = pose(now, power);
    const throwing = power > 0 && power < 1;
    place(pedestalSprite());
    const items = mode === "mountains" ? [] : props(now);
    const isBehind = (box: Box) => mode === "notes" && box.c[0] < 0;
    if (mode === "mountains") {
      mountains ??= sculptMountains();
      const peaks = mountains;
      place(
        sprite(
          "mountains",
          () => corners(peaks),
          () => drawBoxes(peaks),
        ),
      );
    }
    drawBoxes(items.filter(isBehind));
    placeParts(BEHIND_PROPS, offsets, throwing);
    if (mode === "rubik") drawBoxes(items);
    placeParts(BEFORE_PROPS, offsets, throwing);
    if (mode !== "rubik") drawBoxes(items.filter((box) => !isBehind(box)));
  }

  function rubikProp(now: number): Box[] {
    const PITCH = 0.36;
    const turn = Math.floor(now / 420) % 9;
    const solved = reduceMotion || turn > 5;
    const boxes: Box[] = [];
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          const pick = (f: number) => (solved ? f : Math.floor(noise(x * 3 + y * 11 + z * 29 + f * 53 + turn * 7) * 6));
          boxes.push({
            c: [x * PITCH, 1.98 + y * PITCH, 1.62 + z * PITCH],
            h: [0.165, 0.165, 0.165],
            color: TOY_COLORS[0],
            faces: DIRS.map((_, f) => TOY_COLORS[pick(f)]),
          });
        }
      }
    }
    return boxes;
  }

  function bricksProp(now: number): Box[] {
    const t = reduceMotion ? Infinity : now % BRICKS_LOOP_MS;
    return brickSpots.flatMap(({ x, level, z }, i) => {
      const fall = Math.min(1, (t - i * 330) / 360);
      if (fall <= 0) return [];
      const y = 0.22 + level * 0.44 + (1 - fall * fall) * 3.2;
      return [{ c: [x, y, z], h: [0.36, 0.22, 0.36], color: TOY_COLORS[(i * 5 + 1) % 6], stud: 0.2 } as Box];
    });
  }

  function notesProp(now: number): Box[] {
    const nodes = noteNodes.map(([x, y, z], i): Vec => [
      x + Math.sin(now / 900 + i) * 0.1,
      y + Math.sin(now / 700 + i * 2) * 0.12,
      z,
    ]);
    const points = nodes.map(project);
    pen.lineWidth = 1.4;
    noteLinks.forEach(([a, b]) => {
      const [p, q] = [points[a], points[b]];
      pen.globalAlpha = 0.55;
      pen.strokeStyle = colors.solid;
      pen.beginPath();
      pen.moveTo(p[0], p[1]);
      pen.lineTo(q[0], q[1]);
      pen.stroke();
      pen.globalAlpha = 1;
      const t = (now / 1500 + a * 0.37 + b * 0.21) % 1;
      pen.fillStyle = colors.accent;
      pen.beginPath();
      pen.arc(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, 2.6, 0, Math.PI * 2);
      pen.fill();
    });
    return nodes.map((c, i) => {
      const hub = i % 3 === 1;
      const r = i === 0 ? 0.2 : hub ? 0.17 : 0.12;
      return { c, h: [r, r, r], color: i === 0 ? TOY_COLORS[0] : hub ? [150, 128, 246] : [176, 186, 206] };
    });
  }

  function props(now: number): Box[] {
    if (mode === "rubik") return rubikProp(now);
    if (mode === "bricks") return bricksProp(now);
    if (mode === "notes") return notesProp(now);
    if (mode === "mountains") return (mountains ??= sculptMountains()).map((b) => ({ ...b }));
    return [];
  }

  /** How far each part is from its place, in body voxels. */
  function pose(now: number, power: number): Record<PartName, Vec> {
    const cycle = <T>(frames: T[], ms: number) => frames[Math.floor(now / ms) % frames.length];
    const fighting = mode === "fighting";
    const bob = reduceMotion ? 0 : cycle([0, 0, -0.5, -1, -1, -0.5], fighting ? 110 : 190);
    const t = now % JAB_EVERY_MS;
    const jab = !fighting || reduceMotion || t > 340 ? 0 : t < 90 ? 4 : t < 230 ? 6 : 3;
    const walk = mode === "mountains" && !reduceMotion ? cycle([2, 1, 0, -1, -2, -1, 0, 1], 130) : 0;
    const wave = mode === "notes" || mode === "bricks" ? bob : 0;
    const throwing = power > 0 && power < 0.3 ? 6 : 0;
    const lean = jab ? 1 : 0;
    return {
      legL: [0, walk > 0 ? 0.5 : 0, walk],
      legR: [0, walk < 0 ? 0.5 : 0, -walk],
      body: [0, bob, lean],
      head: [0, bob, lean],
      tail: [0, bob, -lean],
      armL: [0, bob, -walk * 0.6],
      armR: [0, bob + wave, jab + walk * 0.6 + throwing],
      ball: [0, 0, power * 24],
    };
  }

  function draw(time: number) {
    const now = reduceMotion ? 0 : Math.floor(time / STEP_MS) * STEP_MS;
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.clearRect(0, 0, W, H);
    view = rot(1, yaw);

    // Change of outfit: the voxels fly apart and come back as the next one.
    const swap = (time - swapAt) / SWAP_MS;
    if (next && swap > 0.45) {
      mode = next;
      next = null;
    }
    const burst = swap < 1 ? Math.sin(Math.PI * Math.max(0, swap)) ** 2 : 0;

    const power = mode === "fighting" ? (time - powerAt) / POWER_MS : 2;
    if (!burst && yaw === 0) {
      drawSprites(now, power);
      return;
    }

    drawPedestal();
    const boxes = props(now);
    if (burst) {
      for (const box of boxes) {
        box.c = [box.c[0] * (1 + burst * 0.6), box.c[1] * (1 + burst * 0.5), box.c[2] * (1 + burst * 0.6)];
        box.h = [box.h[0] * (1 - burst * 0.8), box.h[1] * (1 - burst * 0.8), box.h[2] * (1 - burst * 0.8)];
        box.stud = undefined;
      }
    }
    const offsets = pose(now, power);
    for (const v of outfit(mode)) {
      if (v.part === "ball" && !(power > 0 && power < 1)) continue;
      const o = offsets[v.part];
      const c: Vec = [v.c[0] + o[0] * VOXEL, v.c[1] + o[1] * VOXEL, v.c[2] + o[2] * VOXEL];
      if (burst) {
        const spread = 1 + burst * (1 + v.seed * 2);
        c[0] *= spread;
        c[2] *= spread;
        c[1] += (c[1] - 1.6) * burst * 0.5 + v.seed * burst * 0.8;
      }
      const h = v.h * (1 - burst * 0.55);
      boxes.push({ c, h: [h, h, h], color: v.color, hidden: burst ? undefined : v.hidden });
    }
    drawBoxes(boxes);
  }

  // ---- Loop ------------------------------------------------------------------------------------

  function redraw() {
    if (W && !raf) draw(performance.now());
  }

  function frame(time: number) {
    if (!drag) {
      yaw += spin;
      spin *= 0.92;
      // Once let go, he turns back to the front.
      if (Math.abs(spin) < 0.001) yaw += (Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI - yaw) * 0.04;
      if (Math.abs(Math.sin(yaw / 2)) < 0.001) yaw = 0;
    }
    const step = Math.floor(time / STEP_MS);
    const smooth = drag || yaw !== 0 || time - swapAt < SWAP_MS + STEP_MS || time - powerAt < POWER_MS + STEP_MS;
    if (smooth || step !== drawnStep) {
      drawnStep = step;
      draw(time);
    }
    raf = requestAnimationFrame(frame);
  }

  function sync() {
    const run = inView && !reduceMotion && document.visibilityState === "visible";
    if (run && !raf) raf = requestAnimationFrame(frame);
    if (!run && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  // ---- Choosing and touching -------------------------------------------------------------------

  function choose(id: PersonaModeId) {
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.personaMode === id));
    for (const t of texts) t.hidden = t.dataset.personaText !== id;
    if (reduceMotion) mode = id;
    else if (id !== mode || next) {
      next = id;
      swapAt = performance.now();
    }
    redraw();
  }

  buttons.forEach((button, i) => {
    button.addEventListener("click", () => choose(button.dataset.personaMode as PersonaModeId), { signal });
    button.addEventListener(
      "keydown",
      (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        const to = buttons[(i + step + buttons.length) % buttons.length];
        to.focus();
        to.click();
      },
      { signal },
    );
  });

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      drag = { x: e.clientX, moved: 0 };
      canvas.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      drag.x = e.clientX;
      drag.moved += Math.abs(dx);
      spin = dx * 0.01;
      yaw += spin;
      redraw();
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerup",
    () => {
      const now = performance.now();
      if (drag && drag.moved < 5 && mode === "fighting" && !reduceMotion && now - powerAt > POWER_MS) powerAt = now;
      drag = null;
    },
    { signal },
  );
  canvas.addEventListener("pointercancel", () => (drag = null), { signal });

  const resize = new ResizeObserver(() => {
    const r = canvas.getBoundingClientRect();
    W = r.width;
    H = r.height;
    dpr = Math.min(window.devicePixelRatio || 1, W < 600 ? 1.5 : 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    unit = Math.min(W / 10.1, H / 9.8);
    sprites.clear();
    redraw();
  });
  resize.observe(canvas);
  const visibility = new IntersectionObserver((entries) => {
    inView = entries.some((entry) => entry.isIntersecting);
    sync();
  });
  visibility.observe(canvas);
  const theme = new MutationObserver(readTheme);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  document.addEventListener("visibilitychange", sync, { signal });
  readTheme();

  document.addEventListener(
    "astro:before-swap",
    () => {
      controller.abort();
      resize.disconnect();
      visibility.disconnect();
      theme.disconnect();
      cancelAnimationFrame(raf);
    },
    { once: true },
  );
}
