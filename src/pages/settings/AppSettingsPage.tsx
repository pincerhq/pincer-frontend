/**
 * Application settings (`/settings`), for admins only: one accordion section
 * per namespace of the app schema — today System mail (the instance's own
 * sender) and Email tools (the company mail server every mailbox inherits,
 * and the temporary system-mailbox switch). Each field shows where its value
 * comes from and the env vars that can set it; Reset returns it to the env
 * or default value.
 *
 * The route in App.tsx wraps the page in `AdminRoute`, which waits for the
 * admin flag. The backend checks the flag again on every request.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import { PlatformShell } from "@/components/dashboard/PlatformShell";
import { SettingsSections } from "@/components/settings/SettingsSections";
import { queryClient } from "@/lib/queryClient";
import { useVoiceT } from "@/i18n/voice";
import { useIsAdmin } from "@/stores/session";

const AppSettingsPage = () => {
  const t = useVoiceT("voice-settings");
  // The backend answers 403 to anyone else; not left to the route's gate alone.
  const isAdmin = useIsAdmin();
  return (
    <QueryClientProvider client={queryClient}>
      <PlatformShell crumb="3days.settings" title={t("page.title")} description={t("page.description")} contentClassName="max-w-3xl">
        <SettingsSections
          scope="app"
          enabled={isAdmin}
          initiallyOpen="all"
          texts={{ loading: t("loading"), empty: t("page.empty"), error: t("page.schemaError"), forbidden: t("forbidden") }}
        />
      </PlatformShell>
    </QueryClientProvider>
  );
};

export default AppSettingsPage;
