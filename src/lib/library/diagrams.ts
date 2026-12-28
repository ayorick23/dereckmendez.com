import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { MermaidConfig } from "mermaid";
import { createMermaidRenderer, type MermaidRenderer } from "mermaid-isomorphic";

/**
 * Mermaid diagrams drawn at build time (ADR 0016), once per theme so the switch only swaps which SVG shows.
 * Chromium measures the labels with the site's own font, so boxes fit the text readers see. Each SVG is cached
 * on disk by content: only new or edited diagrams launch the browser.
 */
const CACHE_DIR = resolve("node_modules/.cache/library-mermaid");
const FONT = "Manrope Variable, ui-sans-serif, system-ui, sans-serif";
// Bump when the theme colors change, so the cache does not serve diagrams in the old colors.
const STYLE_VERSION = "1";

const THEMES: Record<"dark" | "light", MermaidConfig> = {
  dark: {
    theme: "base",
    fontFamily: FONT,
    themeVariables: {
      darkMode: true,
      fontFamily: FONT,
      background: "#0e1013",
      primaryColor: "#1f232a",
      primaryTextColor: "#eef1f6",
      primaryBorderColor: "#3a404b",
      secondaryColor: "#181b20",
      tertiaryColor: "#14171b",
      lineColor: "#7e8592",
      textColor: "#d6dbe4",
      mainBkg: "#1f232a",
      nodeBorder: "#3a404b",
      clusterBkg: "#14171b",
      clusterBorder: "#2a2f37",
      edgeLabelBackground: "#181b20",
      noteBkgColor: "#2a2228",
      noteTextColor: "#eef1f6",
      noteBorderColor: "#ef4d56",
    },
  },
  light: {
    theme: "base",
    fontFamily: FONT,
    themeVariables: {
      darkMode: false,
      fontFamily: FONT,
      background: "#fcfcfd",
      primaryColor: "#f3f4f8",
      primaryTextColor: "#0a0d14",
      primaryBorderColor: "#c9ced8",
      secondaryColor: "#eceef3",
      tertiaryColor: "#fafafb",
      lineColor: "#686e77",
      textColor: "#262b35",
      mainBkg: "#f3f4f8",
      nodeBorder: "#c9ced8",
      clusterBkg: "#f7f8fa",
      clusterBorder: "#dde1e8",
      edgeLabelBackground: "#fcfcfd",
      noteBkgColor: "#fdf0f0",
      noteTextColor: "#0a0d14",
      noteBorderColor: "#d42a35",
    },
  },
};

let renderer: MermaidRenderer | undefined;
const fontCss = pathToFileURL(createRequire(import.meta.url).resolve("@fontsource-variable/manrope/index.css"));

async function draw(code: string, theme: "dark" | "light", prefix: string): Promise<string> {
  const file = join(CACHE_DIR, `${prefix}.svg`);
  try {
    return readFileSync(file, "utf8");
  } catch {
    /* not drawn yet */
  }
  renderer ??= createMermaidRenderer();
  const [result] = await renderer([code], { prefix, css: fontCss, mermaidConfig: THEMES[theme] });
  if (result.status === "rejected") throw result.reason;
  // Raw HTML ends at a blank line once spliced back into the Markdown: keep the SVG free of them.
  const svg = result.value.svg.replace(/\n\s*\n/g, "\n");
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(file, svg);
  return svg;
}

/** Both theme versions of a diagram as one figure, or undefined (with a warning) when Mermaid rejects it. */
export async function renderMermaid(code: string, noteId: string): Promise<string | undefined> {
  const hash = createHash("sha256").update(`${STYLE_VERSION}\n${code}`).digest("hex").slice(0, 12);
  try {
    const [dark, light] = await Promise.all([draw(code, "dark", `mm-${hash}-d`), draw(code, "light", `mm-${hash}-l`)]);
    return `<figure class="lib-diagram"><div class="lib-diagram__svg lib-diagram__svg--dark">${dark}</div><div class="lib-diagram__svg lib-diagram__svg--light">${light}</div></figure>`;
  } catch (error) {
    console.warn(`[library] Mermaid diagram in "${noteId}" left as code: ${(error as Error).message.split("\n")[0]}`);
    return undefined;
  }
}
