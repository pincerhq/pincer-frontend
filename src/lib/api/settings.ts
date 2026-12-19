/**
 * Runtime settings: the application level (an admin's) and the user level
 * (each identity's own), read and changed through the backend.
 *
 *   GET   /api/settings/schema?scope=app|user  every namespace of a scope, as JSON Schema
 *   GET   /api/settings/app/{namespace}        admin, signed-in session only
 *   PATCH /api/settings/app/{namespace}
 *   GET   /api/me/settings/{namespace}         the signed-in identity
 *   PATCH /api/me/settings/{namespace}
 *
 * A view is `{namespace, values, inherited, missing}`. `values` maps each
 * field to `{value, source}`; a collection (`accounts`) nests one object per
 * entry id (`accounts.primary.username`), and an entry that has nothing
 * stored is absent. `inherited` is nested the same way and says what each
 * field falls back to without the view's own value (what Reset brings back);
 * its collections also hold the default entry before it exists. A stored
 * secret reads `{set: true}` and is never returned.
 *
 * A PATCH carries only the changed fields, nested like `values`. `null`
 * resets a field (the user scope then inherits the application value), `""`
 * for a secret keeps the stored one, and `null` for a whole entry removes it.
 *
 * The routes answer untyped objects in the contract, so the types here are
 * hand-written and copy nothing generated.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isConnected } from "@/lib/pincerClient";
import { ApiError, request } from "./client";

export type SettingsScope = "app" | "user";

/** Where a value comes from: the code, an env var, an admin, the identity. */
export type SettingsSource = "default" | "env" | "app" | "user";

/** A stored secret as the API shows it. */
export interface SecretValue {
  set: boolean;
}

export interface FieldView {
  value: unknown;
  source: SettingsSource;
}

/** A collection's entries by id, each a map of its fields. */
export type CollectionView = Record<string, Record<string, FieldView>>;

export type SettingsValues = Record<string, FieldView | CollectionView>;

export interface SettingsView {
  namespace: string;
  values: SettingsValues;
  /** What each field falls back to without this scope's own value. Absent from a backend that predates it. */
  inherited?: SettingsValues;
  /** Field paths still needed before the settings can be used, e.g. `accounts.primary.password`. */
  missing: string[];
}

/** The slice of JSON Schema the settings schema uses, with Pincer's extensions. */
export interface SettingsSchemaNode {
  type?: string;
  title?: string;
  description?: string;
  default?: unknown;
  minimum?: number;
  maximum?: number;
  format?: string;
  writeOnly?: boolean;
  properties?: Record<string, SettingsSchemaNode>;
  additionalProperties?: SettingsSchemaNode | boolean;
  propertyNames?: { enum?: string[] };
  maxProperties?: number;
  "x-pincer-namespace"?: string;
  "x-pincer-key"?: string;
  "x-pincer-scopes"?: string[];
  "x-pincer-env"?: string[];
  "x-pincer-fallback"?: string;
  "x-pincer-default-entry"?: string;
  /** A nullable field (`int | None`): one branch per type, `{type: "null"}` among them. */
  anyOf?: SettingsSchemaNode[];
}

/** A PATCH body: changed fields nested like `values`, `null` to reset. */
export type SettingsPatch = { [field: string]: unknown };

// ── reading the schema ──────────────────────────────────────────────────

export interface SettingsNamespace {
  /** `tools.email` */
  namespace: string;
  node: SettingsSchemaNode;
}

/** Every namespace in a schema tree, in the order the backend lists them. */
export function namespacesOf(schema: SettingsSchemaNode | undefined): SettingsNamespace[] {
  const out: SettingsNamespace[] = [];
  const walk = (node: SettingsSchemaNode) => {
    const ns = node["x-pincer-namespace"];
    if (ns) {
      out.push({ namespace: ns, node });
      return;
    }
    for (const child of Object.values(node.properties ?? {})) walk(child);
  };
  if (schema) walk(schema);
  return out;
}

export type FieldKind = "boolean" | "integer" | "number" | "string" | "secret";

