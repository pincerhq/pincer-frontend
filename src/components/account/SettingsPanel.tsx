/**
 * "My settings": the signed-in identity's own settings, one accordion section
 * per namespace of the user schema (today: Email, the identity's mailbox).
 * Opened from the user menu of both shells, next to Profile, and built in
 * the same shell: a right-side sheet that brings its own design tokens.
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
import "@/styles/platform.css";
import { Accordion } from "@/components/ui/accordion";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { namespacesOf, useSettingsSchema } from "@/lib/api/settings";
import { useVoiceT } from "@/i18n/voice";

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
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        /* Radix portals to <body>, outside `.platform` — `plat` re-declares the
           design tokens so the vars below resolve inside the portal. */
        className="plat flex w-full flex-col gap-0 overflow-y-auto border-[var(--line)] sm:max-w-md"
        style={{ background: "var(--paper)" }}
      >
        <SheetHeader className="pb-4 text-left">
          <SheetTitle className="plat-display text-[19px] text-[var(--ink)]">{t("panel.title")}</SheetTitle>
          <SheetDescription className="text-xs text-[var(--text-4)]">{t("panel.description")}</SheetDescription>
        </SheetHeader>
        <SettingsSections />
      </SheetContent>
    </Sheet>
  );
}
