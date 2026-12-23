import { describe, expect, it } from 'vitest';
import type { Task } from '../../types';
import {
  buildClassNumbering,
  buildClassTimeline,
  classProgress,
  classSessionLabel,
  planSessionDrops,
  type ClassKey,
} from '../classSessions';

const KEY: ClassKey = { jobId: 'job-9a1', activityId: 'toan' };

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    userId: 'u1',
    title: 'Lớp 9A1',
    categoryId: 'work',
    date: '2026-07-20', // Monday
    startTime: '08:00',
    endTime: '09:00',
    isRecurring: false,
    recurrenceFreq: 'weekly',
    recurrenceWeekdays: [1],
    recurrenceInterval: 1,
    recurrenceEndDate: null,
    recurrenceCount: null,
    sessionStartNumber: null,
    excludedDates: [],
    doneDates: [],
    cancelledDates: [],
    notes: null,
    jobId: KEY.jobId,
    activityId: KEY.activityId,
    periodCount: null,
    earningOverride: null,
    isMakeup: false,
    detachedFromId: null,
    checklistDone: {},
    ...overrides,
  };
}

/** A 4-session Monday course, numbered from 1: 20/7, 27/7, 3/8, 10/8. */
const course = makeTask({ id: 'course', isRecurring: true, recurrenceCount: 4, sessionStartNumber: 1 });

function numbersOf(tasks: Task[], candidate?: Task) {
  return buildClassTimeline(tasks, KEY, candidate).sessions.map((s) => [s.dateStr, s.number] as const);
}

describe('buildClassTimeline — numbering', () => {
  it('numbers a lone series exactly as the row does', () => {
    expect(numbersOf([course])).toEqual([
      ['2026-07-20', 1],
      ['2026-07-27', 2],
      ['2026-08-03', 3],
      ['2026-08-10', 4],
    ]);
  });

  it('slots a make-up between two series dates and pushes the rest along', () => {
    const makeup = makeTask({ id: 'makeup', date: '2026-07-29', startTime: '14:00', endTime: '15:00', isMakeup: true });
    expect(numbersOf([course, makeup])).toEqual([
      ['2026-07-20', 1],
      ['2026-07-27', 2],
      ['2026-07-29', 3],
      ['2026-08-03', 4],
      ['2026-08-10', 5],
    ]);
  });

  it('a judging session takes no number and leaves the course untouched', () => {
    const judge = makeTask({ id: 'judge', date: '2026-07-29', startTime: '14:00', endTime: '15:00', isJudge: true });
    expect(numbersOf([course, judge])).toEqual(numbersOf([course]));
    const progress = classProgress([course, judge], KEY, '2026-08-01');
    expect(progress.held).toBe(2);
    expect(progress.scheduled).toBe(4);
  });

  it('orders two sessions on one day by start time', () => {
    const later = makeTask({ id: 'later', date: '2026-07-27', startTime: '14:00', endTime: '15:00' });
    const timeline = buildClassTimeline([course, later], KEY);
    expect(timeline.sessions.map((s) => s.taskId)).toEqual(['course', 'course', 'later', 'course', 'course']);
  });

  it('gives a cancelled session no number and passes it on', () => {
    const withNghi = makeTask({ ...course, cancelledDates: ['2026-07-27'] });
    expect(numbersOf([withNghi])).toEqual([
      ['2026-07-20', 1],
      ['2026-07-27', null],
      ['2026-08-03', 2],
      ['2026-08-10', 3],
      ['2026-08-17', 4], // the row ran a week longer to reach its 4
    ]);
  });

  it('re-anchors on a row that starts mid-course, but never backwards', () => {
    const standIn = makeTask({ id: 'stand-in', isRecurring: true, recurrenceCount: 2, sessionStartNumber: 5 });
    expect(numbersOf([standIn])).toEqual([
      ['2026-07-20', 5],
      ['2026-07-27', 6],
    ]);

    // A later one-off still marked "buổi 2" cannot pull the count back to 2.
    const stale = makeTask({ id: 'stale', date: '2026-08-05', sessionStartNumber: 2 });
    expect(numbersOf([standIn, stale])).toEqual([
      ['2026-07-20', 5],
      ['2026-07-27', 6],
      ['2026-08-05', 7],
    ]);
  });

  it('counts an unnumbered class from 1 but reports it as not numbered', () => {
    const plain = makeTask({ ...course, sessionStartNumber: null });
    const timeline = buildClassTimeline([plain], KEY);
    expect(timeline.numbered).toBe(false);
    expect(timeline.sessions[0]!.number).toBe(1);
  });

  it('ignores rows of another class', () => {
    const other = makeTask({ id: 'other', activityId: 'ly', date: '2026-07-22' });
    expect(numbersOf([course, other])).toHaveLength(4);
  });
});

