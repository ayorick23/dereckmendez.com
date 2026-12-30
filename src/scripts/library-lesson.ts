/**
 * Lesson page (ADR 0016): the lesson list filter, the list as a drawer on small screens, and the outline that
 * marks the section being read.
 */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * Tables, code, formulas and diagrams wider than the column scroll sideways: the keyboard can only scroll them if
 * they take focus. Expressive Code does it for its code too, but a moment later, so this goes first.
 */
function focusScrollable(root: HTMLElement) {
  const sync = (el: HTMLElement) => {
    if (el.scrollWidth > el.clientWidth) el.tabIndex = 0;
    else el.removeAttribute("tabindex");
  };
  const boxes = Array.from(
    root.querySelectorAll<HTMLElement>(".lib-prose :is(table, pre, .katex-display, .lib-diagram)"),
  );
  boxes.forEach(sync);
  const observer = new ResizeObserver((entries) => entries.forEach(({ target }) => sync(target as HTMLElement)));
  boxes.forEach((el) => observer.observe(el));
  // The text gets wider or narrower when the real font replaces the fallback, without the box changing size.
  document.fonts.ready.then(() => boxes.forEach(sync));
  document.addEventListener("astro:before-swap", () => observer.disconnect(), { once: true });
}

export function initLibraryLesson() {
  const found = document.querySelector<HTMLElement>("[data-lib-lesson]");
  if (!found || found.dataset.initialized) return;
  found.dataset.initialized = "true";
  const root = found;
  focusScrollable(root);

  const input = root.querySelector<HTMLInputElement>("[data-lib-filter-input]")!;
  const items = Array.from(root.querySelectorAll<HTMLLIElement>("[data-lib-list] > li"));
  const noMatches = root.querySelector<HTMLElement>("[data-lib-no-matches]")!;

  // The current lesson starts in view, even deep in a 49-lesson list.
  const list = root.querySelector<HTMLElement>("[data-lib-list]")!;
  const current = list.querySelector<HTMLElement>('[aria-current="page"]');
  if (current) list.scrollTop = current.offsetTop - list.offsetTop - list.clientHeight / 3;

  // Filter -------------------------------------------------------------------------------------------------------
  const texts = items.map((li) => fold(li.textContent ?? ""));
  input.addEventListener("input", () => {
    const query = fold(input.value.trim());
    let shown = 0;
    items.forEach((li, i) => {
      li.hidden = !!query && !texts[i].includes(query);
      if (!li.hidden) shown++;
    });
    noMatches.hidden = shown > 0;
  });

  // Drawer (small screens) ---------------------------------------------------------------------------------------
  const toggle = root.querySelector<HTMLButtonElement>("[data-lib-drawer-open]")!;
  const setDrawer = (open: boolean) => {
    root.toggleAttribute("data-drawer", open);
    toggle.setAttribute("aria-expanded", String(open));
    document.documentElement.style.overflow = open ? "hidden" : "";
    if (open) input.focus({ preventScroll: true });
    else toggle.focus({ preventScroll: true });
  };
  toggle.setAttribute("aria-expanded", "false");
  toggle.addEventListener("click", () => setDrawer(true));
  root
    .querySelectorAll("[data-lib-drawer-close]")
    .forEach((el) => el.addEventListener("click", () => setDrawer(false)));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && root.hasAttribute("data-drawer")) setDrawer(false);
  });
  // Leaving the page with the drawer open must not leave the next page unable to scroll.
  document.addEventListener("astro:before-swap", () => (document.documentElement.style.overflow = ""), {
    once: true,
  });

  // Outline: mark the last heading that has scrolled past the top third of the window. Over the last screen that
  // line slides down to the bottom edge, so the final sections, which can't scroll any higher, get their turn too.
  // A section picked by its link stays marked until the reader scrolls on their own.
  const links = Array.from(root.querySelectorAll<HTMLAnchorElement>("[data-lib-outline-link]"));
  const headings = links
    .map((a) => document.getElementById(a.dataset.libOutlineLink!))
    .filter((h): h is HTMLElement => !!h);
  if (!headings.length) return;

  const byId = (hash: string) => headings.find((h) => h.id === decodeURIComponent(hash.slice(1)));
  let picked = byId(location.hash);
  let ticking = false;
  const sync = () => {
    ticking = false;
    const height = window.innerHeight;
    const left = document.documentElement.scrollHeight - height - window.scrollY;
    const line = height / 3 + (height * 2 * Math.max(0, 1 - left / height)) / 3;
    let active = headings[0];
    for (const h of headings) {
      if (h.getBoundingClientRect().top <= line) active = h;
      else break;
    }
    active = picked ?? active;
    links.forEach((a) => a.toggleAttribute("data-active", a.dataset.libOutlineLink === active.id));
  };
  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(sync);
    }
  };
  const release = () => (picked = undefined);
  const controller = new AbortController();
  const options = { passive: true, signal: controller.signal };
  window.addEventListener("scroll", onScroll, options);
  window.addEventListener("wheel", release, options);
  window.addEventListener("touchmove", release, options);
  // Also the scrollbar; a press on a link is followed by its click, which picks again.
  window.addEventListener("pointerdown", release, options);
  window.addEventListener(
    "keydown",
    (event) => {
      if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End| )$/.test(event.key)) release();
    },
    options,
  );
  root.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>("a[href]");
    if (!link || link.pathname !== location.pathname) return;
    picked = byId(link.hash);
    sync();
  });
  document.addEventListener("astro:before-swap", () => controller.abort(), { once: true });
  sync();
}
