/**
 * "My settings": the signed-in identity's own settings, one accordion section
 * per namespace of the user schema (today: Email, the identity's mailbox).
 * Opened from the user menu of both shells, next to Profile, and built in
 * the same `AccountSheet`.
 *
 * Only namespaces the user schema lists are asked for, so an admin-only
 * namespace such as `system.mail` is never requested here.
 *
 * Late answers: the sheet's content unmounts when the panel closes, and with
 * it every form, typed value and field error, so a closed panel keeps
 * nothing. A save that answers after a close only updates the query cache;
 * a reopened panel starts from that view and never shows the old form's
 * error. Unlike Profile, the panel sends no request of its own, so it needs
 * no counter of closings.
 */
import "@/i18n/voice";
import { Accordion } from "@/components/ui/accordion";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { namespacesOf, useSettingsSchema } from "@/lib/api/settings";
import { useVoiceT } from "@/i18n/voice";
import { AccountSheet } from "./AccountSheet";

/** The panel's body: mounted only while the sheet is open, so a closed panel asks for nothing. */
function SettingsSections() {
  const t = useVoiceT("voice-settings");
  const schema = useSettingsSchema("user");
  const namespaces = namespacesOf(schema.data);

  return (
    <div className="border-t border-[var(--line-soft)] py-4">
      {schema.isPending && <p className="text-xs text-[var(--text-3)]">{t("loading")}</p>}
      {schema.isError && (
        <p role="alert" className="text-xs text-[var(--bad-fg)]">
          {t("panel.schemaError")}
        </p>
      )}
      {schema.isSuccess && namespaces.length === 0 && <p className="text-xs text-[var(--text-3)]">{t("panel.empty")}</p>}
      {namespaces.length > 0 && (
        <Accordion
          type="multiple"
          defaultValue={[namespaces[0].namespace]}
          className="rounded-[14px] border border-[var(--line)] bg-[var(--paper)] px-4"
        >
          {namespaces.map(({ namespace, node }) => (
            <SettingsSection key={namespace} scope="user" namespace={namespace} node={node} />
          ))}
        </Accordion>
      )}
    </div>
  );
}

export function SettingsPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useVoiceT("voice-settings");

  return (
    <AccountSheet open={open} onOpenChange={onOpenChange} title={t("panel.title")} description={t("panel.description")}>
      <SettingsSections />
    </AccountSheet>
  );
}
