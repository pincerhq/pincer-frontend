/**
 * The user menu, once: its items in order, and the panels they open. The
 * desktop pop-up (`AppSidebar`) and the phone's account block
 * (`MobileAccountMenu`) draw `items` as their own kind of row; `AppSidebar`
 * renders `panels` outside both, so a panel outlives the menu that opened it.
 * A new entry is added here only.
 */
import { useState, type ReactNode } from "react";
import { Globe, LogOut, SlidersHorizontal, SunMoon, UserRound, type LucideIcon } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { THEMES, useTheme, type Theme } from "@/contexts/ThemeContext";
import { useVoiceT } from "@/i18n/voice";
import { LOCALES, useSession, type VoiceLocale } from "@/stores/session";
import { LazySettingsPanel } from "./LazySettingsPanel";
import { ProfilePanel } from "./ProfilePanel";

interface ItemBase {
  key: string;
  label: string;
  icon: LucideIcon;
}

export interface AccountAction extends ItemBase {
  kind: "action";
  run: () => void;
}

/** A setting with a few values, changed in the menu itself. */
export interface AccountChoice extends ItemBase {
  kind: "choice";
  value: string;
  options: { value: string; label: string }[];
  choose: (value: string) => void;
}

/** Ends the session: set apart from the items above it. */
export interface AccountLogout extends ItemBase {
  kind: "logout";
  run: () => void;
}

export type AccountItem = AccountAction | AccountChoice | AccountLogout;

export function useAccountMenu(): { items: AccountItem[]; panels: ReactNode } {
  const ta = useVoiceT("voice-account");
  const ts = useVoiceT("voice-settings");
  const tc = useVoiceT("voice-common");
  const tau = useVoiceT("voice-auth");
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const locale = useSession((s) => s.locale);
  const setLocale = useSession((s) => s.setLocale);
  const { theme, setTheme } = useTheme();
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const logout = () => {
    useSession.getState().logout();
    // The owner app has a login of its own.
    navigate(pathname.startsWith("/telephony") ? "/telephony/login" : "/login");
  };

  return {
    items: [
      { kind: "action", key: "profile", label: ta("menu"), icon: UserRound, run: () => setProfileOpen(true) },
      {
        kind: "choice",
        key: "language",
        label: tc("language.label"),
        icon: Globe,
        value: locale,
        options: LOCALES.map((value) => ({ value, label: tc(`language.${value}`) })),
        choose: (value) => setLocale(value as VoiceLocale),
      },
      {
        kind: "choice",
        key: "theme",
        label: ta("theme.label"),
        icon: SunMoon,
        value: theme,
        options: THEMES.map((value) => ({ value, label: ta(`theme.${value}`) })),
        choose: (value) => setTheme(value as Theme),
      },
      { kind: "action", key: "settings", label: ts("panel.title"), icon: SlidersHorizontal, run: () => setSettingsOpen(true) },
      { kind: "logout", key: "logout", label: tau("logout"), icon: LogOut, run: logout },
    ],
    panels: (
      <>
        <ProfilePanel open={profileOpen} onOpenChange={setProfileOpen} />
        <LazySettingsPanel open={settingsOpen} onOpenChange={setSettingsOpen} />
      </>
    ),
  };
}
