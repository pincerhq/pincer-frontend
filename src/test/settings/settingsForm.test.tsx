/**
 * The schema-driven settings form: which control each field gets, what a
 * stored secret and an inherited value look like, what Reset shows, and
 * that Save sends only what really changed. Then one section end to end
 * against a stubbed backend: GET the view, PATCH the change, keep what was
 * typed when the view is fetched again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Accordion } from "@/components/ui/accordion";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { ApiError } from "@/lib/api/client";
import { namespacesOf, settingsKeys, type FieldView, type SettingsPatch, type SettingsSchemaNode, type SettingsView } from "@/lib/api/settings";
import { clearAuth } from "@/lib/pincerClient";
import { useSession } from "@/stores/session";
import { signInAs } from "@/test/identity";
import { json } from "./fixtures/response";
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

/** A mailbox with only a username: the backend reports the password missing. */
const INCOMPLETE: SettingsView = {
  namespace: "tools.email",
  values: { accounts: { primary: { ...PRIMARY_INHERITED, username: { value: "al", source: "user" } } } },
  inherited: { accounts: { primary: PRIMARY_INHERITED } },
  missing: ["accounts.primary.password"],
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
    // Text with a numeric keyboard: a number input hides partial text such as "1e".
    expect(port).toHaveAttribute("type", "text");
    expect(port).toHaveAttribute("inputmode", "numeric");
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
    expect(within(rowOf(host)).queryByRole("button", { name: "Reset IMAP host" })).toBeNull();
    // Set by an admin: the value, "set here", and Reset.
    const smtp = screen.getByLabelText("SMTP host");
    expect(smtp).toHaveValue("smtp.example.com");
    expect(within(rowOf(smtp)).getByText("Set here")).toBeInTheDocument();
    expect(within(rowOf(smtp)).getByRole("button", { name: "Reset SMTP host" })).toBeInTheDocument();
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
    await userEvent.click(within(rowOf(smtp)).getByRole("button", { name: "Reset SMTP host" }));
    expect(smtp).toHaveValue("");
    expect(smtp).toHaveAttribute("placeholder", "smtp.env.example.com");
    expect(within(rowOf(smtp)).getByText("Goes back to the inherited value when you save (Set by an env var)")).toBeInTheDocument();

    // A switch shows the value it will inherit, not the one it had.
    const toggle = screen.getByRole("switch", { name: "Use the system mailbox as a fallback" });
    await userEvent.click(within(rowOf(toggle)).getByRole("button", { name: "Reset Use the system mailbox as a fallback" }));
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

    await userEvent.click(within(rowOf(password)).getByRole("button", { name: "Clear Password" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenLastCalledWith({ accounts: { primary: { password: null } } });
  });

  it("shows the company server as what the user's own server overrides", async () => {
    renderForm({ scope: "user", node: USER_EMAIL, view: USER_VIEW });
    const imap = screen.getByLabelText("IMAP host");
    expect(imap).toHaveValue("imap.alice.test");
    await userEvent.click(within(rowOf(imap)).getByRole("button", { name: "Reset IMAP host" }));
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
    expect(screen.getByLabelText("IMAP port")).toHaveValue("143");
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

/** A small namespace for the cases the email fixtures do not have. */
const MISC: SettingsSchemaNode = {
  type: "object",
  "x-pincer-namespace": "tools.misc",
  properties: {
    signature: { type: "string", title: "Signature", "x-pincer-key": "tools.misc.signature", "x-pincer-scopes": ["app", "user"], default: "" },
    ratio: { type: "number", title: "Ratio", "x-pincer-key": "tools.misc.ratio", "x-pincer-scopes": ["user"] },
    feeds: {
      type: "object",
      propertyNames: { enum: ["main"] },
      "x-pincer-default-entry": "main",
      additionalProperties: {
        type: "object",
        properties: { enabled: { type: "boolean", title: "Enabled", default: false, "x-pincer-key": "tools.misc.feeds.*.enabled", "x-pincer-scopes": ["user"] } },
      },
    },
  },
};

const miscView = (values: SettingsView["values"], inherited: SettingsView["values"]): SettingsView => ({ namespace: "tools.misc", values, inherited, missing: [] });

describe("SettingsForm edge cases", () => {
  it("does not create an entry for a switch nobody touched", () => {
    // No entry yet, and the switch inherits `true` while its schema default is `false`.
    renderForm({ scope: "user", node: MISC, view: miscView({ feeds: {} }, { feeds: { main: { enabled: { value: true, source: "app" } } } }) });
    expect(screen.getByRole("switch", { name: "Enabled" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("offers to keep an inherited switch only to a user", async () => {
    const inherited = { feeds: { main: { enabled: { value: true, source: "app" } } } };
    const { onSave } = renderForm({ scope: "user", node: MISC, view: miscView({ feeds: {} }, inherited) });
    await userEvent.click(screen.getByRole("button", { name: "Keep Enabled on" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({ feeds: { main: { enabled: true } } });
    cleanup();
    renderForm({ scope: "app", node: APP_EMAIL, view: APP_EMAIL_VIEW });
    expect(screen.queryByRole("button", { name: /^Keep / })).toBeNull();
  });

  it("keeps the value the person saw, even if the inherited one changes before Save", async () => {
    const inheriting = (value: boolean) => miscView({ feeds: {} }, { feeds: { main: { enabled: { value, source: "app" } } } });
    const { onSave, rerender } = renderForm({ scope: "user", node: MISC, view: inheriting(false) });
    await userEvent.click(screen.getByRole("button", { name: "Keep Enabled off" }));
    rerender(inheriting(true));
    const toggle = screen.getByRole("switch", { name: "Enabled" });
    expect(toggle).not.toBeChecked();
    expect(screen.getByText(/^Saved as your own value/)).toBeInTheDocument();

    // Using the switch takes the mark back: on is what it inherits now.
    await userEvent.click(toggle);
    expect(toggle).toBeChecked();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

    rerender(inheriting(false));
    await userEvent.click(screen.getByRole("button", { name: "Keep Enabled off" }));
    rerender(inheriting(true));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({ feeds: { main: { enabled: false } } });
  });

  it("does not count a stored empty value as a change", () => {
    renderForm({ scope: "user", node: MISC, view: miscView({ signature: { value: "", source: "user" }, feeds: {} }, { signature: { value: "Regards", source: "app" } }) });
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    // Already empty on purpose: nothing to leave empty.
    expect(screen.queryByRole("button", { name: "Leave Signature empty" })).toBeNull();
  });

  it("stores an empty value over an inherited one only when asked", async () => {
    const { onSave } = renderForm({ scope: "user", node: MISC, view: miscView({ signature: { value: "Regards", source: "app" }, feeds: {} }, { signature: { value: "Regards", source: "app" } }) });
    const signature = screen.getByLabelText("Signature");
    expect(signature).toHaveAttribute("placeholder", "Regards");
    await userEvent.click(within(rowOf(signature)).getByRole("button", { name: "Leave Signature empty" }));
    expect(signature).toHaveAttribute("placeholder", "");
    expect(within(rowOf(signature)).getByText("Saved as empty, instead of the inherited value")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({ signature: "" });
  });

  it("resets a text field the person cleared", async () => {
    const { onSave } = renderForm({ scope: "user", node: MISC, view: miscView({ signature: { value: "-- A", source: "user" }, feeds: {} }, { signature: { value: "Regards", source: "app" } }) });
    await userEvent.clear(screen.getByLabelText("Signature"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({ signature: null });
  });

  it("names the number a field takes, by kind and bounds", async () => {
    renderForm({ scope: "user", node: MISC, view: miscView({ feeds: {} }, {}) });
    const ratio = screen.getByLabelText("Ratio");
    expect(ratio).toHaveAttribute("inputmode", "decimal");
    await userEvent.type(ratio, "abc");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(within(rowOf(ratio)).getByRole("alert")).toHaveTextContent(/^Enter a number\.$/);
  });

  it("does not take partial number text for a cleared field", async () => {
    const { onSave } = renderForm({ scope: "app", node: APP_EMAIL, view: { ...APP_EMAIL_VIEW, values: { ...APP_EMAIL_VIEW.values, imap_port: { value: 993, source: "app" } } } });
    const port = screen.getByLabelText("IMAP port");
    await userEvent.clear(port);
    await userEvent.type(port, "1e");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(within(rowOf(port)).getByRole("alert")).toHaveTextContent("Enter a whole number from 1 to 65535.");
  });

  it("points the field at its error", async () => {
    renderForm({ scope: "app", node: APP_EMAIL, view: APP_EMAIL_VIEW });
    const port = screen.getByLabelText("IMAP port");
    await userEvent.type(port, "0");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    const error = within(rowOf(port)).getByRole("alert");
    expect(port.getAttribute("aria-describedby")?.split(" ")).toContain(error.id);
    expect(port).toHaveAttribute("aria-invalid", "true");
  });

  it("keeps what was typed while a save was running", async () => {
    let answer: (view: SettingsView) => void = () => {};
    const saved: SettingsView = { ...USER_VIEW, values: { accounts: { primary: { ...(USER_VIEW.values.accounts as Record<string, Record<string, FieldView>>).primary, from_addr: { value: "alice@example.com", source: "user" } } } } };
    renderForm({ scope: "user", node: USER_EMAIL, view: USER_VIEW, onSave: () => new Promise<SettingsView>((resolve) => (answer = resolve)) });
    await userEvent.type(screen.getByLabelText("Sender address"), "alice@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    // Typed after Save: not in the request.
    await userEvent.type(screen.getByLabelText("Username"), "-work");
    answer(saved);
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
    expect(screen.getByLabelText("Username")).toHaveValue("alice-work");
  });

  it("says when a collection cannot be edited here", () => {
    const node: SettingsSchemaNode = { ...MISC, properties: { odd: { type: "object", additionalProperties: { type: "object", properties: {} } } } };
    renderForm({ scope: "user", node, view: miscView({}, {}) });
    expect(screen.getByText("Some settings of this section cannot be edited here: odd.")).toBeInTheDocument();
  });
});

describe("SettingsSection", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    signInAs();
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
      return init?.method === "PATCH" ? json(USER_VIEW) : json(INCOMPLETE);
    });
    renderSection();
    expect(await screen.findByText("Needs setup")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Username"));
    await userEvent.type(screen.getByLabelText("Username"), "alice");
    // Still missing: its label carries "Required".
    await userEvent.type(screen.getByLabelText(/^Password/), "hunter2");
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

  it("shows no badge for a mailbox the backend does not call missing", async () => {
    fetchMock.mockImplementation(async () => json(NO_ACCOUNT));
    renderSection();
    expect(await screen.findByText(/You have no mailbox yet/)).toBeInTheDocument();
    expect(screen.queryByText("Needs setup")).toBeNull();
  });

  it("keeps what was typed when the section is collapsed and opened again", async () => {
    fetchMock.mockImplementation(async () => json(USER_VIEW));
    renderSection();
    await userEvent.type(await screen.findByLabelText("Password"), "hunter2");
    const trigger = screen.getByRole("button", { name: "Email" });
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(trigger);
    expect(screen.getByLabelText("Password")).toHaveValue("hunter2");
  });

  it("says so when the backend refuses to show the settings", async () => {
    fetchMock.mockResolvedValue(json({ detail: "This action requires an admin identity" }, 403));
    renderSection();
    expect(await screen.findByText("You are not allowed to change these settings.")).toBeInTheDocument();
  });
});
