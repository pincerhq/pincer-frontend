/**
 * The schema-driven settings form: which control each field gets, what a
 * stored secret and an inherited value look like, what Reset shows, and
 * that Save sends only what really changed. Then one section end to end
 * against a stubbed backend: GET the view, PATCH the change, keep what was
 * typed when the view is fetched again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Accordion } from "@/components/ui/accordion";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { ApiError } from "@/lib/api/client";
import { namespacesOf, settingsKeys, type SettingsPatch, type SettingsSchemaNode, type SettingsView } from "@/lib/api/settings";
import { clearAuth, setAuth } from "@/lib/pincerClient";
import { useSession } from "@/stores/session";
import appSchema from "./fixtures/schema.app.json";
import userSchema from "./fixtures/schema.user.json";

const nodeOf = (schema: unknown, ns: string) => namespacesOf(schema as SettingsSchemaNode).find((n) => n.namespace === ns)!.node;
const APP_EMAIL = nodeOf(appSchema, "tools.email");
const APP_MAIL = nodeOf(appSchema, "system.mail");
const USER_EMAIL = nodeOf(userSchema, "tools.email");

const APP_EMAIL_VIEW: SettingsView = {
  namespace: "tools.email",
  values: {
    imap_host: { value: "imap.example.com", source: "env" },
    imap_port: { value: 993, source: "default" },
    smtp_host: { value: "smtp.example.com", source: "app" },
    smtp_port: { value: 587, source: "default" },
    use_system_mailbox: { value: true, source: "app" },
  },
  inherited: {
    imap_host: { value: "imap.example.com", source: "env" },
    imap_port: { value: 993, source: "default" },
    smtp_host: { value: "smtp.env.example.com", source: "env" },
    smtp_port: { value: 587, source: "default" },
    use_system_mailbox: { value: false, source: "default" },
  },
  missing: [],
};

/** The company server, as every new mailbox inherits it. */
const PRIMARY_INHERITED = {
  imap_host: { value: "imap.example.com", source: "app" },
  imap_port: { value: 993, source: "default" },
  smtp_host: { value: "smtp.example.com", source: "app" },
  smtp_port: { value: 587, source: "default" },
  username: { value: "", source: "default" },
  password: { value: { set: false }, source: "default" },
  from_addr: { value: "", source: "default" },
} as const;

const USER_VIEW: SettingsView = {
  namespace: "tools.email",
  values: {
    accounts: {
      primary: {
        ...PRIMARY_INHERITED,
        imap_host: { value: "imap.alice.test", source: "user" },
        username: { value: "alice", source: "user" },
        password: { value: { set: true }, source: "user" },
      },
    },
  },
  inherited: { accounts: { primary: PRIMARY_INHERITED } },
  missing: [],
};

const NO_ACCOUNT: SettingsView = { namespace: "tools.email", values: { accounts: {} }, inherited: { accounts: { primary: PRIMARY_INHERITED } }, missing: [] };

const rowOf = (input: HTMLElement) => input.closest("[data-field]") as HTMLElement;

function renderForm(props: { scope: "app" | "user"; node: SettingsSchemaNode; view: SettingsView; onSave?: (p: SettingsPatch) => Promise<SettingsView> }) {
  const onSave = vi.fn(props.onSave ?? (async () => props.view));
  const ui = (view: SettingsView) => <SettingsForm scope={props.scope} namespace="tools.email" node={props.node} view={view} onSave={onSave} />;
  const utils = render(ui(props.view));
  return { onSave, rerender: (view: SettingsView) => utils.rerender(ui(view)) };
}

beforeEach(() => {
  useSession.setState({ locale: "en" });
});

