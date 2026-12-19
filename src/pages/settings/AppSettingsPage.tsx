/**
 * Application settings (`/settings`), for admins only: one accordion section
 * per namespace of the app schema — today System mail (the instance's own
 * sender) and Email tools (the company mail server every mailbox inherits,
 * and the temporary system-mailbox switch). Each field shows where its value
 * comes from and the env vars that can set it; Reset returns it to the env
 * or default value.
 *
 * The page brings its own gate, `AdminRoute`, which waits for the admin flag;
 * the schema is asked for only once it is known. The gate lives here rather
 * than in App.tsx so it (and the voice i18n it needs) loads with this lazy
 * page, not with every platform screen. The backend checks the flag again
 * on every request.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import "@/styles/platform.css";
import { AdminRoute } from "@/components/AdminRoute";
import { AppSidebar } from "@/components/dashboard/AppSidebar";
import { MobileMenuBar } from "@/components/dashboard/MobileMenuBar";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { Accordion } from "@/components/ui/accordion";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { namespacesOf, useSettingsSchema } from "@/lib/api/settings";
import { queryClient } from "@/lib/queryClient";
import { useVoiceT } from "@/i18n/voice";

/** The platform's page crumb, a brand label like `3days.integrations`: not translated. */
const CRUMB = "3days.settings";

function AppSettingsSections() {
  const t = useVoiceT("voice-settings");
  // Mounted only once AdminRoute knows this is an admin: `app` answers 403 to anyone else.
  const schema = useSettingsSchema("app");
  const namespaces = namespacesOf(schema.data);

  if (schema.isPending) return <p className="text-sm text-[var(--text-4)]">{t("loading")}</p>;
  if (schema.isError) {
    return (
      <p role="alert" className="text-sm text-[var(--bad-fg)]">
        {schema.error.status === 403 ? t("forbidden") : t("page.schemaError")}
      </p>
    );
  }
  if (namespaces.length === 0) return <p className="text-sm text-[var(--text-4)]">{t("page.empty")}</p>;
  return (
    <Accordion
      type="multiple"
      defaultValue={namespaces.map((n) => n.namespace)}
      className="rounded-[14px] border border-[var(--line)] bg-[var(--paper)] px-4"
    >
      {namespaces.map(({ namespace, node }) => (
        <SettingsSection key={namespace} scope="app" namespace={namespace} node={node} />
      ))}
    </Accordion>
  );
}

function AppSettingsInner() {
  const t = useVoiceT("voice-settings");
  return (
    <div className="plat flex min-h-screen flex-col">
      <SidebarProvider>
        <div className="flex w-full flex-1">
          <AppSidebar />
          <SidebarInset className="flex flex-1 flex-col bg-transparent">
            <MobileMenuBar />
            <main className="mx-auto w-full max-w-3xl flex-1 p-6 lg:p-8">
              <div className="mb-8">
                <p className="plat-crumb">{CRUMB}</p>
                <h1 className="mt-1 text-2xl">{t("page.title")}</h1>
                <p className="mt-1 text-sm text-[var(--text-4)]">{t("page.description")}</p>
              </div>
              <AppSettingsSections />
            </main>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </div>
  );
}

const AppSettingsPage = () => (
  <AdminRoute>
    <QueryClientProvider client={queryClient}>
      <AppSettingsInner />
    </QueryClientProvider>
  </AdminRoute>
);

export default AppSettingsPage;
