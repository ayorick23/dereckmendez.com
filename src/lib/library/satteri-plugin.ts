import { fileURLToPath } from "node:url";
import { posix, relative, sep } from "node:path";
import katex from "katex";
import type { MdastPluginEntry } from "satteri";
import type { createLinkTransformer } from "./links";
import type { Resolver } from "./vault";

interface Options {
  vaultDir: string;
  resolver: Resolver;
  links: ReturnType<typeof createLinkTransformer>;
  /** Draws a Mermaid block as HTML (diagrams.ts); undefined keeps it as code. Injected so tests skip Chromium. */
  diagram?: (code: string, noteId: string) => Promise<string | undefined>;
}

const tex = (value: string, displayMode: boolean) => ({
  raw: katex.renderToString(value, { displayMode, throwOnError: false }),
  // KaTeX output is HTML, not Markdown: its braces and underscores must stay as they are.
  mdxExpressions: false,
});

/** Vault note id of a file, or undefined for Markdown outside the vault (the case studies). */
export function noteIdOf(vaultDir: string, fileURL: URL | undefined): string | undefined {
  if (!fileURL) return undefined;
  const rel = relative(vaultDir, fileURLToPath(fileURL));
  if (!rel || rel.startsWith("..") || !rel.endsWith(".md")) return undefined;
  return rel.split(sep).join("/").normalize("NFC").slice(0, -3);
}

const CALLOUT = /^\[!(\w+)\][+-]?[ \t]*([^\n]*)\n?/;
const HIGHLIGHT = /==([^=\n]+)==/g;

/**
 * Sätteri plugin for Library notes (ADR 0016): wikilinks become real lesson links or plain text, embedded
 * images point at their file in the vault, Obsidian callouts (`> [!WARNING] Title`) become asides and
 * `==text==` becomes <mark>, `$…$` / `$$…$$` become KaTeX and Mermaid blocks become SVG. Excalidraw embeds are
 * left out until that phase.
 */
export function libraryPlugin({ vaultDir, resolver, links, diagram }: Options): MdastPluginEntry {
  return (factory) => {
    const noteId = noteIdOf(vaultDir, factory.fileURL);
    if (!noteId) return null;
    return {
      name: "library-notes",
      link(node, ctx) {
        const outcome = links.transform(noteId, node.url);
        if (!outcome) return;
        if (outcome.kind === "link") ctx.setField(node, "url", outcome.href);
        else ctx.replaceNode(node, node.children.length ? [...node.children] : { type: "text", value: "" });
      },
      inlineMath(node, ctx) {
        ctx.replaceNode(node, tex(node.value, false));
      },
      math(node, ctx) {
        ctx.replaceNode(node, tex(node.value, true));
      },
      async code(node, ctx) {
        if (node.lang !== "mermaid" || !diagram) return;
        const html = await diagram(node.value, noteId);
        if (html) ctx.replaceNode(node, { raw: html, mdxExpressions: false });
      },
      blockquote(node, ctx) {
        const first = node.children[0];
        const text = first?.type === "paragraph" ? first.children[0] : undefined;
        const match = text?.type === "text" ? CALLOUT.exec(text.value) : null;
        if (!first || first.type !== "paragraph" || text?.type !== "text" || !match) return;
        const type = match[1].toLowerCase();
        const title = match[2].trim() || type.charAt(0).toUpperCase() + type.slice(1);
        ctx.setField(node, "data", { hName: "aside", hProperties: { className: ["callout", `callout-${type}`] } });
        const rest = text.value.slice(match[0].length);
        if (rest) ctx.setField(text, "value", rest);
        else if (first.children.length > 1) ctx.removeNode(text);
        else ctx.removeNode(first);
        ctx.prependChild(node, {
          type: "calloutTitle",
          data: { hName: "p", hProperties: { className: ["callout-title"] } },
          children: [{ type: "text", value: title }],
        });
      },
      text(node, ctx) {
        if (!node.value.includes("==")) return;
        const parts = node.value.split(HIGHLIGHT);
        if (parts.length < 2) return;
        ctx.replaceNode(
          node,
          parts
            .map((value, i) =>
              i % 2
                ? { type: "highlight", data: { hName: "mark" }, children: [{ type: "text" as const, value }] }
                : { type: "text" as const, value },
            )
            .filter((part) => part.type !== "text" || ("value" in part && part.value)),
        );
      },
      image(node, ctx) {
        if (/^(?:[a-z]+:|\/\/)/i.test(node.url)) return;
        let target = node.url;
        try {
          target = decodeURIComponent(node.url);
        } catch {
          /* keep as written */
        }
        const asset = resolver.resolveAsset(noteId, target);
        if (!asset) {
          links.issues.push({ from: noteId, target, reason: "missing", detail: "embed left out" });
          ctx.removeNode(node);
          return;
        }
        // Relative to the note, so Astro's image pipeline picks the file up and optimizes it.
        ctx.setField(node, "url", encodeURI(posix.relative(posix.dirname(noteId), asset)));
        // Obsidian embeds carry no description: their alt is the file name ("Pasted image 2026….png") or, in
        // "![[img.png|597]]", a width. Neither describes the image, so a screen reader skips it instead.
        const alt = node.alt ?? "";
        if (/^\d+(x\d+)?$/.test(alt) || alt === posix.basename(target)) ctx.setField(node, "alt", "");
      },
    };
  };
}
