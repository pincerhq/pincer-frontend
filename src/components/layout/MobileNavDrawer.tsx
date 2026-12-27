/**
 * The phone's menu, inside the sidebar's sheet. It has two levels side by
 * side on one track: the main menu, and the submenu of a section. An entry
 * with a submenu slides to it without leaving the page; the arrow slides
 * back. It opens on the level of the current page.
 *
 * The level out of view is inert and, once the slide is over, invisible: the
 * sheet's focus trap skips invisible elements, but knows nothing of `inert`.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Brain, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSidebar } from '@/components/ui/sidebar';
import { useVoiceT } from '@/i18n/voice';
import { cn } from '@/lib/utils';
import { useCurrentSection, useMainGroups, type SectionKey } from './navModel';
import { SubMenu } from './SubMenu';
import { useTelephonyAttention } from './useTelephonyAttention';

const ICON_BUTTON =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] text-[color:var(--ink)] hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand)]';

function Level({ shown, children }: { shown: boolean; children: ReactNode }) {
  return (
    <div
      // React 18 has no `inert` prop; as an attribute it passes through.
      {...(shown ? {} : { inert: '', 'aria-hidden': true })}
      className={cn(
        'flex h-full w-1/2 flex-col',
        // Hidden after the slide, but shown at once: a hidden button cannot take the focus.
        !shown && 'invisible transition-[visibility] duration-[250ms] motion-reduce:transition-none',
      )}
    >
      {children}
    </div>
  );
}

export function MobileNavDrawer() {
  const t = useVoiceT('voice-nav');
  const { setOpenMobile } = useSidebar();
  const groups = useMainGroups();
  const attention = useTelephonyAttention();
  const current = useCurrentSection();
  // The section stays set while sliding back, so its entries do not vanish mid-slide.
  const [section, setSection] = useState<SectionKey | null>(current);
  const [inSection, setInSection] = useState(current !== null);
  const back = useRef<HTMLButtonElement>(null);
  const opener = useRef<Partial<Record<SectionKey, HTMLButtonElement | null>>>({});
  const mounted = useRef(false);

  useEffect(() => {
    // The sheet places the focus when it opens; from then on it follows the slide.
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const target = inSection ? back.current : section && opener.current[section];
    // The browser would otherwise scroll the track to the target and skip the slide.
    target?.focus({ preventScroll: true });
  }, [inSection, section]);

  const entryClass = (active: boolean) =>
    cn(
      'flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left text-sm transition-colors',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand)]',
      active
        ? 'bg-[color:color-mix(in_srgb,var(--ink)_7%,transparent)] font-semibold text-[var(--ink)]'
        : 'text-[var(--text-2)] hover:bg-[color:color-mix(in_srgb,var(--ink)_4%,transparent)]',
    );

  return (
    <div className="min-h-0 flex-1 overflow-hidden">
      <div
        data-level={inSection ? 'section' : 'main'}
        className={cn(
          'flex h-full w-[200%] transition-transform duration-[250ms] ease-out motion-reduce:transition-none',
          inSection && '-translate-x-1/2',
        )}
      >
        <Level shown={!inSection}>
          <div className="flex h-14 shrink-0 items-center justify-between pl-4 pr-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] bg-[color:var(--ink)]">
                <Brain className="h-3 w-3 text-[color:var(--on-ink)]" aria-hidden="true" />
              </div>
              <span className="truncate text-[15px] font-semibold text-[color:var(--ink)]">3Days.ai</span>
            </div>
            <button type="button" onClick={() => setOpenMobile(false)} aria-label={t('mainMenu.close')} className={ICON_BUTTON}>
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <nav aria-label={t('mainMenu.label')} className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
            {groups.map((group) => (
              <div key={group.key}>
                <p className="plat-eyebrow mb-2 mt-4 px-3 !text-[var(--text-3)]">{group.label}</p>
                <ul className="space-y-0.5">
                  {group.items.map(({ key, label, url, icon: Icon, active, section: target }) => (
                    <li key={key}>
                      {target ? (
                        <button
                          type="button"
                          ref={(el) => (opener.current[target] = el)}
                          onClick={() => {
                            setSection(target);
                            setInSection(true);
                          }}
                          className={entryClass(active)}
                        >
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="min-w-0 flex-1 truncate">{label}</span>
                          {target === 'telephony' && attention && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--warn-fill)]">
                              <span className="sr-only">{t('mainMenu.attention')}</span>
                            </span>
                          )}
                          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-4)]" aria-hidden="true" />
                        </button>
                      ) : (
                        <Link to={url} aria-current={active ? 'page' : undefined} className={entryClass(active)}>
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="min-w-0 flex-1 truncate">{label}</span>
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </Level>

        <Level shown={inSection}>
          {section && (
            <>
              <div className="flex h-14 shrink-0 items-center gap-1 px-2">
                <button ref={back} type="button" onClick={() => setInSection(false)} aria-label={t('mainMenu.back')} className={ICON_BUTTON}>
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <p className="truncate text-[15px] font-semibold text-[color:var(--ink)]">{t(`apps.${section}`)}</p>
              </div>
              <SubMenu section={section} />
            </>
          )}
        </Level>
      </div>
    </div>
  );
}