describe("SettingsForm", () => {
  it("gives each kind of field its control", () => {
    renderForm({ scope: "app", node: APP_EMAIL, view: APP_EMAIL_VIEW });
    expect(screen.getByLabelText("IMAP host")).toHaveAttribute("type", "text");
    const port = screen.getByLabelText("IMAP port");
    expect(port).toHaveAttribute("type", "number");
    expect(port).toHaveAttribute("min", "1");
    expect(port).toHaveAttribute("max", "65535");
    expect(screen.getByRole("switch", { name: "Use the system mailbox as a fallback" })).toBeChecked();
  });

  it("shows where each app value comes from and which env vars set it", () => {
    renderForm({ scope: "app", node: APP_EMAIL, view: APP_EMAIL_VIEW });
    const host = screen.getByLabelText("IMAP host");
    // Not set in this scope: the env value is what it would be, not what was typed.
    expect(host).toHaveValue("");
    expect(host).toHaveAttribute("placeholder", "imap.example.com");
    expect(within(rowOf(host)).getByText("Set by an env var")).toBeInTheDocument();
    expect(within(rowOf(host)).getByText(/PINCER_EMAIL_IMAP_HOST/)).toBeInTheDocument();
    expect(within(rowOf(host)).queryByRole("button", { name: "Reset" })).toBeNull();
    // Set by an admin: the value, "set here", and Reset.
    const smtp = screen.getByLabelText("SMTP host");
    expect(smtp).toHaveValue("smtp.example.com");
    expect(within(rowOf(smtp)).getByText("Set here")).toBeInTheDocument();
    expect(within(rowOf(smtp)).getByRole("button", { name: "Reset" })).toBeInTheDocument();
  });

  it("sends only the changed fields", async () => {
    const { onSave } = renderForm({ scope: "app", node: APP_EMAIL, view: APP_EMAIL_VIEW });
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    await userEvent.type(screen.getByLabelText("IMAP port"), "143");
    await userEvent.click(screen.getByRole("switch", { name: "Use the system mailbox as a fallback" }));
    await userEvent.click(save);
    expect(onSave).toHaveBeenCalledWith({ imap_port: 143, use_system_mailbox: false });
  });

  it("does not count a value put back as a change", async () => {
    renderForm({ scope: "app", node: APP_EMAIL, view: APP_EMAIL_VIEW });
    const toggle = screen.getByRole("switch", { name: "Use the system mailbox as a fallback" });
    await userEvent.click(toggle);
    await userEvent.click(toggle);
    // Typing the value a field already inherits does not pin it here either.
    await userEvent.type(screen.getByLabelText("IMAP host"), "imap.example.com");
    await userEvent.type(screen.getByLabelText("IMAP port"), "993");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("shows what Reset falls back to, and sends null", async () => {
    const { onSave } = renderForm({ scope: "app", node: APP_EMAIL, view: APP_EMAIL_VIEW });
    const smtp = screen.getByLabelText("SMTP host");
    await userEvent.click(within(rowOf(smtp)).getByRole("button", { name: "Reset" }));
    expect(smtp).toHaveValue("");
    expect(smtp).toHaveAttribute("placeholder", "smtp.env.example.com");
    expect(within(rowOf(smtp)).getByText("Goes back to the inherited value when you save (Set by an env var)")).toBeInTheDocument();

    // A switch shows the value it will inherit, not the one it had.
    const toggle = screen.getByRole("switch", { name: "Use the system mailbox as a fallback" });
    await userEvent.click(within(rowOf(toggle)).getByRole("button", { name: "Reset" }));
    expect(toggle).not.toBeChecked();

    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({ smtp_host: null, use_system_mailbox: null });
  });

  it("refuses a number the field does not take, without asking the server", async () => {
    const { onSave } = renderForm({ scope: "app", node: APP_EMAIL, view: APP_EMAIL_VIEW });
    const port = screen.getByLabelText("IMAP port");
    await userEvent.type(port, "70000");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(within(rowOf(port)).getByRole("alert")).toHaveTextContent("Enter a whole number from 1 to 65535.");
  });

  it("never shows a stored secret, keeps it when left empty, and clears it with null", async () => {
    const { onSave } = renderForm({ scope: "user", node: USER_EMAIL, view: USER_VIEW });
    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveValue("");
    expect(password).toHaveAttribute("placeholder", "Stored — type to replace");

    await userEvent.type(screen.getByLabelText("Sender address"), "alice@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenLastCalledWith({ accounts: { primary: { from_addr: "alice@example.com" } } });

    await userEvent.click(within(rowOf(password)).getByRole("button", { name: "Clear" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenLastCalledWith({ accounts: { primary: { password: null } } });
  });

  it("shows the company server as what the user's own server overrides", async () => {
    renderForm({ scope: "user", node: USER_EMAIL, view: USER_VIEW });
    const imap = screen.getByLabelText("IMAP host");
    expect(imap).toHaveValue("imap.alice.test");
    await userEvent.click(within(rowOf(imap)).getByRole("button", { name: "Reset" }));
    expect(imap).toHaveAttribute("placeholder", "imap.example.com");

    const smtp = screen.getByLabelText("SMTP host");
    expect(smtp).toHaveValue("");
    expect(smtp).toHaveAttribute("placeholder", "smtp.example.com");
    expect(within(rowOf(smtp)).getByText("Inherited from the application settings")).toBeInTheDocument();
  });

  it("shows the company server before there is a mailbox, and creates it on save", async () => {
    const { onSave } = renderForm({ scope: "user", node: USER_EMAIL, view: NO_ACCOUNT });
    expect(screen.getByText(/You have no mailbox yet/)).toBeInTheDocument();
    expect(screen.getByLabelText("IMAP host")).toHaveAttribute("placeholder", "imap.example.com");
    expect(screen.queryByRole("button", { name: "Remove mailbox" })).toBeNull();
    await userEvent.type(screen.getByLabelText("Username"), "alice");
    await userEvent.type(screen.getByLabelText("Password"), "hunter2");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({ accounts: { primary: { username: "alice", password: "hunter2" } } });
  });

  it("asks before removing the mailbox", async () => {
    const { onSave } = renderForm({ scope: "user", node: USER_EMAIL, view: USER_VIEW });
    await userEvent.click(screen.getByRole("button", { name: "Remove mailbox" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Remove your mailbox?")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(onSave).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Remove mailbox" }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove mailbox" }));
    expect(onSave).toHaveBeenCalledWith({ accounts: { primary: null } });
  });

  it("keeps what was typed when the view changes underneath", async () => {
    const { rerender } = renderForm({ scope: "app", node: APP_EMAIL, view: APP_EMAIL_VIEW });
    await userEvent.type(screen.getByLabelText("IMAP port"), "143");
    rerender({ ...APP_EMAIL_VIEW, values: { ...APP_EMAIL_VIEW.values, smtp_host: { value: "smtp.other.test", source: "app" } } });
    expect(screen.getByLabelText("IMAP port")).toHaveValue(143);
    // An untouched field follows the fresh view.
    expect(screen.getByLabelText("SMTP host")).toHaveValue("smtp.other.test");
  });

  it("marks the fields still missing", () => {
    renderForm({
      scope: "app",
      node: APP_MAIL,
      view: { namespace: "system.mail", values: { smtp_host: { value: "", source: "default" }, password: { value: { set: false }, source: "default" } }, missing: ["smtp_host", "username", "password"] },
    });
    expect(within(rowOf(screen.getByLabelText(/SMTP host/))).getByText("Required")).toBeInTheDocument();
  });

  it("puts a refusal on its field", async () => {
    const err = new ApiError("HTTP 422", 422);
    err.body = { detail: { message: "tools.email: 1 field(s) refused", errors: { "accounts.primary.username": "String should have at most 254 characters" } } };
    renderForm({ scope: "user", node: USER_EMAIL, view: USER_VIEW, onSave: async () => Promise.reject(err) });
    await userEvent.type(screen.getByLabelText("Username"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    const row = rowOf(screen.getByLabelText("Username"));
    expect(await within(row).findByRole("alert")).toHaveTextContent("String should have at most 254 characters");
    expect(screen.getByText("tools.email: 1 field(s) refused")).toBeInTheDocument();
  });
});

describe("SettingsSection", () => {
  const fetchMock = vi.fn<typeof fetch>();
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    setAuth({ apiUrl: "http://api.test", token: "access-1", refreshToken: "refresh-1", expiresAt: Date.now() + 1800_000, userId: "alice" });
    useSession.getState().refresh();
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    clearAuth();
  });

  function renderSection(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
    render(
      <QueryClientProvider client={client}>
        <Accordion type="multiple" defaultValue={["tools.email"]}>
          <SettingsSection scope="user" namespace="tools.email" node={USER_EMAIL} />
        </Accordion>
      </QueryClientProvider>,
    );
    return client;
  }

  it("loads the identity's own view, badges it until set up, and PATCHes the change", async () => {
    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname;
      if (path !== "/api/me/settings/tools.email") return json({ detail: "Not found" }, 404);
      return init?.method === "PATCH" ? json(USER_VIEW) : json(NO_ACCOUNT);
    });
    renderSection();
    expect(await screen.findByText("Needs setup")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Username"), "alice");
    await userEvent.type(screen.getByLabelText("Password"), "hunter2");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.queryByText("Needs setup")).toBeNull());
    const patch = fetchMock.mock.calls.find((c) => c[1]?.method === "PATCH")!;
    expect(JSON.parse(String(patch[1]!.body))).toEqual({ accounts: { primary: { username: "alice", password: "hunter2" } } });
    // The fresh view fills the form; the stored password is not echoed back.
    await waitFor(() => expect(screen.getByLabelText("Username")).toHaveValue("alice"));
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it("keeps what was typed when the view is fetched again", async () => {
    fetchMock.mockImplementation(async () => json(USER_VIEW));
    const client = renderSection();
    await userEvent.type(await screen.findByLabelText("Sender address"), "alice@example.com");
    await client.refetchQueries({ queryKey: settingsKeys.view("user", "tools.email") });
    expect(screen.getByLabelText("Sender address")).toHaveValue("alice@example.com");
  });

  it("says so when the backend refuses to show the settings", async () => {
    fetchMock.mockResolvedValue(json({ detail: "This action requires an admin identity" }, 403));
    renderSection();
    expect(await screen.findByText("You are not allowed to change these settings.")).toBeInTheDocument();
  });
});
