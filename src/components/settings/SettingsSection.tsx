/**
 * One settings namespace as an accordion item: its title, a "needs setup"
 * badge while the backend reports something missing, and its form. Each
 * section loads its view on mount, open or not: the badge of a closed
 * section needs it. The content stays mounted while closed (hidden), so
 * what was typed survives collapsing the section.
 *
 * Used by the user settings panel (scope `user`) and the application
 * settings page (scope `app`); the scope decides which endpoint it reads.
 */
import { AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useToast } from "@/hooks/use-toast";
import { useSettings, useUpdateSettings, type SettingsSchemaNode, type SettingsScope } from "@/lib/api/settings";
import { useVoiceT } from "@/i18n/voice";
import { SettingsForm } from "./SettingsForm";

export interface SettingsSectionProps {
  scope: SettingsScope;
  namespace: string;
  node: SettingsSchemaNode;
}

export function SettingsSection({ scope, namespace, node }: SettingsSectionProps) {
  const t = useVoiceT("voice-settings");
  const { toast } = useToast();
  const view = useSettings(scope, namespace);
  const update = useUpdateSettings(scope, namespace);

  const title = t(`namespaces.${scope}.${namespace}.title`, { defaultValue: node.title ?? namespace });
  const description = t(`namespaces.${scope}.${namespace}.description`, { defaultValue: node.description ?? "" });

  const needsSetup = (view.data?.missing.length ?? 0) > 0;

  return (
    <AccordionItem value={namespace} className="border-[var(--line-soft)]" data-namespace={namespace}>
      <AccordionTrigger className="gap-3 text-left text-sm text-[var(--ink)] hover:no-underline">
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate">{title}</span>
          {needsSetup && <span className="plat-pill plat-pill-warn shrink-0">{t("needsSetup")}</span>}
        </span>
      </AccordionTrigger>
      <AccordionContent forceMount className="space-y-4">
        {description && <p className="text-xs leading-relaxed text-[var(--text-3)]">{description}</p>}
        {view.isPending && <p className="text-xs text-[var(--text-3)]">{t("loading")}</p>}
        {view.isError && (
          <p role="alert" className="text-xs text-[var(--bad-fg)]">
            {view.error.status === 403 ? t("forbidden") : t("loadError")}
          </p>
        )}
        {view.data && (
          <SettingsForm
            scope={scope}
            namespace={namespace}
            node={node}
            view={view.data}
            onSave={(patch) => update.mutateAsync(patch)}
            onSaved={() => toast({ title: t("saved", { section: title }) })}
          />
        )}
      </AccordionContent>
    </AccordionItem>
  );
}
