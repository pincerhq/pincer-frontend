/**
 * One settings namespace as a form, drawn from its JSON Schema. The state —
 * what changed, marks, saving — lives in `useSettingsForm`; this is the view.
 *
 * A field set in this form's own scope shows its value, "Set here" and
 * Reset. Any other field shows what it inherits (the view's `inherited`: an
 * admin's value, an env var, the default) as its placeholder, with where it
 * comes from. After Reset the field shows what it will fall back to. A
 * secret is never shown: "stored" when there is one, Clear to remove it, an
 * empty input keeps it. A text field that would inherit something offers
 * "Leave empty" to store an empty value instead.
 *
 * `inherited` comes from the backend's settings view. Without it, a field
 * not set here still shows what it inherits (the view's value is exactly
 * that), but a field set here cannot show what Reset brings back.
 */
import type { FormEvent } from "react";
import { Controller } from "react-hook-form";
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
  hasEntry,
  isSecretSet,
  type SettingsCollection,
  type SettingsField,
  type SettingsPatch,
  type SettingsSchemaNode,
  type SettingsScope,
  type SettingsView,
} from "@/lib/api/settings";
import { useVoiceT } from "@/i18n/voice";
import {
  asText,
  effectiveValue,
  fallbackValue,
  keptValue,
  useSettingsForm,
  type FieldState,
  type InvalidNumber,
  type Mark,
  type SettingsFormState,
} from "./useSettingsForm";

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

/** The message key for a number the field does not take, by kind and bounds. */
function invalidKey(reason: InvalidNumber): string {
  const hasMin = reason.min !== undefined;
  const hasMax = reason.max !== undefined;
  const bounds = hasMin && hasMax ? "Range" : hasMin ? "Min" : hasMax ? "Max" : "";
  return `invalid.${reason.kind}${bounds}`;
}

function inputTypeOf(field: SettingsField): "password" | "text" {
  // Numbers too: a number input reads "" for partial text such as "-" or "1e",
  // which would look like a cleared field; parseNumber checks what was typed.
  return field.kind === "secret" ? "password" : "text";
}

function inputModeOf(field: SettingsField): "numeric" | "decimal" | undefined {
  if (field.kind === "integer") return "numeric";
  if (field.kind === "number") return "decimal";
  return undefined;
}

interface FieldRowProps {
  field: SettingsField;
  id: string;
  scope: SettingsScope;
  state: FieldState;
  mark: Mark | undefined;
  missing: boolean;
  error?: string;
  form: SettingsFormState;
}

