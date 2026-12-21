/**
 * "My settings", the user settings panel, against a stubbed backend: one
 * section per namespace of the user schema, a mailbox saved, changed and
 * removed through it, and what a late answer can and cannot touch once the
 * panel was closed. Mounted as the user menus mount it, through
 * `LazySettingsPanel`.
 */
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LazySettingsPanel } from "@/components/account/LazySettingsPanel";
import { Toaster } from "@/components/ui/toaster";
import type { SettingsView } from "@/lib/api/settings";
import { clearAuth } from "@/lib/pincerClient";
import { useSession } from "@/stores/session";
import { signInAs } from "@/test/identity";
import { EMPTY_MAILBOX, missingOf, type MailboxField } from "./fixtures/mailbox";
import { json } from "./fixtures/response";
import userSchema from "./fixtures/schema.user.json";

type Primary = Record<string, MailboxField>;

/** The view the backend answers for a mailbox (or none), with its `missing`. */
function viewOf(primary: Primary | null, inherited: Primary): SettingsView {
  return {
    namespace: "tools.email",
    values: { accounts: primary ? { primary } : {} },
    inherited: { accounts: { primary: inherited } },
    missing: missingOf(primary),
  } as SettingsView;
}

const fetchMock = vi.fn<typeof fetch>();
const requested = () => fetchMock.mock.calls.map((c) => new URL(String(c[0])).pathname + new URL(String(c[0])).search);
const patches = () => fetchMock.mock.calls.filter((c) => c[1]?.method === "PATCH").map((c) => JSON.parse(String(c[1]!.body)));

/**
 * A small backend for `tools.email`: PATCH applies the change to one stored
 * mailbox. `hold` lets a test answer a PATCH later, or refuse it.
 */
function backend(opts: { hold?: (answer: () => Response) => Promise<Response>; schema?: () => Response; inherits?: Primary } = {}) {
  const inherited: Primary = { ...EMPTY_MAILBOX, ...opts.inherits };
  let primary: Primary | null = null;
  fetchMock.mockImplementation(async (url, init) => {
    const { pathname, searchParams } = new URL(String(url));
    if (pathname === "/api/settings/schema" && searchParams.get("scope") === "user") return opts.schema?.() ?? json(userSchema);
    if (pathname !== "/api/me/settings/tools.email") return json({ detail: "Not found" }, 404);
    if (init?.method !== "PATCH") return json(viewOf(primary, inherited));
    const answer = () => {
      const patch = JSON.parse(String(init.body)) as { accounts: { primary: Record<string, unknown> | null } };
      const change = patch.accounts.primary;
      if (change === null) primary = null;
      else {
        const next: Primary = { ...inherited, ...primary };
        for (const [field, value] of Object.entries(change)) {
          if (field === "password") next.password = { value: { set: value !== null }, source: value === null ? "default" : "user" };
          else next[field] = value === null ? inherited[field] : { value, source: "user" };
        }
        primary = next;
      }
      return json(viewOf(primary, inherited));
    };
    return opts.hold ? opts.hold(answer) : answer();
  });
}

function Host({ initiallyOpen = true }: { initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        open panel
      </button>
      <LazySettingsPanel open={open} onOpenChange={setOpen} />
      <Toaster />
    </>
  );
}

function renderPanel(props: { initiallyOpen?: boolean } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Host {...props} />
    </QueryClientProvider>,
  );
  return client;
}

const setup = () => userEvent.setup({ pointerEventsCheck: 0 });

async function close(user: ReturnType<typeof setup>) {
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

async function reopen(user: ReturnType<typeof setup>) {
  await user.click(screen.getByRole("button", { name: "open panel" }));
  return screen.findByRole("dialog");
}

async function saveMailbox(user: ReturnType<typeof setup>) {
  await user.type(await screen.findByLabelText(/^Username/), "alice");
  await user.type(screen.getByLabelText(/^Password/), "hunter2");
  await user.click(screen.getByRole("button", { name: "Save" }));
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  signInAs();
  useSession.setState({ locale: "en" });
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  clearAuth();
});

