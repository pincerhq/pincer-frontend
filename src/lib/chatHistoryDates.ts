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

export type DateFilter =
  | { kind: 'lastWeek' }
  | { kind: 'lastMonth' }
  | { kind: 'day'; day: Date }
  | { kind: 'range'; from: Date; to: Date };

/** The half-open [start, end) span a filter covers; `end` is null when it runs to now. */
export function filterBounds(filter: DateFilter, now: Date): { start: Date; end: Date | null } {
  const today = startOfDay(now);
  switch (filter.kind) {
    case 'lastWeek':
      return { start: subDays(today, WEEK_DAYS - 1), end: null };
    case 'lastMonth':
      return { start: subMonths(today, 1), end: null };
    case 'day':
      return { start: startOfDay(filter.day), end: addDays(startOfDay(filter.day), 1) };
    case 'range': {
      // Both ends are included; a period picked end-first still means the same days.
      const [a, b] = isAfter(filter.from, filter.to) ? [filter.to, filter.from] : [filter.from, filter.to];
      return { start: startOfDay(a), end: addDays(startOfDay(b), 1) };
    }
  }
}

export function matchesFilter(at: Date, filter: DateFilter | null, now: Date): boolean {
  if (!filter) return true;
  const { start, end } = filterBounds(filter, now);
  return !isBefore(at, start) && (end === null || isBefore(at, end));
}