describe('buildClassTimeline — candidate', () => {
  it('reports the number before the candidate and the one it would get', () => {
    const candidate = makeTask({ id: 'new', date: '2026-07-29', startTime: '14:00', endTime: '15:00' });
    const timeline = buildClassTimeline([course], KEY, candidate);
    expect(timeline.previousNumber).toBe(2);
    expect(timeline.candidateNumber).toBe(3);
    expect(timeline.sessions.find((s) => s.isCandidate)?.dateStr).toBe('2026-07-29');
  });

  it('has no previous number for a candidate placed before everything', () => {
    const candidate = makeTask({ id: 'new', date: '2026-07-01' });
    const timeline = buildClassTimeline([course], KEY, candidate);
    expect(timeline.previousNumber).toBeNull();
    expect(timeline.candidateNumber).toBe(1);
  });

  it('lets an edit stand in for the row it replaces', () => {
    const edited = makeTask({ ...course, startTime: '10:00', endTime: '11:00' });
    const timeline = buildClassTimeline([course], KEY, edited);
    expect(timeline.sessions).toHaveLength(4);
    expect(timeline.sessions.every((s) => s.startTime === '10:00')).toBe(true);
  });
});

describe('buildClassTimeline — plan and surplus', () => {
  it('has no plan for a class with no bounded series', () => {
    const open = makeTask({ ...course, recurrenceCount: null });
    const timeline = buildClassTimeline([open], KEY);
    expect(timeline.plannedFinalNumber).toBeNull();
    expect(timeline.surplus).toEqual([]);
  });

  it('flags the sessions a make-up pushes past the plan', () => {
    const makeup = makeTask({ id: 'makeup', date: '2026-07-29', isMakeup: true });
    const timeline = buildClassTimeline([course, makeup], KEY);
    expect(timeline.plannedFinalNumber).toBe(4);
    expect(timeline.surplus.map((s) => [s.dateStr, s.number])).toEqual([['2026-08-10', 5]]);
    expect(timeline.sessions.filter((s) => s.isSurplus)).toHaveLength(1);
  });

  it('keeps the plan when a series is ended early with an end date', () => {
    // The row still says 4 buổi; it just stops after the 3rd. This is how a
    // dropped surplus is stored, so the plan must not shrink with it.
    const capped = makeTask({ ...course, recurrenceEndDate: '2026-08-03' });
    const makeup = makeTask({ id: 'makeup', date: '2026-07-29', isMakeup: true });
    const timeline = buildClassTimeline([capped, makeup], KEY);
    expect(timeline.plannedFinalNumber).toBe(4);
    expect(timeline.surplus).toEqual([]);
    expect(timeline.sessions.map((s) => s.number)).toEqual([1, 2, 3, 4]);
  });

  it('anchors a continuation row on its class-wide number, so a split does not double the plan', () => {
    const head = makeTask({ ...course, recurrenceEndDate: '2026-07-27' });
    const tail = makeTask({
      id: 'tail',
      isRecurring: true,
      date: '2026-08-03',
      recurrenceCount: 2,
      sessionStartNumber: 3,
      detachedFromId: 'course',
    });
    const timeline = buildClassTimeline([head, tail], KEY);
    expect(timeline.plannedFinalNumber).toBe(4);
    expect(timeline.sessions.map((s) => s.number)).toEqual([1, 2, 3, 4]);
  });
});

describe('classSessionLabel', () => {
  it('shows the plan when there is one', () => {
    expect(classSessionLabel({ number: 3 }, 14)).toBe('Buổi 3/14');
    expect(classSessionLabel({ number: 3 }, null)).toBe('Buổi 3');
    expect(classSessionLabel({ number: null }, 14)).toBeNull();
  });
});

