import { afterEach, describe, expect, it } from 'vitest';
import type { Task } from '../../types';
import {
  applyOccurrenceStatus,
  defaultRecurrenceFor,
  describeRecurrence,
  detachOccurrence,
  getTasksActiveOnDate,
  listOccurrences,
  listOccurrencesInRange,
  nextDayAfter,
  occurrenceOrdinal,
  occurrenceStatus,
  sessionHasEnded,
  setAutoComplete,
  storedOccurrenceStatus,
  planRangeStatusChange,
  recurrencesIntersect,
  sessionLabel,
  shiftDateBy,
  shiftRecurrenceForMove,
  shiftSeriesForMove,
  splitSeriesAt,
  tasksWithoutOccurrence,
} from '../recurrence';

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    userId: 'u1',
    title: 'Task',
    categoryId: 'work',
    date: '2026-07-20', // Monday
    startTime: '08:00',
    endTime: '09:00',
    isRecurring: false,
    recurrenceFreq: 'weekly',
    recurrenceWeekdays: [1], // Monday, matching the default anchor date
    recurrenceInterval: 1,
    recurrenceEndDate: null,
    recurrenceCount: null,
    sessionStartNumber: null,
    excludedDates: [],
    doneDates: [],
    cancelledDates: [],
    notes: null,
    jobId: null,
    activityId: null,
    periodCount: null,
    earningOverride: null,
    isMakeup: false,
    detachedFromId: null,
    checklistDone: {},
    ...overrides,
  };
}

describe('getTasksActiveOnDate', () => {
  it('returns a non-recurring task only on its exact date', () => {
    const task = makeTask({ date: '2026-07-20' });
    expect(getTasksActiveOnDate([task], '2026-07-20')).toHaveLength(1);
    expect(getTasksActiveOnDate([task], '2026-07-21')).toHaveLength(0);
  });

  it('expands a recurring task to the same weekday in later weeks', () => {
    const task = makeTask({ date: '2026-07-20', isRecurring: true }); // Monday
    expect(getTasksActiveOnDate([task], '2026-07-27')).toHaveLength(1); // next Monday
    expect(getTasksActiveOnDate([task], '2026-07-28')).toHaveLength(0); // Tuesday
  });

  it('does not activate a recurring task before its start date', () => {
    const task = makeTask({ date: '2026-07-20', isRecurring: true });
    expect(getTasksActiveOnDate([task], '2026-07-13')).toHaveLength(0);
  });

  it('stops recurrence after recurrenceEndDate', () => {
    const task = makeTask({ date: '2026-07-20', isRecurring: true, recurrenceEndDate: '2026-07-27' });
    expect(getTasksActiveOnDate([task], '2026-07-27')).toHaveLength(1);
    expect(getTasksActiveOnDate([task], '2026-08-03')).toHaveLength(0);
  });

  it('skips a date listed in excludedDates but keeps other occurrences', () => {
    const task = makeTask({ date: '2026-07-20', isRecurring: true, excludedDates: ['2026-07-27'] });
    expect(getTasksActiveOnDate([task], '2026-07-20')).toHaveLength(1);
    expect(getTasksActiveOnDate([task], '2026-07-27')).toHaveLength(0);
    expect(getTasksActiveOnDate([task], '2026-08-03')).toHaveLength(1);
  });

  it('expands a weekly rule to every selected weekday', () => {
    // Mon 2026-07-20, repeating Mon + Wed + Fri
    const task = makeTask({ date: '2026-07-20', isRecurring: true, recurrenceWeekdays: [1, 3, 5] });
    expect(getTasksActiveOnDate([task], '2026-07-22')).toHaveLength(1); // Wed
    expect(getTasksActiveOnDate([task], '2026-07-24')).toHaveLength(1); // Fri
    expect(getTasksActiveOnDate([task], '2026-07-23')).toHaveLength(0); // Thu
  });

  it('expands a daily rule every N days from its anchor', () => {
    const task = makeTask({ date: '2026-07-20', isRecurring: true, recurrenceFreq: 'daily', recurrenceInterval: 3 });
    expect(getTasksActiveOnDate([task], '2026-07-20')).toHaveLength(1);
    expect(getTasksActiveOnDate([task], '2026-07-23')).toHaveLength(1);
    expect(getTasksActiveOnDate([task], '2026-07-22')).toHaveLength(0);
  });
});

