/**
 * The chat History column (pincer-frontend#46): its own full-height column
 * beside the app sidebar, a scrollbar whenever it overflows, date groups,
 * a date filter, and a slide-over at phone width.
 *
 * The app runs in German here (playwright.config.ts), so the texts are German.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { E2E_USER, expectNoBlockingViolations, loginAsOwner, mockBackend } from "./helpers";

// Tue 22 Dec 2026, 09:30 in Europe/Berlin (the config's timezone).
const NOW = new Date("2026-12-22T09:30:00+01:00");
const DAY = 86_400_000;

type Seed = { id: string; title: string; daysAgo: number };

/** `count` chats, one every `step` days back from now, newest first. */
const chats = (count: number, step = 1): Seed[] =>
  Array.from({ length: count }, (_, i) => ({ id: `t${i}`, title: `Chat number ${i}`, daysAgo: i * step }));

/** Transcripts in this browser's store, written before the app first reads it. */
async function seed(page: Page, seeds: Seed[]) {
  const transcripts = seeds.map(({ id, title, daysAgo }) => {
    const at = new Date(NOW.getTime() - daysAgo * DAY - 60_000).toISOString();
    return {
      id,
      ownerId: E2E_USER.name,
      createdAt: at,
      updatedAt: at,
      conversationId: id,
      messages: [
        { id: `${id}-q`, role: "user", text: title, at },
        { id: `${id}-a`, role: "assistant", text: `Answer to ${title}`, at },
      ],
    };
  });
  await page.addInitScript((list: typeof transcripts) => {
    const open = indexedDB.open("pincer-chat");
    open.onupgradeneeded = () => {
      const store = open.result.createObjectStore("transcripts");
      for (const t of list) store.put(t, `${t.ownerId}/${t.id}`);
    };
    open.onsuccess = () => open.result.close();
  }, transcripts);
}

async function openChat(page: Page, seeds: Seed[]) {
  await page.clock.setFixedTime(NOW);
  await mockBackend(page, {
    "/api/costs/today": null,
    "/api/conversations": { conversations: [], limit: 50, offset: 0 },
  });
  await loginAsOwner(page);
  await seed(page, seeds);
  await page.goto("/chat");
}

const column = (page: Page) => page.getByRole("complementary", { name: "Chatverlauf" });
const scrollbar = (page: Page) => column(page).locator("[data-orientation='vertical']");

