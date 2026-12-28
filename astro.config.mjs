// @ts-check
import { defineConfig } from "astro/config";

import tailwindcss from "@tailwindcss/vite";

import sitemap from "@astrojs/sitemap";

import icon from "astro-icon";

import expressiveCode, { ExpressiveCodeTheme } from "astro-expressive-code";
import { pluginLineNumbers } from "@expressive-code/plugin-line-numbers";

import { satteri } from "@astrojs/markdown-satteri";
import { getLibrary } from "./src/lib/library";
import { formatIssues } from "./src/lib/library/links";
import { codeTheme } from "./src/lib/library/code-theme";
import { codeWindow } from "./src/lib/library/code-window";
import { renderMermaid } from "./src/lib/library/diagrams";
import { libraryPlugin } from "./src/lib/library/satteri-plugin";

const library = getLibrary();

// https://astro.build/config
export default defineConfig({
  site: "https://dereckmendez.com",

  i18n: {
    defaultLocale: "en",
    locales: ["en", "es"],
    routing: {
      prefixDefaultLocale: false,
    },
  },

  markdown: {
    processor: satteri({
      features: { wikilinks: true, math: true },
      // Expressive Code only hooks into a Sätteri processor that declares this list.
      hastPlugins: [],
      mdastPlugins: [
        libraryPlugin({
          vaultDir: library.dir,
          resolver: library.resolver,
          links: library.links,
          diagram: renderMermaid,
        }),
      ],
    }),
  },

  vite: {
    plugins: [tailwindcss()],
  },

  integrations: [
    {
      // Broken wikilinks never reach the page (ADR 0016); this lists what was turned into plain text.
      name: "library-link-report",
      hooks: { "astro:build:done": ({ logger }) => logger.info(formatIssues(library.links.issues)) },
    },
    expressiveCode({
      // One theme on purpose: the code window is dark on both site themes, like Dereck's editor.
      themes: [new ExpressiveCodeTheme(codeTheme)],
      useDarkModeMediaQuery: false,
      plugins: [codeWindow(), pluginLineNumbers()],
      styleOverrides: {
        borderRadius: "12px",
        borderColor: "#2a2a31",
        codeFontFamily: "var(--font-code)",
        codeFontSize: "13.5px",
        codeLineHeight: "1.65",
        lineNumbers: { foreground: "#80808d" },
        frames: {
          frameBoxShadowCssValue: "0 18px 40px -22px rgba(0, 0, 0, 0.6)",
          terminalTitlebarDotsOpacity: "1",
        },
      },
    }),
    sitemap(),
    icon({
      iconDir: "src/assets/icons",
      // SVGO's default cleanupIds shortens every gradient id to "a", "b"... in
      // each icon, so two full-color logos on the same page end up pointing at
      // each other's gradients (the Polars logo rendered invisible).
      svgoOptions: {
        plugins: [{ name: "preset-default", params: { overrides: { cleanupIds: false } } }],
      },
    }),
  ],
});
