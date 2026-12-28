/** FE10 §1 Mobile — core routes at 390 × 844: no horizontal scroll, primary actions ≥ 44 px. */
import { devices, expect, test, type Page } from "@playwright/test";
import { FIXTURES, loginAsOwner, mockBackend } from "./helpers";

test.use({ ...devices["iPhone 12"], viewport: { width: 390, height: 844 } });

const CORE = [
  "/telephony",
  "/telephony/calls",
  "/telephony/calls/CA-1",
  "/telephony/calls/live",
  "/telephony/calls/ops",
  "/telephony/calls/pending-approval",
  "/telephony/messages",
  "/telephony/planned",
  "/telephony/policies",
  "/telephony/settings",
  "/telephony/threads/th-1",
];
const COMPANY = ["/company-brain", "/company-brain/memory", "/company-brain/documents", "/company-brain/sync"];

const NOW = Date.now();
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();
const THREAD = {
  thread_id: "th-1",
  subject: "Jahresabschluss 2025 und Rückfragen zum Steuerbescheid der Muster GmbH",
  status: "open",
  contact_name: "Erika Muster-Schwarzenberger",
  primary_number: "+4917112344521",
  language: "de",
  call_count: 2,
  created_at: at(-3000),
  updated_at: at(-30),
  rolling_summary: "Erster Anruf: Termin gewünscht.\nWartet auf Rückruf am Freitag wegen der fehlenden Unterlagen.",
  open_commitments: [{ who: "caller", what: "Unterlagen für den Jahresabschluss schicken", due: at(-600), status: "expired" }],
  calls: [{ call_sid: "CA-1", direction: "inbound", started_at: at(-30), ended_at: at(-28), thread_attach_kind: "origin", task_result: "Termin gebucht", outcome: "booked" }],
};
const APPROVAL = { approval_id: "ap-1", call_sid: "CA-live-1", tool_name: "google__create_event", summary: "Termin am Dienstag um 14:00 Uhr eintragen", args_preview: { title: "Jahresabschluss" }, expires_at: at(10), final_state: "" };
/** Long names and a filled list everywhere: an empty page fits any screen. */
const FILLED = {
  "/api/voice/config": { voice_turn_model: "fast", default_model: "standard", choices: [{ value: "fast", label: "Fast model" }, { value: "standard", label: "Standard model" }] },
  "/api/voice/threads": [THREAD],
  "/api/voice/threads/th-1": THREAD,
  "/api/voice/calls/CA-live-1": { ...(FIXTURES["/api/voice/calls/CA-1"] as object), call_sid: "CA-live-1", status: "active", ended_at: null },
  "/api/voice/contacts": [{ name: "Erika Muster-Schwarzenberger", phone_number: "+4917112344521", notes: "" }],
  "/api/voice/calls/scheduled": [{ id: 1, target_number: "+4917112344521", target_name: "Erika Muster-Schwarzenberger", purpose: "Rückruf wegen der fehlenden Unterlagen zum Jahresabschluss", next_run_at: at(90), created_at: at(-10) }],
  "/api/voice/do-not-call": [{ phone_number: "+4915112345678", reason: "Bat darum, nicht mehr angerufen zu werden", source: "call" }],
};

/**
 * Controls and headings that start or end outside the screen. The page's own
 * overflow does not show these: a panel that clips its content hides them.
 * What sits in a strip that scrolls sideways on purpose is left out.
 */
const offScreen = (page: Page) =>
  page.locator("main, [role=dialog]").locator("button, a, input, select, textarea, h1, h2, h3").evaluateAll((els) =>
    els
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1) return false;
        for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return false;
        return r.left < -1 || r.right > window.innerWidth + 1;
      })
      .map((el) => `${el.tagName} ${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}`),
  );

/** Fields iOS would zoom the page into: their text is smaller than 16 px. */
const zoomingFields = (page: Page) =>
  page.locator("input:not([type=checkbox], [type=radio], [type=file]), select, textarea").evaluateAll((els) =>
    els
      .filter((el) => el.getClientRects().length > 0 && parseFloat(getComputedStyle(el).fontSize) < 16)
      .map((el) => `${el.tagName} ${el.getAttribute("aria-label") ?? el.id}`),
  );

async function openFilled(page: Page, route: string, more: Record<string, unknown> = {}) {
  await mockBackend(page, { ...FILLED, ...more });
  await loginAsOwner(page);
  await page.goto(route);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
}

for (const route of [...CORE, ...COMPANY]) {
  test(`phone: ${route} keeps every control on the screen, and no field zooms`, async ({ page }) => {
    await openFilled(page, route);
    await page.waitForLoadState("networkidle").catch(() => {});
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(await offScreen(page)).toEqual([]);
    expect(await zoomingFields(page)).toEqual([]);
  });
}

