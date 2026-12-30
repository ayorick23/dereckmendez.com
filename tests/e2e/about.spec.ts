import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("lang", "en"));
  await page.goto("/about/");
});

const panel = (page: Page) => page.locator("[data-cert-panel]:visible");

test.describe("certificates", () => {
  test("the arrows move the row and its details, looping past the ends", async ({ page, jsErrors }) => {
    const index = page.locator("[data-certs-index]");
    const total = await page.locator("[data-cert]").count();
    const first = await panel(page).getAttribute("data-cert-panel");

    await page.locator("[data-certs-step='1']").click();
    await expect(index).toHaveText("02");
    await expect(panel(page)).toHaveCount(1);
    await expect(panel(page)).not.toHaveAttribute("data-cert-panel", first!);

    await page.locator("[data-certs-step='-1']").click();
    await expect(index).toHaveText("01");
    await page.locator("[data-certs-step='-1']").click();
    await expect(index).toHaveText(String(total));
    void jsErrors;
  });

  test("a click on a card behind brings it, and on the front one enlarges it", async ({ page, jsErrors }) => {
    const third = page.locator("[data-cert]").nth(2);
    await third.scrollIntoViewIfNeeded();
    // Only the top edge of a card behind is in sight.
    await third.locator("button").click({ position: { x: 60, y: 4 } });
    await expect(page.locator("[data-certs-index]")).toHaveText("03");
    await expect(panel(page)).toHaveAttribute("data-cert-panel", (await third.getAttribute("data-cert"))!);

    const dialog = page.locator("[data-certs-dialog]");
    await third.locator("button").click();
    await expect(dialog).toBeVisible();
    await page.locator("[data-certs-close]").click();
    await expect(dialog).toBeHidden();
    void jsErrors;
  });

  test("the wheel scrolls the page, not the certificates", async ({ page, isMobile, jsErrors }) => {
    test.skip(isMobile, "There is no wheel on a phone");
    await page.locator("[data-cert]").first().hover();
    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 200);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
    await expect(page.locator("[data-certs-index]")).toHaveText("01");
    void jsErrors;
  });
});

test("choosing an interest shows its text, with the mouse or the arrow keys", async ({ page, jsErrors }) => {
  const modes = page.locator("[data-persona-mode]");
  const text = page.locator("[data-persona-text]:visible");
  await modes.nth(1).click();
  await expect(modes.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(text).toHaveCount(1);
  await expect(text).toHaveAttribute("data-persona-text", (await modes.nth(1).getAttribute("data-persona-mode"))!);

  await modes.nth(1).press("ArrowRight");
  await expect(modes.nth(2)).toBeFocused();
  await expect(modes.nth(2)).toHaveAttribute("aria-pressed", "true");
  await expect(modes.nth(1)).toHaveAttribute("aria-pressed", "false");
  void jsErrors;
});
