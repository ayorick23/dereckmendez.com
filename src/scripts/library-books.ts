/**
 * Books standing on a shelf (`.lib-books`), shared by the library and the home preview: they slide in from the
 * right, like the project cards, and one at a time turns to its cover while the books after it make room.
 */
const TRIP_MS = 1200;
const STAGGER_MS = 100;
/** A long row speeds up so its last book never starts later than this. */
const MAX_WAIT_MS = 1100;
const ROW_DELAY_MS = 120;

export interface Shelf {
  turned: () => HTMLElement | undefined;
  turn: (book: HTMLElement) => void;
  turnBack: () => void;
  /** Plays the entrance; books below the fold wait until they are scrolled to. */
  enter: () => void;
}

export function initShelf(row: HTMLElement): Shelf {
  const books = Array.from(row.querySelectorAll<HTMLElement>(".lib-book"));
  const single = row.hasAttribute("data-single-row");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let turned = books.find((b) => b.classList.contains("is-turned"));

  /** The row keeps room for one cover (padding in library-books.css), so nothing ever wraps or gets covered. */
  const makeRoom = () => {
    books.forEach((b) => b.style.removeProperty("--push"));
    if (!turned) return;
    const cover = turned.querySelector<HTMLElement>(".lib-book__body")!.offsetWidth;
    const push = `${cover - turned.offsetWidth}px`;
    const top = turned.offsetTop;
    books
      .slice(books.indexOf(turned) + 1)
      .filter((b) => !b.hidden && b.offsetTop === top)
      .forEach((b) => b.style.setProperty("--push", push));
  };

  const setTurned = (book?: HTMLElement) => {
    turned?.classList.remove("is-turned");
    turned = book;
    turned?.classList.add("is-turned");
    makeRoom();
  };

  // On a single plank, the books that would start a second row are left out.
  const layout = () => {
    if (single) {
      books.forEach((b) => (b.hidden = false));
      const overflowing = books.filter((b) => b.offsetTop > books[0].offsetTop);
      overflowing.forEach((b) => (b.hidden = true));
    }
    makeRoom();
  };
  layout();
  new ResizeObserver(layout).observe(row);

  const slideIn = (entering: HTMLElement[]) => {
    const rows = new Map<number, HTMLElement[]>();
    entering.forEach((b) => rows.set(b.offsetTop, [...(rows.get(b.offsetTop) ?? []), b]));
    const trip = Math.min(window.innerWidth * 0.6, 720);
    [...rows.keys()]
      .sort((a, b) => a - b)
      .forEach((top, r) => {
        const line = rows.get(top)!;
        const step = Math.min(STAGGER_MS, MAX_WAIT_MS / line.length);
        line.forEach((book, i) => {
          book.classList.add("is-in");
          book.animate(
            [
              { opacity: 0, translate: `${trip}px 0` },
              { opacity: 1, offset: 0.3 },
            ],
            {
              duration: TRIP_MS,
              delay: r * ROW_DELAY_MS + i * step,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              fill: "backwards",
            },
          );
        });
      });
  };

  const io = new IntersectionObserver(
    (entries) => {
      const entering = entries.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement);
      entering.forEach((b) => io.unobserve(b));
      slideIn(entering);
    },
    { rootMargin: "0px 0px -15% 0px" },
  );

  const enter = () => {
    if (reduceMotion) return;
    books.forEach((book) => {
      io.unobserve(book);
      book.getAnimations().forEach((a) => a.id === "" && !(a instanceof CSSTransition) && a.cancel());
      book.classList.remove("is-in");
      if (!book.hidden) io.observe(book);
    });
  };

  return { turned: () => turned, turn: setTurned, turnBack: () => setTurned(), enter };
}

/** The shelf on the home page: a click shows a book's cover, the next one follows its link to the library. */
export function initLibraryPreview() {
  const row = document.querySelector<HTMLElement>("[data-lib-preview]");
  if (!row || row.dataset.initialized) return;
  row.dataset.initialized = "true";
  const shelf = initShelf(row);
  shelf.enter();
  row.addEventListener("click", (event) => {
    const book = (event.target as HTMLElement).closest<HTMLElement>(".lib-book");
    // From the keyboard (detail 0) turning says nothing by itself, so the link is followed right away.
    if (!book || event.detail === 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (shelf.turned() === book) return;
    event.preventDefault();
    shelf.turn(book);
  });
}
