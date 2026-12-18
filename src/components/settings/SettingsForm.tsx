/**
 * One settings namespace as a form, drawn from its JSON Schema.
 *
 * The form starts from what the view shows and sends only what changed: a
 * value that differs from the field's current one, or a Reset (`null`). A
 * value typed back to what the field already is, or a switch toggled back,
 * is no change, so a field nobody really changed keeps its source.
 *
 * A field set in this form's own scope shows its value and Reset. Any other
 * field shows what it inherits (the view's `inherited`: an admin's value, an
 * env var, the default) as its placeholder, with where it comes from. After
 * Reset the field shows what it will fall back to. A secret is never shown:
 * "stored" when there is one, Clear to remove it, an empty input keeps it.
 *
 * When the view changes underneath (a refetch, the admin saving elsewhere),
 * what the person has typed is kept; only untouched fields follow the view.
 */
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  fieldAt,
  hasEntry,
  isSecretSet,
  layoutOf,
  parseNumber,
  parseSettingsError,
  toPatch,
  type FieldView,
  type SettingsCollection,
  type SettingsError,
  type SettingsField,
  type SettingsPatch,
  type SettingsSchemaNode,
  type SettingsScope,
  type SettingsView,
} from "@/lib/api/settings";
import { useVoiceT } from "@/i18n/voice";

/** What a control holds: text for inputs, a flag for switches. */
type FormValue = string | boolean;
type FormValues = Record<string, FormValue>;

const LINK_BUTTON =
  "rounded-[6px] text-xs underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] disabled:opacity-50";

export interface SettingsFormProps {
  scope: SettingsScope;
  namespace: string;
  node: SettingsSchemaNode;
  view: SettingsView;
  /** Send the PATCH; resolves with the fresh view. */
  onSave: (patch: SettingsPatch) => Promise<SettingsView>;
  /** Called after a successful save. */
  onSaved?: () => void;
}

/** How one field stands in a view, for this form's scope. */
interface FieldState {
  current: FieldView | undefined;
  /** Set in this scope (Reset applies). */
  own: boolean;
  /** What it is without this scope's value. */
  fallback: FieldView | undefined;
}

function fieldState(field: SettingsField, view: SettingsView, scope: SettingsScope): FieldState {
  const current = fieldAt(view.values, field.path);
  const own = current?.source === scope;
  // A backend without `inherited`: a field not set here already shows what it inherits.
  const fallback = fieldAt(view.inherited, field.path) ?? (own ? undefined : current);
  return { current, own, fallback };
}

