/**
 * Library shelves (ADR 0016): collection filters, and the two steps of a book: the first click turns it to its
 * cover on the shelf; the second flies it to the middle of the screen, its cover swings open and the panel slides
 * in (The Reading Hour reference). Closing plays it backwards.
 */
const TURN_MS = 700;
const FLIGHT_MS = 650;
const LID_MS = 900;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function initLibraryShelf() {
  const found = document.querySelector<HTMLElement>("[data-lib-root]");
  if (!found || found.dataset.initialized) return;
  const root = found;
  root.dataset.initialized = "true";

  const shelves = Array.from(root.querySelectorAll<HTMLElement>("[data-lib-shelf]"));
  const books = Array.from(root.querySelectorAll<HTMLAnchorElement>("[data-lib-book]"));
  const dialog = root.querySelector<HTMLDialogElement>("[data-lib-dialog]")!;
  const dialogBody = root.querySelector<HTMLElement>("[data-lib-dialog-body]")!;

  // Collection filters ------------------------------------------------------------------------------------------
  const filters = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-lib-filter]"));
  const applyFilter = (id: string) => {
    filters.forEach((f) => f.setAttribute("aria-pressed", String(f.dataset.libFilter === id)));
    shelves.forEach((s) => (s.hidden = id !== "all" && s.dataset.libShelf !== id));
    turnBack();
  };
  filters.forEach((f) =>
    f.addEventListener("click", () => {
      const id = f.dataset.libFilter!;
      applyFilter(f.getAttribute("aria-pressed") === "true" && id !== "all" ? "all" : id);
    }),
  );

  // Turn a book to its cover ------------------------------------------------------------------------------------
  let turned: HTMLElement | undefined;

  function turnBack() {
    turned?.classList.remove("is-turned");
    turned = undefined;
  }

  function turn(book: HTMLElement) {
    turnBack();
    const row = book.parentElement!;
    const cover = book.querySelector<HTMLElement>(".lib-book__body")!.offsetWidth;
    // Spines, not the books' own boxes: one that is still turning back is wider than its place on the shelf.
    const spineOf = (b: Element) => b.querySelector<HTMLElement>(".lib-book__spine")!.offsetWidth;
    const { columnGap, paddingLeft, paddingRight } = getComputedStyle(row);
    const inner = row.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    // On a narrow screen a shelf wraps: only the books standing on the same line compete for room.
    const line = Array.from(row.children).filter((b) => (b as HTMLElement).offsetTop === book.offsetTop);
    const spines = line.map(spineOf);
    const used = spines.reduce((sum, w) => sum + w, 0) + parseFloat(columnGap) * (spines.length - 1);
    const fits = used - spineOf(book) + cover <= inner;
    // With no room to widen, the cover shows over its neighbours, nudged so it never leaves the shelf.
    const left = book.offsetLeft - row.offsetLeft + (book.offsetWidth - cover) / 2;
    const shift = fits ? 0 : Math.min(Math.max(left, 0), row.clientWidth - cover) - left;
    book.dataset.fit = fits ? "widen" : "over";
    book.style.setProperty("--shift", `${shift}px`);
    book.classList.add("is-turned");
    turned = book;
  }

  // Open book ---------------------------------------------------------------------------------------------------
  let current: { book: HTMLElement; open: HTMLElement; volume: HTMLElement } | undefined;
  let busy = false;

  /** Transform that puts the big book exactly over the small one on the shelf. */
  function flightFrom(book: HTMLElement, volume: HTMLElement): string {
    const front = book.querySelector<HTMLElement>(".lib-book__front")!;
    const from = front.getBoundingClientRect();
    const to = volume.getBoundingClientRect();
    // offsetWidth: the cover's box looks narrower while the book is still turning.
    const scale = front.offsetWidth / volume.offsetWidth;
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    return `translate(${dx}px, ${dy}px) scale(${scale})`;
  }

  /** The page lists every lesson that fits; the rest are counted under them. */
  function fitLessons(open: HTMLElement) {
    const toc = open.querySelector<HTMLElement>("[data-lib-toc]")!;
    const more = open.querySelector<HTMLElement>("[data-lib-more]")!;
    const items = Array.from(toc.children) as HTMLElement[];
    items.forEach((li) => (li.hidden = false));
    more.hidden = true;
    toc.removeAttribute("data-full");
    if (toc.scrollHeight <= toc.clientHeight) return;
    more.textContent = "0";
    more.hidden = false;
    let shown = items.length;
    while (shown > 1 && toc.scrollHeight > toc.clientHeight) items[--shown].hidden = true;
    more.textContent = more.dataset.libMore!.replace("{n}", String(items.length - shown));
    toc.setAttribute("data-full", "");
  }
  window.addEventListener("resize", () => current && fitLessons(current.open));

  async function openBook(book: HTMLElement) {
    const template = root.querySelector<HTMLTemplateElement>(`template[data-lib-panel="${book.dataset.libBook}"]`);
    if (!template || busy) return;
    busy = true;
    dialogBody.replaceChildren(template.content.cloneNode(true));
    const open = dialogBody.querySelector<HTMLElement>(".lib-open")!;
    const volume = open.querySelector<HTMLElement>("[data-lib-open-book]")!;
    dialogBody.querySelector("[data-lib-open-title]")!.id = "lib-dialog-title";
    current = { book, open, volume };

    dialog.showModal();
    fitLessons(open);
    dialog.scrollTop = 0;
    requestAnimationFrame(() => (dialog.dataset.state = "open"));

    if (reducedMotion()) {
      open.toggleAttribute("data-open", true);
      busy = false;
      return;
    }
    volume.style.transition = "none";
    volume.style.transform = flightFrom(book, volume);
    volume.getBoundingClientRect();
    volume.style.transition = "";
    volume.style.transform = "";
    await wait(FLIGHT_MS);
    open.toggleAttribute("data-open", true);
    busy = false;
  }

  async function closeBook() {
    if (!current || busy) return;
    busy = true;
    const { book, open, volume } = current;
    if (!reducedMotion()) {
      open.removeAttribute("data-open");
      await wait(LID_MS);
      dialog.dataset.state = "";
      volume.style.transform = flightFrom(book, volume);
      await wait(FLIGHT_MS);
    }
    dialog.close();
  }

  dialog.addEventListener("close", () => {
    dialog.dataset.state = "";
    dialogBody.replaceChildren();
    current = undefined;
    busy = false;
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeBook();
  });
  root.querySelector("[data-lib-close]")!.addEventListener("click", closeBook);
  // A click on the empty backdrop around the book and the panel closes it too.
  dialog.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    if (target === dialog || target.classList.contains("lib-open") || target.classList.contains("lib-open__stage")) {
      closeBook();
    }
  });

  books.forEach((book) =>
    book.addEventListener("click", async (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      if (busy) return;
      const first = turned !== book;
      if (first) turn(book);
      // From the keyboard (or a screen reader) turning says nothing by itself, so it goes on to open the book.
      const fromKeyboard = event.detail === 0;
      if (first && !fromKeyboard) return;
      if (first && !reducedMotion()) await wait(TURN_MS);
      openBook(book);
    }),
  );
  root.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    if (!dialog.open && !target.closest("[data-lib-book]") && !dialog.contains(target)) turnBack();
  });
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !dialog.open) turnBack();
  });
}