describe("SettingsPanel", () => {
  it("shows one open section per namespace of the user schema, and asks for nothing else", async () => {
    backend();
    renderPanel();
    const dialog = await screen.findByRole("dialog", { name: "My settings" });
    const trigger = await within(dialog).findByRole("button", { name: "Email" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(dialog.querySelectorAll("[data-namespace]")).toHaveLength(1);
    await within(dialog).findByLabelText(/^Username/);
    expect(requested()).toEqual(expect.arrayContaining(["/api/settings/schema?scope=user", "/api/me/settings/tools.email"]));
    expect(requested().filter((p) => p.includes("scope=app") || p.includes("system.mail"))).toEqual([]);
  });

  it("asks for nothing until it is first opened", async () => {
    const user = setup();
    backend();
    renderPanel({ initiallyOpen: false });
    // Not even loaded yet: the user menus mount it through LazySettingsPanel.
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    await reopen(user);
    await waitFor(() => expect(requested()).toContain("/api/settings/schema?scope=user"));
  });

  it("saves, changes and removes the mailbox", async () => {
    const user = setup();
    backend();
    renderPanel();
    expect(await screen.findByText(/You have no mailbox yet/)).toBeInTheDocument();
    // The company server shows as what the new mailbox will use.
    expect(screen.getByLabelText("IMAP host")).toHaveAttribute("placeholder", "imap.example.com");
    expect(screen.getByLabelText("SMTP host")).toHaveAttribute("placeholder", "smtp.example.com");

    await saveMailbox(user);
    expect(await screen.findByText("Email saved.")).toBeInTheDocument();
    // Write-only: the password is never echoed back, only that one is stored.
    const password = screen.getByLabelText("Password");
    await waitFor(() => expect(password).toHaveAttribute("placeholder", "Stored — type to replace"));
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveValue("");

    await user.type(screen.getByLabelText("SMTP host"), "smtp.alice.test");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(patches()).toHaveLength(2));

    await user.click(screen.getByRole("button", { name: "Remove mailbox" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove mailbox" }));
    expect(await screen.findByText(/You have no mailbox yet/)).toBeInTheDocument();

    expect(patches()).toEqual([
      { accounts: { primary: { username: "alice", password: "hunter2" } } },
      { accounts: { primary: { smtp_host: "smtp.alice.test" } } },
      { accounts: { primary: null } },
    ]);
  });

  it("shows the admin's insecure-connection switch and lets the user turn it off for their mailbox", async () => {
    const user = setup();
    backend({ inherits: { imap_allow_insecure: { value: true, source: "app" } } });
    renderPanel();
    const imap = await screen.findByRole("switch", { name: "Allow insecure connection (IMAP)" });
    const smtp = screen.getByRole("switch", { name: "Allow insecure connection (SMTP)" });
    expect(imap).toBeChecked();
    expect(smtp).not.toBeChecked();
    for (const [toggle, port] of [[imap, "imap_port"], [smtp, "smtp_port"]] as const) {
      const row = toggle.closest("[data-field]") as HTMLElement;
      expect(within(row).getByText(/^Not recommended\./)).toBeInTheDocument();
      expect(row.previousElementSibling?.getAttribute("data-field")).toContain(port);
    }

    await user.click(imap);
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(await screen.findByRole("button", { name: "Reset Allow insecure connection (IMAP)" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(patches()).toHaveLength(2));
    expect(patches()).toEqual([
      { accounts: { primary: { imap_allow_insecure: false } } },
      { accounts: { primary: { imap_allow_insecure: null } } },
    ]);
  });

  it("keeps insecure connections off for the user's mailbox, whatever the admin sets later", async () => {
    const user = setup();
    backend();
    renderPanel();
    const name = "Allow insecure connection (IMAP)";
    const toggle = await screen.findByRole("switch", { name });
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();

    await user.click(screen.getByRole("button", { name: `Keep ${name} off` }));
    expect(screen.getByText(/^Saved as your own value/)).toBeInTheDocument();
    // Using the switch takes it back.
    await user.click(toggle);
    await user.click(toggle);
    expect(save).toBeDisabled();

    await user.click(screen.getByRole("button", { name: `Keep ${name} off` }));
    await user.click(save);
    expect(await screen.findByRole("button", { name: `Reset ${name}` })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: `Keep ${name} off` })).toBeNull();
    expect(toggle).not.toBeChecked();
    expect(patches()).toEqual([{ accounts: { primary: { imap_allow_insecure: false } } }]);
  });

  it("badges the section while the mailbox is incomplete", async () => {
    const user = setup();
    backend();
    renderPanel();
    await user.type(await screen.findByLabelText(/^Username/), "alice");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Needs setup")).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Password/), "hunter2");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByText("Needs setup")).toBeNull());
  });

  it("keeps nothing typed once closed", async () => {
    const user = setup();
    backend();
    renderPanel();
    await user.type(await screen.findByLabelText(/^Username/), "alice");
    expect(screen.getByLabelText(/^Username/)).toHaveValue("alice");
    await close(user);
    const dialog = await reopen(user);
    expect(await within(dialog).findByLabelText(/^Username/)).toHaveValue("");
  });

  it("does not show a refusal that answers after the panel was closed", async () => {
    const user = setup();
    let release!: () => void;
    backend({
      hold: () =>
        new Promise((resolve) => {
          release = () => resolve(json({ detail: { message: "refused", errors: { "accounts.primary.username": "Too long" } } }, 422));
        }),
    });
    const client = renderPanel();
    await saveMailbox(user);
    await waitFor(() => expect(patches()).toHaveLength(1));
    await close(user);
    const dialog = await reopen(user);
    await within(dialog).findByLabelText(/^Username/);
    release();
    // The refused save has settled: anything it could show is shown by now.
    await waitFor(() => expect(client.isMutating()).toBe(0));
    await act(async () => {});
    expect(within(dialog).queryByText("Too long")).toBeNull();
    expect(within(dialog).queryByRole("alert")).toBeNull();
  });

  it("shows a save that answers after the panel was closed in the reopened panel", async () => {
    const user = setup();
    let release!: () => void;
    backend({ hold: (answer) => new Promise((resolve) => (release = () => resolve(answer()))) });
    renderPanel();
    await saveMailbox(user);
    await waitFor(() => expect(patches()).toHaveLength(1));
    await close(user);
    const dialog = await reopen(user);
    release();
    await waitFor(() => expect(within(dialog).getByLabelText("Username")).toHaveValue("alice"));
    expect(within(dialog).getByLabelText("Password")).toHaveAttribute("placeholder", "Stored — type to replace");
  });

  it("says so when the schema cannot be loaded", async () => {
    backend({ schema: () => json({ detail: "boom" }, 500) });
    renderPanel();
    expect(await screen.findByText("Your settings could not be loaded. Please try again.")).toBeInTheDocument();
  });

  it("says so when there is nothing to set up", async () => {
    backend({ schema: () => json({ type: "object", properties: {} }) });
    renderPanel();
    expect(await screen.findByText("There is nothing for you to set up yet.")).toBeInTheDocument();
  });
});
