/**
 * The state behind `SettingsForm`: what each field is in the view, what the
 * person typed or marked, what Save would send, and the save itself.
 *
 * A field's **effective value** is what it resolves to now: its value in the
 * view, else what it inherits, else the schema default. A typed value equal
 * to it is no change, so a field nobody really changed keeps its source.
 *
 * Marks are explicit actions on a field: **reset** (back to what it
 * inherits, `null`) and **empty** (store `""` over an inherited value).
 * Clearing a text box the person set is a reset too; only "Leave empty"
 * stores an empty value.
 */
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  fieldAt,
  layoutOf,
  parseNumber,
  parseSettingsError,
  toPatch,
  type FieldView,
  type SettingsError,
  type SettingsField,
  type SettingsLayout,
  type SettingsPatch,
  type SettingsSchemaNode,
  type SettingsScope,
  type SettingsView,
} from "@/lib/api/settings";

/** What a control holds: text for inputs, a flag for switches. */
export type FormValue = string | boolean;
export type FormValues = Record<string, FormValue>;

/**
 * What Save does with a field besides its typed value. `keepOn` / `keepOff`
 * hold the value seen when the person asked: the inherited one may change before Save.
 */
export type Mark = "reset" | "empty" | "keepOn" | "keepOff";

/** The value a switch is kept at, if it is. */
export function keptValue(mark: Mark | undefined): boolean | undefined {
  if (mark === "keepOn") return true;
  return mark === "keepOff" ? false : undefined;
}

/** How one field stands in a view, for the form's scope. */
export interface FieldState {
  current: FieldView | undefined;
  /** Set in this scope: Reset applies. */
  own: boolean;
  /** What it falls back to without this scope's value. */
  fallback: FieldView | undefined;
}

/** Why a typed number cannot be sent; picks the message. */
export type InvalidNumber = { kind: "integer" | "number"; min?: number; max?: number };

export function fieldState(field: SettingsField, view: SettingsView, scope: SettingsScope): FieldState {
  const current = fieldAt(view.values, field.path);
  const own = current?.source === scope;
  // Not set here: the view's value already is what it inherits.
  const fallback = fieldAt(view.inherited, field.path) ?? (own ? undefined : current);
  return { current, own, fallback };
}

/** What the field resolves to now. */
export function effectiveValue(field: SettingsField, state: FieldState): unknown {
  return state.current?.value ?? state.fallback?.value ?? field.default;
}

/** What it falls back to on Reset. */
export function fallbackValue(field: SettingsField, state: FieldState): unknown {
  return state.fallback?.value ?? field.default;
}

