import { describe, expect, it } from 'vitest';
import type { Task } from '../../types';
import { buildClassNumbering, buildClassTimeline, classProgress, type ClassKey } from '../classSessions';
import {
  applyOccurrenceStatus,
  cancelHasTwoKinds,
  getTasksActiveOnDate,
  isCoveredOccurrence,
  occurrenceOrdinal,
  occurrenceStatus,
  storedOccurrenceMark,
} from '../recurrence';

const KEY: ClassKey = { jobId: 'job', activityId: 'cls' };

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 't1',
    userId: 'u1',
    title: 'Lớp A',
    categoryId: 'work',
    date: '2026-07-20', // Monday
    startTime: '08:00',
    endTime: '10:00',
    isRecurring: true,
    recurrenceFreq: 'weekly',
    recurrenceWeekdays: [1],
    recurrenceInterval: 1,
    recurrenceEndDate: null,
    recurrenceCount: 4,
    sessionStartNumber: 1,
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

// 4 Mondays: 20/7, 27/7, 3/8, 10/8
const numbersOf = (tasks: Task[]) =>
  buildClassTimeline(tasks, KEY).sessions.map((s) => `${s.dateStr.slice(5)}:${s.number ?? '—'}`);

describe('nghỉ vì dời lịch (cancelled) và nghỉ vì có người dạy thay (covered)', () => {
  it('dời lịch: buổi nghỉ không có số, các buổi sau dồn lên và lớp dài thêm một buổi', () => {
    const task = makeTask({ cancelledDates: ['2026-07-27'] });
    expect(numbersOf([task])).toEqual(['07-20:1', '07-27:—', '08-03:2', '08-10:3', '08-17:4']);
  });

  it('có người dạy thay: buổi nghỉ giữ số, các buổi sau không đổi, lớp không dài thêm', () => {
    const task = makeTask({ cancelledDates: ['2026-07-27'], doneDates: ['2026-07-27'] });
    expect(numbersOf([task])).toEqual(['07-20:1', '07-27:2', '08-03:3', '08-10:4']);
  });

  it('buổi được dạy thay vẫn là "nghỉ" với mình: không tính tiền, không hiện trong ngày làm việc', () => {
    const task = makeTask({ cancelledDates: ['2026-07-27'], doneDates: ['2026-07-27'] });
    expect(occurrenceStatus(task, '2026-07-27')).toBe('cancelled');
    expect(isCoveredOccurrence(task, '2026-07-27')).toBe(true);
    expect(storedOccurrenceMark(task, '2026-07-27')).toBe('covered');
    expect(storedOccurrenceMark(makeTask({ cancelledDates: ['2026-07-27'] }), '2026-07-27')).toBe('cancelled');
  });

  it('buổi được dạy thay vẫn tính vào kế hoạch N buổi (ordinal không bị dịch)', () => {
    const covered = makeTask({ cancelledDates: ['2026-07-27'], doneDates: ['2026-07-27'] });
    expect(occurrenceOrdinal(covered, '2026-07-27')).toBe(2);
    expect(occurrenceOrdinal(covered, '2026-08-03')).toBe(3);
    // 4 sessions only: the 17/8 Monday is past the plan.
    expect(getTasksActiveOnDate([covered], '2026-08-17')).toHaveLength(0);
    expect(getTasksActiveOnDate([covered], '2026-08-10')).toHaveLength(1);

    const moved = makeTask({ cancelledDates: ['2026-07-27'] });
    expect(occurrenceOrdinal(moved, '2026-08-03')).toBe(2);
    expect(getTasksActiveOnDate([moved], '2026-08-17')).toHaveLength(1);
  });

  it('nhãn buổi của buổi dạy thay vẫn có số; tiến độ lớp đếm cả buổi đó', () => {
    const task = makeTask({ cancelledDates: ['2026-07-27'], doneDates: ['2026-07-27'] });
    const label = buildClassNumbering([task]).get('t1')!.get('2026-07-27')!;
    expect(label.number).toBe(2);
    expect(label.label).toBe('Buổi 2/4');
    expect(classProgress([task], KEY, '2026-08-03').held).toBe(3);
  });

  it('đổi trạng thái: covered nằm ở cả hai danh sách, mọi trạng thái khác chỉ ở một', () => {
    const base = { doneDates: [] as string[], cancelledDates: [] as string[] };
    expect(applyOccurrenceStatus(base, '2026-07-27', 'covered')).toEqual({
      doneDates: ['2026-07-27'],
      cancelledDates: ['2026-07-27'],
    });
    const covered = applyOccurrenceStatus(base, '2026-07-27', 'covered');
    expect(applyOccurrenceStatus(covered, '2026-07-27', 'upcoming')).toEqual(base);
    expect(applyOccurrenceStatus(covered, '2026-07-27', 'cancelled')).toEqual({
      doneDates: [],
      cancelledDates: ['2026-07-27'],
    });
    expect(applyOccurrenceStatus(covered, '2026-07-27', 'done')).toEqual({
      doneDates: ['2026-07-27'],
      cancelledDates: [],
    });
  });

  it('chỉ hỏi hai loại nghỉ với buổi của khóa có đếm số buổi', () => {
    expect(cancelHasTwoKinds(makeTask())).toBe(true);
    expect(cancelHasTwoKinds(makeTask({ recurrenceCount: null, sessionStartNumber: null }))).toBe(false);
    expect(cancelHasTwoKinds(makeTask({ recurrenceCount: null, sessionStartNumber: 1 }))).toBe(true);
    expect(cancelHasTwoKinds(makeTask({ isRecurring: false }))).toBe(false);
  });
});
