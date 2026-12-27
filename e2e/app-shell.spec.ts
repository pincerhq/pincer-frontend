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

test("the phone's user menu grows over the main menu, as wide as the drawer, and closes again", async ({ page, isMobile }) => {
  test.skip(!isMobile, "from 768 px up it is a pop-up");
  await openPlatformPage(page);
  await page.getByRole("button", { name: "Menü öffnen" }).tap();
  const drawer = page.getByRole("dialog");
  await expect.poll(async () => (await drawer.boundingBox())!.x).toBe(0);
  const block = drawer.locator("[data-account-block]");
  const user = drawer.getByRole("button", { name: /Alice/ });
  const profile = drawer.getByRole("button", { name: "Profil" });
  const nav = drawer.getByRole("navigation", { name: "Hauptmenü" });
  const box = async (l: typeof block) => (await l.boundingBox())!;
  const closed = await box(block);
  const button = await box(user);
  const menu = await box(nav);

  await user.tap();
  await expect(profile).toBeFocused();
  // Every action is in view inside the block once it has grown.
  await expect.poll(async () => (await box(drawer.getByRole("button", { name: "Abmelden" }))).y + 44).toBeLessThanOrEqual(button.y);
  let height = 0;
  await expect.poll(async () => { const last = height; height = (await box(block)).height; return height - last; }).toBe(0);
  const open = await box(block);
  const inner = await drawer.evaluate((d) => d.clientWidth);
  expect(open.width).toBe(inner);
  expect(open.y).toBeLessThan(menu.y + menu.height);
  expect(open.y + open.height).toBe(closed.y + closed.height);
  expect((await box(user)).y).toBe(button.y);
  expect(await box(nav)).toEqual(menu);
  for (const name of ["Profil", "Meine Einstellungen"]) await expect(drawer.getByRole("button", { name })).toBeInViewport();
  for (const name of ["Deutsch", "Englisch", "Hell", "Dunkel", "System"]) await expect(drawer.getByRole("radio", { name })).toBeInViewport();
  expectNoBlockingViolations(await new AxeBuilder({ page }).include("[role=dialog]").analyze());

  await user.tap();
  await expect(profile).toBeHidden();
  await expect.poll(async () => (await box(block)).height).toBe(closed.height);
  await expect(drawer).toBeVisible();
});

test("on a short phone screen the user menu scrolls inside its block", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.setViewportSize({ width: 667, height: 320 });
  await openPlatformPage(page);
  await page.getByRole("button", { name: "Menü öffnen" }).tap();
  const drawer = page.getByRole("dialog");
  await drawer.getByRole("button", { name: /Alice/ }).tap();
  await expect(drawer.getByText("Ihr Konto")).toBeInViewport({ ratio: 1 });
  await drawer.getByRole("button", { name: "Abmelden" }).scrollIntoViewIfNeeded();
  await expect(drawer.getByRole("button", { name: "Abmelden" })).toBeInViewport({ ratio: 1 });
  await expect(drawer.getByRole("button", { name: /Alice/ })).toBeInViewport({ ratio: 1 });
});

test("collapsed, the user button is a circle around the whole avatar, centred in the menu", async ({ page, isMobile }) => {
  test.skip(isMobile, "on a phone the menu is a drawer");
  await openPlatformPage(page);
  await page.getByRole("button", { name: "Hauptmenü einklappen" }).click();
  await expect.poll(async () => (await page.locator("main").boundingBox())!.x).toBe(48);
  const user = page.getByRole("button", { name: /Alice/ });
  const { button, avatar, radius } = await user.evaluate((b) => {
    const box = (e: Element) => { const { x, y, width, height } = e.getBoundingClientRect(); return { x, y, width, height }; };
    return { button: box(b), avatar: box(b.firstElementChild!), radius: parseFloat(getComputedStyle(b).borderRadius) };
  });
  expect(button.width).toBe(button.height);
  expect(radius).toBeGreaterThanOrEqual(button.width / 2);
  expect(avatar.width).toBe(avatar.height);
  expect(avatar.x).toBeGreaterThanOrEqual(button.x);
  expect(avatar.x + avatar.width).toBeLessThanOrEqual(button.x + button.width);
  expect(Math.abs(button.x + button.width / 2 - 24)).toBeLessThanOrEqual(1);
  await user.click();
  await expect(page.getByRole("menuitem", { name: "Abmelden" })).toBeVisible();
});

test("call cards beside two menus show what needs you, and can be sorted", async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto("/telephony/calls");
  const cards = page.locator("main ul > li > button");
  await expect(cards).toHaveCount(3);
  await expect(cards.getByLabel("Braucht Sie").first()).toBeVisible();
  await expect(cards.getByLabel("Termin").first()).toBeVisible();
  await page.getByLabel("Sortieren nach").selectOption({ label: "Dauer" });
  await expect(cards.first()).toContainText("5:00");
  await page.getByRole("button", { name: "Absteigend" }).click();
  await expect(cards.last()).toContainText("5:00");
});

test("the content of section pages has one greatest width", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone is narrower than that");
  await page.setViewportSize({ width: 1920, height: 1000 });
  const widths = new Map<string, number>();
  for (const route of ["/telephony", "/telephony/calls", "/telephony/calls/CA-1", "/telephony/calls/live", "/telephony/calls/pending-approval", "/telephony/planned", "/telephony/policies", "/telephony/settings", "/company-brain", "/company-brain/documents", "/company-brain/sync"]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const body = page.locator("main div.max-w-6xl").last();
    await expect(body, route).toBeVisible();
    widths.set(route, (await body.boundingBox())!.width);
  }
  expect([...new Set(widths.values())], JSON.stringify([...widths])).toEqual([1152]);
});
