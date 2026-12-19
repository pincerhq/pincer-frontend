/**
 * "My settings" sits right under Profile in every user menu — the platform
 * sidebar, the telephony rail and the telephony "More" sheet on phones — and
 * opens the user settings panel.
 */
import type { ReactNode } from "react";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/dashboard/AppSidebar";
import { UserMenu } from "@/pages/telephony/_components/sidebar/UserMenu";
import MobileTabBar from "@/pages/telephony/_components/sidebar/MobileTabBar";
import { useSession } from "@/stores/session";

beforeAll(() => {
  // Radix drives pointer capture and scrolling; jsdom implements neither.
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
});

beforeEach(() => {
  useSession.setState({ locale: "en", identity: { id: "alice", displayName: "Alice", email: null, isAdmin: false } });
});

function renderIn(ui: ReactNode) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/telephony"]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

/** The labels of the menu items, in order. */
const itemsOf = (menu: HTMLElement) => within(menu).getAllByRole("menuitem").map((i) => i.textContent?.trim());

async function expectPanelOpens(user: ReturnType<typeof userEvent.setup>, item: HTMLElement) {
  await user.click(item);
  expect(await screen.findByRole("dialog", { name: "My settings" })).toBeInTheDocument();
}

describe("My settings in the user menus", () => {
  it("the platform sidebar menu", async () => {
    const user = userEvent.setup();
    renderIn(
      <SidebarProvider>
        <AppSidebar />
      </SidebarProvider>,
    );
    await user.click(screen.getByRole("button", { name: /alice/i }));
    const menu = await screen.findByRole("menu");
    expect(itemsOf(menu).slice(0, 2)).toEqual(["Profile", "My settings"]);
    await expectPanelOpens(user, within(menu).getByRole("menuitem", { name: "My settings" }));
  });

  it("the telephony user menu", async () => {
    const user = userEvent.setup();
    renderIn(<UserMenu connected />);
    await user.click(screen.getByRole("button", { name: "Account and language" }));
    const menu = await screen.findByRole("menu");
    expect(itemsOf(menu).slice(0, 2)).toEqual(["Profile", "My settings"]);
    await expectPanelOpens(user, within(menu).getByRole("menuitem", { name: "My settings" }));
  });

  it("the telephony More sheet", async () => {
    const user = userEvent.setup();
    renderIn(<MobileTabBar />);
    await user.click(screen.getByRole("button", { name: "More" }));
    const sheet = await screen.findByRole("dialog");
    const profile = within(sheet).getByRole("button", { name: "Profile" });
    const settings = within(sheet).getByRole("button", { name: "My settings" });
    expect(profile.nextElementSibling).toBe(settings);
    await expectPanelOpens(user, settings);
  });

  it("is labelled in German too", async () => {
    useSession.setState({ locale: "de" });
    const user = userEvent.setup();
    renderIn(<UserMenu connected />);
    await user.click(screen.getByRole("button", { name: "Konto und Sprache" }));
    expect(await screen.findByRole("menuitem", { name: "Meine Einstellungen" })).toBeInTheDocument();
  });
});
