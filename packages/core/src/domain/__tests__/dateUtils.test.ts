import { describe, expect, it } from 'vitest';
import { addMonths, diffInDays, formatDateYYYYMMDD, getMonday, getMonthGrid, parseLocalDate } from '../dateUtils';

describe('parseLocalDate', () => {
  it('parses a date string as local midnight, not UTC', () => {
    const date = parseLocalDate('2026-07-20');
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(6);
    expect(date.getDate()).toBe(20);
    expect(date.getDay()).toBe(1); // Monday in every timezone
  });
});

describe('diffInDays', () => {
  it('counts whole calendar days forward', () => {
    expect(diffInDays('2026-07-20', '2026-07-23')).toBe(3);
  });

  it('returns a negative count when the target is earlier', () => {
    expect(diffInDays('2026-07-23', '2026-07-20')).toBe(-3);
  });

  it('spans month and year boundaries', () => {
    expect(diffInDays('2026-12-31', '2027-01-01')).toBe(1);
  });
});

describe('getMonday', () => {
  it('defaults to Monday as the week start', () => {
    // 2026-07-22 is a Wednesday
    const monday = getMonday(new Date('2026-07-22T00:00:00'));
    expect(formatDateYYYYMMDD(monday)).toBe('2026-07-20');
  });

  it('anchors to Sunday when weekStartsOn=0', () => {
    const sunday = getMonday(new Date('2026-07-22T00:00:00'), 0);
    expect(formatDateYYYYMMDD(sunday)).toBe('2026-07-19');
  });

  it('returns the same date when it already is the configured week start', () => {
    const monday = getMonday(new Date('2026-07-20T00:00:00'), 1);
    expect(formatDateYYYYMMDD(monday)).toBe('2026-07-20');

    const sunday = getMonday(new Date('2026-07-19T00:00:00'), 0);
    expect(formatDateYYYYMMDD(sunday)).toBe('2026-07-19');
  });
});

describe('addMonths', () => {
  it('keeps the day of month when the target month is long enough', () => {
    expect(formatDateYYYYMMDD(addMonths(new Date(2026, 6, 15), 1))).toBe('2026-08-15');
  });

  it('clamps to the last day instead of rolling into the next month', () => {
    // Naive setMonth would turn 31/01 into 03/03 and skip February entirely.
    expect(formatDateYYYYMMDD(addMonths(new Date(2026, 0, 31), 1))).toBe('2026-02-28');
  });

  it('steps backwards across a year boundary', () => {
    expect(formatDateYYYYMMDD(addMonths(new Date(2026, 0, 10), -1))).toBe('2025-12-10');
  });
});

describe('getMonthGrid', () => {
  it('pads the month out to whole weeks starting on Monday', () => {
    // 2026-07-01 is a Wednesday, 2026-07-31 a Friday.
    const grid = getMonthGrid(new Date(2026, 6, 15), 1);
    expect(grid[0]).toBe('2026-06-29');
    expect(grid[grid.length - 1]).toBe('2026-08-02');
    expect(grid).toHaveLength(35);
  });

  it('shifts the padding when the week starts on Sunday', () => {
    const grid = getMonthGrid(new Date(2026, 6, 15), 0);
    expect(grid[0]).toBe('2026-06-28');
    expect(grid[grid.length - 1]).toBe('2026-08-01');
  });

  it('always returns whole weeks', () => {
    for (let month = 0; month < 12; month++) {
      for (const weekStartsOn of [0, 1] as const) {
        const grid = getMonthGrid(new Date(2026, month, 1), weekStartsOn);
        expect(grid.length % 7).toBe(0);
        expect(parseLocalDate(grid[0]!).getDay()).toBe(weekStartsOn);
      }
    }
  });

  it('covers every day of the month it was asked for', () => {
    const grid = getMonthGrid(new Date(2026, 1, 10), 1); // February 2026, 28 days
    const inMonth = grid.filter((d) => d.startsWith('2026-02'));
    expect(inMonth).toHaveLength(28);
  });
});