describe('buildClassNumbering', () => {
  it('labels every session of a numbered class by row and date', () => {
    const makeup = makeTask({ id: 'makeup', date: '2026-07-29', isMakeup: true });
    const numbering = buildClassNumbering([course, makeup]);
    expect(numbering.get('course')?.get('2026-07-27')).toEqual({ label: 'Buổi 2/4', number: 2, isSurplus: false });
    expect(numbering.get('makeup')?.get('2026-07-29')).toEqual({ label: 'Buổi 3/4', number: 3, isSurplus: false });
    expect(numbering.get('course')?.get('2026-08-10')).toEqual({ label: 'Buổi 5/4', number: 5, isSurplus: true });
  });

  it('numbers an unnumbered class but gives it no label', () => {
    // The number is still needed — milestones are read off it — while the
    // label is what the class chose not to show.
    const plain = makeTask({ ...course, sessionStartNumber: null });
    const entry = buildClassNumbering([plain]).get('course')?.get('2026-07-27');
    expect(entry).toEqual({ label: null, number: 2, isSurplus: false });
  });

  it('gives a cancelled session no entry, since it takes no number', () => {
    const paused = makeTask({ ...course, cancelledDates: ['2026-07-27'] });
    expect(buildClassNumbering([paused]).get('course')?.get('2026-07-27')).toBeUndefined();
  });

  it('leaves tasks with no class out', () => {
    const solo = makeTask({ id: 'solo', jobId: null, activityId: null, sessionStartNumber: 9 });
    expect(buildClassNumbering([solo]).size).toBe(0);
  });
});

describe('planSessionDrops', () => {
  const makeup = makeTask({ id: 'makeup', date: '2026-08-12', isMakeup: true });

  it('deletes a chosen one-off and ends a series before its earliest chosen date', () => {
    const { sessions } = buildClassTimeline([course, makeup], KEY);
    const drops = planSessionDrops(sessions, [
      { taskId: 'course', dateStr: '2026-08-10' },
      { taskId: 'course', dateStr: '2026-08-03' },
      { taskId: 'makeup', dateStr: '2026-08-12' },
    ]);
    expect(drops).toEqual([
      { kind: 'delete', taskId: 'makeup' },
      { kind: 'end-before', taskId: 'course', dateStr: '2026-08-03' },
    ]);
  });

  it('ignores refs that are not in the timeline', () => {
    const { sessions } = buildClassTimeline([course], KEY);
    expect(planSessionDrops(sessions, [{ taskId: 'ghost', dateStr: '2026-08-10' }])).toEqual([]);
  });
});

describe('classProgress', () => {
  it('reports the session number reached, against the plan', () => {
    // Course runs 20/7, 27/7, 3/8, 10/8 with a plan of 4.
    expect(classProgress([course], KEY, '2026-07-28')).toMatchObject({
      held: 2,
      scheduled: 4,
      planned: 4,
      isComplete: false,
      lastDateStr: '2026-08-10',
    });
  });

  it('is complete once the final planned session has been held', () => {
    expect(classProgress([course], KEY, '2026-08-10').isComplete).toBe(true);
  });

  it('counts a cancelled session as neither held nor scheduled', () => {
    const paused = makeTask({ ...course, cancelledDates: ['2026-07-27'] });
    // 27/7 is called off, so by 28/7 the class has only reached buổi 1 — and
    // its four planned sessions now need a fifth Monday to be delivered.
    expect(classProgress([paused], KEY, '2026-07-28')).toMatchObject({ held: 1, isComplete: false });
  });

  it('never completes an open-ended class', () => {
    const openEnded = makeTask({ id: 'open', isRecurring: true, sessionStartNumber: 1 });
    expect(classProgress([openEnded], KEY, '2027-01-01')).toMatchObject({ planned: null, isComplete: false });
  });

  it('reads a class taken over mid-course at its real session number', () => {
    // "Dạy thay từ buổi 5": four sessions on this calendar, but the class is on buổi 8.
    const takeover = makeTask({ id: 'takeover', isRecurring: true, recurrenceCount: 4, sessionStartNumber: 5 });
    expect(classProgress([takeover], KEY, '2026-08-10')).toMatchObject({ held: 8, planned: 8, isComplete: true });
  });

  it('is empty for a class with nothing on the calendar', () => {
    expect(classProgress([], KEY, '2026-08-10')).toMatchObject({ held: 0, scheduled: 0, lastDateStr: null });
  });
});
