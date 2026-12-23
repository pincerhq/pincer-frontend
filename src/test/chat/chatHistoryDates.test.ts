/**
 * The History column's date groups and filters, in the browser's local time.
 */
import { describe, it, expect } from 'vitest';
import { dateGroupOf, groupByDate, matchesFilter, type DateFilter } from '@/lib/chatHistoryDates';

// Local times: `new Date(y, m, d, h, min)` is the browser's clock, as the column uses.
const at = (d: number, h = 12, min = 0, m = 11) => new Date(2026, m, d, h, min);
const NOW = at(22, 9, 30); // Tue 22 Dec 2026, 09:30

describe('dateGroupOf', () => {
  it('puts midnight today in Today and a minute before in Yesterday', () => {
    expect(dateGroupOf(at(22, 0, 0), NOW)).toBe('today');
    expect(dateGroupOf(at(21, 23, 59), NOW)).toBe('yesterday');
    expect(dateGroupOf(at(21, 0, 0), NOW)).toBe('yesterday');
  });

  it('covers 7 calendar days with Today, Yesterday and Last week', () => {
    expect(dateGroupOf(at(20, 23, 59), NOW)).toBe('lastWeek');
    // The 7th day back from today (counting today) is still last week…
    expect(dateGroupOf(at(16, 0, 0), NOW)).toBe('lastWeek');
    // …the 8th is not.
    expect(dateGroupOf(at(15, 23, 59), NOW)).toBe('earlier');
  });

  it('counts calendar days across a clock change', () => {
    // Europe moves its clocks on 29 March 2026; a day is then 23 hours long.
    const now = new Date(2026, 2, 31, 8, 0);
    expect(dateGroupOf(new Date(2026, 2, 30, 0, 0), now)).toBe('yesterday');
    expect(dateGroupOf(new Date(2026, 2, 25, 0, 0), now)).toBe('lastWeek');
    expect(dateGroupOf(new Date(2026, 2, 24, 23, 59), now)).toBe('earlier');
  });

  it('treats a time later today as Today', () => {
    expect(dateGroupOf(at(22, 23, 0), NOW)).toBe('today');
  });
});

describe('groupByDate', () => {
  it('keeps the given order, in group order, without empty groups', () => {
    const items = [
      { id: 'a', timestamp: at(22, 9) },
      { id: 'b', timestamp: at(22, 8) },
      { id: 'c', timestamp: at(19) },
      { id: 'd', timestamp: at(1) },
    ];
    expect(groupByDate(items, NOW).map(g => [g.group, g.items.map(i => i.id)])).toEqual([
      ['today', ['a', 'b']],
      ['lastWeek', ['c']],
      ['earlier', ['d']],
    ]);
  });

  it('returns no groups for no items', () => {
    expect(groupByDate([], NOW)).toEqual([]);
  });
});

describe('matchesFilter', () => {
  const ok = (date: Date, filter: DateFilter | null) => matchesFilter(date, filter, NOW);

  it('lets everything through without a filter', () => {
    expect(ok(at(1, 12, 0, 0), null)).toBe(true);
  });

  it('last week: the same 7 days as the three newest groups', () => {
    const f: DateFilter = { kind: 'lastWeek' };
    expect(ok(at(22, 9), f)).toBe(true);
    expect(ok(at(16, 0), f)).toBe(true);
    expect(ok(at(15, 23, 59), f)).toBe(false);
  });

  it('last month: from the same day one month ago', () => {
    const f: DateFilter = { kind: 'lastMonth' };
    expect(ok(at(22, 0, 0, 10), f)).toBe(true);
    expect(ok(at(21, 23, 59, 10), f)).toBe(false);
  });

  it('an exact date: that whole local day only', () => {
    const f: DateFilter = { kind: 'day', day: at(10, 15) };
    expect(ok(at(10, 0, 0), f)).toBe(true);
    expect(ok(at(10, 23, 59), f)).toBe(true);
    expect(ok(at(9, 23, 59), f)).toBe(false);
    expect(ok(at(11, 0, 0), f)).toBe(false);
  });

  it('a period includes both ends', () => {
    const f: DateFilter = { kind: 'range', from: at(5, 18), to: at(8, 7) };
    expect(ok(at(5, 0, 0), f)).toBe(true);
    expect(ok(at(8, 23, 59), f)).toBe(true);
    expect(ok(at(4, 23, 59), f)).toBe(false);
    expect(ok(at(9, 0, 0), f)).toBe(false);
  });

  it('a one-day period is that day', () => {
    const f: DateFilter = { kind: 'range', from: at(5), to: at(5) };
    expect(ok(at(5, 1), f)).toBe(true);
    expect(ok(at(6, 1), f)).toBe(false);
  });

  it('a period given end-first means the same days', () => {
    const f: DateFilter = { kind: 'range', from: at(8), to: at(5) };
    expect(ok(at(6), f)).toBe(true);
    expect(ok(at(9), f)).toBe(false);
  });
});
