
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { useIsAdmin, useSession, type VoiceLocale } from '@/stores/session';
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
  LayoutDashboard,
  MessageCircle,
  Puzzle,
  ClipboardCheck,
  Brain,
  LogOut,
  Globe,
  SunMoon,
  Phone,
  Settings,
  type LucideIcon,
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
import { useAccountPanels } from '@/components/account/useAccountPanels';
import { useVoiceT } from '@/i18n/voice';
import { THEMES, useTheme, type Theme } from '@/contexts/ThemeContext';

interface NavigationItem {
  /** Its label is `apps.<key>` in `voice-nav`, which the telephony app's links to these pages use too. */
  key: 'dashboard' | 'chat' | 'tasks' | 'company' | 'integrations' | 'settings' | 'telephony';
  url: string;
  icon: LucideIcon;
  /** Shown to admins only (the route checks again). */
  adminOnly?: boolean;
}

const navigationItems: NavigationItem[] = [
  { key: 'dashboard', url: '/dashboard', icon: LayoutDashboard },
  { key: 'chat', url: '/chat', icon: MessageCircle },
  { key: 'tasks', url: '/tasks', icon: ClipboardCheck },
  { key: 'company', url: '/company-brain', icon: Brain },
  { key: 'integrations', url: '/integrations', icon: Puzzle },
  { key: 'settings', url: '/settings', icon: Settings, adminOnly: true },
];

/**
 * The apps that ship alongside the platform sections above. They used to sit
 * on a fixed rail down the right edge; two tiles did not earn a whole rail, so
 * they moved in here where the rest of the navigation already is.
 */
const appItems: NavigationItem[] = [{ key: 'telephony', url: '/telephony', icon: Phone }];

/** The languages the app is translated into, as in the telephony app's pickers. */
const LOCALES: VoiceLocale[] = ['de', 'en'];

export function AppSidebar() {
  const location = useLocation();
  const { state, toggleSidebar } = useSidebar();
  const navigate = useNavigate();
  const locale = useSession((s) => s.locale);
  const setLocale = useSession((s) => s.setLocale);
  const { entries: accountEntries, panels: accountPanels } = useAccountPanels();
  const ta = useVoiceT('voice-account');
  const tn = useVoiceT('voice-nav');
  const tc = useVoiceT('voice-common');
  const isAdmin = useIsAdmin();
  const { theme, setTheme } = useTheme();

  const identity = useSession((s) => s.identity);
  const userLabel = identity?.displayName || identity?.email || identity?.id || '';

  const getInitials = (label: string) => label.slice(0, 2).toUpperCase();

  const handleLogout = () => {
    useSession.getState().logout();
    navigate('/login');
  };

  const handleLogoClick = () => {
    toggleSidebar();
  };

  return (
    <Sidebar className="border-r" collapsible="icon">
      <SidebarHeader className="p-4">
        <div 
          className="flex items-center space-x-2 cursor-pointer hover:bg-accent rounded-lg p-2 -m-2 transition-colors"
          onClick={handleLogoClick}
        >
          <div className="w-6 h-6 bg-[color:var(--ink)] rounded-[7px] flex items-center justify-center flex-shrink-0">
            <Brain className="w-3 h-3 text-[color:var(--on-ink)]" />
          </div>
          {state === "expanded" && (
            <span className="plat-display text-[15px] text-[color:var(--ink)] truncate">3Days.ai</span>
          )}
        </div>
      </SidebarHeader>
      
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Worker Management</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navigationItems.filter((item) => !item.adminOnly || isAdmin).map((item) => (
                <SidebarMenuItem key={item.key}>
                  <SidebarMenuButton 
                    asChild 
                    isActive={location.pathname === item.url || location.pathname.startsWith(item.url + '/')}
                    tooltip={state === "collapsed" ? tn(`apps.${item.key}`) : undefined}
                  >
                    <Link to={item.url}>
                      <item.icon className="h-4 w-4" />
                      <span>{tn(`apps.${item.key}`)}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Apps</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {appItems.map((item) => (
                <SidebarMenuItem key={item.key}>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname === item.url || location.pathname.startsWith(item.url + '/')}
                    tooltip={state === "collapsed" ? tn(`apps.${item.key}`) : undefined}
                  >
                    <Link to={item.url}>
                      <item.icon className="h-4 w-4" />
                      <span>{tn(`apps.${item.key}`)}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

      </SidebarContent>
      
      <SidebarFooter className="p-3 border-t border-[color:var(--line-soft)]">
        <div className="flex items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className={`flex items-center gap-2 hover:bg-accent px-2 ${state === "collapsed" ? "justify-center w-full" : ""}`}>
                <Avatar className="h-7 w-7 flex-shrink-0">
                  <AvatarFallback className="bg-[color:var(--sand-deep)] text-[color:var(--ink)] text-xs font-semibold">
                    {getInitials(userLabel)}
                  </AvatarFallback>
                </Avatar>
                {state === "expanded" && (
                  <span className="text-sm text-[color:var(--text-1)] truncate max-w-[120px]">{userLabel}</span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align={state === "expanded" ? "end" : "center"} className="w-64 bg-[color:var(--paper)] border shadow-lg">
              {accountEntries.map(({ key, label, icon: Icon, open }) => (
                <DropdownMenuItem key={key} onSelect={open} className="flex items-center space-x-2 cursor-pointer">
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </DropdownMenuItem>
              ))}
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
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout} className="flex items-center space-x-2 cursor-pointer text-red-600">
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {accountPanels}

        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
