/**
 * The account panels every user menu offers: Profile, the menu's first item,
 * and My settings, its last one before logout. The desktop pop-up and the phone's account block draw the two
 * entries as their own kind of item; `AppSidebar` renders `panels` once, outside both, so
 * a panel outlives the menu that opened it. A new account
 * panel is added here only.
 */
import { useState, type ReactNode } from "react";
import { SlidersHorizontal, UserRound, type LucideIcon } from "lucide-react";
import { useVoiceT } from "@/i18n/voice";
import { LazySettingsPanel } from "./LazySettingsPanel";
import { ProfilePanel } from "./ProfilePanel";

export interface AccountEntry {
  label: string;
  icon: LucideIcon;
  open: () => void;
}

export function useAccountPanels(): { profile: AccountEntry; settings: AccountEntry; panels: ReactNode } {
  const ta = useVoiceT("voice-account");
  const ts = useVoiceT("voice-settings");
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  return {
    profile: { label: ta("menu"), icon: UserRound, open: () => setProfileOpen(true) },
    settings: { label: ts("panel.title"), icon: SlidersHorizontal, open: () => setSettingsOpen(true) },
    panels: (
      <>
        <ProfilePanel open={profileOpen} onOpenChange={setProfileOpen} />
        <LazySettingsPanel open={settingsOpen} onOpenChange={setSettingsOpen} />
      </>
    ),
  };
}
