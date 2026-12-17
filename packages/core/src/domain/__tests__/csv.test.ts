import { describe, expect, it } from 'vitest';
import type { Category, Job, Task } from '../../types';
import { tasksToCsv } from '../csv';

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    userId: 'u1',
    title: 'Task',
    categoryId: 'work',
    date: '2026-07-20',
    startTime: '08:00',
    endTime: '09:30',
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

function makeCategory(overrides: Partial<Category>): Category {
  return {
    id: 'work',
    userId: 'u1',
    name: 'Công việc',
    colorPreset: 'emerald',
    customColor: null,
    weeklyGoalMinutes: null,
    ...overrides,
  };
}

describe('tasksToCsv', () => {
  it('includes a header row and one row per task inside the range', () => {
    const tasks = [makeTask({})];
    const categoriesById = new Map([['work', makeCategory({})]]);
    const csv = tasksToCsv(tasks, { categoriesById }, {
      startDate: new Date('2026-07-20'),
      endDate: new Date('2026-07-20'),
    });
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(
      'Ngày,Tên công việc,Danh mục,Công việc có lương,Lớp / Hoạt động,Bắt đầu,Kết thúc,Số phút,Thu nhập (VND),Dạy bù,Ghi chú'
    );
    expect(lines[1]).toBe('2026-07-20,Task,Công việc,,,08:00,09:30,90,,,');
  });

  it('prices a paid session and flags a make-up class', () => {
    const job: Job = {
      id: 'job1',
      userId: 'u1',
      categoryId: 'cat-work',
      name: 'Dạy học',
      colorPreset: 'emerald',
      customColor: null,
      payModel: 'per_session',
      rateAmount: 200_000,
      makeupRatePercent: null,
      salaryStartMonth: null,
      salaryEndMonth: null,
      periodMinutes: null,
      isArchived: false,
    };
    const tasks = [makeTask({ categoryId: null, jobId: 'job1', isMakeup: true })];
    const csv = tasksToCsv(
      tasks,
      { categoriesById: new Map(), jobsById: new Map([['job1', job]]) },
      { startDate: new Date('2026-07-20'), endDate: new Date('2026-07-20') }
    );
    expect(csv.split('\r\n')[1]).toBe('2026-07-20,Task,,Dạy học,,08:00,09:30,90,200000,x,');
  });

  it('escapes commas, quotes and newlines in free-text fields', () => {
    const tasks = [makeTask({ title: 'Họp, review "Q3"', notes: 'dòng 1\ndòng 2' })];
    const categoriesById = new Map([['work', makeCategory({})]]);
    const csv = tasksToCsv(tasks, { categoriesById }, {
      startDate: new Date('2026-07-20'),
      endDate: new Date('2026-07-20'),
    });
    expect(csv).toContain('"Họp, review ""Q3"""');
    expect(csv).toContain('"dòng 1\ndòng 2"');
  });

  it('excludes tasks outside the given range', () => {
    const tasks = [makeTask({ date: '2026-08-01' })];
    const categoriesById = new Map([['work', makeCategory({})]]);
    const csv = tasksToCsv(tasks, { categoriesById }, {
      startDate: new Date('2026-07-20'),
      endDate: new Date('2026-07-20'),
    });
    expect(csv.split('\r\n')).toHaveLength(1);
  });
});