/** A value as it reads in a text input or placeholder. */
function asText(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

/** What a control starts with: the field's own value, else empty (the placeholder shows the rest). */
function initialValue(field: SettingsField, state: FieldState): FormValue {
  if (field.kind === "boolean") return Boolean(state.current?.value ?? state.fallback?.value ?? field.default);
  if (field.kind === "secret") return "";
  return state.own ? asText(state.current?.value) : "";
}

/** Each field's starting value in a view, by field path. */
function initialValues(fields: SettingsField[], view: SettingsView, scope: SettingsScope): FormValues {
  const flat: FormValues = {};
  for (const f of fields) flat[f.path] = initialValue(f, fieldState(f, view, scope));
  return flat;
}

/** What Save would send for one field; `invalid` = it cannot be sent as typed (a bad number). */
type Change = { kind: "none" } | { kind: "set"; value: unknown } | { kind: "invalid" };

function changeOf(field: SettingsField, typed: FormValue, state: FieldState, reset: boolean): Change {
  if (reset) return state.own ? { kind: "set", value: null } : { kind: "none" };
  if (field.kind === "boolean") {
    const value = Boolean(typed);
    return value === Boolean(state.current?.value ?? field.default) ? { kind: "none" } : { kind: "set", value };
  }
  const text = String(typed);
  if (field.kind === "secret") return text === "" ? { kind: "none" } : { kind: "set", value: text };
  if (text.trim() === "") return state.own ? { kind: "set", value: null } : { kind: "none" };
  let value: unknown = text;
  if (field.kind === "integer" || field.kind === "number") {
    value = parseNumber(field, text);
    if (value === null) return { kind: "invalid" };
  }
  // The value it already has (its own, or the one it inherits) is no change.
  return value === state.current?.value || (!state.own && value === state.fallback?.value) ? { kind: "none" } : { kind: "set", value };
}

interface FieldRowProps {
  field: SettingsField;
  id: string;
  scope: SettingsScope;
  state: FieldState;
  reset: boolean;
  missing: boolean;
  error?: string;
  control: ReturnType<typeof useForm<FormValues>>["control"];
  register: ReturnType<typeof useForm<FormValues>>["register"];
  onReset: () => void;
  onEdit: () => void;
}

function FieldRow({ field, id, scope, state, reset, missing, error, control, register, onReset, onEdit }: FieldRowProps) {
  const t = useVoiceT("voice-settings");
  const label = t(`fields.${field.key}.label`, { defaultValue: field.title });
  const hint = t(`fields.${field.key}.hint`, { defaultValue: field.description ?? "" });
  const hintId = `${id}-hint`;
  const showsOwn = state.own && !reset;
  const placeholder = showsOwn ? undefined : asText(state.fallback?.value ?? field.default);

  let sourceLine: string | null = null;
  if (reset) sourceLine = t("source.willReset", { source: t(`source.${state.fallback?.source ?? "default"}`) });
  else if (field.kind !== "secret") sourceLine = showsOwn ? t("source.own") : t(`source.${state.fallback?.source ?? "default"}`);

  const common = {
    id,
    "aria-describedby": hintId,
    "aria-invalid": error ? true : undefined,
  } as const;

  let input;
  if (field.kind === "boolean") {
    input = (
      <Controller
        name={field.path}
        control={control}
        render={({ field: f }) => (
          <Switch
            {...common}
            checked={Boolean(f.value)}
            onCheckedChange={(v) => {
              f.onChange(v);
              onEdit();
            }}
          />
        )}
      />
    );
  } else {
    const numeric = field.kind === "integer" || field.kind === "number";
    const stored = field.kind === "secret" && isSecretSet(state.current) && !reset;
    input = (
      <Input
        {...common}
        {...register(field.path, { onChange: onEdit })}
        type={field.kind === "secret" ? "password" : numeric ? "number" : "text"}
        autoComplete={field.kind === "secret" ? "new-password" : undefined}
        inputMode={numeric ? "numeric" : undefined}
        min={field.minimum}
        max={field.maximum}
        step={field.kind === "integer" ? 1 : undefined}
        placeholder={field.kind === "secret" ? (stored ? t("secret.stored") : "") : placeholder}
        className="rounded-[10px]"
      />
    );
  }

  const canReset = field.kind === "secret" ? isSecretSet(state.current) && state.own && !reset : showsOwn;

  return (
    <div className="space-y-1.5" data-field={field.path}>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={id} className="flex items-center gap-2">
          {label}
          {missing && <span className="plat-pill plat-pill-warn">{t("required")}</span>}
        </Label>
        {canReset && (
          <button type="button" onClick={onReset} className={`${LINK_BUTTON} text-[var(--text-3)] hover:text-[var(--ink)]`}>
            {field.kind === "secret" ? t("secret.clear") : t("reset")}
          </button>
        )}
      </div>
      {input}
      <div id={hintId} className="space-y-0.5 text-xs text-[var(--text-3)]">
        {hint && <p>{hint}</p>}
        {sourceLine && <p>{sourceLine}</p>}
        {scope === "app" && field.env.length > 0 && (
          <p>
            {t("envVars")} <code className="break-all">{field.env.join(", ")}</code>
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-[var(--bad-fg)]">
          {error}
        </p>
      )}
    </div>
  );
}

interface RemoveEntryProps {
  label: string;
  title: string;
  body: string;
  cancel: string;
  disabled: boolean;
  onConfirm: () => void;
}

function RemoveEntry({ label, title, body, cancel, disabled, onConfirm }: RemoveEntryProps) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button type="button" disabled={disabled} className={`${LINK_BUTTON} text-[var(--bad-fg)]`}>
          {label}
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{label}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function SettingsForm({ scope, namespace, node, view, onSave, onSaved }: SettingsFormProps) {
  const t = useVoiceT("voice-settings");
  const layout = useMemo(() => layoutOf(node), [node]);
  const allFields = useMemo(() => [...layout.fields, ...layout.collections.flatMap((c) => c.fields)], [layout]);
  const idPrefix = `settings-${scope}-${namespace.replace(/\./g, "-")}`;

  const states = useMemo(() => new Map(allFields.map((f) => [f.path, fieldState(f, view, scope)])), [allFields, view, scope]);
  // Field paths contain dots, which react-hook-form reads as nesting; it gets the nested shape.
  const initial = useMemo(() => toPatch(initialValues(allFields, view, scope)) as FormValues, [allFields, view, scope]);

  const form = useForm<FormValues>({ defaultValues: initial });
  const [resets, setResets] = useState<Set<string>>(new Set());
  const [error, setError] = useState<SettingsError | null>(null);
  const [busy, setBusy] = useState(false);

  // A fresh view (a refetch, an admin saving elsewhere): untouched fields follow it, typed ones stay.
  useEffect(() => {
    form.reset(initial, { keepDirtyValues: true });
  }, [form, initial]);

  form.watch(); // re-render on every keystroke: Save and the change list follow what is typed
  const valueAt = (path: string): FormValue => form.getValues(path);

  const changes: Record<string, unknown> = {};
  const invalid: Record<string, string> = {};
  for (const field of allFields) {
    const change = changeOf(field, valueAt(field.path), states.get(field.path)!, resets.has(field.path));
    if (change.kind === "set") changes[field.path] = change.value;
    if (change.kind === "invalid") {
      invalid[field.path] = t("invalidNumber", { min: field.minimum ?? "", max: field.maximum ?? "" });
    }
  }
  const dirty = Object.keys(changes).length > 0 || Object.keys(invalid).length > 0;
  const missing = new Set(view.missing);

  const unreset = (path: string) =>
    setResets((r) => {
      if (!r.has(path)) return r;
      const next = new Set(r);
      next.delete(path);
      return next;
    });

  const reset = (field: SettingsField) => {
    const state = states.get(field.path)!;
    setResets((r) => new Set(r).add(field.path));
    // Show what it falls back to, not what it was.
    const back = field.kind === "boolean" ? Boolean(state.fallback?.value ?? field.default) : "";
    form.setValue(field.path, back, { shouldDirty: true });
  };

  /** Send a patch; after it, `fields` start over from the fresh view and everything else typed stays. */
  const save = async (patch: SettingsPatch, fields: SettingsField[]) => {
    setBusy(true);
    setError(null);
    try {
      const fresh = initialValues(fields, await onSave(patch), scope);
      for (const f of fields) form.resetField(f.path, { defaultValue: fresh[f.path] });
      setResets((r) => {
        const next = new Set(r);
        for (const f of fields) next.delete(f.path);
        return next;
      });
      onSaved?.();
    } catch (err) {
      setError(parseSettingsError(err));
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (Object.keys(invalid).length) {
      setError({ message: t("fixFields"), fields: invalid });
      return;
    }
    if (!Object.keys(changes).length) return;
    void save(toPatch(changes), allFields);
  };

  const row = (field: SettingsField) => (
    <FieldRow
      key={field.path}
      field={field}
      id={`${idPrefix}-${field.path.replace(/\./g, "-")}`}
      scope={scope}
      state={states.get(field.path)!}
      reset={resets.has(field.path)}
      missing={missing.has(field.path)}
      error={error?.fields[field.path]}
      control={form.control}
      register={form.register}
      onReset={() => reset(field)}
      onEdit={() => unreset(field.path)}
    />
  );

  const collection = (c: SettingsCollection) => {
    const exists = hasEntry(view.values, c.name, c.entryId);
    const k = `collections.${namespace}.${c.name}`;
    return (
      <fieldset key={c.name} className="space-y-4">
        <legend className="sr-only">{t(`${k}.title`, { defaultValue: c.title ?? c.name })}</legend>
        {!exists && (
          <p className="rounded-[10px] border border-[var(--line)] px-3 py-2 text-xs text-[var(--text-3)]">
            {t(`${k}.empty`, { defaultValue: t("notConfigured") })}
          </p>
        )}
        {c.fields.map(row)}
        {exists && (
          <RemoveEntry
            label={t(`${k}.remove`, { defaultValue: t("remove") })}
            title={t(`${k}.removeTitle`, { defaultValue: t("removeTitle") })}
            body={t(`${k}.removeBody`, { defaultValue: t("removeBody") })}
            cancel={t("cancel")}
            disabled={busy}
            onConfirm={() => void save(toPatch({ [`${c.name}.${c.entryId}`]: null }), c.fields)}
          />
        )}
      </fieldset>
    );
  };

  const placed = new Set(allFields.map((f) => f.path));
  const unplaced = error ? Object.entries(error.fields).filter(([p]) => !placed.has(p)) : [];

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={busy} className="space-y-4">
      {layout.fields.map(row)}
      {layout.collections.map(collection)}

      {error && (
        <div role="alert" className="rounded-[10px] border border-[var(--line)] px-3 py-2 text-xs text-[var(--bad-fg)]">
          <p>{error.message}</p>
          {unplaced.map(([p, why]) => (
            <p key={p}>{t("fieldError", { field: p, reason: why })}</p>
          ))}
        </div>
      )}

      <Button type="submit" disabled={!dirty || busy} className="w-full rounded-[12px]">
        {busy ? t("saving") : t("save")}
      </Button>
    </form>
  );
}
