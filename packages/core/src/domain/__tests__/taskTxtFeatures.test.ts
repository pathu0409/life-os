import { describe, expect, it } from 'vitest';
import type { Task } from '../../types';
import { buildClassTimeline, classProgress, type ClassKey } from '../classSessions';
import { applyOccurrenceStatus, occurrenceStatus, tasksWithoutOccurrence } from '../recurrence';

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
    recurrenceCount: 3,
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

const numbers = (tasks: Task[]) =>
  buildClassTimeline(tasks, KEY).sessions.map((s) => `${s.dateStr.slice(5)}:${s.number ?? '—'}`);

describe('1. hình thức lớp', () => {
  it('LEC: khóa N buổi lặp tuần, đánh số từ 1, dừng đúng buổi N', () => {
    const lec = makeTask({ recurrenceCount: 3, sessionStartNumber: 1 });
    expect(numbers([lec])).toEqual(['07-20:1', '07-27:2', '08-03:3']);
    expect(buildClassTimeline([lec], KEY).plannedFinalNumber).toBe(3);
  });

  it('Supply: một buổi lẻ trong lớp đã đánh số nhận số kế tiếp, không làm khóa dài thêm kế hoạch', () => {
    const lec = makeTask();
    const supply = makeTask({ id: 'sup', isRecurring: false, recurrenceCount: null, sessionStartNumber: null, date: '2026-08-10' });
    expect(numbers([lec, supply])).toEqual(['07-20:1', '07-27:2', '08-03:3', '08-10:4']);
  });

  it('Bù: thay buổi 2 — buổi gốc rời lịch, buổi bù nhận đúng số 2; chuỗi dài thêm một buổi cuối và buổi đó bị đánh dấu dư', () => {
    const lec = makeTask();
    const makeup = makeTask({
      id: 'mk',
      isRecurring: false,
      isMakeup: true,
      recurrenceCount: null,
      sessionStartNumber: null,
      date: '2026-07-29',
    });
    const without = tasksWithoutOccurrence([lec], { taskId: 't1', dateStr: '2026-07-27' });
    expect(numbers([...without, makeup])).toEqual(['07-20:1', '07-29:2', '08-03:3', '08-10:4']);
    const timeline = buildClassTimeline([...without, makeup], KEY);
    expect(timeline.plannedFinalNumber).toBe(3);
    expect(timeline.surplus.map((x) => x.dateStr)).toEqual(['2026-08-10']);
  });
});

describe('2. sửa buổi có số: số của hàng được lấy lại từ lớp', () => {
  it('hàng lẻ không tự gõ số vẫn có số thật trong dòng thời gian của lớp (form dùng số này để điền sẵn)', () => {
    const lec = makeTask();
    const oneOff = makeTask({ id: 'x', isRecurring: false, recurrenceCount: null, sessionStartNumber: null, date: '2026-08-10' });
    const own = buildClassTimeline([lec, oneOff], KEY).sessions.filter((s) => s.taskId === 'x' && s.number !== null);
    expect(own[0]?.number).toBe(4);
  });

  it('chuỗi: số buổi đầu của hàng và số của buổi đang sửa khác nhau', () => {
    const lec = makeTask({ recurrenceCount: 5 });
    const own = buildClassTimeline([lec], KEY).sessions.filter((s) => s.taskId === 't1' && s.number !== null);
    expect(own[0]!.number).toBe(1);
    expect(own.find((s) => s.dateStr === '2026-08-03')!.number).toBe(3);
  });
});

describe('3. hoàn lại buổi đã nghỉ', () => {
  it('nghỉ dời lịch → hoàn lại: trở về sắp tới và lấy lại số buổi', () => {
    const t = makeTask();
    const cancelled = { ...t, ...applyOccurrenceStatus(t, '2026-07-27', 'cancelled') };
    expect(occurrenceStatus(cancelled, '2026-07-27')).toBe('cancelled');
    expect(numbers([cancelled])).toEqual(['07-20:1', '07-27:—', '08-03:2', '08-10:3']);

    const restored = { ...cancelled, ...applyOccurrenceStatus(cancelled, '2026-07-27', 'upcoming') };
    expect(restored.cancelledDates).toEqual([]);
    expect(restored.doneDates).toEqual([]);
    expect(numbers([restored])).toEqual(['07-20:1', '07-27:2', '08-03:3']);
  });

  it('nghỉ vì GV khác dạy → hoàn lại: không còn dấu nào ở cả hai danh sách', () => {
    const t = makeTask();
    const covered = { ...t, ...applyOccurrenceStatus(t, '2026-07-27', 'covered') };
    expect(covered.cancelledDates).toEqual(['2026-07-27']);
    expect(covered.doneDates).toEqual(['2026-07-27']);
    const restored = { ...covered, ...applyOccurrenceStatus(covered, '2026-07-27', 'upcoming') };
    expect(restored.cancelledDates).toEqual([]);
    expect(restored.doneDates).toEqual([]);
    expect(numbers([restored])).toEqual(['07-20:1', '07-27:2', '08-03:3']);
  });
});

describe('4. lớp đã dạy xong', () => {
  it('hoàn tất khi đã qua buổi cuối của kế hoạch, chưa hoàn tất trước đó', () => {
    const t = makeTask({ recurrenceCount: 3 });
    expect(classProgress([t], KEY, '2026-07-28').isComplete).toBe(false);
    expect(classProgress([t], KEY, '2026-08-03').isComplete).toBe(true);
    expect(classProgress([t], KEY, '2026-09-30').isComplete).toBe(true);
  });

  it('lớp không giới hạn số buổi không bao giờ bị coi là đã xong (không bị ẩn nhầm)', () => {
    const t = makeTask({ recurrenceCount: null, sessionStartNumber: null });
    expect(classProgress([t], KEY, '2030-01-01').isComplete).toBe(false);
  });
});
