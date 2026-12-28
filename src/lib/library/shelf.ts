import { books, COLLECTIONS, type CollectionId } from "../../data/library";
import { toolGroups } from "../../data/tools";
import { getUI, localizePath, type Locale } from "../i18n";
import { getLibrary } from ".";
import { lessonPath } from "./catalog";

const WORDS_PER_MINUTE = 200;

export interface ShelfBook {
  slug: string;
  title: string;
  description: string;
  collection: CollectionId;
  collectionName: string;
  icon: string;
  raster: boolean;
  tint: string;
  lessons: number;
  minutes: number;
  lessonTitles: string[];
  /** Where reading starts. A book has no page of its own: the library opens it in a panel. */
  firstLessonHref: string;
  /** The book on its shelf. */
  shelfHref: string;
}

export interface ShelfCollection {
  id: CollectionId;
  name: string;
  description: string;
  books: ShelfBook[];
  lessons: number;
}

/** "{n} lessons" style templates from the i18n copy. */
export const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

export function readingTime(minutes: number, locale: Locale): string {
  const t = getUI(locale).library;
  const h = Math.floor(minutes / 60);
  return h ? fill(t.readingHours, { h, m: minutes % 60 }) : fill(t.readingMinutes, { m: minutes });
}

export const lessonCount = (n: number, locale: Locale) => {
  const t = getUI(locale).library;
  return fill(n === 1 ? t.lessonsOne : t.lessonsMany, { n });
};

/** Every published book with what the shelf shows of it, alphabetical by its title in `locale`. */
export function getShelf(locale: Locale): { books: ShelfBook[]; collections: ShelfCollection[] } {
  const t = getUI(locale).library;
  const { catalog } = getLibrary();
  const tools = toolGroups.flatMap((g) => g.tools);

  const shelf = books
    .filter((b) => b.published && catalog.byBook.get(b.slug)?.length)
    .map((book): ShelfBook => {
      const lessons = catalog.byBook.get(book.slug) ?? [];
      const tool = book.tool ? tools.find((x) => x.name === book.tool) : undefined;
      if (book.tool && !tool) throw new Error(`[library] book "${book.slug}" names unknown tool "${book.tool}"`);
      const words = lessons.reduce((sum, l) => sum + l.note.words, 0);
      return {
        slug: book.slug,
        title: t.books[book.slug]?.title ?? book.slug,
        description: t.books[book.slug]?.description ?? "",
        collection: book.collection,
        collectionName: t.collections[book.collection].name,
        icon: book.icon ?? tool?.icon ?? "lucide:book-open",
        raster: /\.(png|webp)$/.test(book.icon ?? tool?.icon ?? ""),
        tint: book.tint ?? tool?.brandOnDark ?? tool?.brand ?? "#7e8592",
        lessons: lessons.length,
        minutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
        lessonTitles: lessons.map((l) => l.title),
        firstLessonHref: localizePath(lessonPath(lessons[0]), locale),
        shelfHref: `${localizePath("/library/", locale)}#${book.slug}`,
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title, locale, { sensitivity: "base" }));

  const collections = COLLECTIONS.map((id) => {
    const members = shelf.filter((b) => b.collection === id);
    return {
      id,
      name: t.collections[id].name,
      description: t.collections[id].description,
      books: members,
      lessons: members.reduce((sum, b) => sum + b.lessons, 0),
    };
  }).filter((c) => c.books.length);

  return { books: shelf, collections };
}

export interface LessonLink {
  /** Vault note id: the entry id in the `library` content collection. */
  id: string;
  slug: string;
  title: string;
  href: string;
  excerpt: string;
  minutes: number;
}

/** Every lesson of a book, in reading order, linked in `locale`. */
export function bookLessons(slug: string, locale: Locale): LessonLink[] {
  const lessons = getLibrary().catalog.byBook.get(slug) ?? [];
  return lessons.map((l) => ({
    id: l.note.id,
    slug: l.slug,
    title: l.title,
    href: localizePath(lessonPath(l), locale),
    excerpt: l.note.excerpt,
    minutes: Math.max(1, Math.round(l.note.words / WORDS_PER_MINUTE)),
  }));
}
