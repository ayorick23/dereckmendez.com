/** Delay between elements that come into view together, and the most any of them waits. */
const STAGGER_MS = 90;
/** Cards sliding in from the side follow each other further apart, so they read as a row. */
const SIDE_STAGGER_MS = 140;
const MAX_DELAY_MS = 700;

/**
 * Wraps every word of a heading in a span (inner markup such as bold spans is kept) so the words
 * can rise one after another. Screen readers get the whole heading from aria-label instead.
 */
function splitWords(heading: HTMLElement) {
  if (heading.dataset.split) return;
  heading.dataset.split = "true";
  heading.setAttribute("aria-label", (heading.textContent ?? "").replace(/\s+/g, " ").trim());
  const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  let index = 0;
  for (const text of texts) {
    const parts = (text.textContent ?? "").split(/(\s+)/);
    const frag = document.createDocumentFragment();
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        frag.append(part);
        continue;
      }
      const word = document.createElement("span");
      word.className = "dm-word";
      word.setAttribute("aria-hidden", "true");
      word.style.setProperty("--i", String(index++));
      word.textContent = part;
      frag.append(word);
    }
    text.replaceWith(frag);
  }
}

/**
 * Reveal-on-scroll, element by element: `[data-reveal]` animates itself and every child of
 * `[data-reveal-children]` animates on its own (`="side"`: sliding in from the right). Elements
 * that enter the viewport in the same batch cascade top to bottom, left to right. Headings with
 * `[data-reveal-words]` reveal word by word when their turn comes.
 */
export function initScrollReveal() {
  const els = document.querySelectorAll<HTMLElement>("[data-reveal], [data-reveal-children] > *");
  if (!els.length) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion || !("IntersectionObserver" in window)) {
    els.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  document.querySelectorAll<HTMLElement>("[data-reveal-words]").forEach(splitWords);

  const io = new IntersectionObserver(
    (entries) => {
      entries
        .filter((entry) => entry.isIntersecting)
        .map((entry) => ({ el: entry.target as HTMLElement, box: entry.boundingClientRect }))
        .sort((a, b) => a.box.top - b.box.top || a.box.left - b.box.left)
        .forEach(({ el }, i) => {
          const step = el.parentElement?.dataset.revealChildren === "side" ? SIDE_STAGGER_MS : STAGGER_MS;
          const delay = `${Math.min(i * step, MAX_DELAY_MS)}ms`;
          el.style.animationDelay = delay;
          el.style.setProperty("--reveal-delay", delay);
          el.classList.add("is-visible");
          io.unobserve(el);
        });
    },
    // Fires once the element's top passes 85% of the viewport: when it's actually being looked at.
    { rootMargin: "0px 0px -15% 0px", threshold: 0 },
  );

  els.forEach((el) => io.observe(el));
}
