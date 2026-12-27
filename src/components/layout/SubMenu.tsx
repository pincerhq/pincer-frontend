/**
 * The submenu of a section: its entries, with live badges for telephony and
 * the memento state for Company Brain. The column on wide windows and the
 * phone drawer both show it.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useVoiceT } from '@/i18n/voice';
import { findMemento, useIntegrations } from '@/lib/api/company';
import { isConnected } from '@/lib/pincerClient';
import { cn } from '@/lib/utils';
import { useNavBadges } from '@/pages/telephony/_components/sidebar/useNavBadges';
import { useSubMenuGroups, type SectionKey } from './navModel';

export function SubMenu({ section }: { section: SectionKey }) {
  return section === 'telephony' ? <TelephonyMenu /> : <CompanyMenu />;
}

function TelephonyMenu() {
  return <Entries section="telephony" badgeFor={useNavBadges()} />;
}

function CompanyMenu() {
  return <Entries section="company" footer={<MementoStatus />} />;
}

function Entries({
  section,
  badgeFor,
  footer,
}: {
  section: SectionKey;
  badgeFor?: (key: string) => ReactNode;
  footer?: ReactNode;
}) {
  const t = useVoiceT('voice-nav');
  const groups = useSubMenuGroups(section);
  return (
    <>
      <nav aria-label={t(`apps.${section}`)} className="min-h-0 flex-1 overflow-y-auto px-2 pb-4 pt-1">
        {groups.map((group) => (
          <div key={group.key}>
            {group.label && <p className="plat-eyebrow mb-2 mt-6 px-3 !text-[var(--text-3)]">{group.label}</p>}
            <ul className="space-y-0.5">
              {group.items.map(({ key, label, path, icon: Icon, active }) => (
                <li key={key}>
                  <Link
                    to={path}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-h-11 items-center gap-3 rounded-[10px] px-3 py-2 text-sm transition-colors md:min-h-0',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand)]',
                      active
                        ? 'bg-[color:color-mix(in_srgb,var(--ink)_7%,transparent)] font-semibold text-[var(--ink)]'
                        : 'text-[var(--text-2)] hover:bg-[color:color-mix(in_srgb,var(--ink)_4%,transparent)]',
                    )}
                  >
                    <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-[var(--ink)]' : 'text-[var(--text-4)]')} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    {badgeFor?.(key)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {footer && <div className="shrink-0 border-t border-[var(--line-soft)] px-5 py-3">{footer}</div>}
    </>
  );
}

function MementoStatus() {
  const connected = isConnected();
  const { data } = useIntegrations();
  const memento = findMemento(data?.integrations);
  return (
    <div className="flex items-center gap-2">
      <span
        className={cn(
          'h-2 w-2 shrink-0 rounded-full',
          connected && memento?.status === 'active'
            ? 'bg-[var(--ok-fg)]'
            : connected && memento
              ? 'bg-amber-400'
              : 'bg-[var(--text-5)]',
        )}
      />
      <span className="truncate text-xs text-[var(--text-3)]">
        {!connected ? 'Not connected' : memento ? `memento ${memento.status}` : 'memento not configured'}
      </span>
    </div>
  );
}
