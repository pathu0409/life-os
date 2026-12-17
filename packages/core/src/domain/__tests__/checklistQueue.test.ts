import { describe, expect, it } from 'vitest';
import type { JobActivity, Task } from '../../types';
import { buildChecklistQueue, summarizeChecklistQueue } from '../checklistQueue';
import { emptyFeedbackBook } from '../feedback';
import { emptyHomeworkBook } from '../homework';

const CHORES = ['Nhận xét LMS', 'Nhận xét Zalo', 'Chấm bài tập'];

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    userId: 'u1',
    title: 'Lớp C4K-2409',
    categoryId: 'work',
    date: '2026-07-20', // Monday
    startTime: '08:00',
    endTime: '10:00',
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
    jobId: 'mindx',
    activityId: 'c4k',
    periodCount: null,
    earningOverride: null,
    isMakeup: false,
    detachedFromId: null,
    checklistDone: {},
    ...overrides,
  };
}

function makeActivity(overrides: Partial<JobActivity>): JobActivity {
  return {
    id: 'c4k',
    userId: 'u1',
    jobId: 'mindx',
    name: 'C4K-2409',
    rateAmount: null,
    periodCount: null,
    checklist: CHORES,
    homework: emptyHomeworkBook(),
    feedback: emptyFeedbackBook(),
    isArchived: false,
    ...overrides,
  };
}

const activities = new Map<string, JobActivity>([['c4k', makeActivity({})]]);
const july = { startDate: new Date(2026, 6, 1), endDate: new Date(2026, 6, 31) };

describe('buildChecklistQueue', () => {
  it('lists a session with the chores its lớp asks for', () => {
    const queue = buildChecklistQueue([makeTask({})], activities, july);
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      taskId: 't1',
      dateStr: '2026-07-20',
      name: 'C4K-2409',
      total: 3,
      doneCount: 0,
      isComplete: false,
    });
  });

  it('counts only the ticks belonging to that session’s own date', () => {
    const task = makeTask({
      isRecurring: true,
      recurrenceCount: 2,
      checklistDone: { '2026-07-20': ['Nhận xét LMS', 'Nhận xét Zalo', 'Chấm bài tập'] },
    });
    const queue = buildChecklistQueue([task], activities, july);
    expect(queue.map((s) => [s.dateStr, s.doneCount, s.isComplete])).toEqual([
      ['2026-07-20', 3, true],
      ['2026-07-27', 0, false],
    ]);
  });

  it('leaves out a cancelled session — a class that never met owes no write-up', () => {
    const task = makeTask({ isRecurring: true, recurrenceCount: 2, cancelledDates: ['2026-07-20'] });
    expect(buildChecklistQueue([task], activities, july).map((s) => s.dateStr)).toEqual(['2026-07-27']);
  });

  it('leaves out a lớp that asks for nothing', () => {
    const empty = new Map<string, JobActivity>([['c4k', makeActivity({ checklist: [] })]]);
    expect(buildChecklistQueue([makeTask({})], empty, july)).toEqual([]);
  });

  it('leaves out a task with no lớp at all', () => {
    expect(buildChecklistQueue([makeTask({ activityId: null })], activities, july)).toEqual([]);
  });

  it('keeps to the range it was asked for', () => {
    const task = makeTask({ isRecurring: true, recurrenceCount: 4 });
    const oneWeek = { startDate: new Date(2026, 6, 27), endDate: new Date(2026, 7, 2) };
    expect(buildChecklistQueue([task], activities, oneWeek).map((s) => s.dateStr)).toEqual(['2026-07-27']);
  });

  it('returns sessions in date order across several lớp', () => {
    const other = makeActivity({ id: 'rob', name: 'ROB-01' });
    const both = new Map<string, JobActivity>([...activities, ['rob', other]]);
    const queue = buildChecklistQueue(
      [makeTask({ id: 'a', date: '2026-07-22' }), makeTask({ id: 'b', activityId: 'rob', date: '2026-07-21' })],
      both,
      july
    );
    expect(queue.map((s) => s.dateStr)).toEqual(['2026-07-21', '2026-07-22']);
  });
});

describe('summarizeChecklistQueue', () => {
  it('totals the work across sessions', () => {
    const task = makeTask({
      isRecurring: true,
      recurrenceCount: 2,
      checklistDone: { '2026-07-20': ['Nhận xét LMS'] },
    });
    expect(summarizeChecklistQueue(buildChecklistQueue([task], activities, july))).toEqual({
      sessions: 2,
      outstandingSessions: 2,
      outstandingItems: 5,
      doneItems: 1,
      totalItems: 6,
    });
  });

  it('is all zeroes for an empty queue', () => {
    expect(summarizeChecklistQueue([])).toEqual({
      sessions: 0,
      outstandingSessions: 0,
      outstandingItems: 0,
      doneItems: 0,
      totalItems: 0,
    });
  });
});
