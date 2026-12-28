import type { Book } from "../../data/library";
import { slugify, splitOrderPrefix } from "./slug";
import type { Vault, VaultNote } from "./vault";

export interface Lesson {
  note: VaultNote;
  book: Book;
  slug: string;
  title: string;
  order: number | undefined;
}

export interface Catalog {
  lessons: Lesson[];
  byNoteId: Map<string, Lesson>;
  byBook: Map<string, Lesson[]>;
}

/** Locale-neutral path of a lesson; pages under /es/ rewrite the prefix when they render the HTML. */
export const lessonPath = (lesson: Pick<Lesson, "book" | "slug">) => `/library/${lesson.book.slug}/${lesson.slug}/`;

/**
 * Display title. File names are the title in most folders; a few (Machine Learning) use dashes and drop the
 * accents ("Ingenieria-de-Datos"), so there the first heading ("Parte 4 — Ingeniería de Datos") wins.
 */
export function lessonTitle(note: VaultNote): string {
  const { title } = splitOrderPrefix(note.name);
  if (title.includes(" ")) return title;
  const heading = note.headings[0]?.text.replace(/^(?:parte\s+)?\d+\s*[—–:.-]\s*/i, "").trim();
  return heading || title.replace(/-/g, " ");
}

function belongsTo(note: VaultNote, book: Book): boolean {
  if (note.folder !== book.folder) return false;
  if (!book.range) return true;
  const { order } = splitOrderPrefix(note.name);
  return order !== undefined && order >= book.range[0] && order <= book.range[1];
}

/** Maps published notes to lessons, in reading order (order prefix first, then title). */
export function buildCatalog(vault: Vault, books: Book[]): Catalog {
  const lessons: Lesson[] = [];
  const byBook = new Map<string, Lesson[]>();
  for (const book of books.filter((b) => b.published)) {
    const bookLessons = vault.notes
      .filter((note) => note.publish && belongsTo(note, book))
      .map((note) => {
        const { order, title } = splitOrderPrefix(note.name);
        return { note, book, slug: slugify(title), title: lessonTitle(note), order };
      })
      .sort(
        (a, b) =>
          (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER) ||
          a.title.localeCompare(b.title, "es"),
      );
    const seen = new Map<string, string>();
    for (const lesson of bookLessons) {
      const other = seen.get(lesson.slug);
      if (other) throw new Error(`[library] "${lesson.note.id}" and "${other}" share the URL ${lessonPath(lesson)}`);
      seen.set(lesson.slug, lesson.note.id);
    }
    byBook.set(book.slug, bookLessons);
    lessons.push(...bookLessons);
  }
  return { lessons, byNoteId: new Map(lessons.map((l) => [l.note.id, l])), byBook };
}
