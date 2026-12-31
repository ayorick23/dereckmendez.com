type Theme = "dark" | "light";

function getCurrentTheme(): Theme {
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

function applyTheme(theme: Theme) {
  if (theme === "light") {
    document.documentElement.setAttribute("data-theme", "light");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  try {
    localStorage.setItem("theme", theme);
  } catch {
    // storage unavailable (private mode, etc.) — theme just won't persist
  }
  document.querySelectorAll<HTMLElement>("[data-theme-toggle]").forEach((btn) => {
    syncButtonLabel(btn, theme);
  });
}

function syncButtonLabel(btn: HTMLElement, theme: Theme) {
  btn.setAttribute("aria-checked", theme === "light" ? "true" : "false");
  const nextActionLabel = theme === "light" ? btn.dataset.labelDark : btn.dataset.labelLight;
  if (nextActionLabel) {
    btn.setAttribute("aria-label", nextActionLabel);
    btn.setAttribute("title", nextActionLabel);
  }
}

let running: ViewTransition | null = null;

/** Reveals the new theme as a circle that grows from the switch. Without support, or with reduced motion, it just changes. */
function switchTheme(btn: HTMLElement) {
  // Read inside the callback: two quick clicks must end where they started.
  const flip = () => applyTheme(getCurrentTheme() === "light" ? "dark" : "light");
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    flip();
    return;
  }

  const root = document.documentElement;
  const box = btn.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty("--theme-x", `${x}px`);
  root.style.setProperty("--theme-y", `${y}px`);
  root.style.setProperty("--theme-r", `${radius}px`);
  root.setAttribute("data-theme-switching", "");

  const transition = document.startViewTransition(flip);
  running = transition;
  // A newer click skips this transition: the styles then belong to that one.
  const done = () => {
    if (running !== transition) return;
    running = null;
    root.removeAttribute("data-theme-switching");
    ["--theme-x", "--theme-y", "--theme-r"].forEach((name) => root.style.removeProperty(name));
  };
  transition.finished.then(done, done);
  transition.ready.catch(() => {});
}

export function initThemeToggle() {
  const current = getCurrentTheme();
  document.querySelectorAll<HTMLElement>("[data-theme-toggle]").forEach((btn) => {
    syncButtonLabel(btn, current);
    if (btn.dataset.initialized) return;
    btn.dataset.initialized = "true";
    btn.addEventListener("click", () => switchTheme(btn));
  });
}
