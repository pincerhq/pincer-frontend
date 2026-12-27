/** The frame around the signed-in pages, in a real layout: heights, scrolling, and the menu's state. */
import { expect, test } from "@playwright/test";
import { loginAsOwner, mockBackend, openPlatformPage } from "./helpers";

test.beforeEach(async ({ page }) => {
  // The shared fixture carries only what telephony reads of the costs; the dashboard needs all of it or none.
  await mockBackend(page, { "/api/costs/today": null });
  await loginAsOwner(page);
});

for (const path of ["/dashboard", "/chat", "/tasks", "/integrations", "/company-brain", "/telephony"]) {
  test(`${path} is as high as the window; only the page scrolls`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.locator("main > *").first()).toBeAttached();
    const doc = await page.evaluate(() => ({
      high: document.documentElement.scrollHeight - window.innerHeight,
      wide: document.documentElement.scrollWidth - window.innerWidth,
    }));
    expect(doc.high).toBeLessThanOrEqual(0);
    expect(doc.wide).toBeLessThanOrEqual(0);
  });
}

test("the collapsed main menu survives navigation and a reload", async ({ page, isMobile }) => {
  test.skip(isMobile, "on a phone the menu is a drawer");
  await openPlatformPage(page);
  const main = page.locator("main");
  await page.getByRole("button", { name: "Hauptmenü einklappen" }).click();
  await expect.poll(async () => (await main.boundingBox())!.x).toBe(48);

  await page.getByRole("link", { name: "Aufgaben" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tasks" })).toBeVisible();
  expect((await main.boundingBox())!.x).toBe(48);

  await page.reload();
  await expect(page.getByRole("button", { name: "Hauptmenü ausklappen" })).toBeVisible();
  expect((await main.boundingBox())!.x).toBe(48);
});

test("a tablet-width window starts with the menu as icons", async ({ page, isMobile }) => {
  test.skip(isMobile);
  await page.setViewportSize({ width: 768, height: 900 });
  await openPlatformPage(page);
  expect((await page.locator("main").boundingBox())!.x).toBe(48);
});
