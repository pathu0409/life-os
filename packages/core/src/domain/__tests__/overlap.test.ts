import { describe, expect, it } from 'vitest';
import type { Task } from '../../types';
import type { OverlapCandidate } from '../overlap';
import { findConflict, findOverlappingTask, findSameClassTask, mergeableCollision } from '../overlap';

const checkTimeOverlap = (tasks: Task[], candidate: OverlapCandidate) => findOverlappingTask(tasks, candidate) !== null;

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    userId: 'u1',
    title: 'Existing',
    categoryId: 'work',
    date: '2026-07-20',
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

describe('checkTimeOverlap', () => {
  it('detects overlap on the same non-recurring date', () => {
    const existing = makeTask({});
    const collides = checkTimeOverlap([existing], { dateStr: '2026-07-20', startStr: '08:30', endStr: '09:30' });
    expect(collides).toBe(true);
  });

  it('does not flag adjacent (touching) time slots as overlapping', () => {
    const existing = makeTask({});
    const collides = checkTimeOverlap([existing], { dateStr: '2026-07-20', startStr: '09:00', endStr: '10:00' });
    expect(collides).toBe(false);
  });

  it('ignores the task being edited via ignoreTaskId', () => {
    const existing = makeTask({ id: 'self' });
    const collides = checkTimeOverlap([existing], {
      dateStr: '2026-07-20',
      startStr: '08:00',
      endStr: '09:00',
      ignoreTaskId: 'self',
    });
    expect(collides).toBe(false);
  });

  it('detects collision between two weekly-recurring tasks on the same weekday', () => {
    const existing = makeTask({ date: '2026-07-20', isRecurring: true }); // Monday, no end
    const collides = checkTimeOverlap([existing], {
      dateStr: '2026-08-03', // a later Monday
      startStr: '08:30',
      endStr: '09:30',
      isRecurring: true,
    });
    expect(collides).toBe(true);
  });

  it('does not collide once the existing recurrence has ended', () => {
    const existing = makeTask({ date: '2026-07-20', isRecurring: true, recurrenceEndDate: '2026-07-20' });
    const collides = checkTimeOverlap([existing], {
      dateStr: '2026-08-03',
      startStr: '08:30',
      endStr: '09:30',
      isRecurring: true,
    });
    expect(collides).toBe(false);
  });

  it('treats the hour of a session marked Nghỉ as free', () => {
    // Tết week: every class called off, and a trip goes in over the top of them.
    const existing = makeTask({ date: '2026-07-20', isRecurring: true, cancelledDates: ['2026-07-27'] });
    expect(checkTimeOverlap([existing], { dateStr: '2026-07-27', startStr: '07:00', endStr: '12:00' })).toBe(false);
    expect(checkTimeOverlap([existing], { dateStr: '2026-08-03', startStr: '07:00', endStr: '12:00' })).toBe(true);
  });

  it('lets a series whose own session is called off sit over another task that day', () => {
    const trip = makeTask({ id: 'trip', date: '2026-07-27', startTime: '07:00', endTime: '12:00' });
    const collides = checkTimeOverlap([trip], {
      dateStr: '2026-07-20',
      startStr: '08:00',
      endStr: '09:00',
      isRecurring: true,
      cancelledDates: ['2026-07-27'],
    });
    expect(collides).toBe(false);
  });
});

