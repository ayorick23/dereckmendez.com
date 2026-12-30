import { readdirSync, readFileSync } from "node:fs";
import { expect, routes, test } from "./fixtures";

test.describe("library", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("lang", "es"));
  });

  test("the nav item leads to the section on the home page, and that one to the library", async ({
    page,
    jsErrors,
  }) => {
    await page.goto("/es/library/");
    await expect(page.locator('header a[href="/es/#library"]').first()).toBeAttached();
    await page.goto("/es/");
    await page.locator('#library a[href="/es/library/"]:not([aria-hidden])').click();
    await expect(page).toHaveURL("/es/library/");
    void jsErrors;
  });

  test("first click turns the book, the second opens it, and reading starts at a lesson", async ({
    page,
    jsErrors,
  }) => {
    await page.goto("/es/library/");
    const book = page.locator("#pandas");
    await book.locator(".lib-book__spine").click();
    await expect(book).toHaveClass(/is-turned/);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await book.locator(".lib-book__front").click();
    await expect(page.locator("dialog[open]")).toBeVisible();

    // What the page lists plus what it counts is the whole book.
    const listed = await page.locator("dialog [data-lib-toc] li:visible").count();
    const total = await page.locator("dialog [data-lib-toc] li").count();
    await expect(page.locator("dialog [data-lib-more]")).toHaveText(`y ${total - listed} más`);

    await page.locator("dialog .lib-open__cta").click();
    await expect(page).toHaveURL(/\/es\/library\/pandas\/[^/]+\/$/);
    void jsErrors;
  });

  test("a turned book moves its row aside: no book is covered or leaves its row", async ({ page }) => {
    await page.goto("/es/library/");
    const tops = () =>
      page.locator("[data-lib-book]").evaluateAll((els) => els.map((el) => (el as HTMLElement).offsetTop));
    const before = await tops();
    for (const slug of ["airflow", "dax", "duckdb"]) {
      await page.locator(`#${slug} .lib-book__spine`).click();
      await page.waitForTimeout(900);
      const gap = await page.locator(`#${slug}`).evaluate((el) => {
        const cover = el.querySelector(".lib-book__front")!.getBoundingClientRect();
        const after = el.nextElementSibling as HTMLElement;
        const sameRow = after.offsetTop === (el as HTMLElement).offsetTop;
        const limit = sameRow
          ? after.querySelector(".lib-book__spine")!.getBoundingClientRect().left
          : el.parentElement!.getBoundingClientRect().right;
        return limit - cover.right;
      });
      expect(gap, slug).toBeGreaterThanOrEqual(0);
    }
    expect(await tops()).toEqual(before);
  });

  test("a pill leaves only its collection, in step with the collection card", async ({ page }) => {
    await page.goto("/es/library/");
    const all = await page.locator("[data-lib-book]:visible").count();
    await page.locator('[data-lib-pills] [data-lib-filter="ml"]').click();
    await expect(page.locator("[data-lib-title]")).toHaveText("Machine Learning");
    await expect(page.locator('[data-lib-book]:not([data-lib-collection="ml"]):visible')).toHaveCount(0);
    await expect(page.locator('.lib-collection[data-lib-filter="ml"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator('[data-lib-pills] [data-lib-filter="all"]').click();
    await expect(page.locator("[data-lib-book]:visible")).toHaveCount(all);
  });

  test("on the home page a click shows the cover and the next one goes to the book", async ({ page }) => {
    await page.goto("/es/");
    const book = page.locator('#library a[href="/es/library/#sql"]');
    await book.locator(".lib-book__spine").click();
    await expect(book).toHaveClass(/is-turned/);
    await expect(page).toHaveURL("/es/");
    await book.locator(".lib-book__front").click();
    await expect(page).toHaveURL("/es/library/#sql");
  });

  test("the outline marks the section that was clicked, down to the last one", async ({ page, isMobile }) => {
    test.skip(isMobile, "The outline column only exists on wide screens");
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto(routes.es.find((r) => /^\/es\/library\/.+\/.+\/$/.test(r))!);
    const links = page.locator("[data-lib-outline-link]");
    const count = await links.count();
    for (const i of [1, count - 2, count - 1, 0]) {
      await links.nth(i).click();
      await page.waitForTimeout(1200);
      await expect(page.locator("[data-lib-outline-link][data-active]")).toHaveCount(1);
      await expect(links.nth(i)).toHaveAttribute("data-active", "");
    }
    await page.mouse.move(700, 500);
    await page.mouse.wheel(0, 200_000);
    await expect(links.nth(count - 1)).toHaveAttribute("data-active", "");
  });

  test("what scrolls sideways in a lesson can be scrolled with the keyboard", async ({ page, jsErrors }) => {
    // Whether a table or a line of code fits depends on the fonts of the machine; at this width none does.
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(routes.en.find((path) => /^\/library\/.+/.test(path))!);
    const boxes = await page.locator(".lib-prose :is(table, pre)").evaluateAll((els) =>
      els.map((el) => ({
        tag: el.tagName,
        scrolls: el.scrollWidth > el.clientWidth,
        focusable: (el as HTMLElement).tabIndex === 0,
      })),
    );
    expect(new Set(boxes.filter((b) => b.scrolls).map((b) => b.tag))).toEqual(new Set(["TABLE", "PRE"]));
    expect(boxes.filter((b) => b.scrolls !== b.focusable)).toEqual([]);
    void jsErrors;
  });

  test("search engines get only the Spanish copy of a lesson", async ({ page }) => {
    const lesson = routes.en.find((r) => /^\/library\/.+\/.+\/$/.test(r))!;
    await page.goto(lesson);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://dereckmendez.com/es${lesson}`);
    const sitemap = readdirSync("dist")
      .filter((f) => /^sitemap-\d+\.xml$/.test(f))
      .map((f) => readFileSync(`dist/${f}`, "utf8"))
      .join("");
    expect(sitemap).toContain(`dereckmendez.com/es${lesson}<`);
    expect(sitemap).not.toContain(`dereckmendez.com${lesson}<`);
  });

  test("only one book is turned at a time and Escape puts it back", async ({ page }) => {
    await page.goto("/es/library/");
    await page.locator("#sql .lib-book__spine").click();
    await page.locator("#docker .lib-book__spine").click();
    await expect(page.locator(".is-turned")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.locator(".is-turned")).toHaveCount(0);
  });
});
