/**
 * Certificates as a row of cards seen from above: the front one falls towards the viewer like a
 * domino and the next one takes its place (reference: Pinterest pin 1042724119993667624). The arrows
 * or a click on a card behind move the row; the wheel keeps scrolling the page.
 */

/** Cards drawn behind the front one. */
const VISIBLE = 11;
/** Distance between cards, in card widths. */
const GAP = 0.163;
/** Time constant of the movement: the row covers ~63% of what is left in this time. */
const EASE_MS = 170;
const SWAP_MS = 170;

export function initCertificates() {
  const root = document.querySelector<HTMLElement>("[data-certs]");
  if (!root || root.dataset.initialized) return;
  root.dataset.initialized = "true";

  const row = root.querySelector<HTMLElement>("[data-certs-row]")!;
  const cards = [...root.querySelectorAll<HTMLElement>("[data-cert]")];
  const shades = cards.map((card) => card.querySelector<HTMLElement>("[data-cert-shade]")!);
  const faces = cards.map((card) => card.querySelector<HTMLButtonElement>("button")!);
  const panels = [...root.querySelectorAll<HTMLElement>("[data-cert-panel]")];
  const info = root.querySelector<HTMLElement>("[data-certs-info]")!;
  const counter = root.querySelector<HTMLElement>("[data-certs-index]")!;
  const dialog = root.querySelector<HTMLDialogElement>("[data-certs-dialog]")!;
  const dialogImg = dialog.querySelector("img")!;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const count = cards.length;
  const wrap = (n: number) => ((n % count) + count) % count;

  /** Both keep growing or shrinking past the ends: the row is a loop. */
  let pos = 0;
  let target = 0;
  let shown = 0;
  let raf = 0;
  let last = 0;
  let swapTimer = 0;

  function showPanel(index: number) {
    counter.textContent = String(index + 1).padStart(2, "0");
    faces.forEach((face, i) => {
      face.tabIndex = i === index ? 0 : -1;
      face.setAttribute("aria-label", i === index ? face.dataset.labelFront! : face.dataset.labelBack!);
    });
    info.classList.add("is-swapping");
    window.clearTimeout(swapTimer);
    swapTimer = window.setTimeout(
      () => {
        panels.forEach((panel, i) => (panel.hidden = i !== index));
        info.classList.remove("is-swapping");
      },
      reduceMotion ? 0 : SWAP_MS,
    );
  }

  function render() {
    const w = row.offsetWidth;
    const h = row.offsetHeight;
    cards.forEach((card, i) => {
      let d = wrap(i - pos);
      if (d > count - 1) d -= count; // the one falling: between -1 and 0
      const hidden = d > VISIBLE;
      card.style.visibility = hidden ? "hidden" : "visible";
      if (hidden) return;
      if (d < 0) {
        const t = -d;
        card.style.transform = `translate3d(0, ${t * t * h * 0.42}px, ${t * w * 0.1}px) rotateX(${-88 * t ** 1.35}deg)`;
        card.style.opacity = String(Math.min(1, (1 - t) * 6));
      } else {
        card.style.transform = `translate3d(0, 0, ${-d * GAP * w}px)`;
        card.style.opacity = String(Math.min(1, VISIBLE - d));
      }
      shades[i].style.opacity = String(Math.max(0, Math.min(0.62, d * 0.07)));
      card.style.zIndex = String(Math.round(1000 - d * 10));
      card.classList.toggle("is-behind", d > 0.5);
    });
    const now = wrap(Math.round(pos));
    if (now !== shown) {
      shown = now;
      showPanel(now);
    }
  }

  function frame(time: number) {
    const dt = Math.min(50, time - last);
    last = time;
    pos += (target - pos) * (1 - Math.exp(-dt / EASE_MS));
    if (Math.abs(target - pos) < 0.0008) pos = target;
    render();
    raf = pos === target ? 0 : requestAnimationFrame(frame);
  }

  function go(to: number) {
    target = to;
    if (reduceMotion) {
      pos = to;
      render();
    } else if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  function enlarge(index: number) {
    const img = cards[index].querySelector("img")!;
    dialogImg.src = img.dataset.full!;
    dialogImg.alt = faces[index].dataset.title!;
    dialog.showModal();
  }

  cards.forEach((_, i) => {
    faces[i].addEventListener("click", () => {
      const ahead = wrap(i - target);
      if (ahead === 0) enlarge(i);
      else go(target + ahead);
    });
  });
  root.querySelectorAll<HTMLButtonElement>("[data-certs-step]").forEach((button) => {
    button.addEventListener("click", () => go(target + Number(button.dataset.certsStep)));
  });
  // Preparation course ↔ certification: jumps the shortest way round.
  root.querySelectorAll<HTMLButtonElement>("[data-cert-open]").forEach((button) => {
    button.addEventListener("click", () => {
      const ahead = wrap(cards.findIndex((card) => card.dataset.cert === button.dataset.certOpen) - target);
      go(target + (ahead > count / 2 ? ahead - count : ahead));
    });
  });
  row.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    go(target + step);
    faces[wrap(target)].focus({ preventScroll: true });
  });

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || (e.target as HTMLElement).closest("[data-certs-close]")) dialog.close();
  });

  const resize = new ResizeObserver(render);
  resize.observe(row);
  render();
  document.addEventListener(
    "astro:before-swap",
    () => {
      resize.disconnect();
      cancelAnimationFrame(raf);
      window.clearTimeout(swapTimer);
    },
    { once: true },
  );
}