describe('findSameClassTask', () => {
  // Lớp 9A1 Toán, every Monday 08:00–09:00 from 20/7.
  const series = makeTask({
    id: 'series-1',
    isRecurring: true,
    jobId: 'job-9a1',
    activityId: 'activity-toan',
  });
  const sameClass = { jobId: 'job-9a1', activityId: 'activity-toan' };

  it('flags a second session of the same class on a series day, even at another hour', () => {
    const found = findSameClassTask([series], {
      dateStr: '2026-07-27',
      startStr: '14:00',
      endStr: '15:00',
      ...sameClass,
    });
    expect(found?.id).toBe('series-1');
  });

  it('is quiet on a day the series does not meet', () => {
    const found = findSameClassTask([series], { dateStr: '2026-07-28', startStr: '14:00', endStr: '15:00', ...sameClass });
    expect(found).toBeNull();
  });

  it('is quiet for a different Mục con of the same Mục', () => {
    const found = findSameClassTask([series], {
      dateStr: '2026-07-27',
      startStr: '14:00',
      endStr: '15:00',
      jobId: 'job-9a1',
      activityId: 'activity-ly',
    });
    expect(found).toBeNull();
  });

  it('is quiet when the candidate is unclassified', () => {
    const found = findSameClassTask([series], { dateStr: '2026-07-27', startStr: '14:00', endStr: '15:00' });
    expect(found).toBeNull();
  });

  it('lets a make-up land on a day whose regular session was called off', () => {
    const withNghi = makeTask({ ...series, cancelledDates: ['2026-07-27'] });
    const found = findSameClassTask([withNghi], { dateStr: '2026-07-27', startStr: '14:00', endStr: '15:00', ...sameClass });
    expect(found).toBeNull();
  });

  it('lets a make-up land on a day whose regular session was detached', () => {
    const withGap = makeTask({ ...series, excludedDates: ['2026-07-27'] });
    const found = findSameClassTask([withGap], { dateStr: '2026-07-27', startStr: '14:00', endStr: '15:00', ...sameClass });
    expect(found).toBeNull();
  });

  it('leaves two plain one-offs of the same class alone — a double shift is not a slip', () => {
    const shift = makeTask({ id: 'shift-1', isRecurring: false, jobId: 'job-grab', activityId: 'route-q1' });
    const found = findSameClassTask([shift], {
      dateStr: '2026-07-20',
      startStr: '18:00',
      endStr: '20:00',
      jobId: 'job-grab',
      activityId: 'route-q1',
    });
    expect(found).toBeNull();
  });

  it('flags a second series of the same class that shares a weekday', () => {
    const found = findSameClassTask([series], {
      dateStr: '2026-07-22', // Wednesday anchor, repeating Mon + Wed
      startStr: '14:00',
      endStr: '15:00',
      isRecurring: true,
      recurrenceWeekdays: [1, 3],
      ...sameClass,
    });
    expect(found?.id).toBe('series-1');
  });

  it('ignores the task being edited', () => {
    const found = findSameClassTask([series], {
      dateStr: '2026-07-27',
      startStr: '14:00',
      endStr: '15:00',
      ignoreTaskId: 'series-1',
      ...sameClass,
    });
    expect(found).toBeNull();
  });
});

describe('findConflict', () => {
  const series = makeTask({ id: 'series-1', isRecurring: true, jobId: 'job-9a1', activityId: 'activity-toan' });

  it('reports an hour clash ahead of a same-class repeat', () => {
    const conflict = findConflict([series], {
      dateStr: '2026-07-27',
      startStr: '08:30',
      endStr: '09:30',
      jobId: 'job-9a1',
      activityId: 'activity-toan',
    });
    expect(conflict).toEqual({ kind: 'time', task: series });
  });

  it('reports a same-class repeat when the hours are free', () => {
    const conflict = findConflict([series], {
      dateStr: '2026-07-27',
      startStr: '14:00',
      endStr: '15:00',
      jobId: 'job-9a1',
      activityId: 'activity-toan',
    });
    expect(conflict).toEqual({ kind: 'same-class', task: series });
  });

  it('is null when neither applies', () => {
    const conflict = findConflict([series], {
      dateStr: '2026-07-27',
      startStr: '14:00',
      endStr: '15:00',
      jobId: 'job-other',
      activityId: null,
    });
    expect(conflict).toBeNull();
  });
});

describe('mergeableCollision', () => {
  const series = makeTask({
    id: 'series-1',
    isRecurring: true,
    jobId: 'job-9a1',
    activityId: 'activity-toan',
  });

  it('offers a merge when a plain new task clashes with a series for the same Mục con', () => {
    const candidate = mergeableCollision(
      { isRecurring: false, date: '2026-08-03', jobId: 'job-9a1', activityId: 'activity-toan' },
      series
    );
    expect(candidate).toEqual({ taskId: 'series-1', occurrenceDate: '2026-08-03' });
  });

  it('does not offer a merge when the clashing task belongs to a different Mục con', () => {
    const candidate = mergeableCollision(
      { isRecurring: false, date: '2026-08-03', jobId: 'job-9a1', activityId: 'activity-ly' },
      series
    );
    expect(candidate).toBeNull();
  });

  it('does not offer a merge when the clashing task is unclassified (no jobId)', () => {
    const unclassified = makeTask({ id: 'plain-1', isRecurring: true, jobId: null, activityId: null });
    const candidate = mergeableCollision(
      { isRecurring: false, date: '2026-08-03', jobId: null, activityId: null },
      unclassified
    );
    expect(candidate).toBeNull();
  });

  it('does not offer a merge when the clashing task is not itself recurring', () => {
    const oneOff = makeTask({ id: 'one-off-1', isRecurring: false, jobId: 'job-9a1', activityId: 'activity-toan' });
    const candidate = mergeableCollision(
      { isRecurring: false, date: '2026-08-03', jobId: 'job-9a1', activityId: 'activity-toan' },
      oneOff
    );
    expect(candidate).toBeNull();
  });

  it('does not offer a merge when the new task being saved is itself recurring', () => {
    const candidate = mergeableCollision(
      { isRecurring: true, date: '2026-08-03', jobId: 'job-9a1', activityId: 'activity-toan' },
      series
    );
    expect(candidate).toBeNull();
  });
});
