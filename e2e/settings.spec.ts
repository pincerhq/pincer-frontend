/**
 * Part 1, "Meine Einstellungen": opened from the user menu, it shows the
 * identity's Email section, badged while the mailbox is incomplete, and saves
 * the mailbox through `PATCH /api/me/settings/tools.email`. The open panel
 * has no serious or critical axe violations.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { EMPTY_MAILBOX, missingOf, type MailboxField } from "../src/test/settings/fixtures/mailbox";
import { APP_FALLBACK, appViewOf, applyAppPatch, emptyAppStore } from "../src/test/settings/fixtures/appScope";
import { ADMIN_ME, expectNoBlockingViolations, loginAsOwner, mockBackend, openPlatformPage } from "./helpers";

const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const WHATSAPP = "/api/settings/channels/whatsapp";
const QR_CODE = {
  status: 404,
  message: "Not authorized",
  code: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  ttl: 57,
};

/**
 * A stateful `tools.email` for the user scope: it starts with a mailbox that
 * has a username but no password, and applies each PATCH to it. Registered
 * after `mockBackend`, so it answers first. Returns the PATCH bodies sent.
 */
async function mailboxBackend(page: Page) {
  const patches: unknown[] = [];
  const primary: Record<string, MailboxField> = { ...EMPTY_MAILBOX, username: { value: "alice", source: "user" } };
  const view = () => ({
    namespace: "tools.email",
    values: { accounts: { primary } },
    inherited: { accounts: { primary: EMPTY_MAILBOX } },
    missing: missingOf(primary),
  });
  await page.route(
    (url) => url.pathname === "/api/me/settings/tools.email",
    async (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      if (request.method() === "PATCH") {
        const body = request.postDataJSON() as { accounts: { primary: Record<string, unknown> } };
        patches.push(body);
        for (const [field, value] of Object.entries(body.accounts.primary)) {
          primary[field] = field === "password" ? { value: { set: true }, source: "user" } : { value, source: "user" };
        }
      }
      return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(view()) });
    },
  );
  return patches;
}

/** The mailbox password: a password input has no role to find it by. */
const password = (panel: Locator) => panel.locator('input[name="accounts.primary.password"]');

/** From the user menu at the foot of the main menu; on a phone that is in the drawer. */
async function openMySettings(page: Page, isMobile: boolean) {
  await page.goto("/telephony");
  await page.getByRole("heading").first().waitFor();
  if (isMobile) await page.getByRole("button", { name: "Menü öffnen" }).click();
  await page.getByRole("button", { name: /Alice/ }).click();
  await page.getByRole(isMobile ? "button" : "menuitem", { name: "Meine Einstellungen" }).click();
  const panel = page.getByRole("dialog", { name: "Meine Einstellungen" });
  await expect(panel).toBeVisible();
  return panel;
}

test("a user completes their mailbox in Meine Einstellungen", async ({ page, isMobile }) => {
  await mockBackend(page);
  const patches = await mailboxBackend(page);
  await loginAsOwner(page);

  const panel = await openMySettings(page, isMobile);
  await expect(panel.getByRole("button", { name: /E-Mail/ })).toHaveAttribute("aria-expanded", "true");
  await expect(panel.getByText("Einrichtung nötig")).toBeVisible();
  // The company server is what the mailbox uses until it sets its own.
  await expect(panel.getByRole("textbox", { name: "IMAP-Server", exact: true })).toHaveAttribute("placeholder", "imap.example.com");

  await password(panel).fill("hunter2");
  await panel.getByRole("button", { name: "Speichern" }).click();

  // The toast can be in the page twice while one replaces another.
  await expect(page.getByText("E-Mail gespeichert.").first()).toBeVisible();
  await expect(panel.getByText("Einrichtung nötig")).toBeHidden();
  await expect(password(panel)).toHaveValue("");
  await expect(password(panel)).toHaveAttribute("placeholder", "Gespeichert – zum Ersetzen eingeben");
  expect(patches).toEqual([{ accounts: { primary: { password: "hunter2" } } }]);
});

test("an override without a query string answers the settings schema too", async ({ page, isMobile }) => {
  await mockBackend(page, { "/api/settings/schema": { type: "object", properties: {} } });
  await loginAsOwner(page);
  const panel = await openMySettings(page, isMobile);
  await expect(panel.getByText("Für Sie gibt es noch nichts einzurichten.")).toBeVisible();
});

