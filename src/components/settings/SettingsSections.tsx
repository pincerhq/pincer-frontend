/**
 * Every namespace of a settings scope as an accordion, with what to show
 * while the schema loads, when it cannot be had and when it is empty. The
 * application settings page (scope `app`) and the "My settings" panel (scope
 * `user`) both draw their sections with it.
 *
 * `app` is asked for by an admin only: the backend answers 403 to anyone
 * else. The page's route is gated too, but this does not rely on it, and a
 * schema still cached from before the flag was withdrawn is not shown.
 */
import { Accordion } from "@/components/ui/accordion";
import { namespacesOf, useSettingsSchema, type SettingsScope } from "@/lib/api/settings";
import { cn } from "@/lib/utils";
import { useVoiceT } from "@/i18n/voice";
import { useIsAdmin } from "@/stores/session";
import { SettingsSection } from "./SettingsSection";

export interface SettingsSectionsProps {
  scope: SettingsScope;
  /** Which sections start open. */
  initiallyOpen: "all" | "first";
  emptyText: string;
  errorText: string;
  /** Text size of the loading, empty and error lines. */
  textClassName?: string;
}

export function SettingsSections({ scope, initiallyOpen, emptyText, errorText, textClassName = "text-sm" }: SettingsSectionsProps) {
  const t = useVoiceT("voice-settings");
  const isAdmin = useIsAdmin();
  const allowed = scope === "user" || isAdmin;
  const schema = useSettingsSchema(scope, allowed);
  const namespaces = namespacesOf(schema.data);

  const note = (text: string) => <p className={cn(textClassName, "text-[var(--text-3)]")}>{text}</p>;
  const alert = (text: string) => (
    <p role="alert" className={cn(textClassName, "text-[var(--bad-fg)]")}>
      {text}
    </p>
  );

  if (!allowed || schema.error?.status === 403) return alert(t("forbidden"));
  if (schema.isPending) return note(t("loading"));
  if (schema.isError && namespaces.length === 0) return alert(errorText);
  if (namespaces.length === 0) return note(emptyText);
  return (
    <>
      {schema.isError && alert(errorText)}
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