describe('defaultRecurrenceFor', () => {
  it('defaults to weekly on the anchor date own weekday', () => {
    expect(defaultRecurrenceFor('2026-07-20')).toEqual({
      recurrenceFreq: 'weekly',
      recurrenceWeekdays: [1], // Monday
      recurrenceInterval: 1,
    });
  });
});

describe('recurrencesIntersect', () => {
  const weekly = (date: string, weekdays: number[], endDate: string | null = null) => ({
    date,
    isRecurring: true,
    recurrenceFreq: 'weekly' as const,
    recurrenceWeekdays: weekdays,
    recurrenceInterval: 1,
    recurrenceEndDate: endDate,
    recurrenceCount: null,
    excludedDates: [],
    doneDates: [],
    cancelledDates: [],
  });

  it('finds a shared weekday between two weekly rules', () => {
    expect(recurrencesIntersect(weekly('2026-07-20', [1, 3]), weekly('2026-07-22', [3, 5]))).toBe(true);
  });

  it('reports no intersection when weekly rules never share a weekday', () => {
    expect(recurrencesIntersect(weekly('2026-07-20', [1]), weekly('2026-07-21', [2]))).toBe(false);
  });

  it('reports no intersection once one rule has already ended', () => {
    expect(recurrencesIntersect(weekly('2026-07-20', [1], '2026-07-20'), weekly('2026-08-03', [1]))).toBe(false);
  });

  it('finds the shared date of two daily rules with different intervals', () => {
    const every3 = { ...weekly('2026-07-20', []), recurrenceFreq: 'daily' as const, recurrenceInterval: 3 };
    const every4 = { ...weekly('2026-07-20', []), recurrenceFreq: 'daily' as const, recurrenceInterval: 4 };
    expect(recurrencesIntersect(every3, every4)).toBe(true);
  });
});

describe('shiftRecurrenceForMove', () => {
  it('retargets a non-recurring task to the drop date', () => {
    const task = makeTask({ date: '2026-07-20' });
    expect(shiftRecurrenceForMove(task, '2026-07-20', '2026-07-23').date).toBe('2026-07-23');
  });

  it('shifts a weekly rule weekdays along with the anchor', () => {
    // Mon+Wed series, dragged one day later -> Tue+Thu
    const task = makeTask({ date: '2026-07-20', isRecurring: true, recurrenceWeekdays: [1, 3] });
    const shifted = shiftRecurrenceForMove(task, '2026-07-20', '2026-07-21');
    expect(shifted.date).toBe('2026-07-21');
    expect(shifted.recurrenceWeekdays).toEqual([2, 4]);
  });

  it('wraps weekdays past Saturday back to Sunday', () => {
    const task = makeTask({ date: '2026-07-25', isRecurring: true, recurrenceWeekdays: [6] }); // Saturday
    expect(shiftRecurrenceForMove(task, '2026-07-25', '2026-07-26').recurrenceWeekdays).toEqual([0]);
  });

  it('leaves the rule untouched when the day does not change', () => {
    const task = makeTask({ date: '2026-07-20', isRecurring: true, recurrenceWeekdays: [1] });
    const shifted = shiftRecurrenceForMove(task, '2026-07-27', '2026-07-27');
    expect(shifted.date).toBe('2026-07-20');
    expect(shifted.recurrenceWeekdays).toEqual([1]);
  });
});

