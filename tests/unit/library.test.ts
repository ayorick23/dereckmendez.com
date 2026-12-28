import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { markdownToHtml } from "satteri";
import { describe, expect, it } from "vitest";
import type { Book } from "../../src/data/library";
import { buildCatalog } from "../../src/lib/library/catalog";
import { createLinkTransformer } from "../../src/lib/library/links";
import { libraryPlugin } from "../../src/lib/library/satteri-plugin";
import { looseKey, slugify, splitOrderPrefix } from "../../src/lib/library/slug";
import { createResolver, parseNote, type Vault } from "../../src/lib/library/vault";

const note = (id: string, body = "", frontmatter = "") =>
  parseNote(id, frontmatter ? `---\n${frontmatter}\n---\n${body}` : body);

const vault: Vault = {
  notes: [
    note("Docker/01 - Introducción y Arquitectura", "# 01 — Intro\n## Contenedores vs. Máquinas Virtuales (VMs)"),
    note("Docker/05 - Ciclo de Vida"),
    note("DuckDB/01 - Introducción y Arquitectura", "## Arquitectura", "aliases: [DuckDB]"),
    note("Kubernetes/03 - Pods", "## Probes — Liveness, Readiness y Startup\n```\n# not a heading\n```"),
    note("SQL/Aggregate Functions"),
    note("DAX/Aggregate Functions"),
    note("SQL/DML (Data Manipulation Language)", "## `SELECT`\n## Resumen\n## Resumen"),
    note("SQL/Borrador", "", "publish: false"),
    note("University Degree Notes/Ciclo 04/Clase 01"),
    note("Python/01 - Introduction to Python"),
    note("Python/26 - Modelo de Objetos"),
  ],
  assets: ["Machine Learning/Imágenes/3_anomaly.avif", "Python/Matplotlib/plot.png"],
};

const books: Book[] = [
  { slug: "docker", folder: "Docker", published: true, collection: "analytics" },
  { slug: "sql", folder: "SQL", published: true, collection: "analytics" },
  { slug: "kubernetes", folder: "Kubernetes", published: true, collection: "analytics" },
  { slug: "python-fundamentals", folder: "Python", range: [1, 25], published: true, collection: "analytics" },
  { slug: "duckdb", folder: "DuckDB", published: false, collection: "analytics" },
];

const resolver = createResolver(vault);
const catalog = buildCatalog(vault, books);

describe("slugs and order prefixes", () => {
  it("drops accents and punctuation from URLs", () => {
    expect(slugify("Introducción y Arquitectura")).toBe("introduccion-y-arquitectura");
    expect(slugify("DML (Data Manipulation Language)")).toBe("dml-data-manipulation-language");
  });

  it("reads the reading order from both prefix styles in the vault", () => {
    expect(splitOrderPrefix("01 - Introducción")).toEqual({ order: 1, title: "Introducción" });
    expect(splitOrderPrefix("06-Familia-de-Algoritmos-ML")).toEqual({ order: 6, title: "Familia-de-Algoritmos-ML" });
    expect(splitOrderPrefix("Aggregate Functions")).toEqual({ order: undefined, title: "Aggregate Functions" });
  });

  it("matches an em dash heading against a hyphen link", () => {
    expect(looseKey("Probes - Liveness")).toBe(looseKey("Probes — Liveness"));
  });
});

describe("vault parsing", () => {
  it("gives headings the same ids as the rendered page, duplicates suffixed", () => {
    const dml = vault.notes.find((n) => n.name.startsWith("DML"))!;
    expect(dml.headings.map((h) => h.slug)).toEqual(["select", "resumen", "resumen-1"]);
  });

  it("keeps underscores inside code and drops the ones that mark emphasis", () => {
    const n = note("pandas/x", "## `to_parquet()` — formato\n## Lo _importante_ y `dtype_backend`");
    expect(n.headings.map((h) => h.slug)).toEqual(["to_parquet--formato", "lo-importante-y-dtype_backend"]);
  });

  it("never takes a formula as the excerpt", () => {
    const n = note(
      "x/y",
      "$$\n\\text{estimación puntual} \\pm \\text{valor crítico} \\times \\text{error}\n$$\n\nCon $\\sigma$ conocida se usa Z en lugar de t.\n\nEl intervalo cambia según el tamaño de la muestra que tomes.",
    );
    expect(n.excerpt).toBe("El intervalo cambia según el tamaño de la muestra que tomes.");
  });

  it("takes the first line of prose as the excerpt", () => {
    const n = note(
      "x/y",
      "# Título\n\n> cita\n\n- lista\n\nEl [[Otra nota|primer]] párrafo de verdad, con **negrita** y más texto.",
    );
    expect(n.excerpt).toBe("El primer párrafo de verdad, con negrita y más texto.");
  });

  it("ignores # lines inside code blocks", () => {
    const pods = vault.notes.find((n) => n.name === "03 - Pods")!;
    expect(pods.headings).toHaveLength(1);
  });

  it("reads aliases and publish: false", () => {
    expect(vault.notes.find((n) => n.id.startsWith("DuckDB"))!.aliases).toEqual(["DuckDB"]);
    expect(vault.notes.find((n) => n.name === "Borrador")!.publish).toBe(false);
  });
});