test("phone: a message replaces the list, and the arrow brings the list back", async ({ page }) => {
  await openFilled(page, "/telephony/messages");
  const row = page.getByTestId("message-row").first();
  await row.tap();
  const message = page.getByTestId("message-drawer");
  await expect(message).toBeVisible();
  await expect(row).toBeHidden();
  expect((await message.boundingBox())!.width).toBe(390);
  await expect(page.getByTestId("message-call-back")).toBeInViewport({ ratio: 0.99 });
  expect(await offScreen(page)).toEqual([]);
  await page.getByRole("button", { name: "Close message" }).tap();
  await expect(message).toHaveCount(0);
  await expect(row).toBeFocused();
  await row.tap();
  await page.getByRole("button", { name: "Open call" }).tap();
  await expect(page).toHaveURL(/\/telephony\/calls\/CA-4$/);
});

test("phone: a call in the operations view opens its transcript over the whole screen", async ({ page }) => {
  await openFilled(page, "/telephony/calls/ops");
  await expect(page.getByTestId("thread-card")).toBeVisible();
  await page.getByRole("button", { name: "All calls", exact: true }).tap();
  await page.getByTestId("call-card").first().tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Ich hätte gern einen Termin.")).toBeVisible();
  expect(await dialog.boundingBox()).toMatchObject({ x: 0, y: 0, width: 390, height: 844 });
  expect(await offScreen(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Details", exact: true }).tap();
  await expect(dialog.getByText("Ich hätte gern einen Termin.")).toBeHidden();
  await expect(dialog.getByText("google__create_event").first()).toBeVisible();
  expect(await offScreen(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Close", exact: true }).tap();
  await expect(dialog).toHaveCount(0);
});

test("phone: a live call shows a waiting approval on both tabs", async ({ page }) => {
  await openFilled(page, "/telephony/calls/live", { "/api/voice/approvals": [APPROVAL] });
  await page.getByRole("button", { name: /Terminanfrage Jahresabschluss/ }).click();
  const dialog = page.getByTestId("live-call-modal");
  const approve = dialog.getByRole("button", { name: "Approve" });
  await expect(approve).toBeInViewport({ ratio: 0.99 });
  await dialog.getByRole("button", { name: "Details", exact: true }).tap();
  await expect(approve).toHaveCount(1);
  await expect(approve).toBeInViewport({ ratio: 0.99 });
  expect(await offScreen(page)).toEqual([]);
});

test("phone: the call form fills the screen and keeps its main action in view", async ({ page }) => {
  await openFilled(page, "/telephony/planned");
  await page.getByRole("button", { name: "New call" }).tap();
  const dialog = page.getByRole("dialog");
  const submit = dialog.getByRole("button", { name: "Call", exact: true });
  await expect(submit).toBeInViewport({ ratio: 0.99 });
  await dialog.getByRole("button", { name: "Kontakte", exact: true }).tap();
  await dialog.getByRole("button", { name: /Erika Muster/ }).tap();
  // Picking a contact fills the form and goes back to it.
  await expect(dialog.getByLabel("Number *")).toHaveValue("+4917112344521");
  await expect(submit).toBeInViewport({ ratio: 0.99 });
  expect(await offScreen(page)).toEqual([]);
});

test("phone: the call filters open in a sheet and count what they narrow", async ({ page }) => {
  await openFilled(page, "/telephony/calls");
  await expect(page.getByLabel("Nach Name suchen")).toBeVisible();
  await expect(page.getByRole("radio", { name: "30 Tage" })).toBeVisible();
  await expect(page.getByLabel("Ergebnis", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Filter", exact: true }).tap();
  await page.getByLabel("Ergebnis", { exact: true }).selectOption("booked");
  expect(await offScreen(page)).toEqual([]);
  await page.getByRole("button", { name: "Anrufe anzeigen" }).tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Filter, 1 aktiv" })).toBeVisible();
  await expect(page.locator("[data-result=failed]")).toHaveCount(0);
});

for (const route of CORE) {
  test(`phone: ${route} has no horizontal scroll and 44 px primary actions`, async ({ page }) => {
    await openFilled(page, route);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // primary actions: the view's own buttons and tabs (secondary chips excluded by size class).
    const targets = await page.locator("nav button, main button, main [role='tab'], main a[class*='min-h-11']").evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => { const r = e.getBoundingClientRect(); return { h: r.height, w: r.width, text: (e.textContent ?? "").trim().slice(0, 24) }; }).filter((t) => t.text.length > 0).slice(0, 12));
    expect(targets.length).toBeGreaterThan(0);
    for (const t of targets) expect(t.h, `${t.text} height`).toBeGreaterThanOrEqual(44);
  });
}

test("phone: reveal a masked number by touch", async ({ page }) => {
  await mockBackend(page);
  await loginAsOwner(page);
  await page.goto("/telephony/calls/CA-1");
  const reveal = page.getByLabel("Vollständige Nummer anzeigen").first();
  await reveal.tap();
  await expect(page.getByLabel("Nummer wieder verbergen").first()).toBeVisible();
});

test("phone: the memory editor has the width of the screen, below the keys", async ({ page }) => {
  await openFilled(page, "/company-brain/memory");
  expect((await page.getByLabel("Content").boundingBox())!.width).toBeGreaterThan(340);
});

test("phone: the profile keeps what was typed when the drawer behind it goes", async ({ page }) => {
  await openFilled(page, "/telephony");
  await page.getByRole("button", { name: "Menü öffnen" }).tap();
  await page.getByRole("button", { name: /Alice/ }).tap();
  await page.getByRole("button", { name: "Profil", exact: true }).tap();
  const field = page.locator("#profile-current-password");
  await field.fill("getippt");
  expect(await zoomingFields(page)).toEqual([]);
  // Turned on its side the phone is wide enough for the desktop menu: the drawer is gone.
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator("[data-account-block]")).toHaveCount(0);
  await expect(field).toHaveValue("getippt");
});

test("phone: the thread's menu opens on the screen, and so does what it leads to", async ({ page }) => {
  await openFilled(page, "/telephony/threads/th-1");
  await page.getByRole("button", { name: "Manage thread" }).tap();
  const menu = (await page.getByRole("menu").boundingBox())!;
  expect(menu.x).toBeGreaterThanOrEqual(0);
  expect(menu.x + menu.width).toBeLessThanOrEqual(390);
  await page.getByRole("menuitem", { name: "Assign a call…" }).tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Assign a call" })).toBeVisible();
  await dialog.getByLabel("Search calls").fill("x");
  await expect(dialog.getByLabel("Search calls")).toHaveValue("x");
});

test("phone: the live transcript is at the newest line after a look at the details", async ({ page }) => {
  const line = (i: number) => ({ speaker: i % 2 ? "caller" : "agent", text: `Zeile ${i}: Wir sprechen über den Jahresabschluss und die fehlenden Unterlagen.`, confidence: 1, state: "", timestamp: at(-5) });
  const call = { ...(FILLED["/api/voice/calls/CA-live-1"] as object), transcript: Array.from({ length: 30 }, (_, i) => line(i)) };
  await openFilled(page, "/telephony/calls/live", { "/api/voice/calls/CA-live-1": call });
  await page.getByRole("button", { name: /Terminanfrage Jahresabschluss/ }).click();
  const dialog = page.getByTestId("live-call-modal");
  await expect(dialog.getByText(/^Zeile 29:/)).toBeInViewport();
  await dialog.getByRole("button", { name: "Details", exact: true }).tap();
  // The server's next answers carry 20 more lines.
  call.transcript = Array.from({ length: 50 }, (_, i) => line(i));
  await expect(dialog.getByText(/^Zeile 49:/)).toBeAttached({ timeout: 15_000 });
  await dialog.getByRole("button", { name: "Verlauf", exact: true }).tap();
  await expect(dialog.getByText(/^Zeile 49:/)).toBeInViewport();

  // Someone reading further up stays where they are.
  await dialog.getByTestId("live-feed").evaluate((el) => el.scrollTo(0, 0));
  await expect(dialog.getByText(/^Zeile 0:/)).toBeInViewport();
  call.transcript = Array.from({ length: 60 }, (_, i) => line(i));
  await expect(dialog.getByText(/^Zeile 59:/)).toBeAttached({ timeout: 15_000 });
  await expect(dialog.getByText(/^Zeile 0:/)).toBeInViewport();
});

for (const { status, detail, field } of [
  { status: 422, detail: "Der Auftrag ist zu ungenau.", field: true },
  { status: 403, detail: "Diese Nummer möchte nicht angerufen werden.", field: false },
]) test(`phone: a call refused with ${status} shows its error, whichever tab is open`, async ({ page }) => {
  await openFilled(page, "/telephony/planned");
  let answer = () => {};
  const asked = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/voice/calls", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await asked;
    return route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ detail }) });
  });
  await page.getByRole("button", { name: "New call" }).tap();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Number *").fill("+4917112344521");
  await dialog.getByLabel("Purpose *").fill("Bitte einen Termin für die Besprechung des Jahresabschlusses in der nächsten Woche vereinbaren.");
  await dialog.getByRole("button", { name: "Kontakte", exact: true }).tap();
  // The main action is there beside the contacts, too; what comes of it shows in the form.
  await dialog.getByRole("button", { name: "Call", exact: true }).tap();
  await expect(dialog.getByLabel("Purpose *")).toBeVisible();
  await dialog.getByRole("button", { name: "Kontakte", exact: true }).tap();
  await expect(dialog.getByLabel("Purpose *")).toBeHidden();
  answer();
  await expect(dialog.getByText(detail).first()).toBeVisible();
  if (field) await expect(dialog.getByLabel("Purpose *")).toBeFocused();
});

test("phone: the operations view sorts its cards and counts its filters", async ({ page }) => {
  await openFilled(page, "/telephony/calls/ops");
  await page.getByRole("button", { name: "All calls", exact: true }).tap();
  const cards = page.getByTestId("call-card");
  await expect(cards).toHaveCount(3);
  await page.getByLabel("Sortieren nach").selectOption("duration");
  await expect(cards.first()).toContainText("5:00");
  await page.getByRole("button", { name: "Absteigend" }).tap();
  await expect(cards.last()).toContainText("5:00");
  await page.getByRole("button", { name: "Filter", exact: true }).tap();
  await page.getByRole("button", { name: "outbound", exact: true }).tap();
  await expect(cards).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Filter, 1 aktiv" })).toBeVisible();
  expect(await offScreen(page)).toEqual([]);
});
