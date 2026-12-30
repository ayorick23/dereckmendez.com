/**
 * Library shelves (ADR 0016): collection filters, and the two steps of a book: the first click turns it to its
 * cover on the shelf; the second flies it to the middle of the screen, its cover swings open and the panel slides
 * in (The Reading Hour reference). Closing plays it backwards.
 */
import { initShelf } from "./library-books";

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

  const row = root.querySelector<HTMLElement>("[data-lib-shelf]")!;
  const books = Array.from(row.querySelectorAll<HTMLAnchorElement>("[data-lib-book]"));
  const shelf = initShelf(row);
  const dialog = root.querySelector<HTMLDialogElement>("[data-lib-dialog]")!;
  const dialogBody = root.querySelector<HTMLElement>("[data-lib-dialog-body]")!;

  // Collection filters: the pills and the collection cards are two ways into the same filter --------------------
  const filters = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-lib-filter]"));
  const pills = root.querySelector<HTMLElement>("[data-lib-pills]")!;
  const indicator = root.querySelector<HTMLElement>("[data-lib-indicator]")!;
  const title = root.querySelector<HTMLElement>("[data-lib-title]")!;
  const count = root.querySelector<HTMLElement>("[data-lib-count]")!;
  const description = root.querySelector<HTMLElement>("[data-lib-description]")!;
  const activePill = () => pills.querySelector<HTMLButtonElement>('[aria-pressed="true"]')!;

  const moveIndicator = (animate: boolean) => {
    const pill = activePill();
    if (!animate) indicator.style.transition = "none";
    indicator.style.width = `${pill.offsetWidth}px`;
    indicator.style.height = `${pill.offsetHeight}px`;
    indicator.style.transform = `translate(${pill.offsetLeft}px, ${pill.offsetTop}px)`;
    if (!animate) {
      void indicator.offsetWidth;
      indicator.style.transition = "";
    }
  };

  const applyFilter = (id: string) => {
    filters.forEach((f) => f.setAttribute("aria-pressed", String(f.dataset.libFilter === id)));
    const pill = activePill();
    title.textContent = pill.dataset.libName!;
    count.textContent = pill.dataset.libTotal!;
    description.textContent = pill.dataset.libText ?? "";
    description.hidden = !pill.dataset.libText;
    moveIndicator(true);
    pills.scrollTo({
      left: pill.offsetLeft - (pills.clientWidth - pill.offsetWidth) / 2,
      behavior: reducedMotion() ? "auto" : "smooth",
    });
    shelf.turnBack();
    books.forEach((b) => (b.hidden = id !== "all" && b.dataset.libCollection !== id));
    shelf.enter();
    // From a collection card the shelf can be below the fold: bring it up so the books are seen coming in.
    if (row.getBoundingClientRect().top > window.innerHeight * 0.6) {
      title.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
    }
  };
  filters.forEach((f) =>
    f.addEventListener("click", () => {
      const id = f.dataset.libFilter!;
      const active = f.getAttribute("aria-pressed") === "true";
      if (active && pills.contains(f)) return;
      applyFilter(active ? "all" : id);
    }),
  );
  moveIndicator(false);
  // Manrope loads after first paint and changes the pill widths.
  document.fonts?.ready.then(() => moveIndicator(false));
  new ResizeObserver(() => moveIndicator(false)).observe(pills);
  shelf.enter();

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
      const first = shelf.turned() !== book;
      if (first) shelf.turn(book);
      // From the keyboard (or a screen reader) turning says nothing by itself, so it goes on to open the book.
      const fromKeyboard = event.detail === 0;
      if (first && !fromKeyboard) return;
      if (first && !reducedMotion()) await wait(TURN_MS);
      openBook(book);
    }),
  );
  root.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    if (!dialog.open && !target.closest("[data-lib-book]") && !dialog.contains(target)) shelf.turnBack();
  });
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !dialog.open) shelf.turnBack();
  });
}
