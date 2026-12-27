/**
 * The phone's user menu, at the foot of the menu drawer. It is not a pop-up:
 * the block with the user button grows upwards over the main menu, exactly as
 * wide as the drawer, and holds every account action. The user button, Escape
 * and a tap on the menu behind it close it.
 *
 * It is positioned against the drawer's sheet, so the menu below keeps its
 * height; a spacer of the closed block's height stands in for it there.
 */
import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type ReactNode } from 'react';
import { ChevronUp } from 'lucide-react';
import type { AccountChoice, AccountItem } from '@/components/account/useAccountMenu';
import { useVoiceT } from '@/i18n/voice';
import { cn } from '@/lib/utils';

const RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand)]';
const ROW = cn('flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left text-sm transition-colors hover:bg-accent', RING);

/** One setting with a few values, all in view: a submenu would need room beside the drawer. */
function Choice({ item }: { item: AccountChoice }) {
  const { label, icon: Icon, value, options, choose } = item;
  const name = useId();
  return (
    <fieldset className="px-3 py-2">
      <legend className="sr-only">{label}</legend>
      <div aria-hidden="true" className="mb-2 flex items-center gap-3 text-sm text-[color:var(--text-2)]">
        <Icon className="h-4 w-4 shrink-0" />
        {label}
      </div>
      <div className="flex gap-1 rounded-[10px] bg-[color:var(--sand)] p-1">
        {options.map((option) => (
          <label key={option.value} className="relative min-w-0 flex-1 cursor-pointer">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => choose(option.value)}
              className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
            <span className="flex min-h-11 items-center justify-center rounded-[8px] px-1 text-sm text-[color:var(--text-2)] peer-checked:bg-[color:var(--paper)] peer-checked:font-semibold peer-checked:text-[color:var(--ink)] peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--brand)]">
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface Props {
  items: AccountItem[];
  userLabel: string;
  avatar: ReactNode;
}

export function MobileAccountMenu({ items, userLabel, avatar }: Props) {
  const t = useVoiceT('voice-nav');
  const [open, setOpen] = useState(false);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!open) return;
    first.current?.focus({ preventScroll: true });
    // The sheet listens on the document and would close the whole drawer: be there first.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, close]);

  // Focus that moves on to the menu behind would be hidden by the block. Safari
  // does not focus a tapped button but the sheet around it: that is no move away,
  // and closing for it would let the user button's click open the block again.
  const onBlur = ({ relatedTarget: next, currentTarget: block }: FocusEvent<HTMLDivElement>) => {
    if (next && !block.contains(next) && !next.contains(block)) setOpen(false);
  };

  return (
    <>
      <div aria-hidden="true" className="h-[69px] shrink-0" />
      <div
        aria-hidden="true"
        data-account-backdrop
        onClick={close}
        className={cn(
          'absolute inset-0 bg-[color:color-mix(in_srgb,var(--shade)_30%,transparent)] transition-opacity duration-[250ms] motion-reduce:transition-none',
          !open && 'pointer-events-none opacity-0',
        )}
      />
      <div
        data-account-block
        onBlur={onBlur}
        className={cn(
          'absolute inset-x-0 bottom-0 flex max-h-full flex-col border-t border-[color:var(--line-soft)] bg-sidebar transition-[border-radius,box-shadow] duration-[250ms] motion-reduce:transition-none',
          open && 'rounded-t-[14px] shadow-lg',
        )}
      >
        <div
          id={id}
          role="group"
          aria-label={t('account.label')}
          className={cn(
            'grid min-h-0 duration-[250ms] ease-out motion-reduce:transition-none',
            // Visible at once when opening: a hidden button cannot take the focus.
            open
              ? 'grid-rows-[1fr] transition-[grid-template-rows]'
              : 'invisible grid-rows-[0fr] transition-[grid-template-rows,visibility]',
          )}
        >
          <div className="flex min-h-0 flex-col overflow-hidden">
            <p className="shrink-0 truncate px-5 pb-2 pt-4 text-[15px] font-semibold text-[color:var(--ink)]">{t('account.label')}</p>
            <div className="min-h-0 overflow-y-auto px-2 pb-2">
              {items.map((item, i) => {
                if (item.kind === 'choice') return <Choice key={item.key} item={item} />;
                const { key, label, icon: Icon, kind, run } = item;
                return (
                  <div key={key} className={cn(kind === 'logout' && 'mt-1 border-t border-[color:var(--line-soft)] pt-1')}>
                    <button
                      ref={i === 0 ? first : undefined}
                      type="button"
                      onClick={() => {
                        // Closed first, so a panel hands the focus back to the user button.
                        close();
                        run();
                      }}
                      className={cn(ROW, kind === 'logout' ? 'text-red-600' : 'text-[color:var(--text-2)]')}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {label}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="shrink-0 p-3">
          <button
            ref={trigger}
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => (open ? close() : setOpen(true))}
            className={cn('flex h-11 w-full items-center gap-2 rounded-[10px] px-2 text-left hover:bg-accent', RING)}
          >
            {avatar}
            <span className="min-w-0 flex-1 truncate text-sm text-[color:var(--text-1)]">{userLabel}</span>
            <ChevronUp
              aria-hidden="true"
              className={cn(
                'h-4 w-4 shrink-0 text-[color:var(--text-4)] transition-transform duration-[250ms] motion-reduce:transition-none',
                open && 'rotate-180',
              )}
            />
          </button>
        </div>
      </div>
    </>
  );
}
