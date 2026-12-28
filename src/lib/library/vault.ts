import { readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import GithubSlugger from "github-slugger";
import { parse as parseYaml } from "yaml";
import { looseKey } from "./slug";

/** Vault folders that are tooling, never content. */
const IGNORED_DIRS = new Set([".obsidian", ".git", ".trash", "Templates", "Insumos"]);
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|svg)$/i;

export interface VaultHeading {
  text: string;
  /** The id Astro gives the rendered heading (github-slugger over its plain text, duplicates suffixed). */
  slug: string;
}

export interface VaultNote {
  /** Path from the vault root, POSIX separators, NFC, without ".md": "SQL/Joins". */
  id: string;
  name: string;
  folder: string;
  aliases: string[];
  publish: boolean;
  headings: VaultHeading[];
  /** Words in the body, code included: what a reader goes through. */
  words: number;
  /** The first sentence-like line of prose, as plain text: the preview in the lesson list. */
  excerpt: string;
}

export interface Vault {
  notes: VaultNote[];
  /** Attachment paths from the vault root (images only). */
  assets: string[];
}

/** Heading text as it reads once rendered: no code ticks, emphasis or link syntax. */
function plainHeading(raw: string): string {
  return (
    raw
      .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
      .replace(/\[\[([^\]]+)\]\]/g, "$1")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      // Code keeps its underscores ("`to_parquet()`"); outside code, "_" only marks emphasis around words.
      .split(/(`[^`]*`)/)
      .map((part, i) =>
        i % 2
          ? part.slice(1, -1)
          : part
              .replace(/[*~]|==/g, "")
              .replace(/(^|\W)_+(?=\w)/g, "$1")
              .replace(/(\w)_+(?=\W|$)/g, "$1"),
      )
      .join("")
      .trim()
  );
}

/** A plain paragraph line: not a heading, quote, list, table, rule, embed, HTML or a bare label ("Ejemplo:"). */
function isProse(line: string): boolean {
  const text = line.trim();
  if (text.length < 40) return false;
  // Lines with formulas ($…$, \command) would show their LaTeX source in a plain-text preview.
  return !/^(#|>|\||[-*+]\s|\d+[.)]\s|!\[|<|---|\*\*\*)/.test(text) && !/\$|\\[a-z]+/i.test(text);
}

export function parseNote(id: string, source: string): VaultNote {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source);
  let data: Record<string, unknown> = {};
  if (fm) {
    try {
      data = (parseYaml(fm[1]) as Record<string, unknown>) ?? {};
    } catch {
      data = {};
    }
  }
  const aliases = Array.isArray(data.aliases) ? data.aliases.map(String) : [];

  const slugger = new GithubSlugger();
  const headings: VaultHeading[] = [];
  let excerpt = "";
  let fence: string | undefined;
  let inMath = false;
  for (const line of source.slice(fm ? fm[0].length : 0).split(/\r?\n/)) {
    const fenceMatch = /^\s*(```|~~~)/.exec(line);
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1];
      else if (fenceMatch[1] === fence) fence = undefined;
      continue;
    }
    if (fence) continue;
    // A $$ … $$ formula block is LaTeX source, never an excerpt.
    const trimmed = line.trim();
    if (trimmed.startsWith("$$")) {
      // "$$ x $$" on one line opens and closes; a bare "$$" opens or closes a block.
      const oneLine = trimmed.length > 4 && trimmed.endsWith("$$");
      if (!oneLine) inMath = !inMath;
      continue;
    }
    if (inMath) continue;
    const heading = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      const text = plainHeading(heading[1]);
      headings.push({ text, slug: slugger.slug(text) });
    } else if (!excerpt && isProse(line)) {
      excerpt = plainHeading(line).replace(/\s+/g, " ");
    }
  }

  const body = source.slice(fm ? fm[0].length : 0);
  return {
    id,
    name: posix.basename(id),
    folder: posix.dirname(id) === "." ? "" : posix.dirname(id),
    aliases,
    publish: data.publish !== false,
    headings,
    words: body.split(/\s+/).filter(Boolean).length,
    excerpt,
  };
}

export function scanVault(root: string): Vault {
  const notes: VaultNote[] = [];
  const assets: string[] = [];
  const walk = (rel: string) => {
    for (const entry of readdirSync(join(root, rel), { withFileTypes: true })) {
      const path = (rel ? `${rel}/${entry.name}` : entry.name).normalize("NFC");
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) walk(path);
      } else if (entry.name.endsWith(".md")) {
        notes.push(parseNote(path.slice(0, -3), readFileSync(join(root, path), "utf8")));
      } else if (IMAGE_EXT.test(entry.name)) {
        assets.push(path);
      }
    }
  };
  walk("");
  return { notes, assets };
}