describe('shiftSeriesForMove', () => {
  const course = makeTask({
    date: '2026-07-20',
    isRecurring: true,
    recurrenceWeekdays: [1],
    excludedDates: ['2026-07-27'],
    doneDates: ['2026-07-20'],
    cancelledDates: ['2026-08-10'],
  });

  it('moves every stored date by the same distance as the anchor', () => {
    // Session of 3/8 dragged to Wednesday 5/8: the whole course moves two days.
    const shifted = shiftSeriesForMove(course, '2026-08-03', '2026-08-05');
    expect(shifted.date).toBe('2026-07-22');
    expect(shifted.recurrenceWeekdays).toEqual([3]);
    expect(shifted.excludedDates).toEqual(['2026-07-29']);
    expect(shifted.doneDates).toEqual(['2026-07-22']);
    expect(shifted.cancelledDates).toEqual(['2026-08-12']);
  });

  it('keeps the taught session on a date the moved rule still fires on', () => {
    const shifted = shiftSeriesForMove(course, '2026-08-03', '2026-08-05');
    expect(getTasksActiveOnDate([{ ...course, ...shifted }], '2026-07-22')).toHaveLength(1);
    expect(occurrenceStatus(shifted, '2026-07-22')).toBe('done');
  });

  it('moves a one-off with its own outcome', () => {
    const done = makeTask({ date: '2026-07-20', doneDates: ['2026-07-20'] });
    const shifted = shiftSeriesForMove(done, '2026-07-20', '2026-07-23');
    expect(shifted.date).toBe('2026-07-23');
    expect(shifted.doneDates).toEqual(['2026-07-23']);
  });

  it('is a no-op when the day does not change', () => {
    const shifted = shiftSeriesForMove(course, '2026-08-03', '2026-08-03');
    expect(shifted).toEqual({
      date: '2026-07-20',
      recurrenceWeekdays: [1],
      excludedDates: ['2026-07-27'],
      doneDates: ['2026-07-20'],
      cancelledDates: ['2026-08-10'],
    });
  });
});

describe('shiftDateBy / nextDayAfter', () => {
  it('shifts forwards and backwards across a month boundary', () => {
    expect(shiftDateBy('2026-08-01', -1)).toBe('2026-07-31');
    expect(nextDayAfter('2026-07-31')).toBe('2026-08-01');
  });
});

describe('detachOccurrence', () => {
  it('adds the date to the exclusion list', () => {
    const task = makeTask({ date: '2026-07-20', isRecurring: true });
    expect(detachOccurrence(task, '2026-07-27').excludedDates).toEqual(['2026-07-27']);
  });

  it('does not duplicate an already-excluded date', () => {
    const task = makeTask({ date: '2026-07-20', isRecurring: true, excludedDates: ['2026-07-27'] });
    expect(detachOccurrence(task, '2026-07-27').excludedDates).toEqual(['2026-07-27']);
  });

  it('takes the outcome of the detached date with it and leaves the others', () => {
    const task = makeTask({
      date: '2026-07-20',
      isRecurring: true,
      doneDates: ['2026-07-20', '2026-07-27'],
      cancelledDates: ['2026-08-03'],
    });
    expect(detachOccurrence(task, '2026-07-27')).toEqual({
      excludedDates: ['2026-07-27'],
      doneDates: ['2026-07-20'],
      cancelledDates: ['2026-08-03'],
    });
    expect(detachOccurrence(task, '2026-08-03').cancelledDates).toEqual([]);
  });
});

describe('tasksWithoutOccurrence', () => {
  it('skips the date on a series and drops a one-off entirely', () => {
    const series = makeTask({ id: 's', date: '2026-07-20', isRecurring: true, doneDates: ['2026-07-27'] });
    const oneOff = makeTask({ id: 'o', date: '2026-07-22' });
    const withoutSeriesDate = tasksWithoutOccurrence([series, oneOff], { taskId: 's', dateStr: '2026-07-27' });
    expect(withoutSeriesDate.map((t) => t.id)).toEqual(['s', 'o']);
    expect(withoutSeriesDate[0]!.excludedDates).toEqual(['2026-07-27']);
    expect(withoutSeriesDate[0]!.doneDates).toEqual([]);
    expect(tasksWithoutOccurrence([series, oneOff], { taskId: 'o', dateStr: '2026-07-22' }).map((t) => t.id)).toEqual(['s']);
  });
});

