import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

type Sent = [name: string, data: Record<string, string>];

test.beforeEach(async ({ page }) => {
  // Stands in for Umami: keeps what the site would send.
  await page.addInitScript(() => {
    const sent: unknown[] = [];
    Object.assign(window, { sent, umami: { track: (...event: unknown[]) => sent.push(event) } });
  });
});

const sent = (page: Page) => page.evaluate(() => (window as unknown as { sent: Sent[] }).sent);

test.describe("analytics", () => {
  test("a section counts once it is read, and a click tells what was used", async ({ page, jsErrors }) => {
    await page.addInitScript(() => localStorage.setItem("lang", "en"));
    await page.goto("/");
    await page.locator("#tools").evaluate((el) => el.scrollIntoView({ block: "center" }));
    await expect.poll(() => sent(page)).toContainEqual(["Sección vista", { seccion: "tools" }]);
    // Last: filtering makes the section shorter and moves another one to the middle of the screen.
    await page.locator("[data-tools-filter-btn]").nth(1).click();
    const names = (await sent(page)).map(([name]) => name);
    expect(names.filter((name) => name === "Filtro de herramientas")).toHaveLength(1);
    void jsErrors;
  });

  test("clicks are still counted once after moving to another page", async ({ page, isMobile, jsErrors }) => {
    test.skip(isMobile, "The CV button of the bar is the same code on a phone");
    await page.addInitScript(() => localStorage.setItem("lang", "en"));
    await page.goto("/about/");
    await page.locator("main a[href='/']").first().click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#contact")).toBeAttached();
    await page.locator("#contact a[href*='linkedin.com']").evaluate((el) => el.removeAttribute("target"));
    await page.route(/linkedin\.com/, (route) => route.abort());
    await page.evaluate(() => document.addEventListener("click", (e) => e.preventDefault()));
    await page.locator("#contact a[href*='linkedin.com']").click();
    const contacts = (await sent(page)).filter(([name]) => name === "Contacto");
    expect(contacts).toEqual([["Contacto", { canal: "linkedin" }]]);
    void jsErrors;
  });

  test("on About it tells the character mode and the certificate that was enlarged", async ({ page, jsErrors }) => {
    await page.addInitScript(() => localStorage.setItem("lang", "en"));
    await page.goto("/about/");
    const third = page.locator("[data-cert]").nth(2);
    await third.scrollIntoViewIfNeeded();
    // Behind: it only comes to the front.
    await third.locator("button").click({ position: { x: 60, y: 4 } });
    await expect(page.locator("[data-certs-index]")).toHaveText("03");
    await third.locator("button").click();
    await page.locator("[data-certs-close]").click();
    const mode = page.locator("[data-persona-mode]").nth(1);
    await mode.click();
    expect(await sent(page)).toEqual([
      ["Diploma ampliado", { id: await third.getAttribute("data-cert") }],
      ["Personaje", { modo: await mode.getAttribute("data-persona-mode") }],
    ]);
    void jsErrors;
  });

  test("a slow Umami doesn't hold up the page", async ({ page, jsErrors }) => {
    let requests = 0;
    // Never answers.
    await page.route(/^https:\/\/cloud\.umami\.is\//, () => void requests++);
    await page.addInitScript(() => {
      localStorage.setItem("lang", "en");
      document.addEventListener("astro:page-load", () => Object.assign(window, { ready: true }));
    });
    await page.goto("/", { waitUntil: "commit" });
    await expect.poll(() => requests).toBe(1);
    await expect.poll(() => page.evaluate(() => "ready" in window)).toBe(true);
    void jsErrors;
  });

  test("the jump to Spanish keeps where the visit comes from", async ({ page, jsErrors }) => {
    await page.addInitScript(() => localStorage.setItem("lang", "es"));
    await page.goto("/?utm_source=linkedin");
    await expect(page).toHaveURL(/\/es\/\?utm_source=linkedin$/);
    void jsErrors;
  });
});
