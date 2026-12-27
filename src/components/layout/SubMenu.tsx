/**
 * The submenu of a section: its entries, with live badges for telephony and
 * the memento state for Company Brain. The column on wide windows and the
 * phone drawer both show it.
 */
import type { ComponentType, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useVoiceT } from '@/i18n/voice';
import { findMemento, useIntegrations } from '@/lib/api/company';
import { isConnected } from '@/lib/pincerClient';
import { cn } from '@/lib/utils';
import { useNavBadges } from '@/pages/telephony/_components/sidebar/useNavBadges';
import { menuRow } from './menuRow';
import { useSubMenuGroups, type SectionKey } from './navModel';

const MENUS: Record<SectionKey, ComponentType> = { telephony: TelephonyMenu, company: CompanyMenu };

export function SubMenu({ section }: { section: SectionKey }) {
  const Menu = MENUS[section];
  return <Menu />;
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
                    className={menuRow(active, 'md:min-h-0')}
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
  const t = useVoiceT('voice-nav');
  const connected = isConnected();
  const { data } = useIntegrations();
  const memento = findMemento(data?.integrations);
  // The server may report a status this app has no word for: then show its own.
  const statusLabel =
    memento?.status === 'active' ? t('memento.active') : memento?.status === 'disabled' ? t('memento.disabled') : `memento ${memento?.status}`;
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
        {!connected ? t('memento.disconnected') : !memento ? t('memento.missing') : statusLabel}
      </span>
    </div>
  );
}