describe('splitSeriesAt', () => {
  it('ends the head the day before the cut and starts the tail on it', () => {
    const task = makeTask({ date: '2026-07-06', isRecurring: true });
    const split = splitSeriesAt(task, '2026-07-27');
    expect(split.headEndDate).toBe('2026-07-26');
    expect(split.tailStartDate).toBe('2026-07-27');
    expect(split.hasHead).toBe(true);
  });

  it('divides excluded dates along the cut', () => {
    const task = makeTask({
      date: '2026-07-06',
      isRecurring: true,
      excludedDates: ['2026-07-13', '2026-07-27', '2026-08-10'],
    });
    const split = splitSeriesAt(task, '2026-07-27');
    expect(split.headExcludedDates).toEqual(['2026-07-13']);
    expect(split.tailExcludedDates).toEqual(['2026-07-27', '2026-08-10']);
  });

  it('divides outcomes along the cut the same way', () => {
    const task = makeTask({
      date: '2026-07-06',
      isRecurring: true,
      doneDates: ['2026-07-06', '2026-07-13', '2026-07-20'],
      cancelledDates: ['2026-08-03'],
    });
    const split = splitSeriesAt(task, '2026-07-27');
    expect(split.headDoneDates).toEqual(['2026-07-06', '2026-07-13', '2026-07-20']);
    expect(split.tailDoneDates).toEqual([]);
    expect(split.headCancelledDates).toEqual([]);
    expect(split.tailCancelledDates).toEqual(['2026-08-03']);
  });

  it('reports no head when the cut is the series start itself', () => {
    const task = makeTask({ date: '2026-07-06', isRecurring: true });
    expect(splitSeriesAt(task, '2026-07-06').hasHead).toBe(false);
  });

  it('reports no head when the cut precedes the series start', () => {
    const task = makeTask({ date: '2026-07-06', isRecurring: true });
    expect(splitSeriesAt(task, '2026-06-29').hasHead).toBe(false);
  });
});

describe('describeRecurrence', () => {
  it('describes a non-recurring task', () => {
    expect(describeRecurrence(makeTask({}))).toBe('Không lặp lại');
  });

  it('lists weekly weekdays in Monday-first order', () => {
    const task = makeTask({ date: '2026-07-20', isRecurring: true, recurrenceWeekdays: [0, 1, 5] });
    expect(describeRecurrence(task)).toBe('Lặp lại T2, T6, CN hàng tuần (vô hạn)');
  });

  it('describes a daily interval and its end date', () => {
    const task = makeTask({
      date: '2026-07-20',
      isRecurring: true,
      recurrenceFreq: 'daily',
      recurrenceInterval: 3,
      recurrenceEndDate: '2026-12-31',
    });
    expect(describeRecurrence(task)).toBe('Lặp lại mỗi 3 ngày — đến 31/12/2026');
  });

  it('describes a course bounded by session count', () => {
    const task = makeTask({ date: '2026-07-20', isRecurring: true, recurrenceCount: 14 });
    expect(describeRecurrence(task)).toBe('Lặp lại T2 hàng tuần — 14 buổi');
  });
});

