/**
 * The admin's application settings page (`/settings`) against a stubbed
 * backend, and its gate (`AdminRoute`): only an admin sees the page, one who
 * opens it before `/api/identity/me` has answered is not turned away, and an
 * answer that does not come leaves a retry. Its sidebar link is tested in
 * `src/test/app/sidebarSettingsLink.test.tsx`.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminRoute from "@/components/AdminRoute";
import { Toaster } from "@/components/ui/toaster";
import AppSettingsPage from "@/pages/settings/AppSettingsPage";
import { AppFrame } from "@/components/layout/AppShell";
import { clearAuth } from "@/lib/pincerClient";
import { queryClient } from "@/lib/queryClient";
import { useSession } from "@/stores/session";
import { signInAs, testIdentity } from "@/test/identity";
import { json } from "./fixtures/response";
import { APP_FALLBACK, appViewOf, applyAppPatch, emptyAppStore } from "./fixtures/appScope";
import appSchema from "./fixtures/schema.app.json";

beforeAll(() => {
  // Radix drives pointer capture and scrolling; jsdom implements neither.
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
});

const fetchMock = vi.fn<typeof fetch>();
const requested = () => fetchMock.mock.calls.map((c) => new URL(String(c[0])).pathname + new URL(String(c[0])).search);
const patchesTo = (ns: string) =>
  fetchMock.mock.calls.filter((c) => c[1]?.method === "PATCH" && String(c[0]).endsWith(`/api/settings/app/${ns}`)).map((c) => JSON.parse(String(c[1]!.body)));

/** A small app-scope backend: each PATCH is applied to the stored values; `null` falls back. */
function backend() {
  const store = emptyAppStore();
  fetchMock.mockImplementation(async (url, init) => {
    const { pathname, searchParams } = new URL(String(url));
    if (pathname === "/api/settings/schema" && searchParams.get("scope") === "app") return json(appSchema);
    const ns = pathname.match(/^\/api\/settings\/app\/(.+)$/)?.[1];
    if (!ns || !APP_FALLBACK[ns]) return json({ detail: "Not found" }, 404);
    if (init?.method === "PATCH") applyAppPatch(store, ns, JSON.parse(String(init.body)) as Record<string, unknown>);
    return json(appViewOf(store, ns));
  });
}

const identity = testIdentity;
const ADMIN = identity({ isAdmin: true });

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/settings" element={<AppFrame><AdminRoute><AppSettingsPage /></AdminRoute></AppFrame>} />
        <Route path="/dashboard" element={<p>landed on the dashboard</p>} />
      </Routes>
      <Toaster />
    </MemoryRouter>,
  );
}

const section = (ns: string) => document.querySelector(`[data-namespace="${ns}"]`) as HTMLElement;
const rowOf = (input: HTMLElement) => input.closest("[data-field]") as HTMLElement;

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  signInAs(ADMIN);
  useSession.setState({ locale: "en" });
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  queryClient.clear();
  clearAuth();
});

