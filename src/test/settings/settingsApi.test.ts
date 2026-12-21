/**
 * Reading the settings schema and views, building PATCH bodies and reading
 * refusals. The schemas are the backend's own (`fixtures/schema.*.json`,
 * dumped from `pincer.config.runtime.schema`), so a change in their shape
 * shows up here first.
 */
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/client";
import {
  fieldAt,
  hasEntry,
  isSecretSet,
  layoutOf,
  namespacesOf,
  parseNumber,
  parseSettingsError,
  toPatch,
  type SettingsSchemaNode,
  type SettingsValues,
} from "@/lib/api/settings";
import appSchema from "./fixtures/schema.app.json";
import userSchema from "./fixtures/schema.user.json";

const APP = appSchema as SettingsSchemaNode;
const USER = userSchema as SettingsSchemaNode;

function refusal(status: number, body: unknown): ApiError {
  const err = new ApiError("HTTP " + status, status);
  err.body = body;
  return err;
}

describe("namespacesOf", () => {
  it("lists every namespace of the app scope", () => {
    expect(namespacesOf(APP).map((n) => n.namespace)).toEqual(["system.mail", "tools.email"]);
  });

  it("lists only what the user scope may set", () => {
    expect(namespacesOf(USER).map((n) => n.namespace)).toEqual(["tools.email"]);
  });

  it("is empty before the schema has loaded", () => {
    expect(namespacesOf(undefined)).toEqual([]);
  });
});

describe("layoutOf", () => {
  it("reads the app fields of tools.email with their kinds, bounds and env vars", () => {
    const { node } = namespacesOf(APP).find((n) => n.namespace === "tools.email")!;
    const layout = layoutOf(node);
    expect(layout.collections).toEqual([]);
    expect(layout.fields.map((f) => [f.path, f.kind])).toEqual([
      ["imap_host", "string"],
      ["imap_port", "integer"],
      ["imap_allow_insecure", "boolean"],
      ["smtp_host", "string"],
      ["smtp_port", "integer"],
      ["smtp_allow_insecure", "boolean"],
      ["use_system_mailbox", "boolean"],
    ]);
    const port = layout.fields.find((f) => f.path === "imap_port")!;
    expect(port).toMatchObject({ minimum: 1, maximum: 65535, default: 993, key: "tools.email.imap_port" });
    expect(port.env).toContain("PINCER_EMAIL_IMAP_PORT");
  });

  it("reads a nullable field as its other branch", () => {
    const layout = layoutOf({ type: "object", properties: { port: { title: "Port", anyOf: [{ type: "integer", minimum: 1, maximum: 9 }, { type: "null" }], default: null } } });
    expect(layout.fields[0]).toMatchObject({ kind: "integer", minimum: 1, maximum: 9, title: "Port", default: null });
  });

  it("lists a collection it cannot edit instead of dropping it silently", () => {
    const layout = layoutOf({ type: "object", properties: { feeds: { type: "object", additionalProperties: { type: "object", properties: {} } } } });
    expect(layout.collections).toEqual([]);
    expect(layout.unsupported).toEqual(["feeds"]);
  });

  it("marks a write-only field as a secret", () => {
    const { node } = namespacesOf(APP).find((n) => n.namespace === "system.mail")!;
    expect(layoutOf(node).fields.find((f) => f.path === "password")?.kind).toBe("secret");
  });

  it("reduces the user's accounts to the default entry, with its fallbacks", () => {
    const layout = layoutOf(namespacesOf(USER)[0].node);
    expect(layout.fields).toEqual([]);
    expect(layout.collections).toHaveLength(1);
    const accounts = layout.collections[0];
    expect(accounts).toMatchObject({ name: "accounts", entryId: "primary" });
    expect(accounts.fields.map((f) => f.path)).toContain("accounts.primary.username");
    const imap = accounts.fields.find((f) => f.path === "accounts.primary.imap_host")!;
    expect(imap).toMatchObject({ key: "tools.email.accounts.*.imap_host", env: [] });
    expect(accounts.fields.find((f) => f.path === "accounts.primary.password")?.kind).toBe("secret");
  });
});

describe("reading a view", () => {
  const values: SettingsValues = {
    accounts: {
      primary: {
        username: { value: "alice", source: "user" },
        password: { value: { set: true }, source: "user" },
        imap_host: { value: "mail.example.com", source: "app" },
      },
    },
  };

  it("finds a field inside a collection entry", () => {
    expect(fieldAt(values, "accounts.primary.imap_host")).toEqual({ value: "mail.example.com", source: "app" });
    expect(fieldAt(values, "accounts.primary.from_addr")).toBeUndefined();
    expect(fieldAt(values, "accounts")).toBeUndefined();
  });

  it("tells a stored secret from none", () => {
    expect(isSecretSet(fieldAt(values, "accounts.primary.password"))).toBe(true);
    expect(isSecretSet({ value: { set: false }, source: "default" })).toBe(false);
    expect(isSecretSet(undefined)).toBe(false);
  });

  it("knows whether an entry exists", () => {
    expect(hasEntry(values, "accounts", "primary")).toBe(true);
    expect(hasEntry({ accounts: {} }, "accounts", "primary")).toBe(false);
  });
});

describe("parseNumber", () => {
  const port = layoutOf(namespacesOf(APP).find((n) => n.namespace === "tools.email")!.node).fields.find((f) => f.path === "imap_port")!;

  it("takes a whole number in bounds", () => {
    expect(parseNumber(port, " 143 ")).toBe(143);
  });

  it.each(["", "abc", "1.5", "0", "65536", "1e9"])("refuses %j", (text) => {
    expect(parseNumber(port, text)).toBeNull();
  });
});

describe("toPatch", () => {
  it("nests field paths like the view", () => {
    expect(toPatch({ signature: "-- A", "accounts.primary.username": "alice", "accounts.primary.password": "pw" })).toEqual({
      signature: "-- A",
      accounts: { primary: { username: "alice", password: "pw" } },
    });
  });

  it("removes a whole entry with null", () => {
    expect(toPatch({ "accounts.primary": null })).toEqual({ accounts: { primary: null } });
  });
});

describe("parseSettingsError", () => {
  it("reads the settings routes' refusal per field", () => {
    const err = refusal(422, {
      detail: {
        message: "tools.email: 2 field(s) refused",
        errors: { "accounts.primary.imap_port": "Input should be less than or equal to 65535", use_system_mailbox: "cannot be set in the user scope" },
      },
    });
    expect(parseSettingsError(err)).toEqual({
      message: "tools.email: 2 field(s) refused",
      fields: { "accounts.primary.imap_port": "Input should be less than or equal to 65535", use_system_mailbox: "cannot be set in the user scope" },
    });
  });

  it("reads FastAPI's own validation answer", () => {
    const err = new ApiError("Input should be a valid dictionary", 422);
    err.body = { detail: [{ loc: ["body"], msg: "Input should be a valid dictionary", type: "dict_type" }] };
    expect(parseSettingsError(err)).toEqual({ message: "Input should be a valid dictionary", fields: {} });
  });

  it("passes a plain detail through", () => {
    const err = refusal(403, { detail: "This action requires an admin identity" });
    expect(parseSettingsError(new ApiError("This action requires an admin identity", 403))).toEqual({ message: "This action requires an admin identity", fields: {} });
    expect(parseSettingsError(err).fields).toEqual({});
  });
});
