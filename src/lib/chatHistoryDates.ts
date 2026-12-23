/**
 * Date groups and date filters for the chat History column.
 *
 * Everything is in the browser's local time: "today" is the reader's calendar
 * day, not the server's. `now` is passed in so the boundaries can be tested.
 * Days are counted with date-fns, so a clock change does not shift them.
 */
import { addDays, isAfter, isBefore, startOfDay, subDays, subMonths } from 'date-fns';

export type DateGroup = 'today' | 'yesterday' | 'lastWeek' | 'earlier';

export const DATE_GROUPS: readonly DateGroup[] = ['today', 'yesterday', 'lastWeek', 'earlier'];

/** Today, yesterday and the 5 days before: "last week" spans 7 calendar days. */
const WEEK_DAYS = 7;

export function dateGroupOf(at: Date, now: Date): DateGroup {
  const today = startOfDay(now);
  if (!isBefore(at, today)) return 'today';
  if (!isBefore(at, subDays(today, 1))) return 'yesterday';
  if (!isBefore(at, subDays(today, WEEK_DAYS - 1))) return 'lastWeek';
  return 'earlier';
}

/**
 * `items` split into date groups, in group order. Each group keeps the order
 * the items came in; empty groups are left out.
 */
export function groupByDate<T extends { timestamp: Date }>(
  items: readonly T[],
  now: Date,
): { group: DateGroup; items: T[] }[] {
  const byGroup = new Map<DateGroup, T[]>();
  for (const item of items) {
    const group = dateGroupOf(item.timestamp, now);
    const list = byGroup.get(group);
    if (list) list.push(item);
    else byGroup.set(group, [item]);
  }
  return DATE_GROUPS.filter(g => byGroup.has(g)).map(group => ({ group, items: byGroup.get(group)! }));
}

/** A span back from today; it needs no days picked. */
export type PresetKind = 'lastWeek' | 'lastMonth';

export type DateFilter =
  | { kind: PresetKind }
  | { kind: 'day'; day: Date }
  | { kind: 'range'; from: Date; to: Date };

export type DateFilterKind = DateFilter['kind'];

export const FILTER_KINDS: readonly DateFilterKind[] = ['lastWeek', 'lastMonth', 'day', 'range'];

/** Where each preset starts, from the start of today; it runs to now. */
const PRESET_START: Record<PresetKind, (today: Date) => Date> = {
  lastWeek: today => subDays(today, WEEK_DAYS - 1),
  lastMonth: today => subMonths(today, 1),
};

export function isPreset(kind: DateFilterKind): kind is PresetKind {
  return kind in PRESET_START;
}

/**
 * The days a filter was picked with, earliest first: none for a preset, one
 * for an exact date, two for a period (given end-first, it means the same days).
 * Labels, bounds and the calendar's opening month all derive from this.
 */
export function pickedDays(filter: DateFilter): Date[] {
  if (filter.kind === 'day') return [filter.day];
  if (filter.kind === 'range') {
    return isAfter(filter.from, filter.to) ? [filter.to, filter.from] : [filter.from, filter.to];
  }
  return [];
}

/** The half-open [start, end) span a filter covers; `end` is null when it runs to now. */
export function filterBounds(filter: DateFilter, now: Date): { start: Date; end: Date | null } {
  if (isPreset(filter.kind)) return { start: PRESET_START[filter.kind](startOfDay(now)), end: null };
  // Both picked ends are whole days, both included.
  const days = pickedDays(filter);
  return { start: startOfDay(days[0]), end: addDays(startOfDay(days[days.length - 1]), 1) };
}

export function matchesFilter(at: Date, filter: DateFilter | null, now: Date): boolean {
  if (!filter) return true;
  const { start, end } = filterBounds(filter, now);
  return !isBefore(at, start) && (end === null || isBefore(at, end));
}