describe("wikilink resolution", () => {
  const from = "Docker/05 - Ciclo de Vida";
  const id = (target: string, fromId = from) => {
    const r = resolver.resolveNote(fromId, target);
    return r.ok ? r.note.id : r.reason;
  };

  it("prefers the note in the same folder when a name repeats (10 notes share one)", () => {
    expect(id("01 - Introducción y Arquitectura")).toBe("Docker/01 - Introducción y Arquitectura");
  });

  it("follows an explicit path", () => {
    expect(id("DAX/Aggregate Functions")).toBe("DAX/Aggregate Functions");
  });

  it("reports a repeated name outside both folders as ambiguous", () => {
    expect(id("Aggregate Functions", "Kubernetes/03 - Pods")).toBe("ambiguous");
  });

  it("resolves aliases", () => {
    expect(id("DuckDB")).toBe("DuckDB/01 - Introducción y Arquitectura");
  });

  it("treats both Unicode spellings of an accent as the same", () => {
    expect(id("Docker/01 - Introducción y Arquitectura".normalize("NFD"))).toBe(
      "Docker/01 - Introducción y Arquitectura",
    );
  });

  it("finds headings by loose match", () => {
    const r = resolver.resolveNote(from, "Kubernetes/03 - Pods#Probes - Liveness, Readiness y Startup");
    expect(r.ok && r.heading?.slug).toBe("probes--liveness-readiness-y-startup");
  });

  it("follows a renamed heading when exactly one heading starts with the old name", () => {
    const r = resolver.resolveNote(from, "Kubernetes/03 - Pods#2. Probes");
    expect(r.ok && r.heading?.slug).toBe("probes--liveness-readiness-y-startup");
  });

  it("reports an explicit path that does not exist as missing, even if its name repeats elsewhere", () => {
    expect(id("Python/Streamlit/01 - Introducción y Arquitectura")).toBe("missing");
  });

  it("finds images in their own folders", () => {
    expect(resolver.resolveAsset("Machine Learning/06-Familia", "3_anomaly.avif")).toBe(
      "Machine Learning/Imágenes/3_anomaly.avif",
    );
  });
});

describe("catalog", () => {
  it("builds lessons only from published books, notes and ranges", () => {
    expect(catalog.byBook.get("python-fundamentals")!.map((l) => l.slug)).toEqual(["introduction-to-python"]);
    expect(catalog.byBook.get("sql")!.map((l) => l.title)).not.toContain("Borrador");
    expect(catalog.byBook.has("duckdb")).toBe(false);
  });

  it("orders by prefix and keeps the number out of the URL", () => {
    expect(catalog.byBook.get("docker")!.map((l) => l.slug)).toEqual(["introduccion-y-arquitectura", "ciclo-de-vida"]);
  });
});

describe("link transformer", () => {
  const encode = (s: string) => encodeURI(s);

  it("links to the lesson and its section, relative to the linking lesson", () => {
    const { transform } = createLinkTransformer(resolver, catalog);
    const out = transform(
      "Docker/05 - Ciclo de Vida",
      encode("01 - Introducción y Arquitectura#Contenedores vs. Máquinas Virtuales (VMs)"),
    );
    expect(out).toEqual({
      kind: "link",
      href: "../introduccion-y-arquitectura/#contenedores-vs-máquinas-virtuales-vms",
    });
  });

  it("strips the backslash a table leaves before the alias pipe", () => {
    const { transform } = createLinkTransformer(resolver, catalog);
    expect(transform("Docker/01 - Introducción y Arquitectura", encode("05 - Ciclo de Vida\\"))).toEqual({
      kind: "link",
      href: "../ciclo-de-vida/",
    });
  });

  it("keeps links to unpublished notes as plain text and reports them", () => {
    const { transform, issues } = createLinkTransformer(resolver, catalog);
    expect(transform("SQL/Aggregate Functions", encode("University Degree Notes/Ciclo 04/Clase 01"))?.kind).toBe(
      "text",
    );
    expect(transform("SQL/Aggregate Functions", encode("Nota que no existe"))?.kind).toBe("text");
    expect(issues.map((i) => i.reason)).toEqual(["unpublished", "missing"]);
  });

  it("falls back to the note when only the section is gone", () => {
    const { transform, issues } = createLinkTransformer(resolver, catalog);
    expect(transform("Docker/05 - Ciclo de Vida", encode("Kubernetes/03 - Pods#Sección borrada"))).toEqual({
      kind: "link",
      href: "../../kubernetes/pods/",
    });
    expect(issues[0].reason).toBe("heading");
  });

  it("leaves external links alone", () => {
    const { transform } = createLinkTransformer(resolver, catalog);
    expect(transform("SQL/Aggregate Functions", "https://duckdb.org")).toBeUndefined();
  });
});

