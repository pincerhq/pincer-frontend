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
import { SettingsSections } from "@/components/settings/SettingsSections";
import { useVoiceT } from "@/i18n/voice";
import { AccountSheet } from "./AccountSheet";

export function SettingsPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useVoiceT("voice-settings");

  return (
    <AccountSheet open={open} onOpenChange={onOpenChange} title={t("panel.title")} description={t("panel.description")}>
      {/* Mounted only while the sheet is open, so a closed panel asks for nothing. */}
      <div className="border-t border-[var(--line-soft)] py-4">
        <SettingsSections
          scope="user"
          initiallyOpen="first"
          texts={{ loading: t("loading"), empty: t("panel.empty"), error: t("panel.schemaError"), forbidden: t("forbidden") }}
          textClassName="text-xs"
        />
      </div>
    </AccountSheet>
  );
}
