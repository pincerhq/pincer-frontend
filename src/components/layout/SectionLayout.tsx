/**
 * The three-column pages: the section's submenu between the main menu and the
 * page. The column has one width and does not collapse. At phone width it is
 * hidden, and its entries are in the menu drawer (MobileNavDrawer).
 */
import type { ReactNode } from 'react';
import { MobileMenuBar } from '@/components/dashboard/MobileMenuBar';
import { useVoiceT } from '@/i18n/voice';
import type { SectionKey } from './navModel';
import { SubMenu } from './SubMenu';

/** The column itself; the chat's history uses it too. */
export function SubMenuColumn({ label, children }: { label: string; children: ReactNode }) {
  return (
    <aside
      aria-label={label}
      className="hidden h-full w-60 shrink-0 flex-col overflow-hidden border-r border-[color:var(--line-soft)] md:flex"
    >
      {children}
    </aside>
  );
}

export function SectionLayout({ section, children }: { section: SectionKey; children: ReactNode }) {
  const t = useVoiceT('voice-nav');
  const name = t(`apps.${section}`);
  return (
    <>
      <MobileMenuBar />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <SubMenuColumn label={name}>
          <p className="plat-eyebrow shrink-0 px-5 pb-3 pt-5 !text-[var(--text-3)]">{name}</p>
          <SubMenu section={section} />
        </SubMenuColumn>
        <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">{children}</div>
      </div>
    </>
  );
}
