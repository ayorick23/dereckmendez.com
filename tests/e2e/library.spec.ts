import { expect, test } from "./fixtures";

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

  test("only one book is turned at a time and Escape puts it back", async ({ page }) => {
    await page.goto("/es/library/");
    await page.locator("#sql .lib-book__spine").click();
    await page.locator("#docker .lib-book__spine").click();
    await expect(page.locator(".is-turned")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.locator(".is-turned")).toHaveCount(0);
  });
});