describe("AdminRoute", () => {
  it("waits while the admin flag is not known yet, then shows the page", async () => {
    backend();
    useSession.setState({ identity: identity({ verified: false }) });
    renderAt("/settings");
    expect(screen.getByText("Checking your access …")).toBeInTheDocument();
    expect(screen.queryByText("landed on the dashboard")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    useSession.setState({ identity: ADMIN });
    expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
  });

  it("sends a known non-admin to the dashboard, without asking for the settings", () => {
    backend();
    useSession.setState({ identity: identity({ isAdmin: false }) });
    renderAt("/settings");
    expect(screen.getByText("landed on the dashboard")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("leaves the page when the admin flag is withdrawn", async () => {
    backend();
    renderAt("/settings");
    await screen.findByRole("heading", { level: 1, name: "Settings" });
    useSession.setState({ identity: identity({ isAdmin: false }) });
    expect(await screen.findByText("landed on the dashboard")).toBeInTheDocument();
  });

  it.each([
    ["an admin", { is_admin: true }, "Settings"],
    ["a non-admin", { is_admin: false }, null],
  ])("offers a retry when the check failed, which then settles it for %s", async (_name, flag, heading) => {
    const user = userEvent.setup();
    backend();
    const rest = fetchMock.getMockImplementation()!;
    let up = false;
    fetchMock.mockImplementation(async (url, init) => {
      if (new URL(String(url)).pathname !== "/api/identity/me") return rest(url, init);
      return up ? json({ pincer_user_id: "alice", active: true, auth_method: "jwt", ...flag }) : json({ detail: "boom" }, 503);
    });
    useSession.setState({ identity: identity({ verified: false }) });
    renderAt("/settings");
    await act(() => useSession.getState().loadIdentity());
    expect(screen.getByRole("alert")).toHaveTextContent("Your access could not be checked.");
    expect(screen.getByRole("link", { name: "Back to the dashboard" })).toHaveAttribute("href", "/dashboard");

    // Still down: the error comes back.
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    up = true;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    if (heading) expect(await screen.findByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
    else expect(await screen.findByText("landed on the dashboard")).toBeInTheDocument();
  });

  it("keeps the focus on the retry button, and says when it fails again", async () => {
    const user = userEvent.setup();
    const answers: ((r: Response) => void)[] = [];
    fetchMock.mockImplementation(() => new Promise<Response>((resolve) => answers.push(resolve)));
    useSession.setState({ identity: identity({ verified: false, failed: true }) });
    renderAt("/settings");
    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
    const retry = within(main).getByRole("button", { name: "Try again" });

    await user.click(retry);
    expect(main.querySelector("[aria-busy]")).toHaveAttribute("aria-busy", "true");
    expect(within(main).getByRole("status")).toHaveTextContent("Checking your access …");
    expect(retry).toHaveFocus();
    // One request at a time.
    await user.click(retry);
    expect(answers).toHaveLength(1);

    await act(async () => answers[0](json({ detail: "boom" }, 503)));
    expect(await within(main).findByRole("alert")).toBeInTheDocument();
    expect(retry).toHaveFocus();
  });

  describe("when /api/identity/me hangs", () => {
    const answers: ((r: Response) => void)[] = [];
    const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

    beforeEach(() => {
      vi.useFakeTimers();
      answers.length = 0;
      fetchMock.mockImplementation(() => new Promise<Response>((resolve) => answers.push(resolve)));
      useSession.setState({ identity: identity({ verified: false }) });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("does not wait for ever", async () => {
      renderAt("/settings");
      await pass(9_999);
      expect(screen.getByText("Checking your access …")).toBeInTheDocument();
      await pass(1);
      expect(screen.getByRole("alert")).toHaveTextContent("Your access could not be checked.");
    });

    it("starts over for someone else who signed in meanwhile", async () => {
      renderAt("/settings");
      await pass(10_000);
      expect(screen.getByRole("alert")).toBeInTheDocument();
      act(() => useSession.setState({ identity: identity({ id: "bob", verified: false }) }));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByText("Checking your access …")).toBeInTheDocument();
    });

    it("does not let an older call end a newer retry", async () => {
      renderAt("/settings");
      await pass(10_000);
      const retry = () => fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      retry();
      await pass(10_000);
      expect(screen.getByRole("alert")).toBeInTheDocument();
      retry();
      await pass(0);
      expect(answers).toHaveLength(2);
      answers[0](json({ detail: "boom" }, 503));
      await pass(0);
      // The second retry is still in the air.
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByText("Checking your access …")).toBeInTheDocument();
      answers[1](json({ detail: "boom" }, 503));
      await pass(0);
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
  });
});

describe("AppSettingsPage", () => {
  describe("with a WhatsApp route", () => {
    const withWhatsApp = () => {
      const rest = fetchMock.getMockImplementation()!;
      fetchMock.mockImplementation(async (url, init) =>
        new URL(String(url)).pathname === "/api/settings/channels/whatsapp" ? json({ status: 200, message: "ok", code: null, ttl: null }) : rest(url, init),
      );
    };

    it("shows WhatsApp above the email settings", async () => {
      backend();
      withWhatsApp();
      renderAt("/settings");
      const card = await screen.findByRole("region", { name: "WhatsApp" });
      expect(await within(card).findByText("Linked")).toBeInTheDocument();
      await waitFor(() => expect(section("system.mail")).not.toBeNull());
      expect(card.compareDocumentPosition(section("system.mail")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("shows WhatsApp even if the settings cannot be loaded", async () => {
      fetchMock.mockImplementation(async () => json({ detail: "boom" }, 403));
      withWhatsApp();
      renderAt("/settings");
      // The schema is asked for twice, a second apart.
      expect(await screen.findByText("You are not allowed to change these settings.", {}, { timeout: 3_000 })).toBeInTheDocument();
      expect(await screen.findByText("Linked")).toBeInTheDocument();
    });
  });

  it("shows one open section per namespace of the app schema, with sources and env vars", async () => {
    backend();
    renderAt("/settings");
    const mail = await screen.findByRole("button", { name: "System mail" });
    const tools = screen.getByRole("button", { name: "Email tools" });
    expect(mail).toHaveAttribute("aria-expanded", "true");
    expect(tools).toHaveAttribute("aria-expanded", "true");
    expect(requested()).toContain("/api/settings/schema?scope=app");

    const imap = await within(section("tools.email")).findByLabelText("IMAP host");
    expect(imap).toHaveAttribute("placeholder", "imap.env.example.com");
    expect(within(rowOf(imap)).getByText("Set by an env var")).toBeInTheDocument();
    expect(within(rowOf(imap)).getByText(/PINCER_TOOLS__EMAIL__IMAP_HOST/)).toBeInTheDocument();
    // System mail, too: its default and both env vars that can set it.
    const sender = within(section("system.mail")).getByLabelText(/^SMTP host/);
    expect(within(rowOf(sender)).getByText("Default value")).toBeInTheDocument();
    expect(within(rowOf(sender)).getByText(/PINCER_SYSTEM__MAIL__SMTP_HOST/)).toBeInTheDocument();
    expect(within(rowOf(sender)).getByText(/PINCER_EMAIL_SMTP_HOST/)).toBeInTheDocument();
    // It still lacks what it needs to send.
    expect(within(section("system.mail")).getByText("Needs setup")).toBeInTheDocument();
  });

  it("saves the system sender, then resets a field to its default", async () => {
    const user = userEvent.setup();
    backend();
    renderAt("/settings");
    await screen.findByRole("button", { name: "System mail" });
    const mail = () => section("system.mail");
    await user.type(await within(mail()).findByLabelText(/^SMTP host/), "smtp.example.com");
    await user.type(within(mail()).getByLabelText(/^Username/), "pincer@example.com");
    await user.type(within(mail()).getByLabelText(/^Password/), "hunter2");
    await user.click(within(mail()).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("System mail saved.")).toBeInTheDocument();
    await waitFor(() => expect(within(mail()).queryByText("Needs setup")).toBeNull());
    expect(within(mail()).getByLabelText("Password")).toHaveAttribute("placeholder", "Stored — type to replace");

    await user.click(within(mail()).getByRole("button", { name: "Reset Username" }));
    await user.click(within(mail()).getByRole("button", { name: "Save" }));
    expect(patchesTo("system.mail")).toEqual([
      { smtp_host: "smtp.example.com", username: "pincer@example.com", password: "hunter2" },
      { username: null },
    ]);
    await waitFor(() => expect(within(mail()).getByText("Needs setup")).toBeInTheDocument());
  });

  it("sets the company mail server, then resets it to its env and default values", async () => {
    const user = userEvent.setup();
    backend();
    renderAt("/settings");
    await screen.findByRole("button", { name: "Email tools" });
    const tools = () => section("tools.email");
    await user.type(await within(tools()).findByLabelText("IMAP host"), "imap.example.com");
    await user.type(within(tools()).getByLabelText("IMAP port"), "143");
    await user.type(within(tools()).getByLabelText("SMTP host"), "smtp.example.com");
    await user.type(within(tools()).getByLabelText("SMTP port"), "465");
    await user.click(within(tools()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(rowOf(within(tools()).getByLabelText("IMAP host"))).getByText("Set here")).toBeInTheDocument());

    await user.click(within(tools()).getByRole("button", { name: "Reset IMAP host" }));
    await user.click(within(tools()).getByRole("button", { name: "Reset IMAP port" }));
    await user.click(within(tools()).getByRole("button", { name: "Save" }));
    // Back to what the env and the defaults say.
    const imap = within(tools()).getByLabelText("IMAP host");
    await waitFor(() => expect(within(rowOf(imap)).getByText("Set by an env var")).toBeInTheDocument());
    expect(imap).toHaveAttribute("placeholder", "imap.env.example.com");
    expect(within(tools()).getByLabelText("IMAP port")).toHaveAttribute("placeholder", "993");
    expect(within(tools()).getByLabelText("SMTP host")).toHaveValue("smtp.example.com");
    expect(patchesTo("tools.email")).toEqual([
      { imap_host: "imap.example.com", imap_port: 143, smtp_host: "smtp.example.com", smtp_port: 465 },
      { imap_host: null, imap_port: null },
    ]);
  });

  it("turns the system mailbox on, with its note, and keeps it on without a reload", async () => {
    const user = userEvent.setup();
    backend();
    renderAt("/settings");
    await screen.findByRole("button", { name: "Email tools" });
    const tools = () => section("tools.email");
    const toggle = await within(tools()).findByRole("switch", { name: "Use the system mailbox as a fallback" });
    expect(within(rowOf(toggle)).getByText(/Temporary\. While on, identities without a complete mailbox/)).toBeInTheDocument();
    await user.click(toggle);
    await user.click(within(tools()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(rowOf(toggle)).getByText("Set here")).toBeInTheDocument());
    expect(toggle).toBeChecked();
    expect(patchesTo("tools.email")).toEqual([{ use_system_mailbox: true }]);
  });

  it.each([
    ["system.mail", "SMTP", "smtp_port", "smtp_allow_insecure"],
    ["tools.email", "IMAP", "imap_port", "imap_allow_insecure"],
    ["tools.email", "SMTP", "smtp_port", "smtp_allow_insecure"],
  ])("allows an insecure connection in %s for %s, off by default and not recommended", async (ns, protocol, port, field) => {
    const user = userEvent.setup();
    backend();
    renderAt("/settings");
    await waitFor(() => expect(section(ns)).not.toBeNull());
    const toggle = await within(section(ns)).findByRole("switch", { name: `Allow insecure connection (${protocol})` });
    expect(toggle).not.toBeChecked();
    expect(within(rowOf(toggle)).getByText(/^Not recommended\./)).toBeInTheDocument();
    expect(within(rowOf(toggle)).getByText("Default value")).toBeInTheDocument();
    expect(rowOf(toggle).previousElementSibling).toHaveAttribute("data-field", port);

    await user.click(toggle);
    await user.click(within(section(ns)).getByRole("button", { name: "Save" }));
    await user.click(await within(section(ns)).findByRole("button", { name: `Reset Allow insecure connection (${protocol})` }));
    await user.click(within(section(ns)).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(rowOf(toggle)).getByText("Default value")).toBeInTheDocument());
    expect(toggle).not.toBeChecked();
    expect(patchesTo(ns)).toEqual([{ [field]: true }, { [field]: null }]);
  });

  it.each([
    ["system.mail", { "SMTP host": "smtp.example.com", "SMTP port": "465", Username: "pincer@example.com", Password: "hunter2", "Sender address": "noreply@example.com" },
      { smtp_host: "smtp.example.com", smtp_port: 465, username: "pincer@example.com", password: "hunter2", from_addr: "noreply@example.com" }],
    ["tools.email", { "IMAP host": "imap.example.com", "IMAP port": "143", "SMTP host": "smtp.example.com", "SMTP port": "465" },
      { imap_host: "imap.example.com", imap_port: 143, smtp_host: "smtp.example.com", smtp_port: 465 }],
  ] as [string, Record<string, string>, Record<string, unknown>][])("saves and resets every field of %s", async (ns, typed, saved) => {
    const user = userEvent.setup();
    backend();
    renderAt("/settings");
    await waitFor(() => expect(section(ns)).not.toBeNull());
    const field = (label: string) => within(section(ns)).getByLabelText(new RegExp(`^${label}`));
    const [firstLabel] = Object.keys(typed);
    await waitFor(() => expect(field(firstLabel)).toBeInTheDocument());

    for (const [label, value] of Object.entries(typed)) await user.type(field(label), value);
    await user.click(within(section(ns)).getByRole("button", { name: "Save" }));

    // A field can be reset once it is stored; a secret says Clear.
    for (const label of Object.keys(typed)) {
      await user.click(await within(section(ns)).findByRole("button", { name: `${label === "Password" ? "Clear" : "Reset"} ${label}` }));
    }
    await user.click(within(section(ns)).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(section(ns)).queryByText("Set here")).toBeNull());
    expect(patchesTo(ns)).toEqual([saved, Object.fromEntries(Object.keys(saved).map((f) => [f, null]))]);
  });
});
