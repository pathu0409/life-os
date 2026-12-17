import { describe, expect, it } from 'vitest';
import type { Job, JobActivity, Task } from '../../types';
import { emptyFeedbackBook } from '../feedback';
import { emptyHomeworkBook } from '../homework';
import { buildTimesheet, formatTimesheetHours, timesheetToCsv, TIMESHEET_NO_ACTIVITY } from '../timesheet';

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    userId: 'u1',
    title: 'Lớp A',
    categoryId: 'work',
    date: '2026-11-02', // Monday
    startTime: '18:00',
    endTime: '19:30',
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
    activityId: 'a',
    periodCount: null,
    earningOverride: null,
    isMakeup: false,
    detachedFromId: null,
    checklistDone: {},
    ...overrides,
  };
}

const job: Job = {
  id: 'mindx',
  userId: 'u1',
  categoryId: 'work',
  name: 'MindX',
  colorPreset: 'emerald',
  customColor: null,
  payModel: 'hourly',
  rateAmount: 100_000,
  periodMinutes: null,
  makeupRatePercent: null,
  salaryStartMonth: null,
  salaryEndMonth: null,
  isArchived: false,
};

function activity(id: string, name: string): JobActivity {
  return {
    id,
    userId: 'u1',
    jobId: 'mindx',
    name,
    rateAmount: null,
    periodCount: null,
    checklist: [],
    homework: emptyHomeworkBook(),
    feedback: emptyFeedbackBook(),
    isArchived: false,
  };
}

const activities = [activity('a', 'Lớp A'), activity('b', 'Lớp B')];

/** Lớp A every Monday of November (5 sessions, 1h30 each); Lớp B on Wed 4/11 for 2h; Gym is another mục. */
const tasks: Task[] = [
  makeTask({ id: 'series', isRecurring: true, recurrenceCount: 5, cancelledDates: ['2026-11-16'], doneDates: ['2026-11-02'] }),
  makeTask({ id: 'b1', activityId: 'b', date: '2026-11-04', startTime: '08:00', endTime: '10:00' }),
  makeTask({ id: 'gym', jobId: 'gym', activityId: null, date: '2026-11-03' }),
];

describe('buildTimesheet', () => {
  it('lists one line per session of the mục, priced, in date order, leaving out other mục and cancelled sessions', () => {
    const sheet = buildTimesheet(tasks, job, activities, '2026-11-01', '2026-11-30');
    expect(sheet.rows.map((r) => r.dateStr)).toEqual(['2026-11-02', '2026-11-04', '2026-11-09', '2026-11-23', '2026-11-30']);
    expect(sheet.rows[0]).toMatchObject({ weekday: 'T2', minutes: 90, amount: 150_000, status: 'done', activityName: 'Lớp A' });
    expect(sheet.sessionCount).toBe(5);
    expect(sheet.minutes).toBe(90 * 4 + 120);
    expect(sheet.amount).toBe(150_000 * 4 + 200_000);
    expect(sheet.doneAmount).toBe(150_000);
  });

  it('shows cancelled sessions on request without counting them', () => {
    const sheet = buildTimesheet(tasks, job, activities, '2026-11-01', '2026-11-30', { includeCancelled: true });
    const cancelled = sheet.rows.find((r) => r.dateStr === '2026-11-16');
    expect(cancelled).toMatchObject({ status: 'cancelled', amount: 0 });
    expect(sheet.sessionCount).toBe(5);
    expect(sheet.cancelledCount).toBe(1);
  });

  it('filters by mục con', () => {
    const sheet = buildTimesheet(tasks, job, activities, '2026-11-01', '2026-11-30', { activityKeys: new Set(['b']) });
    expect(sheet.rows.map((r) => r.taskId)).toEqual(['b1']);
    const none = buildTimesheet(tasks, job, activities, '2026-11-01', '2026-11-30', {
      activityKeys: new Set([TIMESHEET_NO_ACTIVITY]),
    });
    expect(none.rows).toEqual([]);
  });

  it('groups by week with subtotals', () => {
    const sheet = buildTimesheet(tasks, job, activities, '2026-11-01', '2026-11-30', { grouping: 'week' });
    expect(sheet.groups.map((g) => g.label)).toEqual([
      'Tuần 02/11 – 08/11/2026',
      'Tuần 09/11 – 15/11/2026',
      'Tuần 23/11 – 29/11/2026',
      'Tuần 30/11 – 06/12/2026',
    ]);
    expect(sheet.groups[0]).toMatchObject({ sessionCount: 2, minutes: 210, amount: 350_000 });
  });

  it('groups by month', () => {
    const sheet = buildTimesheet(tasks, job, activities, '2026-10-26', '2026-11-30', { grouping: 'month' });
    expect(sheet.groups.map((g) => g.label)).toEqual(['Tháng 11/2026']);
  });

  it('adds a monthly salary as its own share of the range', () => {
    const salaried: Job = { ...job, payModel: 'monthly', rateAmount: 30_000_000 };
    const sheet = buildTimesheet([], salaried, [], '2026-11-01', '2026-11-15');
    expect(sheet.salaryAmount).toBeCloseTo(15_000_000);
    expect(sheet.amount).toBeCloseTo(15_000_000);
  });

  it('is empty for a backwards range', () => {
    expect(buildTimesheet(tasks, job, activities, '2026-11-30', '2026-11-01').rows).toEqual([]);
  });
});

describe('timesheetToCsv', () => {
  it('writes the visible columns, group subtotals and a grand total', () => {
    const sheet = buildTimesheet(tasks, job, activities, '2026-11-01', '2026-11-08', { grouping: 'week' });
    const csv = timesheetToCsv(sheet, { title: 'Bảng công MindX', showActivity: false, showPeriods: false });
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('Bảng công MindX');
    expect(lines[1]).not.toContain('Mục con');
    expect(lines[3]).toBe('1,02/11/2026,T2,18:00,19:30,1.5,,Đã dạy,,150000');
    expect(lines.at(-1)).toContain('TỔNG CỘNG');
    expect(lines.at(-1)).toContain('350000');
  });
});

describe('formatTimesheetHours', () => {
  it('reads like a timesheet', () => {
    expect(formatTimesheetHours(90)).toBe('1h30');
    expect(formatTimesheetHours(120)).toBe('2h');
    expect(formatTimesheetHours(45)).toBe('45p');
  });
});
