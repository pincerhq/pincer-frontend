/**
 * The app's navigation, once: the main entries and, for the two that are
 * sections, their submenu. The main menu, the submenu column and the phone
 * drawer all read it, so they cannot drift apart. Labels are `voice-nav` keys.
 */
import { useLocation } from 'react-router-dom';
import {
  Brain,
  ClipboardCheck,
  Database,
  FileText,
  LayoutDashboard,
  MessageCircle,
  Phone,
  Puzzle,
  RefreshCw,
  Search,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { useVoiceT } from '@/i18n/voice';
import { isNavItemActive, useVisibleNavGroups, type NavIcon } from '@/pages/telephony/_components/sidebar/telephonyNav';
import { useIsAdmin } from '@/stores/session';

/** The main entries that have a submenu. */
export type SectionKey = 'company' | 'telephony';

export interface MainItem {
  /** Its label is `apps.<key>`. */
  key: 'dashboard' | 'chat' | 'tasks' | 'integrations' | 'settings' | SectionKey;
  url: string;
  icon: LucideIcon;
  section?: SectionKey;
  /** Shown to admins only (the route checks again). */
  adminOnly?: boolean;
}

const MAIN_GROUPS: { key: 'workers' | 'apps'; items: MainItem[] }[] = [
  {
    key: 'workers',
    items: [
      { key: 'dashboard', url: '/dashboard', icon: LayoutDashboard },
      { key: 'chat', url: '/chat', icon: MessageCircle },
      { key: 'tasks', url: '/tasks', icon: ClipboardCheck },
      { key: 'company', url: '/company-brain', icon: Brain, section: 'company' },
      { key: 'integrations', url: '/integrations', icon: Puzzle },
      { key: 'settings', url: '/settings', icon: Settings, adminOnly: true },
    ],
  },
  { key: 'apps', items: [{ key: 'telephony', url: '/telephony', icon: Phone, section: 'telephony' }] },
];

/** Company Brain's submenu; Telephony's is in `telephonyNav`. */
const COMPANY_ITEMS = [
  { key: 'search', path: '/company-brain', icon: Search },
  { key: 'memory', path: '/company-brain/memory', icon: Database },
  { key: 'documents', path: '/company-brain/documents', icon: FileText },
  { key: 'sync', path: '/company-brain/sync', icon: RefreshCw },
] as const;

const isUnder = (pathname: string, url: string) => pathname === url || pathname.startsWith(`${url}/`);

export function useMainGroups() {
  const { pathname } = useLocation();
  const t = useVoiceT('voice-nav');
  const isAdmin = useIsAdmin();
  return MAIN_GROUPS.map((group) => ({
    key: group.key,
    label: t(`groups.${group.key}`),
    items: group.items
      .filter((item) => !item.adminOnly || isAdmin)
      .map((item) => ({ ...item, label: t(`apps.${item.key}`), active: isUnder(pathname, item.url) })),
  }));
}

export interface SubMenuItem {
  key: string;
  label: string;
  path: string;
  icon: NavIcon;
  active: boolean;
}

export interface SubMenuGroup {
  key: string;
  /** The first group goes without: the section's name is right above it. */
  label?: string;
  items: SubMenuItem[];
}

/** A section's submenu; on a page without one, `null` gives none. */
export function useSubMenuGroups(section: SectionKey | null): SubMenuGroup[] {
  const { pathname } = useLocation();
  const t = useVoiceT('voice-nav');
  const telephonyGroups = useVisibleNavGroups();

  const groups: Record<SectionKey, () => SubMenuGroup[]> = {
    company: () => [
      { key: 'company', items: COMPANY_ITEMS.map((item) => ({ ...item, label: t(`company.${item.key}`), active: pathname === item.path })) },
    ],
    telephony: () =>
      telephonyGroups.map((group, i) => ({
        key: group.key,
        label: i > 0 ? t(`groups.${group.key}`) : undefined,
        items: group.items.map((item) => ({
          key: item.key,
          label: t(`items.${item.labelKey}`),
          path: item.path,
          icon: item.icon,
          active: isNavItemActive(item, pathname),
        })),
      })),
  };
  return section ? groups[section]() : [];
}

/** The section the open page belongs to, if it belongs to one. */
export function useCurrentSection(): SectionKey | null {
  const { pathname } = useLocation();
  return MAIN_GROUPS.flatMap((g) => g.items).find((i) => i.section && isUnder(pathname, i.url))?.section ?? null;
}
