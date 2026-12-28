import { localizePath, type Locale } from "../lib/i18n";

/**
 * Structural nav data — labels are resolved from i18n copy by id at render time.
 * "#..." hrefs are sections of the home page; "/..." hrefs are pages of their own.
 */
export const navItems = [
  { id: "about", href: "#about" },
  { id: "work", href: "#work" },
  { id: "library", href: "#library" },
  { id: "tools", href: "#tools" },
  { id: "experience", href: "#experience" },
  { id: "skills", href: "#skills" },
  { id: "contact", href: "#contact" },
] as const;

export type NavItemId = (typeof navItems)[number]["id"];

/** Localized href of a nav item: home-page sections hang off the home of the locale. */
export function navHref(href: string, locale: Locale): string {
  return href.startsWith("#") ? `${localizePath("/", locale)}${href}` : localizePath(href, locale);
}
