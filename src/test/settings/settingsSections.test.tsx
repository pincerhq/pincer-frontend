/**
 * `SettingsSections`, the accordion the application settings page and the "My
 * settings" panel share: which sections start open, its texts, and that it
 * neither asks for nor shows a scope the caller has not enabled.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SettingsSections, type SettingsSectionsProps } from "@/components/settings/SettingsSections";
import { clearAuth } from "@/lib/pincerClient";
import { useSession } from "@/stores/session";
import { signInAs } from "@/test/identity";
import { appViewOf, emptyAppStore } from "./fixtures/appScope";
import { json } from "./fixtures/response";
import appSchema from "./fixtures/schema.app.json";

const TEXTS = { loading: "text: loading", empty: "text: empty", error: "text: error", forbidden: "text: forbidden" };
const fetchMock = vi.fn<typeof fetch>();

function renderSections(over: Partial<SettingsSectionsProps> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = (props: Partial<SettingsSectionsProps>) => (
    <QueryClientProvider client={client}>
      <SettingsSections scope="app" initiallyOpen="all" texts={TEXTS} {...props} />
    </QueryClientProvider>
  );
  const { rerender } = render(ui(over));
  return (props: Partial<SettingsSectionsProps>) => rerender(ui(props));
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  signInAs();
  useSession.setState({ locale: "en" });
  const store = emptyAppStore();
  fetchMock.mockImplementation(async (url) => {
    const { pathname } = new URL(String(url));
    return json(pathname === "/api/settings/schema" ? appSchema : appViewOf(store, pathname.split("/").pop()!));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  clearAuth();
});

describe("SettingsSections", () => {
  it.each([
    ["all", "true"],
    ["first", "false"],
  ] as const)("starts with %s open", async (initiallyOpen, second) => {
    renderSections({ initiallyOpen });
    expect(screen.getByText(TEXTS.loading)).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /^System mail/ })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /^Email tools/ })).toHaveAttribute("aria-expanded", second);
  });

  it.each([
    ["refuses the schema", 403, { detail: "This action requires an admin identity" }, TEXTS.forbidden],
    ["fails", 500, { detail: "boom" }, TEXTS.error],
    ["lists no namespace", 200, { type: "object", properties: {} }, TEXTS.empty],
  ])("says so when the backend %s", async (_name, status, body, text) => {
    fetchMock.mockImplementation(async () => json(body, status));
    renderSections();
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it("asks for nothing while not enabled, and hides what was loaded once it no longer is", async () => {
    const update = renderSections({ enabled: false });
    expect(screen.getByText(TEXTS.forbidden)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    update({ enabled: true });
    expect(await screen.findByRole("button", { name: /^System mail/ })).toBeInTheDocument();
    update({ enabled: false });
    expect(screen.queryByRole("button", { name: /^System mail/ })).toBeNull();
    expect(screen.getByText(TEXTS.forbidden)).toBeInTheDocument();
  });
});