export interface SettingsField {
  /** Path inside the namespace, as `values`, `missing` and errors name it: `smtp_host`, `accounts.primary.username`. */
  path: string;
  /** The stored key, with `*` for an entry id: `tools.email.accounts.*.username`. Labels are keyed by it. */
  key: string;
  kind: FieldKind;
  title: string;
  description?: string;
  default?: unknown;
  minimum?: number;
  maximum?: number;
  /** Env var names that set it (app scope only). */
  env: string[];
}

export interface SettingsCollection {
  /** `accounts` */
  name: string;
  /** The entry this UI edits: the schema's default entry. */
  entryId: string;
  title?: string;
  description?: string;
  fields: SettingsField[];
}

export interface SettingsLayout {
  fields: SettingsField[];
  collections: SettingsCollection[];
  /** Collections this UI cannot edit: no entry id to edit (no default entry, no allowed ids). */
  unsupported: string[];
}

/**
 * A field's schema with a nullable `anyOf` folded in: `int | None` reads as
 * its integer branch. The backend inlines every `$ref`, so there are none
 * left to resolve here.
 */
function unwrapNullable(node: SettingsSchemaNode): SettingsSchemaNode {
  const branches = node.anyOf?.filter((b) => b.type !== "null") ?? [];
  if (branches.length !== 1) return node;
  const { anyOf: _anyOf, ...rest } = node;
  return { ...branches[0], ...rest };
}

function fieldKind(node: SettingsSchemaNode): FieldKind {
  if (node.writeOnly || node.format === "password") return "secret";
  if (node.type === "boolean" || node.type === "integer" || node.type === "number") return node.type;
  return "string";
}

function fieldOf(name: string, path: string, raw: SettingsSchemaNode): SettingsField {
  const node = unwrapNullable(raw);
  return {
    path,
    key: node["x-pincer-key"] ?? path,
    kind: fieldKind(node),
    title: node.title ?? name,
    description: node.description,
    default: node.default,
    minimum: node.minimum,
    maximum: node.maximum,
    env: node["x-pincer-env"] ?? [],
  };
}

/** The namespace's own fields and its collections, each collection reduced to the entry the UI edits. */
export function layoutOf(node: SettingsSchemaNode): SettingsLayout {
  const fields: SettingsField[] = [];
  const collections: SettingsCollection[] = [];
  const unsupported: string[] = [];
  for (const [name, child] of Object.entries(node.properties ?? {})) {
    const entry = typeof child.additionalProperties === "object" ? child.additionalProperties : undefined;
    if (child.type === "object" && entry) {
      const entryId = child["x-pincer-default-entry"] ?? child.propertyNames?.enum?.[0];
      if (!entryId) {
        unsupported.push(name);
        if (import.meta.env.DEV) console.warn(`settings: ${node["x-pincer-namespace"] ?? "?"}.${name} has no entry to edit; not shown`);
        continue;
      }
      collections.push({
        name,
        entryId,
        title: entry.title,
        description: entry.description,
        fields: Object.entries(entry.properties ?? {}).map(([f, n]) => fieldOf(f, `${name}.${entryId}.${f}`, n)),
      });
      continue;
    }
    fields.push(fieldOf(name, name, child));
  }
  return { fields, collections, unsupported };
}

// ── reading a view ──────────────────────────────────────────────────────

function isFieldView(v: unknown): v is FieldView {
  return !!v && typeof v === "object" && "source" in v && "value" in v;
}

/** The value and source at a field path, if the view has it. */
export function fieldAt(values: SettingsValues | undefined, path: string): FieldView | undefined {
  let cur: unknown = values;
  for (const part of path.split(".")) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return isFieldView(cur) ? cur : undefined;
}

/** Whether a secret field has a stored value. */
export function isSecretSet(view: FieldView | undefined): boolean {
  const v = view?.value;
  return !!v && typeof v === "object" && (v as SecretValue).set === true;
}

/** Whether a collection entry has anything stored. */
export function hasEntry(values: SettingsValues | undefined, collection: string, entryId: string): boolean {
  const c = values?.[collection];
  return !!c && typeof c === "object" && !isFieldView(c) && entryId in c;
}

/**
 * A typed number as the field takes it, or `null` when it is not one the
 * field accepts (not a number, a fraction for an integer, out of bounds).
 */
