/**
 * The telephony submenu, for the column and the phone drawer alike (they get
 * it through `components/layout/navModel`). Labels are i18n keys in
 * `voice-nav`; role gating is resolved by a hook.
 *
 * The structure is what FE1 §2 specified minus every entry whose screen was
 * removed for lacking a backend — the menu now lists only surfaces that read
 * an endpoint the server actually serves, so nothing here leads to demo data
 * or a permanent error.
 */
import type { ComponentType } from "react";
import {
  Clock,
  Inbox,
  LayoutDashboard,
  CalendarClock,
  PhoneCall,
  Radio,
  Settings2,
  Shield,
} from "lucide-react";
import { ROUTES } from "@/pages/telephony/_lib/routes";
import { canRole, useSession, type OwnerAction } from "@/stores/session";

export type NavIcon = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

export interface NavItem {
  key: string;
  /** i18n key under `voice-nav:items` */
  labelKey: string;
  path: string;
  icon: NavIcon;
  /** Extra paths that count as "active" for this item. */
  alsoActive?: string[];
  /** Paths that must NOT count, even though they start with `path`. */
  exclude?: string[];
  /** FE9 §1.2: hidden when the role may not do this (the server enforces regardless). */
  action?: OwnerAction;
}

export interface NavGroup {
  key: "owner" | "operations" | "advanced";
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    key: "owner",
    items: [
      { key: "overview", labelKey: "overview", path: ROUTES.OVERVIEW, icon: LayoutDashboard, alsoActive: [ROUTES.OVERVIEW_ALIAS] },
      {
        key: "calls",
        labelKey: "calls",
        path: ROUTES.CALLS,
        icon: PhoneCall,
        alsoActive: [`${ROUTES.HOME}/threads`],
        exclude: [ROUTES.CALLS_LIVE, ROUTES.CALLS_PENDING, ROUTES.CALLS_OPS],
      },
      { key: "messages", labelKey: "messages", path: ROUTES.MESSAGES, icon: Inbox },
    ],
  },
  {
    key: "operations",
    items: [
      { key: "live", labelKey: "live", path: ROUTES.CALLS_LIVE, icon: Radio },
      { key: "pending", labelKey: "pendingApproval", path: ROUTES.CALLS_PENDING, icon: Clock },
      { key: "planned", labelKey: "planned", path: ROUTES.PLANNED, icon: CalendarClock },
    ],
  },
  {
    key: "advanced",
    items: [
      { key: "callsOps", labelKey: "callsOps", path: ROUTES.CALLS_OPS, icon: PhoneCall },
      { key: "policies", labelKey: "policies", path: ROUTES.POLICIES, icon: Shield },
      {
        key: "settings",
        labelKey: "advancedSettings",
        path: ROUTES.SETTINGS,
        icon: Settings2,
      },
    ],
  },
];

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  const startsWith = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  if (item.exclude?.some(startsWith)) return false;
  // Home is exact: every other page is under it.
  if (item.path === ROUTES.HOME ? pathname === ROUTES.HOME : startsWith(item.path)) return true;
  return item.alsoActive?.some(startsWith) ?? false;
}

/** Groups with role-forbidden items removed (hidden, never disabled). */
export function useVisibleNavGroups(): NavGroup[] {
  const role = useSession((s) => s.role);
  return NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((item) => !item.action || canRole(role, item.action)) })).filter(
    (g) => g.items.length > 0,
  );
}
