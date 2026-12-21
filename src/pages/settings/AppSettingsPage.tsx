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

const AppSettingsPage = () => {
  const t = useVoiceT("voice-settings");
  return (
    <QueryClientProvider client={queryClient}>
      <PlatformShell crumb="3days.settings" title={t("page.title")} description={t("page.description")}>
        <SettingsSections scope="app" initiallyOpen="all" emptyText={t("page.empty")} errorText={t("page.schemaError")} />
      </PlatformShell>
    </QueryClientProvider>
  );
};

export default AppSettingsPage;
