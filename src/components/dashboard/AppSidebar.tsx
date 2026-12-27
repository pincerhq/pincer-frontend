
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LOCALES, useSession, type VoiceLocale } from '@/stores/session';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  Brain,
  Globe,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  SunMoon,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '@/components/ui/dropdown-menu';
import { MobileAccountMenu } from '@/components/layout/MobileAccountMenu';
import { MobileNavDrawer } from '@/components/layout/MobileNavDrawer';
import { useMainGroups } from '@/components/layout/navModel';
import { useAccountPanels, type AccountEntry } from '@/components/account/useAccountPanels';
import { useVoiceT } from '@/i18n/voice';
import { THEMES, useTheme, type Theme } from '@/contexts/ThemeContext';

export function AppSidebar() {
  const { state, isMobile, toggleSidebar } = useSidebar();
  // The phone drawer always shows the full menu, whatever the desktop state.
  const expanded = isMobile || state === 'expanded';
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const locale = useSession((s) => s.locale);
  const setLocale = useSession((s) => s.setLocale);
  const { profile, settings, panels: accountPanels } = useAccountPanels();
  const ta = useVoiceT('voice-account');
  const tn = useVoiceT('voice-nav');
  const tc = useVoiceT('voice-common');
  const tau = useVoiceT('voice-auth');
  const groups = useMainGroups();
  const { theme, setTheme } = useTheme();

  const identity = useSession((s) => s.identity);
  const userLabel = identity?.displayName || identity?.email || identity?.id || '';

  const getInitials = (label: string) => label.slice(0, 2).toUpperCase();

  const handleLogout = () => {
    useSession.getState().logout();
    // The owner app has a login of its own.
    navigate(pathname.startsWith('/telephony') ? '/telephony/login' : '/login');
  };

  const avatar = (
    <Avatar className="h-7 w-7 flex-shrink-0">
      <AvatarFallback className="bg-[color:var(--sand-deep)] text-[color:var(--ink)] text-xs font-semibold">
        {getInitials(userLabel)}
      </AvatarFallback>
    </Avatar>
  );

  const menuItem = ({ label, icon: Icon, open }: AccountEntry) => (
    <DropdownMenuItem onSelect={open} className="flex items-center space-x-2 cursor-pointer">
      <Icon className="h-4 w-4" />
      <span>{label}</span>
    </DropdownMenuItem>
  );

  const toggleLabel = tn(expanded ? 'mainMenu.collapse' : 'mainMenu.expand');
  const ToggleIcon = expanded ? PanelLeftClose : PanelLeftOpen;

  return (
    <Sidebar className="border-r" collapsible="icon">
      {isMobile ? (
        <>
          <MobileNavDrawer />
          <MobileAccountMenu profile={profile} settings={settings} userLabel={userLabel} avatar={avatar} onLogout={handleLogout} />
        </>
      ) : (
        <>
          <SidebarHeader className={expanded ? 'flex-row items-center justify-between py-3 pl-4 pr-2' : 'items-center py-3'}>
            {expanded && (
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] bg-[color:var(--ink)]">
                  <Brain className="h-3 w-3 text-[color:var(--on-ink)]" aria-hidden="true" />
                </div>
                <span className="plat-display truncate text-[15px] text-[color:var(--ink)]">3Days.ai</span>
              </div>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-expanded={expanded}
              aria-label={toggleLabel}
              title={toggleLabel}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[color:var(--text-4)] transition-colors hover:bg-accent hover:text-[color:var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
            >
              <ToggleIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </SidebarHeader>
          <SidebarContent>
            {groups.map((group) => (
              <SidebarGroup key={group.key}>
                <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {group.items.map(({ key, label, url, icon: Icon, active }) => (
                      <SidebarMenuItem key={key}>
                        <SidebarMenuButton asChild isActive={active} tooltip={expanded ? undefined : label}>
                          <Link to={url}>
                            <Icon className="h-4 w-4" />
                            <span>{label}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}
          </SidebarContent>
        </>
      )}

      {!isMobile && <SidebarFooter className={`border-t border-[color:var(--line-soft)] py-3 ${expanded ? "px-3" : "px-0"}`}>
        <div className={`flex items-center gap-1 ${expanded ? "" : "justify-center"}`}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                // Collapsed, only the initials show: the button still carries the name.
                aria-label={expanded ? undefined : userLabel}
                title={expanded ? undefined : userLabel}
                className={`flex items-center hover:translate-y-0 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] ${
                  // A circle just around the avatar, so hover and focus follow its shape.
                  expanded ? 'gap-2 px-2' : 'my-2 h-8 w-8 shrink-0 justify-center p-0'
                }`}
              >
                {avatar}
                {expanded && (
                  <span className="text-sm text-[color:var(--text-1)] truncate max-w-[120px]">{userLabel}</span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align={expanded ? "end" : "center"} className="w-64 bg-[color:var(--paper)] border shadow-lg">
              {menuItem(profile)}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="flex items-center space-x-2 cursor-pointer">
                  <Globe className="h-4 w-4" />
                  <span>{tc('language.label')}</span>
                  <span className="ml-auto text-xs text-[color:var(--text-5)] mr-1">
                    {tc(`language.${locale}`)}
                  </span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-44 bg-[color:var(--paper)] border shadow-lg">
                  <DropdownMenuRadioGroup
                    value={locale}
                    onValueChange={(value) => setLocale(value as VoiceLocale)}
                  >
                    {LOCALES.map((option) => (
                      <DropdownMenuRadioItem key={option} value={option} className="cursor-pointer">
                        {tc(`language.${option}`)}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="flex items-center space-x-2 cursor-pointer">
                  <SunMoon className="h-4 w-4" />
                  <span>{ta('theme.label')}</span>
                  <span className="ml-auto text-xs text-[color:var(--text-5)] mr-1">
                    {ta(`theme.${theme}`)}
                  </span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="w-44 bg-[color:var(--paper)] border shadow-lg">
                  <DropdownMenuRadioGroup
                    value={theme}
                    onValueChange={(value) => setTheme(value as Theme)}
                  >
                    {THEMES.map((option) => (
                      <DropdownMenuRadioItem key={option} value={option} className="cursor-pointer">
                        {ta(`theme.${option}`)}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              {menuItem(settings)}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout} className="flex items-center space-x-2 cursor-pointer text-red-600">
                <LogOut className="h-4 w-4" />
                <span>{tau('logout')}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </SidebarFooter>}
      {accountPanels}
    </Sidebar>
  );
}
