import { describe, expect, it } from "vitest";
import { languageName } from "../../src/lib/library/code-window";

describe("languageName", () => {
  it("shows the usual spelling, whatever the note's casing", () => {
    expect(languageName("python")).toBe("Python");
    expect(languageName("JSON")).toBe("JSON");
    expect(languageName("Redis")).toBe("Redis");
  });
  it("keeps an unknown language as the note wrote it", () => {
    expect(languageName("zig")).toBe("zig");
  });
  it("shows nothing for blocks that aren't code", () => {
    for (const lang of ["", "text", "plaintext", "txt"]) expect(languageName(lang)).toBeUndefined();
  });
});