test("axe: no serious or critical violations in Meine Einstellungen", async ({ page, isMobile }) => {
  await mockBackend(page);
  await mailboxBackend(page);
  await loginAsOwner(page);
  await openMySettings(page, isMobile);
  await page.getByRole("dialog").getByRole("textbox", { name: "Benutzername", exact: true }).waitFor();
  expectNoBlockingViolations(await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).include('[role="dialog"]').analyze());
});

/**
 * Part 2, the admin's application settings page (`/settings`): its link
 * right after Integrations, visible to admins only; saving, resetting and
 * the system-mailbox switch; a non-admin is sent to the dashboard.
 */

/**
 * A stateful app scope for `system.mail` and `tools.email`: each PATCH is
 * applied, `null` falls back to the default. Returns the PATCH bodies by
 * namespace.
 */
async function appSettingsBackend(page: Page) {
  const store = emptyAppStore();
  const patches: Record<string, unknown[]> = Object.fromEntries(Object.keys(APP_FALLBACK).map((ns) => [ns, []]));
  await page.route(
    (url) => url.pathname.startsWith("/api/settings/app/"),
    async (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      const ns = new URL(request.url()).pathname.slice("/api/settings/app/".length);
      if (!APP_FALLBACK[ns]) return route.fulfill({ status: 404, headers: cors });
      if (request.method() === "PATCH") {
        const body = request.postDataJSON() as Record<string, unknown>;
        patches[ns].push(body);
        applyAppPatch(store, ns, body);
      }
      return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(appViewOf(store, ns)) });
    },
  );
  return patches;
}

/** The platform sidebar: a sheet behind "Menü öffnen" on a phone. */
async function platformNav(page: Page, isMobile: boolean) {
  if (isMobile) {
    await page.getByRole("button", { name: "Menü öffnen" }).click();
    return page.getByRole("dialog");
  }
  return page.locator('[data-sidebar="sidebar"]');
}

test("an admin opens Settings right after Integrations and changes the application settings", async ({ page, isMobile }) => {
  await mockBackend(page, { "/api/identity/me": ADMIN_ME });
  const patches = await appSettingsBackend(page);
  await loginAsOwner(page);
  await openPlatformPage(page);

  const nav = await platformNav(page, isMobile);
  // The link appears once `/api/identity/me` has answered; the list below does not wait for it.
  const settings = nav.getByRole("link", { name: "Einstellungen", exact: true });
  await expect(settings).toBeVisible();
  const links = await nav.getByRole("link").allTextContents();
  const integrations = links.findIndex((l) => l.trim() === "Integrationen");
  expect(links[integrations + 1]?.trim()).toBe("Einstellungen");
  await settings.click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { level: 1, name: "Einstellungen" })).toBeVisible();

  const mail = page.locator('[data-namespace="system.mail"]');
  await mail.getByRole("textbox", { name: /^SMTP-Server/ }).fill("smtp.example.com");
  await mail.getByRole("button", { name: "Speichern" }).click();
  // The toast can be in the page twice while one replaces another.
  await expect(page.getByText("System-E-Mail gespeichert.").first()).toBeVisible();
  await expect(mail.getByText("Hier gesetzt")).toBeVisible();

  await mail.getByRole("button", { name: "SMTP-Server zurücksetzen" }).click();
  await mail.getByRole("button", { name: "Speichern" }).click();
  await expect(mail.getByText("Hier gesetzt")).toBeHidden();

  const tools = page.locator('[data-namespace="tools.email"]');
  const toggle = tools.getByRole("switch", { name: "System-Postfach als Ersatz verwenden" });
  await toggle.click();
  await tools.getByRole("button", { name: "Speichern" }).click();
  await expect(tools.getByText("Hier gesetzt")).toBeVisible();
  await expect(toggle).toBeChecked();

  expect(patches["system.mail"]).toEqual([{ smtp_host: "smtp.example.com" }, { smtp_host: null }]);
  expect(patches["tools.email"]).toEqual([{ use_system_mailbox: true }]);
});

