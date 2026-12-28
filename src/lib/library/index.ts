import { existsSync } from "node:fs";
import { books } from "../../data/library";
import { buildCatalog, type Catalog } from "./catalog";
import { createLinkTransformer } from "./links";
import { vaultDir } from "./paths";
import { createResolver, scanVault, type Resolver } from "./vault";

export interface Library {
  dir: string;
  resolver: Resolver;
  catalog: Catalog;
  links: ReturnType<typeof createLinkTransformer>;
}

let cached: Library | undefined;

/** Scans the vault once per process. Without a vault (not fetched yet) the Library is simply empty. */
export function getLibrary(): Library {
  if (cached) return cached;
  const dir = vaultDir();
  const vault = existsSync(dir) ? scanVault(dir) : { notes: [], assets: [] };
  if (!vault.notes.length) console.warn(`[library] no vault at ${dir}: run "npm run notes" to fetch it`);
  const resolver = createResolver(vault);
  const catalog = buildCatalog(vault, books);
  cached = { dir, resolver, catalog, links: createLinkTransformer(resolver, catalog) };
  return cached;
}

/** Glob patterns (relative to the vault) of the folders whose notes are published. */
export function publishedPatterns(): string[] {
  return [...new Set(books.filter((b) => b.published).map((b) => `${b.folder}/*.md`))];
}