describe('occurrenceOrdinal', () => {
  // 2026-07-20 is a Monday.
  const weekly = makeTask({ date: '2026-07-20', isRecurring: true, recurrenceWeekdays: [1] });

  it('numbers the anchor as session 1', () => {
    expect(occurrenceOrdinal(weekly, '2026-07-20')).toBe(1);
  });

  it('numbers later weeks in order', () => {
    expect(occurrenceOrdinal(weekly, '2026-07-27')).toBe(2);
    expect(occurrenceOrdinal(weekly, '2026-08-03')).toBe(3);
  });

  it('returns 0 for a date the rule does not fire on', () => {
    expect(occurrenceOrdinal(weekly, '2026-07-21')).toBe(0);
  });

  it('counts both weekdays of a two-day-a-week course', () => {
    // Mon + Wed: 20th=1, 22nd=2, 27th=3, 29th=4
    const twiceWeekly = makeTask({ date: '2026-07-20', isRecurring: true, recurrenceWeekdays: [1, 3] });
    expect(occurrenceOrdinal(twiceWeekly, '2026-07-22')).toBe(2);
    expect(occurrenceOrdinal(twiceWeekly, '2026-07-27')).toBe(3);
    expect(occurrenceOrdinal(twiceWeekly, '2026-07-29')).toBe(4);
  });

  it('numbers a daily interval rule', () => {
    const everyThree = makeTask({
      date: '2026-07-20',
      isRecurring: true,
      recurrenceFreq: 'daily',
      recurrenceInterval: 3,
    });
    expect(occurrenceOrdinal(everyThree, '2026-07-26')).toBe(3);
  });

  it('does not let a skipped date consume a session number', () => {
    const withGap = makeTask({
      date: '2026-07-20',
      isRecurring: true,
      recurrenceWeekdays: [1],
      excludedDates: ['2026-07-27'],
    });
    // The 27th was cancelled, so the 3rd of August is session 2, not 3.
    expect(occurrenceOrdinal(withGap, '2026-08-03')).toBe(2);
  });
});

describe('recurrenceCount', () => {
  const course = makeTask({
    date: '2026-07-20',
    isRecurring: true,
    recurrenceWeekdays: [1],
    recurrenceCount: 3,
  });

  it('runs for exactly the requested number of sessions', () => {
    expect(getTasksActiveOnDate([course], '2026-07-20')).toHaveLength(1);
    expect(getTasksActiveOnDate([course], '2026-08-03')).toHaveLength(1);
  });

  it('stops once the count is used up', () => {
    expect(getTasksActiveOnDate([course], '2026-08-10')).toHaveLength(0);
  });

  it('extends past the nominal end when a session was skipped', () => {
    const withGap = makeTask({ ...course, excludedDates: ['2026-07-27'] });
    // Sessions land on 20/7, 3/8, 10/8 — a week later than without the gap.
    expect(getTasksActiveOnDate([withGap], '2026-08-10')).toHaveLength(1);
    expect(getTasksActiveOnDate([withGap], '2026-08-17')).toHaveLength(0);
  });

  it('does not extend when an end date cuts it along with the exclusion — the "gộp làm buổi bù" case', () => {
    // Same gap as above, but the missed session is being covered by a
    // separate make-up task rather than left open, so the series is ended
    // (mirrors taskStore.mergeAsMakeup → dropSessions) instead of quietly
    // running an extra week to reach 3 on its own. The count stays 3: that
    // is still what the course was planned for, and what its labels say.
    const coveredByMakeup = makeTask({ ...course, excludedDates: ['2026-07-27'], recurrenceEndDate: '2026-08-03' });
    expect(getTasksActiveOnDate([coveredByMakeup], '2026-07-20')).toHaveLength(1); // session 1
    expect(getTasksActiveOnDate([coveredByMakeup], '2026-08-03')).toHaveLength(1); // session 2 (27/7 skipped)
    expect(getTasksActiveOnDate([coveredByMakeup], '2026-08-10')).toHaveLength(0); // no third — the make-up covers it
    expect(coveredByMakeup.recurrenceCount).toBe(3);
  });
});

describe('sessionLabel', () => {
  it('is null when the task is not numbered', () => {
    const task = makeTask({ date: '2026-07-20', isRecurring: true, sessionStartNumber: null });
    expect(sessionLabel(task, '2026-07-20')).toBeNull();
  });

  it('shows position out of total for a bounded course', () => {
    const task = makeTask({
      date: '2026-07-20',
      isRecurring: true,
      recurrenceWeekdays: [1],
      recurrenceCount: 14,
      sessionStartNumber: 1,
    });
    expect(sessionLabel(task, '2026-08-03')).toBe('Buổi 3/14');
  });

  it('counts from the starting number when standing in mid-course', () => {
    const task = makeTask({
      date: '2026-07-20',
      isRecurring: true,
      recurrenceWeekdays: [1],
      recurrenceCount: 3,
      sessionStartNumber: 5,
    });
    // Sessions 5, 6, 7 of somebody else's 14-session course.
    expect(sessionLabel(task, '2026-07-20')).toBe('Buổi 5/7');
    expect(sessionLabel(task, '2026-08-03')).toBe('Buổi 7/7');
  });

  it('numbers a one-off substitute session', () => {
    const task = makeTask({ date: '2026-07-20', isRecurring: false, sessionStartNumber: 9 });
    expect(sessionLabel(task, '2026-07-20')).toBe('Buổi 9');
  });

  it('drops the total when the course has no session limit', () => {
    const task = makeTask({
      date: '2026-07-20',
      isRecurring: true,
      recurrenceWeekdays: [1],
      sessionStartNumber: 1,
    });
    expect(sessionLabel(task, '2026-07-27')).toBe('Buổi 2');
  });
});

