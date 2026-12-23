/**
 * The date filter of the chat History column: a calendar icon that offers
 * last week, last month, one day or a period. Filtering happens in the
 * browser over the chats already loaded (src/lib/chatHistoryDates.ts).
 */
import { Suspense, lazy, useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { CalendarDays, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useVoiceT } from '@/i18n/voice';
import { cn } from '@/lib/utils';
import {
  FILTER_KINDS,
  isPreset,
  pickedDays,
  type DateFilter,
  type DateFilterKind,
} from '@/lib/chatHistoryDates';
import { FOCUS_RING, iconButton, toggleTone } from './historyStyles';

// The date picker is only needed once someone picks a day, so it loads then.
const Calendar = lazy(() => import('@/components/ui/calendar').then((m) => ({ default: m.Calendar })));

interface HistoryDateFilterProps {
  value: DateFilter | null;
  onChange: (filter: DateFilter | null) => void;
  /** The column's clock, so the calendar's last pickable day turns over at midnight with the groups. */
  now: Date;
}

export function HistoryDateFilter({ value, onChange, now }: HistoryDateFilterProps) {
  const t = useVoiceT('voice-chat');
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<DateFilterKind | null>(null);
  // The period being picked. Undefined until its first day is clicked: reopening
  // with a period active shows that period, and the next click starts a new one.
  const [draft, setDraft] = useState<DateRange | undefined>(undefined);
  const days = value ? pickedDays(value) : [];

  const apply = (filter: DateFilter | null) => {
    onChange(filter);
    setOpen(false);
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setMode(value?.kind ?? null);
      setDraft(undefined);
    }
  };

  const choose = (kind: DateFilterKind) => {
    if (isPreset(kind)) {
      apply({ kind });
      return;
    }
    setMode(kind);
    setDraft(undefined);
  };

  const pickRangeDay = (range: DateRange | undefined, day: Date) => {
    const next = draft ? range : { from: day, to: undefined };
    setDraft(next);
    if (next?.from && next.to) apply({ kind: 'range', from: next.from, to: next.to });
  };

  const calendarProps = {
    disabled: { after: now },
    toDate: now,
    defaultMonth: days[days.length - 1] ?? now,
    labels: {
      labelPrevious: () => t('history.filter.previousMonth'),
      labelNext: () => t('history.filter.nextMonth'),
    },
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
          className={iconButton(value !== null)}
        >
          <CalendarDays className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto min-w-[15rem] border-[color:var(--line)] bg-[color:var(--paper)] p-2"
        aria-label={t('history.filter.open')}
      >
        <div className="grid grid-cols-2 gap-1">
          {FILTER_KINDS.map((kind) => {
            const active = (mode ?? value?.kind) === kind;
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={active}
                onClick={() => choose(kind)}
                className={cn('rounded-md px-2 py-1.5 text-left text-xs', toggleTone(active))}
              >
                {t(`history.filter.${kind}`)}
              </button>
            );
          })}
        </div>

        {mode !== null && !isPreset(mode) && (
          <div className="mt-2 border-t border-[color:var(--line-soft)] pt-2">
            <p className="px-1 pb-1 text-[11px] text-[color:var(--text-4)]">
              {t(mode === 'day' ? 'history.filter.pickDay' : 'history.filter.pickRange')}
            </p>
            <Suspense fallback={<div className="h-[17rem] w-[15rem]" aria-busy="true" />}>
              {mode === 'day' ? (
                <Calendar
                  mode="single"
                  selected={value?.kind === 'day' ? value.day : undefined}
                  // The clicked day, also when it is the one already chosen (the picker would unselect it).
                  onSelect={(_selected, day) => apply({ kind: 'day', day })}
                  {...calendarProps}
                />
              ) : (
                <Calendar
                  mode="range"
                  selected={draft ?? (value?.kind === 'range' ? { from: days[0], to: days[1] } : undefined)}
                  onSelect={pickRangeDay}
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
            className={cn(
              'mt-2 flex w-full items-center gap-1.5 rounded-md border-t border-[color:var(--line-soft)] px-2 pb-1 pt-2 text-xs text-[color:var(--text-3)] hover:text-[color:var(--ink)]',
              FOCUS_RING,
            )}
          >
            <X className="h-3 w-3" />
            {t('history.filter.clear')}
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