export type NoteResolution =
  | { ok: true; note: VaultNote; heading?: VaultHeading }
  | { ok: false; reason: "missing" | "ambiguous" | "heading"; note?: VaultNote; candidates?: string[] };

/** Among same-named candidates Obsidian prefers the one closest to the linking note: same folder first. */
function closest<T>(candidates: T[], folderOf: (c: T) => string, fromFolder: string): T[] {
  if (candidates.length <= 1) return candidates;
  const same = candidates.filter((c) => folderOf(c) === fromFolder);
  return same.length ? same : candidates;
}

export function createResolver(vault: Vault) {
  const byName = new Map<string, VaultNote[]>();
  const add = (key: string, note: VaultNote) => {
    const k = key.normalize("NFC").toLowerCase();
    const list = byName.get(k) ?? [];
    if (!list.includes(note)) list.push(note);
    byName.set(k, list);
  };
  for (const note of vault.notes) {
    add(note.name, note);
    for (const alias of note.aliases) add(alias, note);
  }
  const byId = new Map(vault.notes.map((n) => [n.id.toLowerCase(), n]));
  const assetsByName = new Map<string, string[]>();
  for (const asset of vault.assets) {
    const k = posix.basename(asset).toLowerCase();
    assetsByName.set(k, [...(assetsByName.get(k) ?? []), asset]);
  }

  function findHeading(note: VaultNote, section: string): VaultHeading | undefined {
    // "[[Note#A#B]]" points at the nested heading B.
    const wanted = section.split("#").filter(Boolean).at(-1) ?? "";
    const exact = note.headings.find((h) => h.text === plainHeading(wanted));
    if (exact) return exact;
    const loose = looseKey(wanted);
    const looseMatch = note.headings.find((h) => looseKey(h.text) === loose);
    if (looseMatch) return looseMatch;
    // Headings get renamed after the link was written: "4. MLOps Engineer" → "MLOps Engineer",
    // "NetworkPolicies" → "NetworkPolicies — aislar tráfico". Accept it only when a single heading fits.
    const stem = looseKey(wanted.replace(/^\s*\d+[.)]\s*/, ""));
    if (!stem) return undefined;
    const prefixed = note.headings.filter((h) => looseKey(h.text.replace(/^\s*\d+[.)]\s*/, "")).startsWith(stem));
    return prefixed.length === 1 ? prefixed[0] : undefined;
  }

  /**
   * Resolves a wikilink target ("Note", "Folder/Note", "Note#Section", "#Section") from the note `fromId`,
   * the way Obsidian does: exact path, then the same folder, then a unique name or alias.
   */
  function resolveNote(fromId: string, target: string): NoteResolution {
    const clean = target.normalize("NFC").trim();
    const hashAt = clean.indexOf("#");
    const notePart = (hashAt === -1 ? clean : clean.slice(0, hashAt)).replace(/\.md$/i, "").trim();
    const section = hashAt === -1 ? "" : clean.slice(hashAt + 1).trim();
    const fromFolder = posix.dirname(fromId) === "." ? "" : posix.dirname(fromId);

    let note: VaultNote | undefined;
    if (!notePart) {
      note = byId.get(fromId.toLowerCase());
    } else {
      note = byId.get(notePart.toLowerCase());
      if (!note) {
        let candidates = byName.get(posix.basename(notePart).toLowerCase()) ?? [];
        if (notePart.includes("/")) {
          const suffix = `/${notePart.toLowerCase()}`;
          const bySuffix = candidates.filter((c) => `/${c.id.toLowerCase()}`.endsWith(suffix));
          // An explicit path that matches nothing is a missing note, not a choice between namesakes.
          candidates = bySuffix;
        }
        candidates = closest(candidates, (c) => c.folder, fromFolder);
        if (candidates.length > 1) return { ok: false, reason: "ambiguous", candidates: candidates.map((c) => c.id) };
        note = candidates[0];
      }
    }
    if (!note) return { ok: false, reason: "missing" };
    if (!section) return { ok: true, note };
    const heading = findHeading(note, section);
    return heading ? { ok: true, note, heading } : { ok: false, reason: "heading", note };
  }

  /** Resolves an embedded attachment ("Pasted Image 1.png") to its vault path. */
  function resolveAsset(fromId: string, target: string): string | undefined {
    const clean = target.normalize("NFC").trim();
    const fromFolder = posix.dirname(fromId);
    const direct = vault.assets.find((a) => a.toLowerCase() === clean.toLowerCase());
    if (direct) return direct;
    const candidates = closest(assetsByName.get(posix.basename(clean).toLowerCase()) ?? [], posix.dirname, fromFolder);
    return candidates[0];
  }

  return { resolveNote, resolveAsset };
}

export type Resolver = ReturnType<typeof createResolver>;
