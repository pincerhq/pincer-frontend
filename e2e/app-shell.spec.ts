/** The frame around the signed-in pages, in a real layout: heights, scrolling, and the menu's state. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { expectNoBlockingViolations, loginAsOwner, mockBackend, openPlatformPage } from "./helpers";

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
  await expect(page.getByRole("heading", { level: 1, name: "Aufgaben" })).toBeVisible();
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

test("a section's page has the whole width on a phone, and 480 px beside its submenu on a tablet", async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 768, height: 900 });
  await page.goto("/company-brain");
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Unternehmen" })).toHaveCount(isMobile ? 0 : 1);
  const width = await heading.evaluate((h) => h.closest(".flex-1")!.getBoundingClientRect().width);
  expect(width).toBe(isMobile ? page.viewportSize()!.width : 480);
});

test("the phone menu has no serious axe violations on either level", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.goto("/telephony");
  await page.getByRole("button", { name: "Menü öffnen" }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer.getByRole("link", { name: "Anrufe", exact: true })).toBeVisible();
  // Contrast is read from the screen: let the drawer finish sliding in.
  await expect.poll(async () => (await drawer.boundingBox())!.x).toBe(0);
  expectNoBlockingViolations(await new AxeBuilder({ page }).include("[role=dialog]").analyze());
  await drawer.getByRole("button", { name: "Zurück zum Hauptmenü" }).click();
  await expect.poll(async () => (await drawer.getByRole("navigation", { name: "Hauptmenü" }).boundingBox())!.x).toBe(0);
  expectNoBlockingViolations(await new AxeBuilder({ page }).include("[role=dialog]").analyze());
});

const TITLES: Array<[string, string]> = [
  ["/telephony", "Übersicht"],
  ["/telephony/calls", "Anrufe"],
  ["/telephony/messages", "Nachrichten"],
  ["/telephony/calls/live", "Live"],
  ["/telephony/calls/pending-approval", "Freigaben"],
  ["/telephony/planned", "Geplant"],
  ["/telephony/calls/ops", "Betriebsansicht Anrufe"],
  ["/telephony/policies", "Richtlinien"],
  ["/telephony/settings", "Erweiterte Einstellungen"],
  ["/company-brain", "Suche"],
  ["/company-brain/memory", "Wissen"],
  ["/company-brain/documents", "Dokumente"],
  ["/company-brain/sync", "Synchronisierung"],
];

test("every page of a section has one title, named like its menu entry and set the same way", async ({ page }) => {
  const places = new Set<string>();
  for (const [route, title] of TITLES) {
    await page.goto(route);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading, route).toHaveText(title);
    places.add(await heading.evaluate((h) => `${h.getBoundingClientRect().x} ${getComputedStyle(h).fontSize}`));
  }
  expect([...places]).toHaveLength(1);
});