test.describe("desktop", () => {
  test.skip(({ isMobile }) => isMobile, "the column is hidden at phone width");

  test("a long list fills the column to the bottom and shows its scrollbar", async ({ page }) => {
    await openChat(page, chats(60));
    const aside = column(page);
    await expect(aside.getByRole("button", { name: "Chat number 1", exact: true })).toBeVisible();

    const box = (await aside.boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(Math.round(box.y + box.height)).toBe(viewport.height);
    expect(Math.round(box.y)).toBe(0);

    // Visible without hovering the list.
    await page.mouse.move(viewport.width - 5, viewport.height - 5);
    await expect(scrollbar(page).first()).toBeVisible();

    const last = aside.getByRole("button", { name: "Chat number 59", exact: true });
    await last.scrollIntoViewIfNeeded();
    await last.click();
    await expect(page.getByRole("main").getByText("Answer to Chat number 59")).toBeVisible();
  });

  test("a short list has no scrollbar", async ({ page }) => {
    await openChat(page, chats(2));
    await expect(column(page).getByRole("button", { name: "Chat number 1", exact: true })).toBeVisible();
    await expect(scrollbar(page)).toHaveCount(0);
  });

  test("sits beside the left menu, stays when the menu collapses, and is gone from the menu", async ({ page }) => {
    await openChat(page, chats(3));
    const aside = column(page);
    await expect(aside).toBeVisible();
    await expect(page.locator("[data-sidebar='sidebar']").getByText("Verlauf")).toHaveCount(0);

    const menu = (await page.locator("[data-sidebar='sidebar']").boundingBox())!;
    expect((await aside.boundingBox())!.x).toBeGreaterThanOrEqual(Math.floor(menu.x + menu.width) - 1);

    await page.getByRole("button", { name: "Hauptmenü einklappen" }).click();
    await expect(page.locator("[data-state='collapsed']").first()).toBeAttached();
    await expect(aside).toBeVisible();
  });

  test("a short window keeps the column to the window and scrolls it", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 420 });
    await openChat(page, chats(30));
    const aside = column(page);
    await expect(aside.getByRole("button", { name: "Chat number 1", exact: true })).toBeVisible();
    const box = (await aside.boundingBox())!;
    expect(Math.round(box.y + box.height)).toBe(420);
    await expect(scrollbar(page).first()).toBeVisible();
  });

  test("groups chats by date", async ({ page }) => {
    // The newest one is the live chat, pinned as "Aktueller Chat" above the groups.
    await openChat(page, [
      { id: "live", title: "Live chat", daysAgo: 0 },
      { id: "t1", title: "Chat number 1", daysAgo: 0 },
      { id: "t2", title: "Chat number 2", daysAgo: 3 },
      { id: "t3", title: "Chat number 3", daysAgo: 9 },
    ]);
    const aside = column(page);
    const groups = aside.getByRole("region");
    await expect(groups).toHaveCount(3);
    await expect(groups.nth(0)).toHaveAccessibleName("Heute");
    await expect(groups.nth(1)).toHaveAccessibleName("Letzte Woche");
    await expect(groups.nth(2)).toHaveAccessibleName("Älter");
    await expect(groups.nth(2).getByRole("button")).toHaveText(["Chat number 3"]);
  });

  test("filters by date with the keyboard, and clears", async ({ page }) => {
    await openChat(page, chats(20, 2));
    const aside = column(page);
    await expect(aside.getByRole("button", { name: "Chat number 19", exact: true })).toBeVisible();

    await aside.getByRole("button", { name: "Nach Datum filtern" }).focus();
    await page.keyboard.press("Enter");
    const lastWeek = page.getByRole("button", { name: "Letzte Woche", exact: true });
    await expect(lastWeek).toBeVisible();
    await lastWeek.focus();
    await page.keyboard.press("Enter");

    // 0, 2, 4 and 6 days ago are within the last 7 days.
    await expect(aside.getByRole("button", { name: /^Chat number / })).toHaveCount(3);
    await expect(aside.getByRole("button", { name: "Chat number 4", exact: true })).toHaveCount(0);
    await expect(aside.getByRole("button", { name: "Aktueller Chat" })).toBeVisible();

    await aside.getByRole("button", { name: "Filter entfernen: Letzte Woche" }).click();
    await expect(aside.getByRole("button", { name: /^Chat number / })).toHaveCount(19);
  });

  for (const scheme of ["light", "dark"] as const) {
    test(`axe passes with the date picker open, in ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await openChat(page, chats(12));
      await column(page).getByRole("button", { name: "Nach Datum filtern" }).click();
      await page.getByRole("button", { name: "Zeitraum", exact: true }).click();
      await expect(page.getByRole("grid")).toBeVisible();
      expectNoBlockingViolations(await new AxeBuilder({ page }).analyze());
    });
  }
});

test.describe("phone", () => {
  test.skip(({ isMobile }) => !isMobile, "phone width only");

  test("History opens as a slide-over and closes once a chat is picked", async ({ page }) => {
    await openChat(page, chats(5));
    await expect(column(page)).toBeHidden();

    await page.getByRole("button", { name: "Chatverlauf" }).click();
    const sheet = page.getByRole("dialog", { name: "Chatverlauf" });
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "Chat number 3", exact: true }).click();

    await expect(sheet).toBeHidden();
    await expect(page.getByRole("main").getByText("Answer to Chat number 3")).toBeVisible();
  });
});
