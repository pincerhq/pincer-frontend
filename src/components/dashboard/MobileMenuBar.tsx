import type { ReactNode } from 'react';
import { Menu } from 'lucide-react';
import { useSidebar } from '@/components/ui/sidebar';
import { useCurrentSection, useMainGroups, useSubMenuGroups } from '@/components/layout/navModel';
import { useTelephonyAttention } from '@/components/layout/useTelephonyAttention';
import { useVoiceT } from '@/i18n/voice';

/** The open page's name, as the menu lists it. */
function useCurrentLabel(): string | undefined {
  const section = useCurrentSection();
  const main = useMainGroups().flatMap((g) => g.items);
  const sub = useSubMenuGroups(section ?? 'telephony').flatMap((g) => g.items);
  return (section ? sub : main).find((i) => i.active)?.label;
}

/**
 * Phone-width header. Below `md` (the sidebar's own mobile breakpoint, 768px)
 * the menu is a closed drawer, and this button is the only way to open it by
 * touch. A page can add its own phone-width controls after the page's name
 * (the chat's History button).
 */
export function MobileMenuBar({ children }: { children?: ReactNode } = {}) {
  const t = useVoiceT('voice-nav');
  const { toggleSidebar } = useSidebar();
  const label = useCurrentLabel();
  const attention = useTelephonyAttention();
  return (
    <div className="flex h-14 shrink-0 items-center gap-1 border-b border-[color:var(--line-soft)] px-2 md:hidden">
      <div className="relative">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={t('openMenu')}
          className="flex h-11 w-11 items-center justify-center rounded-[8px] text-[color:var(--ink)] hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        {attention && (
          <span className="pointer-events-none absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--warn-fill)]" role="status">
            <span className="sr-only">{t('mainMenu.attention')}</span>
          </span>
        )}
      </div>
      {/* Not a heading: the page has its own. */}
      <p className="min-w-0 flex-1 truncate text-sm font-semibold text-[color:var(--ink)]">{label}</p>
      {children}
    </div>
  );
}