export function parseNumber(field: SettingsField, text: string): number | null {
  const value = Number(text.trim());
  if (text.trim() === "" || !Number.isFinite(value)) return null;
  if (field.kind === "integer" && !Number.isInteger(value)) return null;
  if (field.minimum !== undefined && value < field.minimum) return null;
  if (field.maximum !== undefined && value > field.maximum) return null;
  return value;
}

/** Nest flat field paths into a PATCH body: `{"accounts.primary.username": "a"}` → `{accounts: {primary: {username: "a"}}}`. */
export function toPatch(changes: Record<string, unknown>): SettingsPatch {
  const out: SettingsPatch = {};
  for (const [path, value] of Object.entries(changes)) {
    const parts = path.split(".");
    let cur = out;
    for (const part of parts.slice(0, -1)) {
      const next = cur[part];
      if (!next || typeof next !== "object") cur[part] = {};
      cur = cur[part] as SettingsPatch;
    }
    cur[parts[parts.length - 1]] = value;
  }
  return out;
}

// ── errors ──────────────────────────────────────────────────────────────

export interface SettingsError {
  /** The sentence to show above the form. */
  message: string;
  /** Messages by field path, for the fields the server refused. */
  fields: Record<string, string>;
}

/**
 * What a failed settings request should show. The settings routes refuse a
 * PATCH with `{detail: {message, errors: {path: reason}}}`; a body FastAPI
 * itself rejects answers `{detail: [...]}`, which the client already reads.
 */
export function parseSettingsError(err: unknown): SettingsError {
  if (!(err instanceof ApiError)) return { message: err instanceof Error ? err.message : String(err), fields: {} };
  const detail = (err.body as { detail?: unknown } | undefined)?.detail;
  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    const { message, errors } = detail as { message?: unknown; errors?: unknown };
    const fields: Record<string, string> = {};
    if (errors && typeof errors === "object") {
      for (const [path, why] of Object.entries(errors as Record<string, unknown>)) fields[path] = String(why);
    }
    return { message: typeof message === "string" && message ? message : err.detail, fields };
  }
  return { message: err.detail, fields: { ...(err.fields ?? {}) } };
}

// ── requests and hooks ──────────────────────────────────────────────────

const path = (scope: SettingsScope, namespace: string) =>
  scope === "app" ? `/api/settings/app/${encodeURIComponent(namespace)}` : `/api/me/settings/${encodeURIComponent(namespace)}`;

export const settingsApi = {
  schema: (scope: SettingsScope) => request<SettingsSchemaNode>(`/api/settings/schema?scope=${scope}`),
  get: (scope: SettingsScope, namespace: string) => request<SettingsView>(path(scope, namespace)),
  update: (scope: SettingsScope, namespace: string, patch: SettingsPatch) =>
    request<SettingsView>(path(scope, namespace), { method: "PATCH", body: JSON.stringify(patch) }),
};

export const settingsKeys = {
  schema: (scope: SettingsScope) => ["settings", "schema", scope] as const,
  view: (scope: SettingsScope, namespace: string) => ["settings", scope, namespace] as const,
};

/** Every namespace of a scope. `app` needs an admin; ask only when `enabled`. */
export function useSettingsSchema(scope: SettingsScope, enabled = true) {
  return useQuery<SettingsSchemaNode, ApiError>({
    queryKey: settingsKeys.schema(scope),
    queryFn: () => settingsApi.schema(scope),
    enabled: enabled && isConnected(),
    staleTime: 5 * 60_000,
  });
}

/** One namespace's values in a scope. */
export function useSettings(scope: SettingsScope, namespace: string, enabled = true) {
  return useQuery<SettingsView, ApiError>({
    queryKey: settingsKeys.view(scope, namespace),
    queryFn: () => settingsApi.get(scope, namespace),
    enabled: enabled && isConnected(),
  });
}

/** Save changed fields; the answer is the fresh view and replaces the cached one. */
export function useUpdateSettings(scope: SettingsScope, namespace: string) {
  const qc = useQueryClient();
  return useMutation<SettingsView, ApiError, SettingsPatch>({
    mutationFn: (patch) => settingsApi.update(scope, namespace, patch),
    onSuccess: (view) => {
      qc.setQueryData(settingsKeys.view(scope, namespace), view);
      // What an admin changes is what every identity inherits.
      if (scope === "app") void qc.invalidateQueries({ queryKey: settingsKeys.view("user", namespace) });
    },
  });
}