describe('occurrenceStatus / applyOccurrenceStatus', () => {
  it('defaults to upcoming when the date was never marked', () => {
    expect(occurrenceStatus(makeTask({}), '2026-07-20')).toBe('upcoming');
  });

  it('reads back what was marked', () => {
    const task = makeTask({ doneDates: ['2026-07-20'], cancelledDates: ['2026-07-27'] });
    expect(occurrenceStatus(task, '2026-07-20')).toBe('done');
    expect(occurrenceStatus(task, '2026-07-27')).toBe('cancelled');
  });

  it('moves a date between the two sets instead of leaving it in both', () => {
    const task = makeTask({ doneDates: ['2026-07-20'] });
    const next = applyOccurrenceStatus(task, '2026-07-20', 'cancelled');
    expect(next.doneDates).toEqual([]);
    expect(next.cancelledDates).toEqual(['2026-07-20']);
  });

  it('clears a date back to upcoming', () => {
    const task = makeTask({ cancelledDates: ['2026-07-20'] });
    const next = applyOccurrenceStatus(task, '2026-07-20', 'upcoming');
    expect(next.doneDates).toEqual([]);
    expect(next.cancelledDates).toEqual([]);
  });
});

describe('cancelled sessions and numbering', () => {
  const course = makeTask({
    isRecurring: true,
    recurrenceWeekdays: [1],
    recurrenceCount: 14,
    sessionStartNumber: 1,
    cancelledDates: ['2026-08-03'], // would have been session 3
  });

  it('gives a cancelled session no number of its own', () => {
    expect(occurrenceOrdinal(course, '2026-08-03')).toBe(0);
    expect(sessionLabel(course, '2026-08-03')).toBeNull();
  });

  it('passes the number on to the next session that actually runs', () => {
    expect(sessionLabel(course, '2026-07-27')).toBe('Buổi 2/14');
    expect(sessionLabel(course, '2026-08-10')).toBe('Buổi 3/14');
  });

  it('still renders the cancelled date on the calendar', () => {
    expect(getTasksActiveOnDate([course], '2026-08-03')).toHaveLength(1);
  });

  it('runs a week longer so the course still teaches 14', () => {
    // Without the cancellation the 14th would be 2026-10-19.
    expect(sessionLabel(course, '2026-10-19')).toBe('Buổi 13/14');
    expect(getTasksActiveOnDate([course], '2026-10-26')).toHaveLength(1);
    expect(getTasksActiveOnDate([course], '2026-11-02')).toHaveLength(0);
  });

  it('does not let a later cancellation renumber an earlier session', () => {
    const late = makeTask({ isRecurring: true, sessionStartNumber: 1, cancelledDates: ['2026-09-07'] });
    expect(sessionLabel(late, '2026-07-27')).toBe('Buổi 2');
  });
});

