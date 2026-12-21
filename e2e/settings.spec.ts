/**
 * "Meine Einstellungen": opened from the telephony user menu (the "Mehr"
 * sheet on a phone), it shows the
 * identity's Email section, badged while the mailbox is incomplete, and saves
 * the mailbox through `PATCH /api/me/settings/tools.email`. The open panel
 * has no serious or critical axe violations.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { EMPTY_MAILBOX, missingOf, type MailboxField } from "../src/test/settings/fixtures/mailbox";
import { loginAsOwner, mockBackend } from "./helpers";

const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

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

/** From the rail's user menu on desktop; from the "Mehr" sheet on a phone. */
async function openMySettings(page: Page, isMobile: boolean) {
  await page.goto("/telephony");
  await page.getByRole("heading").first().waitFor();
  if (isMobile) {
    await page.getByRole("button", { name: "Mehr" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Meine Einstellungen" }).click();
  } else {
    await page.getByRole("button", { name: "Konto und Sprache" }).click();
    await page.getByRole("menuitem", { name: "Meine Einstellungen" }).click();
  }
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

  await expect(page.getByText("E-Mail gespeichert.")).toBeVisible();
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
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).include('[role="dialog"]').analyze();
  const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(blocking, JSON.stringify(blocking.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.html) })), null, 2)).toEqual([]);
});
