/**
 * The "My settings" panel, loaded on first open. Only this panel is lazy: it
 * brings the settings form and `react-hook-form`, which nothing else in the
 * owner app's initial bundle needs, while Profile adds no dependency of its
 * own. Once loaded it stays mounted, so closing it still animates.
 *
 * The user menus sit outside every error boundary, so a chunk that cannot be
 * loaded (a tab older than the last deploy, no network) must not throw here:
 * the panel closes again with a notice, and the next open tries again.
 */
import { useEffect, useState, type ComponentType } from "react";
import { toast } from "@/hooks/use-toast";
import { useVoiceT } from "@/i18n/voice";

interface PanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LazySettingsPanel({ open, onOpenChange }: PanelProps) {
  const t = useVoiceT("voice-settings");
  const [Panel, setPanel] = useState<ComponentType<PanelProps> | null>(null);

  useEffect(() => {
    if (!open || Panel) return;
    let current = true;
    import("./SettingsPanel").then(
      (m) => {
        if (current) setPanel(() => m.SettingsPanel);
      },
      () => {
        if (!current) return;
        toast({ variant: "destructive", title: t("panel.loadError") });
        onOpenChange(false);
      },
    );
    return () => {
      current = false;
    };
  }, [open, Panel, onOpenChange, t]);

  return Panel && <Panel open={open} onOpenChange={onOpenChange} />;
}
