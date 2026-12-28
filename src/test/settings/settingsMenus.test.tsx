/**
 * "My settings" is the last item before logout in the user menu, the one at the foot
 * of the main menu on every page, and opens the user settings panel.
 */
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/dashboard/AppSidebar";
import { useSession } from "@/stores/session";
import { testIdentity } from "@/test/identity";

beforeEach(() => {
  useSession.setState({ locale: "en", identity: testIdentity() });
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

describe("My settings in the user menu", () => {
  it("is the last item before logout and opens the panel", async () => {
    const user = userEvent.setup();
    renderIn(
      <SidebarProvider>
        <AppSidebar />
      </SidebarProvider>,
    );
    await user.click(screen.getByRole("button", { name: /alice/i }));
    const menu = await screen.findByRole("menu");
    const items = itemsOf(menu);
    expect(items[0]).toBe("Profile");
    expect(items.slice(-2)).toEqual(["My settings", "Sign out"]);
    await expectPanelOpens(user, within(menu).getByRole("menuitem", { name: "My settings" }));
  });

  it("is labelled in German too", async () => {
    useSession.setState({ locale: "de" });
    const user = userEvent.setup();
    renderIn(
      <SidebarProvider>
        <AppSidebar />
      </SidebarProvider>,
    );
    await user.click(screen.getByRole("button", { name: /alice/i }));
    expect(await screen.findByRole("menuitem", { name: "Meine Einstellungen" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Abmelden" })).toBeInTheDocument();
  });
});