/** A value as it reads in a text input or placeholder. */
export function asText(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function initialValue(field: SettingsField, state: FieldState): FormValue {
  if (field.kind === "boolean") return Boolean(effectiveValue(field, state));
  if (field.kind === "secret") return "";
  return state.own ? asText(state.current?.value) : "";
}

function initialValues(fields: SettingsField[], view: SettingsView, scope: SettingsScope): FormValues {
  const flat: FormValues = {};
  for (const f of fields) flat[f.path] = initialValue(f, fieldState(f, view, scope));
  return flat;
}

type Change = { kind: "none" } | { kind: "set"; value: unknown } | { kind: "invalid"; reason: InvalidNumber };

const NONE: Change = { kind: "none" };
const set = (value: unknown): Change => ({ kind: "set", value });

function booleanChange(field: SettingsField, typed: FormValue, state: FieldState): Change {
  const value = Boolean(typed);
  return value === Boolean(effectiveValue(field, state)) ? NONE : set(value);
}

function secretChange(typed: FormValue): Change {
  // An empty box keeps the stored secret; Clear (a reset) removes it.
  return typed === "" ? NONE : set(String(typed));
}

function numberChange(field: SettingsField, typed: FormValue, state: FieldState): Change {
  const text = String(typed);
  if (text.trim() === "") return state.own ? set(null) : NONE;
  const value = parseNumber(field, text);
  if (value === null) return { kind: "invalid", reason: { kind: field.kind === "integer" ? "integer" : "number", min: field.minimum, max: field.maximum } };
  return value === effectiveValue(field, state) ? NONE : set(value);
}

function textChange(field: SettingsField, typed: FormValue, state: FieldState): Change {
  const text = String(typed);
  if (state.own) {
    if (text === asText(state.current?.value)) return NONE;
    // Clearing what the person set brings back what it inherits.
    return text === "" ? set(null) : set(text);
  }
  return text === "" || text === asText(effectiveValue(field, state)) ? NONE : set(text);
}

function changeOf(field: SettingsField, typed: FormValue, state: FieldState, mark: Mark | undefined): Change {
  if (mark === "reset") return state.own ? set(null) : NONE;
  if (mark === "empty") return effectiveValue(field, state) === "" ? NONE : set("");
  const kept = keptValue(mark);
  if (kept !== undefined) return state.own && Boolean(state.current?.value) === kept ? NONE : set(kept);
  switch (field.kind) {
    case "boolean":
      return booleanChange(field, typed, state);
    case "secret":
      return secretChange(typed);
    case "integer":
    case "number":
      return numberChange(field, typed, state);
    default:
      return textChange(field, typed, state);
  }
}

export interface SettingsFormState {
  layout: SettingsLayout;
  form: ReturnType<typeof useForm<FormValues>>;
  stateOf: (field: SettingsField) => FieldState;
  markOf: (field: SettingsField) => Mark | undefined;
  /** Typed numbers that cannot be sent, by field path. */
  invalid: Record<string, InvalidNumber>;
  /** Whether Save has anything to do (a change, or an invalid number to point out). */
  dirty: boolean;
  busy: boolean;
  error: SettingsError | null;
  /** Show the invalid numbers as the form's error. */
  showInvalid: (messages: Record<string, string>, message: string) => void;
  reset: (field: SettingsField) => void;
  leaveEmpty: (field: SettingsField) => void;
  /** Store a switch's inherited value as this scope's own, so a later change above does not reach it. */
  keep: (field: SettingsField) => void;
  /** The person typed into the field: its mark no longer applies. */
  edited: (field: SettingsField) => void;
  /** Save every change. */
  submit: () => Promise<void>;
  /** Remove a collection's entry. */
  removeEntry: (collection: string, entryId: string) => Promise<void>;
}

export function useSettingsForm({
  scope,
  node,
  view,
  onSave,
  onSaved,
}: {
  scope: SettingsScope;
  node: SettingsSchemaNode;
  view: SettingsView;
  onSave: (patch: SettingsPatch) => Promise<SettingsView>;
  onSaved?: () => void;
}): SettingsFormState {
  const layout = useMemo(() => layoutOf(node), [node]);
  const allFields = useMemo(() => [...layout.fields, ...layout.collections.flatMap((c) => c.fields)], [layout]);
  const states = useMemo(() => new Map(allFields.map((f) => [f.path, fieldState(f, view, scope)])), [allFields, view, scope]);
  const stateOf = (field: SettingsField): FieldState => states.get(field.path) ?? fieldState(field, view, scope);

  // Field paths contain dots, which react-hook-form reads as nesting; it gets the nested shape.
  const initial = useMemo(() => toPatch(initialValues(allFields, view, scope)) as FormValues, [allFields, view, scope]);
  const form = useForm<FormValues>({ defaultValues: initial });
  const [marks, setMarks] = useState<Map<string, Mark>>(new Map());
  const [error, setError] = useState<SettingsError | null>(null);
  const [busy, setBusy] = useState(false);

  // A fresh view (a refetch, an admin saving elsewhere): untouched fields follow it, typed ones stay.
  useEffect(() => {
    form.reset(initial, { keepDirtyValues: true });
  }, [form, initial]);

  // Subscribe to every keystroke: the change list and Save follow what is typed.
  useWatch({ control: form.control });

  const changes: Record<string, unknown> = {};
  const invalid: Record<string, InvalidNumber> = {};
  for (const field of allFields) {
    const change = changeOf(field, form.getValues(field.path), stateOf(field), marks.get(field.path));
    if (change.kind === "set") changes[field.path] = change.value;
    if (change.kind === "invalid") invalid[field.path] = change.reason;
  }

  const mark = (field: SettingsField, m: Mark | null) =>
    setMarks((prev) => {
      if (m === null && !prev.has(field.path)) return prev;
      const next = new Map(prev);
      if (m === null) next.delete(field.path);
      else next.set(field.path, m);
      return next;
    });

  /**
   * Send `patch` for `paths`. Afterwards each of those fields starts over from
   * the fresh view, unless it was edited again while the request ran: what
   * was typed after Save was not sent and stays.
   */
  const send = async (patch: SettingsPatch, paths: string[]) => {
    const sent = new Map(paths.map((p) => [p, form.getValues(p)]));
    const sentMarks = new Map(paths.map((p) => [p, marks.get(p)]));
    setBusy(true);
    setError(null);
    try {
      const fresh = await onSave(patch);
      const freshValues = initialValues(allFields, fresh, scope);
      for (const [path, value] of sent) {
        if (form.getValues(path) === value) form.resetField(path, { defaultValue: freshValues[path] });
      }
      setMarks((prev) => {
        const next = new Map(prev);
        for (const [path, m] of sentMarks) if (next.get(path) === m) next.delete(path);
        return next;
      });
      onSaved?.();
    } catch (err) {
      setError(parseSettingsError(err));
    } finally {
      setBusy(false);
    }
  };

  return {
    layout,
    form,
    stateOf,
    markOf: (field) => marks.get(field.path),
    invalid,
    dirty: Object.keys(changes).length > 0 || Object.keys(invalid).length > 0,
    busy,
    error,
    showInvalid: (fields, message) => setError({ message, fields }),
    reset: (field) => {
      mark(field, "reset");
      // Show what it falls back to, not what it was.
      const back = field.kind === "boolean" ? Boolean(fallbackValue(field, stateOf(field))) : "";
      form.setValue(field.path, back, { shouldDirty: true });
    },
    leaveEmpty: (field) => {
      mark(field, "empty");
      form.setValue(field.path, "", { shouldDirty: true });
    },
    keep: (field) => {
      mark(field, effectiveValue(field, stateOf(field)) ? "keepOn" : "keepOff");
    },
    edited: (field) => mark(field, null),
    submit: async () => {
      if (busy || Object.keys(invalid).length || !Object.keys(changes).length) return;
      await send(toPatch(changes), Object.keys(changes));
    },
    removeEntry: async (collection, entryId) => {
      const fields = layout.collections.find((c) => c.name === collection)?.fields ?? [];
      await send(toPatch({ [`${collection}.${entryId}`]: null }), fields.map((f) => f.path));
    },
  };
}
