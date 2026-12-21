/**
 * Every namespace of a settings scope as an accordion, with what to show
 * while the schema loads, when it cannot be had and when it is empty. The
 * application settings page (scope `app`) and the "My settings" panel (scope
 * `user`) both draw their sections with it. Who may see a scope is the
 * caller's to say (`enabled`), and so is every text.
 */
import { Accordion } from "@/components/ui/accordion";
import { namespacesOf, useSettingsSchema, type SettingsScope } from "@/lib/api/settings";
import { cn } from "@/lib/utils";
import { SettingsSection } from "./SettingsSection";

export interface SettingsSectionsTexts {
  loading: string;
  empty: string;
  error: string;
  /** Not `enabled`, or refused by the backend (403). */
  forbidden: string;
}

export interface SettingsSectionsProps {
  scope: SettingsScope;
  /** False: nothing is asked for, and nothing still cached is shown, only `texts.forbidden`. */
  enabled?: boolean;
  /** Which sections start open. */
  initiallyOpen: "all" | "first";
  texts: SettingsSectionsTexts;
  /** Text size of the lines from `texts`. */
  textClassName?: string;
}

export function SettingsSections({ scope, enabled = true, initiallyOpen, texts, textClassName = "text-sm" }: SettingsSectionsProps) {
  const schema = useSettingsSchema(scope, enabled);
  const namespaces = namespacesOf(schema.data);

  const note = (text: string) => <p className={cn(textClassName, "text-[var(--text-3)]")}>{text}</p>;
  const alert = (text: string) => (
    <p role="alert" className={cn(textClassName, "text-[var(--bad-fg)]")}>
      {text}
    </p>
  );

  if (!enabled || schema.error?.status === 403) return alert(texts.forbidden);
  if (schema.isPending) return note(texts.loading);
  if (schema.isError && namespaces.length === 0) return alert(texts.error);
  if (namespaces.length === 0) return note(texts.empty);
  return (
    <>
      {schema.isError && alert(texts.error)}
      <Accordion
        type="multiple"
        defaultValue={(initiallyOpen === "all" ? namespaces : namespaces.slice(0, 1)).map((n) => n.namespace)}
        className="rounded-[14px] border border-[var(--line)] bg-[var(--paper)] px-4"
      >
        {namespaces.map(({ namespace, node }) => (
          <SettingsSection key={namespace} scope={scope} namespace={namespace} node={node} />
        ))}
      </Accordion>
    </>
  );
}