test("an admin links WhatsApp above the email settings", async ({ page, isMobile }) => {
  await mockBackend(page, { "/api/identity/me": ADMIN_ME });
  await appSettingsBackend(page);
  let scanned = false;
  await page.route(
    (url) => url.pathname === WHATSAPP,
    (route) => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      const body = scanned ? { status: 200, message: "ok", code: null, ttl: null } : QR_CODE;
      return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
    },
  );
  await loginAsOwner(page);
  await page.goto("/settings");

  const card = page.getByRole("region", { name: "WhatsApp" });
  const code = card.getByRole("img", { name: "WhatsApp-QR-Code" });
  await expect(code).toBeVisible();
  await expect(card.getByText(/^Neuer Code in \d+ s$/)).toBeVisible();
  const mail = page.locator('[data-namespace="system.mail"]');
  await expect(mail).toBeVisible();
  expect((await card.boundingBox())!.y).toBeLessThan((await mail.boundingBox())!.y);

  // Beside the code, or below it on a phone.
  const codeBox = (await code.boundingBox())!;
  const steps = (await card.getByRole("list").boundingBox())!;
  if (isMobile) expect(steps.y).toBeGreaterThan(codeBox.y + codeBox.height);
  else expect(steps.x).toBeGreaterThan(codeBox.x + codeBox.width);

  scanned = true;
  await expect(card.getByText("Verknüpft", { exact: true })).toBeVisible();
  await expect(code).toBeHidden();
});

test("a long word in the WhatsApp error wraps inside the card", async ({ page }) => {
  await mockBackend(page, { "/api/identity/me": ADMIN_ME });
  await appSettingsBackend(page);
  const detail = `Could not reach https://${"longhostname".repeat(12)}.example.com`;
  await page.route(
    (url) => url.pathname === WHATSAPP,
    (route) =>
      route.request().method() === "OPTIONS"
        ? route.fulfill({ status: 204, headers: cors })
        : route.fulfill({ status: 503, contentType: "application/json", headers: cors, body: JSON.stringify({ detail }) }),
  );
  await loginAsOwner(page);
  await page.goto("/settings");

  const card = page.getByRole("region", { name: "WhatsApp" });
  const alert = card.getByRole("alert");
  await expect(alert).toHaveText(detail);
  const cardBox = (await card.boundingBox())!;
  const alertBox = (await alert.boundingBox())!;
  expect(alertBox.x + alertBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);
  expect(await alert.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});

test("a non-admin has no Settings link and is sent from /settings to the dashboard", async ({ page, isMobile }) => {
  await mockBackend(page);
  await loginAsOwner(page);
  await openPlatformPage(page);
  const nav = await platformNav(page, isMobile);
  await expect(nav.getByRole("link", { name: "Integrationen" })).toBeVisible();
  // The display name comes from `/api/identity/me`: from here on the admin flag is known, not pending.
  await expect(nav.getByRole("button", { name: /Alice Owner/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Einstellungen", exact: true })).toHaveCount(0);

  await page.goto("/settings");
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("the retry button looks disabled while the admin check runs again", async ({ page }) => {
  await mockBackend(page);
  await loginAsOwner(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let retrying = false;
  await page.route(
    (url) => url.pathname === "/api/identity/me",
    async (route) => {
      if (retrying) await held;
      await route.fulfill({ status: 503, headers: cors });
    },
  );
  await page.goto("/settings");
  const retry = page.getByRole("button", { name: "Erneut versuchen" });
  await expect(retry).toHaveCSS("opacity", "1");

  retrying = true;
  await retry.click();
  await expect(retry).toHaveAttribute("aria-disabled", "true");
  await expect(retry).toHaveCSS("opacity", "0.35");

  release();
  await expect(retry).toHaveCSS("opacity", "1");
});

test("axe: no serious or critical violations on /settings", async ({ page }) => {
  await mockBackend(page, { "/api/identity/me": ADMIN_ME, [WHATSAPP]: QR_CODE });
  await appSettingsBackend(page);
  await loginAsOwner(page);
  await page.goto("/settings");
  await page.locator('[data-namespace="tools.email"]').getByRole("switch").first().waitFor();
  await page.getByRole("img", { name: "WhatsApp-QR-Code" }).waitFor();
  // The platform sidebar is excluded as in a11y.spec.ts (its unlabeled bell is a known ask).
  expectNoBlockingViolations(await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).exclude('[data-sidebar="sidebar"]').analyze());
});
