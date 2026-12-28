/** "Introducción y Arquitectura" → "introduccion-y-arquitectura". */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Splits the reading-order prefix off a note name: "01 - Intro" and "06-Familia" both carry one.
 * The prefix is the order, never part of the title or the URL, so renumbering never breaks a link.
 */
export function splitOrderPrefix(name: string): { order: number | undefined; title: string } {
  const match = /^(\d+)\s*[-–—.]?\s*(.+)$/.exec(name);
  if (!match) return { order: undefined, title: name };
  return { order: Number(match[1]), title: match[2] };
}

/**
 * Loose key for comparing a link's #section with a heading: the vault's links often write " - " where the
 * heading has " — ", or drop a colon, and Obsidian still follows them.
 */
export function looseKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}
