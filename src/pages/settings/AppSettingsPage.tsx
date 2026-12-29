/**
 * Application settings (`/settings`), for admins only: the WhatsApp account
 * Pincer is linked to (`WhatsAppCard`), then one accordion section per
 * namespace of the app schema — today System mail (the instance's own sender)
 * and Email tools (the company mail server every mailbox inherits, and the
 * temporary system-mailbox switch). Each field shows where its value comes
 * from and the env vars that can set it; Reset returns it to the env or
 * default value.
 *
 * The route in App.tsx wraps the page in `AdminRoute`, which waits for the
 * admin flag. The backend checks the flag again on every request.
 */
import { PlatformShell } from "@/components/dashboard/PlatformShell";
import { SettingsSections } from "@/components/settings/SettingsSections";
import { WhatsAppCard } from "@/components/settings/WhatsAppCard";
import { useVoiceT } from "@/i18n/voice";
import { useIsAdmin } from "@/stores/session";

const AppSettingsPage = () => {
  const t = useVoiceT("voice-settings");
  // The backend answers 403 to anyone else; not left to the route's gate alone.
  const isAdmin = useIsAdmin();
  return (
      <PlatformShell crumb="3days.settings" title={t("page.title")} description={t("page.description")} contentClassName="max-w-3xl space-y-6">
        <WhatsAppCard enabled={isAdmin} />
        <SettingsSections
          scope="app"
          enabled={isAdmin}
          initiallyOpen="all"
          texts={{ loading: t("loading"), empty: t("page.empty"), error: t("page.schemaError"), forbidden: t("forbidden") }}
        />
      </PlatformShell>
  );
};

export default AppSettingsPage;
