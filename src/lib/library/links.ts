import { posix } from "node:path";
import { lessonPath, type Catalog } from "./catalog";
import type { Resolver } from "./vault";

export type LinkIssueReason = "missing" | "ambiguous" | "heading" | "unpublished";

export interface LinkIssue {
  from: string;
  target: string;
  reason: LinkIssueReason;
  detail?: string;
}

export type LinkOutcome = { kind: "link"; href: string } | { kind: "text"; issue: LinkIssue };

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/**
 * Turns the URL Sätteri gives a wikilink (or a relative Markdown link) into a real href, or into plain text
 * with an issue when the target is missing, ambiguous or not published. A dead link is never emitted.
 */
export function createLinkTransformer(resolver: Resolver, catalog: Catalog) {
  const issues: LinkIssue[] = [];

  /**
   * Lesson hrefs are relative to the lesson that links them: the same HTML then works under /library/ and
   * /es/library/, whose paths mirror each other.
   */
  function relativeHref(fromId: string, path: string): string {
    const from = catalog.byNoteId.get(fromId);
    if (!from) return path;
    const [target, hash] = path.split("#");
    const rel = posix.relative(lessonPath(from), target);
    return `${rel ? `${rel}/` : "./"}${hash ? `#${hash}` : ""}`;
  }

  function transform(fromId: string, rawUrl: string): LinkOutcome | undefined {
    if (EXTERNAL.test(rawUrl)) return undefined;
    // Sätteri percent-encodes the target; a wikilink inside a table keeps the "\" that escaped its "|".
    let target: string;
    try {
      target = decodeURIComponent(rawUrl);
    } catch {
      target = rawUrl;
    }
    target = target.replace(/\\$/, "");

    const fail = (reason: LinkIssueReason, detail?: string): LinkOutcome => {
      const issue = { from: fromId, target, reason, detail };
      issues.push(issue);
      return { kind: "text", issue };
    };

    const result = resolver.resolveNote(fromId, target);
    if (!result.ok) {
      if (result.reason === "ambiguous") return fail("ambiguous", result.candidates?.join(", "));
      if (result.reason === "heading") {
        const lesson = result.note && catalog.byNoteId.get(result.note.id);
        if (!lesson) return fail("unpublished", result.note?.id);
        // The note exists; only the section is gone. Land on the note rather than drop the link.
        issues.push({ from: fromId, target, reason: "heading", detail: "linked to the note instead" });
        return { kind: "link", href: relativeHref(fromId, lessonPath(lesson)) };
      }
      return fail("missing");
    }

    const anchor = result.heading ? `#${result.heading.slug}` : "";
    if (result.note.id === fromId) return { kind: "link", href: anchor || "#" };
    const lesson = catalog.byNoteId.get(result.note.id);
    if (!lesson) return fail("unpublished", result.note.id);
    return { kind: "link", href: relativeHref(fromId, lessonPath(lesson) + anchor) };
  }

  return { transform, issues };
}

export function formatIssues(issues: LinkIssue[]): string {
  if (!issues.length) return "[library] all wikilinks resolved";
  const lines = issues.map(
    (i) => `  ${i.reason.padEnd(11)} ${i.from} → [[${i.target}]]${i.detail ? ` (${i.detail})` : ""}`,
  );
  return `[library] ${issues.length} wikilinks shown as plain text or redirected:\n${lines.join("\n")}`;
}