function FieldRow({ field, id, scope, state, mark, missing, error, form }: FieldRowProps) {
  const t = useVoiceT("voice-settings");
  const label = t(`fields.${field.key}.label`, { defaultValue: field.title });
  const hint = t(`fields.${field.key}.hint`, { defaultValue: field.description ?? "" });
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const showsOwn = state.own && mark === undefined;
  const fallback = asText(fallbackValue(field, state));
  const fallbackSource = t(`source.${state.fallback?.source ?? "default"}`);
  const currentSource = t(`source.${state.current?.source ?? state.fallback?.source ?? "default"}`);

  let sourceLine: string | null = null;
  if (mark === "reset") sourceLine = t("source.willReset", { source: fallbackSource });
  else if (mark === "empty") sourceLine = t("source.willBeEmpty");
  else if (keptValue(mark) !== undefined) sourceLine = t("source.willKeep");
  else if (field.kind !== "secret") sourceLine = showsOwn ? t("source.own") : currentSource;

  let placeholder = "";
  if (field.kind === "secret") {
    if (isSecretSet(state.current) && mark !== "reset") placeholder = t("secret.stored");
  } else if (mark === "reset") {
    placeholder = fallback;
  } else if (!showsOwn && mark !== "empty") {
    placeholder = asText(state.current?.value ?? state.fallback?.value ?? field.default);
  }

  const common = {
    id,
    "aria-describedby": error ? `${hintId} ${errorId}` : hintId,
    "aria-invalid": error ? true : undefined,
  } as const;
  const onEdit = () => form.edited(field);

  const input =
    field.kind === "boolean" ? (
      <Controller
        name={field.path}
        control={form.form.control}
        render={({ field: f }) => (
          <Switch
            {...common}
            checked={keptValue(mark) ?? Boolean(f.value)}
            onCheckedChange={(v) => {
              f.onChange(v);
              onEdit();
            }}
          />
        )}
      />
    ) : (
      <Input
        {...common}
        {...form.form.register(field.path, { onChange: onEdit })}
        type={inputTypeOf(field)}
        autoComplete={field.kind === "secret" ? "new-password" : undefined}
        inputMode={inputModeOf(field)}
        placeholder={placeholder}
        className="rounded-[10px]"
      />
    );

  const canReset = field.kind === "secret" ? isSecretSet(state.current) && state.own && mark === undefined : showsOwn;
  const ownEmpty = state.own && asText(state.current?.value) === "";
  // An inherited switch already shows the value the person wants, so there is nothing to toggle: let them pin it.
  const inheritedOn = Boolean(effectiveValue(field, state));
  const canKeep =
    scope === "user" && field.kind === "boolean" && !state.own && mark === undefined && Boolean(form.form.getValues(field.path)) === inheritedOn;
  const canLeaveEmpty = field.kind === "string" && mark === undefined && fallback !== "" && !ownEmpty;

  return (
    <div className="space-y-1.5" data-field={field.path}>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={id} className="flex items-center gap-2">
          {label}
          {missing && <span className="plat-pill plat-pill-warn">{t("required")}</span>}
        </Label>
        <span className="flex items-center gap-3">
          {canLeaveEmpty && (
            <button
              type="button"
              onClick={() => form.leaveEmpty(field)}
              aria-label={t("leaveEmptyFor", { field: label })}
              className={`${LINK_BUTTON} text-[var(--text-3)] hover:text-[var(--ink)]`}
            >
              {t("leaveEmpty")}
            </button>
          )}
          {canKeep && (
            <button
              type="button"
              onClick={() => form.keep(field)}
              aria-label={t(inheritedOn ? "keepOnFor" : "keepOffFor", { field: label })}
              className={`${LINK_BUTTON} text-[var(--text-3)] hover:text-[var(--ink)]`}
            >
              {t(inheritedOn ? "keepOn" : "keepOff")}
            </button>
          )}
          {canReset && (
            <button
              type="button"
              onClick={() => form.reset(field)}
              aria-label={field.kind === "secret" ? t("secret.clearFor", { field: label }) : t("resetFor", { field: label })}
              className={`${LINK_BUTTON} text-[var(--text-3)] hover:text-[var(--ink)]`}
            >
              {field.kind === "secret" ? t("secret.clear") : t("reset")}
            </button>
          )}
        </span>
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
        <p id={errorId} role="alert" className="text-xs text-[var(--bad-fg)]">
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
  const form = useSettingsForm({ scope, node, view, onSave, onSaved });
  const { layout, error } = form;
  const idPrefix = `settings-${scope}-${namespace.replace(/\./g, "-")}`;
  const missing = new Set(view.missing);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const invalid = Object.entries(form.invalid);
    if (invalid.length) {
      const messages = Object.fromEntries(invalid.map(([path, reason]) => [path, t(invalidKey(reason), { min: reason.min, max: reason.max })]));
      form.showInvalid(messages, t("fixFields"));
      return;
    }
    void form.submit();
  };

  const row = (field: SettingsField) => (
    <FieldRow
      key={field.path}
      field={field}
      id={`${idPrefix}-${field.path.replace(/\./g, "-")}`}
      scope={scope}
      state={form.stateOf(field)}
      mark={form.markOf(field)}
      missing={missing.has(field.path)}
      error={error?.fields[field.path]}
      form={form}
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
            disabled={form.busy}
            onConfirm={() => void form.removeEntry(c.name, c.entryId)}
          />
        )}
      </fieldset>
    );
  };

  const placed = new Set([...layout.fields, ...layout.collections.flatMap((c) => c.fields)].map((f) => f.path));
  const unplaced = error ? Object.entries(error.fields).filter(([p]) => !placed.has(p)) : [];

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={form.busy} className="space-y-4">
      {layout.fields.map(row)}
      {layout.collections.map(collection)}

      {layout.unsupported.length > 0 && (
        <p className="rounded-[10px] border border-[var(--line)] px-3 py-2 text-xs text-[var(--text-3)]">
          {t("unsupported", { names: layout.unsupported.join(", ") })}
        </p>
      )}

      {error && (
        <div role="alert" className="rounded-[10px] border border-[var(--line)] px-3 py-2 text-xs text-[var(--bad-fg)]">
          <p>{error.message}</p>
          {unplaced.map(([p, why]) => (
            <p key={p}>{t("fieldError", { field: p, reason: why })}</p>
          ))}
        </div>
      )}

      <Button type="submit" disabled={!form.dirty || form.busy} className="w-full rounded-[12px]">
        {form.busy ? t("saving") : t("save")}
      </Button>
    </form>
  );
}
