import { analytics } from "../data/analytics";
import { linkEvent, type AnalyticsEvent } from "../lib/analytics-events";

declare global {
  interface Window {
    umami?: { track: (name: string, data?: Record<string, string>) => unknown };
  }
}

/** Event names are in Spanish because Dereck reads them in the dashboard. */
const CLICKS: { selector: string; event: (el: HTMLElement) => AnalyticsEvent }[] = [
  {
    selector: "[data-cube-scramble], [data-cube-solve]",
    event: (el) => ({ name: "Cubo", data: { accion: "cubeScramble" in el.dataset ? "mezclar" : "ordenar" } }),
  },
  {
    selector: "[data-tools-filter-btn]",
    event: (el) => ({ name: "Filtro de herramientas", data: { filtro: el.dataset.toolsFilterBtn ?? "" } }),
  },
  {
    selector: "[data-lib-book]",
    event: (el) => ({ name: "Libro", data: { libro: el.dataset.libBook ?? "" } }),
  },
  {
    selector: "[data-persona-mode]",
    event: (el) => ({ name: "Personaje", data: { modo: el.dataset.personaMode ?? "" } }),
  },
  {
    // Only the front one is enlarged; a click on the ones behind just moves the row.
    selector: "[data-cert]:not(.is-behind)",
    event: (el) => ({ name: "Diploma ampliado", data: { id: el.dataset.cert ?? "" } }),
  },
];

/** A section counts as seen when it stays in the middle of the screen this long, not when it is scrolled past. */
const SEEN_MS = 1500;

const pending: AnalyticsEvent[] = [];

function send(event: AnalyticsEvent) {
  if (window.umami) window.umami.track(event.name, event.data);
  else pending.push(event);
}

function trackClick(e: MouseEvent) {
  // Middle click opens links too, but the right button only opens the menu.
  if (!e.isTrusted || e.button > 1 || !(e.target instanceof Element)) return;
  const link = e.target.closest<HTMLAnchorElement>("a[href]");
  const fromLink = link && linkEvent(link.href, location.origin);
  if (fromLink) {
    send(fromLink);
    return;
  }
  for (const { selector, event } of CLICKS) {
    const el = e.target.closest<HTMLElement>(selector);
    if (el) {
      send(event(el));
      return;
    }
  }
}

let stopSections = () => {};

function trackSections() {
  // A click before the page finishes loading makes page-load fire twice for the same page.
  stopSections();
  const sections = document.querySelectorAll<HTMLElement>("main section[id]");
  if (!sections.length) return;
  const timers = new Map<Element, number>();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        clearTimeout(timers.get(target));
        if (!isIntersecting) continue;
        const seen = () => {
          observer.unobserve(target);
          send({ name: "Sección vista", data: { seccion: target.id } });
        };
        timers.set(target, window.setTimeout(seen, SEEN_MS));
      }
    },
    { rootMargin: "-50% 0px -50% 0px" },
  );
  sections.forEach((section) => observer.observe(section));
  stopSections = () => {
    observer.disconnect();
    timers.forEach((timer) => clearTimeout(timer));
  };
}

function loadTracker() {
  const script = document.createElement("script");
  script.src = analytics.scriptUrl;
  script.dataset.websiteId = analytics.websiteId;
  script.dataset.domains = analytics.domain;
  script.dataset.excludeHash = "true";
  script.addEventListener("load", () => pending.splice(0).forEach(send));
  document.head.append(script);
}

/** Runs once per visit; the page-load listener covers every page after it. */
export function initAnalytics() {
  if (!analytics.websiteId) return;
  // Even an async script holds back the load event, and with it every astro:page-load: a slow Umami would leave the
  // page without interactions. What happens before it arrives waits in `pending`.
  if (document.readyState === "complete") loadTracker();
  else window.addEventListener("load", loadTracker, { once: true });
  document.addEventListener("click", trackClick, { capture: true });
  document.addEventListener("auxclick", trackClick, { capture: true });
  document.addEventListener("astro:page-load", trackSections);
  document.addEventListener("astro:before-swap", () => stopSections());
}
