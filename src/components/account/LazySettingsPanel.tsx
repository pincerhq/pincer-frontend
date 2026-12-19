/**
 * The user menus' "My settings" panel, loaded on first open: the settings
 * form (and `react-hook-form` with it) is not needed until then, so it stays
 * out of the owner app's initial bundle. Once loaded it stays mounted, so
 * closing it still animates.
 */
import { lazy, Suspense, useState } from "react";

const SettingsPanel = lazy(() => import("./SettingsPanel").then((m) => ({ default: m.SettingsPanel })));

export function LazySettingsPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [wanted, setWanted] = useState(open);
  if (open && !wanted) setWanted(true);
  if (!wanted) return null;
  return (
    <Suspense fallback={null}>
      <SettingsPanel open={open} onOpenChange={onOpenChange} />
    </Suspense>
  );
}
