/**
 * The account panels every user menu offers, in menu order: Profile, then My
 * settings. The platform sidebar, the telephony rail and the phone "More"
 * sheet draw `entries` as their own kind of item and render `panels` once,
 * outside the menu, so a panel outlives the menu that opened it. A new account
 * panel is added here only.
 */
import { useState, type ReactNode } from "react";
import { SlidersHorizontal, UserRound, type LucideIcon } from "lucide-react";
import { useVoiceT } from "@/i18n/voice";
import { LazySettingsPanel } from "./LazySettingsPanel";
import { ProfilePanel } from "./ProfilePanel";

export interface AccountEntry {
  key: string;
  label: string;
  icon: LucideIcon;
  open: () => void;
}

export function useAccountPanels(): { entries: AccountEntry[]; panels: ReactNode } {
  const ta = useVoiceT("voice-account");
  const ts = useVoiceT("voice-settings");
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  return {
    entries: [
      { key: "profile", label: ta("menu"), icon: UserRound, open: () => setProfileOpen(true) },
      { key: "settings", label: ts("panel.title"), icon: SlidersHorizontal, open: () => setSettingsOpen(true) },
    ],
    panels: (
      <>
        <ProfilePanel open={profileOpen} onOpenChange={setProfileOpen} />
        <LazySettingsPanel open={settingsOpen} onOpenChange={setSettingsOpen} />
      </>
    ),
  };
}