describe("Sätteri plugin", () => {
  const vaultDir = resolve("/vault");
  const render = async (id: string, md: string) => {
    const links = createLinkTransformer(resolver, catalog);
    const { html } = await markdownToHtml(md, {
      features: { wikilinks: true },
      fileURL: pathToFileURL(join(vaultDir, `${id}.md`)),
      mdastPlugins: [libraryPlugin({ vaultDir, resolver, links })],
    });
    return { html, issues: links.issues };
  };

  it("turns wikilinks into lesson links, and dead ones into plain text", async () => {
    const { html, issues } = await render(
      "Docker/05 - Ciclo de Vida",
      "Ver [[01 - Introducción y Arquitectura|la intro]] y [[Nota fantasma|esto]].",
    );
    expect(html).toContain('<a href="../introduccion-y-arquitectura/">la intro</a>');
    expect(html).toContain("y esto.");
    expect(issues).toHaveLength(1);
  });

  it("points embedded images at their vault file and drops Obsidian's width from the alt text", async () => {
    const { html } = await render("Machine Learning/06-Familia", "![[3_anomaly.avif|597]]");
    expect(html).toContain('src="Im%C3%A1genes/3_anomaly.avif"');
    expect(html).toContain('alt=""');
  });

  it("turns Obsidian callouts into asides with their title", async () => {
    const { html } = await render(
      "Docker/05 - Ciclo de Vida",
      "> [!WARNING] Cuidado\n> Borra el volumen.\n\n>[!NOTE]\n> Sin título.",
    );
    expect(html).toMatch(/<aside class="callout callout-warning">\s*<p class="callout-title">Cuidado<\/p>/);
    expect(html).toContain("<p>Borra el volumen.</p>");
    expect(html).toContain('<p class="callout-title">Note</p>');
    expect(html).not.toContain("[!");
  });

  it("turns ==text== into a highlight", async () => {
    const { html } = await render("Docker/05 - Ciclo de Vida", "Usa ==siempre== un volumen.");
    expect(html).toContain("<p>Usa <mark>siempre</mark> un volumen.</p>");
  });

  it("drops alt text that is only the file name", async () => {
    const { html } = await render("Machine Learning/06-Familia", "![[3_anomaly.avif]]");
    expect(html).toContain('alt=""');
  });

  it("renders $…$ and $$…$$ with KaTeX, without reading their underscores as emphasis", async () => {
    const links = createLinkTransformer(resolver, catalog);
    const { html } = await markdownToHtml("Sea $x_1 * y_2$.\n\n$$\n\\sum_{i} w_i\n$$", {
      features: { wikilinks: true, math: true },
      fileURL: pathToFileURL(join(vaultDir, "Docker/05 - Ciclo de Vida.md")),
      mdastPlugins: [libraryPlugin({ vaultDir, resolver, links })],
    });
    expect(html).toContain('<span class="katex">');
    expect(html).toContain('<span class="katex-display">');
    expect(html).not.toContain("<em>");
    expect(html).not.toContain("$");
  });

  it("swaps a Mermaid block for its drawing, and keeps the code when drawing fails", async () => {
    const links = createLinkTransformer(resolver, catalog);
    const md = "```mermaid\nflowchart LR\n  A --> B\n```\n\n```mermaid\nroto\n```";
    const { html } = await markdownToHtml(md, {
      features: { wikilinks: true },
      fileURL: pathToFileURL(join(vaultDir, "Docker/05 - Ciclo de Vida.md")),
      mdastPlugins: [
        libraryPlugin({
          vaultDir,
          resolver,
          links,
          diagram: async (code) =>
            code.startsWith("flowchart") ? '<figure class="lib-diagram"><svg></svg></figure>' : undefined,
        }),
      ],
    });
    expect(html).toContain('<figure class="lib-diagram"><svg></svg></figure>');
    expect(html).toContain("roto");
    expect(html).not.toContain("flowchart LR");
  });

  it("leaves Markdown outside the vault untouched", async () => {
    const { html } = await markdownToHtml("[[Algo]]", {
      features: { wikilinks: true },
      fileURL: pathToFileURL(resolve("/site/src/content/projects/en/x.md")),
      mdastPlugins: [libraryPlugin({ vaultDir, resolver, links: createLinkTransformer(resolver, catalog) })],
    });
    expect(html).toContain('href="Algo"');
  });
});
