/**
 * The date filter of the chat History column: a calendar icon that offers
 * last week, last month, one day or a period. Filtering happens in the
 * browser over the chats already loaded (src/lib/chatHistoryDates.ts).
 */
import { Suspense, lazy, useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { de, enGB } from 'date-fns/locale';
import { CalendarDays, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useVoiceT } from '@/i18n/voice';
import { cn } from '@/lib/utils';
import { useSession } from '@/stores/session';
import type { DateFilter } from '@/lib/chatHistoryDates';

// The date picker is only needed once someone picks a day, so it loads then.
const Calendar = lazy(() => import('@/components/ui/calendar'));

type Mode = DateFilter['kind'];

const MODES: Mode[] = ['lastWeek', 'lastMonth', 'day', 'range'];

interface HistoryDateFilterProps {
  value: DateFilter | null;
  onChange: (filter: DateFilter | null) => void;
}

export function HistoryDateFilter({ value, onChange }: HistoryDateFilterProps) {
  const t = useVoiceT('voice-nav');
  const locale = useSession((s) => s.locale);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode | null>(null);
  const [draft, setDraft] = useState<DateRange | undefined>(undefined);
  const today = new Date();

  const apply = (filter: DateFilter | null) => {
    onChange(filter);
    setOpen(false);
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      // Reopening shows the active filter, with its days picked.
      setMode(value?.kind ?? null);
      setDraft(value?.kind === 'range' ? { from: value.from, to: value.to } : undefined);
    }
  };

  const choose = (m: Mode) => {
    if (m === 'lastWeek' || m === 'lastMonth') {
      apply({ kind: m });
      return;
    }
    setMode(m);
    setDraft(undefined);
  };

  const calendarProps = {
    locale: locale === 'en' ? enGB : de,
    weekStartsOn: 1 as const,
    disabled: { after: today },
    toDate: today,
    defaultMonth: value?.kind === 'day' ? value.day : value?.kind === 'range' ? value.to : today,
    initialFocus: true,
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t('history.filter.open')}
          title={t('history.filter.open')}
          aria-pressed={value !== null}
          className={cn(
            'flex h-6 w-6 items-center justify-center rounded transition-colors',
            value
              ? 'bg-[color:color-mix(in_srgb,var(--ink)_8%,transparent)] text-[color:var(--ink)]'
              : 'text-[color:var(--text-4)] hover:bg-[color:var(--sand)] hover:text-[color:var(--text-1)]',
          )}
        >
          <CalendarDays className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto min-w-[15rem] border-[color:var(--line)] bg-[color:var(--paper)] p-2"
        aria-label={t('history.filter.open')}
      >
        <div role="group" aria-label={t('history.filter.open')} className="grid grid-cols-2 gap-1">
          {MODES.map((m) => {
            const active = (mode ?? value?.kind) === m;
            return (
              <button
                key={m}
                type="button"
                aria-pressed={active}
                onClick={() => choose(m)}
                className={cn(
                  'rounded-md px-2 py-1.5 text-left text-xs transition-colors',
                  active
                    ? 'bg-[color:color-mix(in_srgb,var(--ink)_8%,transparent)] font-semibold text-[color:var(--ink)]'
                    : 'text-[color:var(--text-2)] hover:bg-[color:var(--sand)]',
                )}
              >
                {t(`history.filter.${m}`)}
              </button>
            );
          })}
        </div>

        {(mode === 'day' || mode === 'range') && (
          <div className="mt-2 border-t border-[color:var(--line-soft)] pt-2">
            <p className="px-1 pb-1 text-[11px] text-[color:var(--text-4)]">
              {t(mode === 'day' ? 'history.filter.pickDay' : 'history.filter.pickRange')}
            </p>
            <Suspense fallback={<div className="h-[17rem] w-[15rem]" aria-busy="true" />}>
              {mode === 'day' ? (
                <Calendar
                  mode="single"
                  selected={value?.kind === 'day' ? value.day : undefined}
                  onSelect={(day) => day && apply({ kind: 'day', day })}
                  {...calendarProps}
                />
              ) : (
                <Calendar
                  mode="range"
                  selected={draft}
                  onSelect={(range) => {
                    setDraft(range);
                    if (range?.from && range.to) apply({ kind: 'range', from: range.from, to: range.to });
                  }}
                  {...calendarProps}
                />
              )}
            </Suspense>
          </div>
        )}

        {value && (
          <button
            type="button"
            onClick={() => apply(null)}
            className="mt-2 flex w-full items-center gap-1.5 rounded-md border-t border-[color:var(--line-soft)] px-2 pt-2 pb-1 text-xs text-[color:var(--text-3)] hover:text-[color:var(--ink)]"
          >
            <X className="h-3 w-3" />
            {t('history.filter.clear')}
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