describe('listOccurrences', () => {
  const course = makeTask({
    isRecurring: true,
    recurrenceWeekdays: [1],
    recurrenceCount: 4,
    sessionStartNumber: 1,
    doneDates: ['2026-07-20', '2026-07-27'],
    cancelledDates: ['2026-08-03'],
  });

  it('lists every session of the course in date order', () => {
    const entries = listOccurrences(course);
    expect(entries.map((e) => e.dateStr)).toEqual([
      '2026-07-20',
      '2026-07-27',
      '2026-08-03',
      '2026-08-10',
      '2026-08-17',
    ]);
  });

  it('carries each session status through', () => {
    const entries = listOccurrences(course);
    expect(entries.map((e) => e.status)).toEqual(['done', 'done', 'cancelled', 'upcoming', 'upcoming']);
  });

  it('returns the single date for a one-off task', () => {
    expect(listOccurrences(makeTask({})).map((e) => e.dateStr)).toEqual(['2026-07-20']);
  });

  it('caps an unbounded series rather than walking forever', () => {
    const forever = makeTask({ isRecurring: true, recurrenceWeekdays: [1] });
    expect(listOccurrences(forever, { maxEntries: 10 })).toHaveLength(10);
  });
});

describe('listOccurrencesInRange', () => {
  // Mondays and Wednesdays; 2026-07-20 is a Monday.
  const teaching = makeTask({
    id: 'teach',
    isRecurring: true,
    recurrenceWeekdays: [1, 3],
    cancelledDates: ['2026-07-22'],
    doneDates: ['2026-07-20'],
  });
  const gym = makeTask({ id: 'gym', date: '2026-07-21', isRecurring: true, recurrenceWeekdays: [2] });
  const oneOff = makeTask({ id: 'once', date: '2026-08-15' });

  it('lists only the tasks that actually land inside the window', () => {
    const rows = listOccurrencesInRange([teaching, gym, oneOff], '2026-07-20', '2026-07-26');
    expect(rows.map((r) => r.taskId).sort()).toEqual(['gym', 'teach']);
  });

  it('reports every matching date in order, with its current status counted', () => {
    const [row] = listOccurrencesInRange([teaching], '2026-07-20', '2026-07-26');
    expect(row!.dateStrs).toEqual(['2026-07-20', '2026-07-22']);
    expect(row!.doneCount).toBe(1);
    expect(row!.cancelledCount).toBe(1);
  });

  it('includes a one-off task whose single date falls in the window', () => {
    const rows = listOccurrencesInRange([oneOff], '2026-08-10', '2026-08-20');
    expect(rows).toEqual([{ taskId: 'once', dateStrs: ['2026-08-15'], cancelledCount: 0, doneCount: 0 }]);
  });

  it('skips a date the series already excludes', () => {
    const withGap = makeTask({ id: 'gap', isRecurring: true, recurrenceWeekdays: [1, 3], excludedDates: ['2026-07-22'] });
    const [row] = listOccurrencesInRange([withGap], '2026-07-20', '2026-07-26');
    expect(row!.dateStrs).toEqual(['2026-07-20']);
  });

  it('returns nothing when the window is inverted', () => {
    expect(listOccurrencesInRange([teaching], '2026-07-26', '2026-07-20')).toEqual([]);
  });

  it('handles a single-day window', () => {
    const rows = listOccurrencesInRange([teaching, gym], '2026-07-21', '2026-07-21');
    expect(rows.map((r) => r.taskId)).toEqual(['gym']);
  });
});

describe('planRangeStatusChange', () => {
  const course = makeTask({
    id: 'course',
    isRecurring: true,
    recurrenceWeekdays: [1, 3],
    cancelledDates: ['2026-07-22'],
  });

  it('leaves out sessions already at the requested status', () => {
    const changes = planRangeStatusChange([course], '2026-07-20', '2026-07-26', 'cancelled');
    expect(changes).toEqual([{ taskId: 'course', dateStrs: ['2026-07-20'] }]);
  });

  it('drops a task entirely when every session already matches', () => {
    const allOff = makeTask({
      id: 'off',
      isRecurring: true,
      recurrenceWeekdays: [1, 3],
      cancelledDates: ['2026-07-20', '2026-07-22'],
    });
    expect(planRangeStatusChange([allOff], '2026-07-20', '2026-07-26', 'cancelled')).toEqual([]);
  });

  it('picks up exactly the cancelled sessions when restoring', () => {
    const changes = planRangeStatusChange([course], '2026-07-20', '2026-07-26', 'upcoming');
    expect(changes).toEqual([{ taskId: 'course', dateStrs: ['2026-07-22'] }]);
  });

  it('spans several tasks in one plan', () => {
    const gym = makeTask({ id: 'gym', date: '2026-07-21', isRecurring: true, recurrenceWeekdays: [2] });
    const changes = planRangeStatusChange([course, gym], '2026-07-20', '2026-07-26', 'cancelled');
    expect(changes).toHaveLength(2);
    expect(changes.reduce((sum, c) => sum + c.dateStrs.length, 0)).toBe(2);
  });
});

