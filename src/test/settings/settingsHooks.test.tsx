/**
 * The settings query hooks against a stubbed backend: which route each scope
 * reads and writes, that a save replaces the cached view, and that an admin's
 * save makes every user view of that namespace fetch again (they inherit it).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { settingsKeys, useSettings, useSettingsSchema, useUpdateSettings, type SettingsView } from "@/lib/api/settings";
import { clearAuth, setAuth } from "@/lib/pincerClient";
import { useSession } from "@/stores/session";

const fetchMock = vi.fn<typeof fetch>();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const VIEW: SettingsView = { namespace: "tools.email", values: { imap_host: { value: "imap.example.com", source: "app" } }, missing: [] };

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

/** The method and path of every request made. */
const calls = () => fetchMock.mock.calls.map((c) => `${c[1]?.method ?? "GET"} ${new URL(String(c[0])).pathname}${new URL(String(c[0])).search}`);

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.stubGlobal("fetch", fetchMock);
  setAuth({ apiUrl: "http://api.test", token: "access-1", refreshToken: "refresh-1", expiresAt: Date.now() + 1800_000, userId: "alice" });
  useSession.getState().refresh();
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  clearAuth();
});

describe("settings hooks", () => {
  it("reads the schema of the scope asked for", async () => {
    fetchMock.mockResolvedValue(json({ type: "object", properties: {} }));
    const { result } = renderHook(() => useSettingsSchema("app"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(calls()).toEqual(["GET /api/settings/schema?scope=app"]);
  });

  it("does not ask while disabled", () => {
    renderHook(() => useSettingsSchema("app", false), { wrapper });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["app", "/api/settings/app/tools.email"],
    ["user", "/api/me/settings/tools.email"],
  ] as const)("reads and saves the %s view at its route", async (scope, path) => {
    fetchMock.mockImplementation(async () => json(VIEW));
    const { result } = renderHook(() => ({ view: useSettings(scope, "tools.email"), update: useUpdateSettings(scope, "tools.email") }), { wrapper });
    await waitFor(() => expect(result.current.view.data).toEqual(VIEW));

    const saved: SettingsView = { ...VIEW, values: { imap_host: { value: "imap.other.test", source: scope } } };
    fetchMock.mockImplementation(async () => json(saved));
    await result.current.update.mutateAsync({ imap_host: "imap.other.test" });

    expect(calls()).toEqual([`GET ${path}`, `PATCH ${path}`]);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]!.body))).toEqual({ imap_host: "imap.other.test" });
    // The answer replaces the cached view without another GET.
    expect(client.getQueryData(settingsKeys.view(scope, "tools.email"))).toEqual(saved);
  });

  it("makes the user views fetch again after an admin's save", async () => {
    client.setQueryData(settingsKeys.view("user", "tools.email"), VIEW);
    fetchMock.mockImplementation(async () => json(VIEW));
    const { result } = renderHook(() => useUpdateSettings("app", "tools.email"), { wrapper });
    await result.current.mutateAsync({ imap_host: "imap.other.test" });
    expect(client.getQueryState(settingsKeys.view("user", "tools.email"))?.isInvalidated).toBe(true);
  });

  it("leaves the app view alone after a user's save", async () => {
    client.setQueryData(settingsKeys.view("app", "tools.email"), VIEW);
    fetchMock.mockImplementation(async () => json(VIEW));
    const { result } = renderHook(() => useUpdateSettings("user", "tools.email"), { wrapper });
    await result.current.mutateAsync({ accounts: { primary: { username: "alice" } } });
    expect(client.getQueryState(settingsKeys.view("app", "tools.email"))?.isInvalidated).toBe(false);
  });
});