describe('ending a series early (the truncation behind "xoá buổi này và các buổi sau")', () => {
  // Mondays from 2026-07-06, cut at the third occurrence.
  const series = makeTask({ date: '2026-07-06', isRecurring: true, recurrenceWeekdays: [1] });
  const cutDate = '2026-07-20';
  const split = splitSeriesAt(series, cutDate);
  const truncated = makeTask({
    ...series,
    recurrenceEndDate: split.headEndDate,
    excludedDates: split.headExcludedDates,
  });

  it('keeps every occurrence before the cut', () => {
    expect(getTasksActiveOnDate([truncated], '2026-07-06')).toHaveLength(1);
    expect(getTasksActiveOnDate([truncated], '2026-07-13')).toHaveLength(1);
  });

  it('drops the cut date itself and everything after it', () => {
    expect(getTasksActiveOnDate([truncated], cutDate)).toHaveLength(0);
    expect(getTasksActiveOnDate([truncated], '2026-07-27')).toHaveLength(0);
  });

  it('reports no head when the cut lands on the first occurrence', () => {
    // Nothing precedes it, so the caller deletes the row instead of truncating.
    expect(splitSeriesAt(series, '2026-07-06').hasHead).toBe(false);
  });

  it('leaves the planned session count alone so the roster still reads "kết thúc sớm"', () => {
    const course = makeTask({ date: '2026-07-06', isRecurring: true, recurrenceWeekdays: [1], recurrenceCount: 14 });
    const cut = splitSeriesAt(course, cutDate);
    const stopped = makeTask({ ...course, recurrenceEndDate: cut.headEndDate });
    expect(stopped.recurrenceCount).toBe(14);
    expect(listOccurrences(stopped)).toHaveLength(2);
  });
});

describe('auto-complete', () => {
  afterEach(() => setAutoComplete(null));
  // Monday 2026-07-20, 08:00–09:00 by default in makeTask.
  const at = (iso: string) => () => new Date(iso);

  it('changes nothing while it is off', () => {
    expect(occurrenceStatus(makeTask({}), '2026-07-20')).toBe('upcoming');
    expect(sessionHasEnded(makeTask({}), '2026-07-20')).toBe(false);
  });

  it('counts an unmarked session as done once its end time has passed', () => {
    const task = makeTask({});
    setAutoComplete(at('2026-07-20T09:00:00'));
    expect(occurrenceStatus(task, '2026-07-20')).toBe('done');
    setAutoComplete(at('2026-07-20T08:59:00'));
    expect(occurrenceStatus(task, '2026-07-20')).toBe('upcoming');
  });

  it('treats earlier days as ended and later days as not', () => {
    const task = makeTask({ isRecurring: true, recurrenceWeekdays: [1] });
    setAutoComplete(at('2026-07-22T12:00:00'));
    expect(occurrenceStatus(task, '2026-07-20')).toBe('done');
    expect(occurrenceStatus(task, '2026-07-27')).toBe('upcoming');
  });

  it('leaves a called-off session cancelled', () => {
    const task = makeTask({ cancelledDates: ['2026-07-20'] });
    setAutoComplete(at('2026-07-25T12:00:00'));
    expect(occurrenceStatus(task, '2026-07-20')).toBe('cancelled');
  });

  it('keeps the stored mark unchanged so a carried-over status stays honest', () => {
    const task = makeTask({});
    setAutoComplete(at('2026-07-25T12:00:00'));
    expect(storedOccurrenceStatus(task, '2026-07-20')).toBe('upcoming');
  });
});
