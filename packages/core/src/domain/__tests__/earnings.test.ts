import { describe, expect, it } from 'vitest';
import type { Job, JobActivity, Task } from '../../types';
import { emptyFeedbackBook } from '../feedback';
import { emptyHomeworkBook } from '../homework';
import {
  computeEarningsSummary,
  computeTaskEarning,
  isSalaryActiveInMonth,
  monthlySalaryOnDate,
  resolvePeriodCount,
  resolveRate,
  suggestPeriodCount,
} from '../earnings';

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    userId: 'u1',
    title: 'Lớp 9A1',
    categoryId: null,
    date: '2026-07-20', // Monday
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
    jobId: 'job-teach',
    activityId: null,
    periodCount: null,
    earningOverride: null,
    isMakeup: false,
    detachedFromId: null,
    checklistDone: {},
    ...overrides,
  };
}

function makeJob(overrides: Partial<Job>): Job {
  return {
    id: 'job-teach',
    userId: 'u1',
    categoryId: 'cat-work',
    name: 'Dạy học',
    colorPreset: 'emerald',
    customColor: null,
    payModel: 'per_period',
    rateAmount: 100_000,
    periodMinutes: 45,
    makeupRatePercent: null,
    salaryStartMonth: null,
    salaryEndMonth: null,
    isArchived: false,
    ...overrides,
  };
}

function makeActivity(overrides: Partial<JobActivity>): JobActivity {
  return {
    id: 'act-9a1',
    userId: 'u1',
    jobId: 'job-teach',
    name: 'Lớp 9A1',
    rateAmount: null,
    periodCount: null,
    checklist: [],
    homework: emptyHomeworkBook(),
    feedback: emptyFeedbackBook(),
    isArchived: false,
    ...overrides,
  };
}

describe('resolveRate', () => {
  it('falls back to the job rate when the activity has none', () => {
    expect(resolveRate(makeJob({ rateAmount: 100_000 }), makeActivity({ rateAmount: null }))).toBe(100_000);
  });

  it('lets the activity override the job rate', () => {
    expect(resolveRate(makeJob({ rateAmount: 100_000 }), makeActivity({ rateAmount: 150_000 }))).toBe(150_000);
  });

  it('is zero when neither is priced', () => {
    expect(resolveRate(undefined, undefined)).toBe(0);
  });

  it('scales a make-up session by the job percentage', () => {
    const job = makeJob({ rateAmount: 100_000, makeupRatePercent: 70 });
    expect(resolveRate(job, undefined, true)).toBe(70_000);
    expect(resolveRate(job, undefined, false)).toBe(100_000);
  });

  it('applies the make-up percentage on top of an activity rate', () => {
    const job = makeJob({ rateAmount: 100_000, makeupRatePercent: 50 });
    expect(resolveRate(job, makeActivity({ rateAmount: 200_000 }), true)).toBe(100_000);
  });

  it('leaves a make-up session at full rate when no percentage is set', () => {
    expect(resolveRate(makeJob({ rateAmount: 100_000, makeupRatePercent: null }), undefined, true)).toBe(100_000);
  });
});

describe('suggestPeriodCount', () => {
  it('turns 90 minutes into 2 periods of 45', () => {
    expect(suggestPeriodCount({ startTime: '08:00', endTime: '09:30' }, 45)).toBe(2);
  });

  it('rounds to the nearest half period', () => {
    // 70 minutes / 45 = 1.555... -> 1.5
    expect(suggestPeriodCount({ startTime: '08:00', endTime: '09:10' }, 45)).toBe(1.5);
  });

  it('handles 35-minute periods', () => {
    expect(suggestPeriodCount({ startTime: '08:00', endTime: '09:10' }, 35)).toBe(2);
  });

  it('defaults to 45 minutes when the job has no period length', () => {
    expect(suggestPeriodCount({ startTime: '08:00', endTime: '09:30' }, null)).toBe(2);
  });
});

describe('resolvePeriodCount', () => {
  const job = makeJob({ periodMinutes: 45 });

  it('prefers the per-session count', () => {
    expect(resolvePeriodCount(makeTask({ periodCount: 3 }), job, makeActivity({ periodCount: 2 }))).toBe(3);
  });

  it('falls back to the activity count', () => {
    expect(resolvePeriodCount(makeTask({ periodCount: null }), job, makeActivity({ periodCount: 2 }))).toBe(2);
  });

  it('falls back to a duration-based guess', () => {
    expect(resolvePeriodCount(makeTask({ periodCount: null }), job, makeActivity({ periodCount: null }))).toBe(2);
  });
});

describe('computeTaskEarning', () => {
  it('prices an hourly job by scheduled time', () => {
    const job = makeJob({ payModel: 'hourly', rateAmount: 60_000 });
    // 08:00-09:30 = 1.5h
    expect(computeTaskEarning(makeTask({}), job, undefined)).toBe(90_000);
  });

  it('prices a per-period job by period count', () => {
    const job = makeJob({ payModel: 'per_period', rateAmount: 100_000, periodMinutes: 45 });
    expect(computeTaskEarning(makeTask({}), job, undefined)).toBe(200_000);
  });

  it('prices a per-session job as a flat rate regardless of length', () => {
    const job = makeJob({ payModel: 'per_session', rateAmount: 250_000 });
    expect(computeTaskEarning(makeTask({ endTime: '12:00' }), job, undefined)).toBe(250_000);
  });

  it('leaves a manual job unpriced until an amount is entered', () => {
    const job = makeJob({ payModel: 'manual', rateAmount: null });
    expect(computeTaskEarning(makeTask({}), job, undefined)).toBe(0);
    expect(computeTaskEarning(makeTask({ earningOverride: 420_000 }), job, undefined)).toBe(420_000);
  });

  it('lets a per-session override win over the pay model', () => {
    const job = makeJob({ payModel: 'per_period', rateAmount: 100_000 });
    expect(computeTaskEarning(makeTask({ earningOverride: 50_000 }), job, undefined)).toBe(50_000);
  });

  it('is zero for a task with no job', () => {
    expect(computeTaskEarning(makeTask({ jobId: null }), undefined, undefined)).toBe(0);
  });

  it('discounts an hourly make-up session by the job percentage', () => {
    const job = makeJob({ payModel: 'hourly', rateAmount: 60_000, makeupRatePercent: 70 });
    // 1.5h * 60k * 70%
    expect(computeTaskEarning(makeTask({ isMakeup: true }), job, undefined)).toBe(63_000);
  });

  it('leaves a per-session amount alone on a discounted make-up session', () => {
    const job = makeJob({ payModel: 'hourly', rateAmount: 60_000, makeupRatePercent: 70 });
    expect(computeTaskEarning(makeTask({ isMakeup: true, earningOverride: 100_000 }), job, undefined)).toBe(100_000);
  });

  it('prices a salaried session at zero — the salary is drawn per month', () => {
    const job = makeJob({ payModel: 'monthly', rateAmount: 12_000_000 });
    expect(computeTaskEarning(makeTask({}), job, undefined)).toBe(0);
  });

  it('pays nothing for an unpaid mục', () => {
    const gym = makeJob({ payModel: 'none', rateAmount: null });
    expect(computeTaskEarning(makeTask({}), gym, undefined)).toBe(0);
  });

  it('ignores a stale amount left on a mục that was switched to unpaid', () => {
    const gym = makeJob({ payModel: 'none', rateAmount: null });
    expect(computeTaskEarning(makeTask({ earningOverride: 500_000 }), gym, undefined)).toBe(0);
  });
});

describe('unpaid mục in the earnings summary', () => {
  const range = { startDate: new Date(2026, 6, 20), endDate: new Date(2026, 6, 26) };

  it('keeps an unpaid mục out of the totals entirely', () => {
    const gym = makeJob({ id: 'job-gym', payModel: 'none', rateAmount: null });
    const summary = computeEarningsSummary([makeTask({ jobId: 'job-gym' })], [gym], [], range);
    expect(summary.total).toBe(0);
    expect(summary.sessionCount).toBe(0);
    expect(summary.minutes).toBe(0);
    expect(summary.byJob).toEqual([]);
  });

  it('does not flag an unpaid session as missing a price', () => {
    const gym = makeJob({ id: 'job-gym', payModel: 'none', rateAmount: null });
    const summary = computeEarningsSummary([makeTask({ jobId: 'job-gym' })], [gym], [], range);
    expect(summary.unpricedSessionCount).toBe(0);
  });
});

describe('monthly salary', () => {
  const salaried = makeJob({ id: 'job-it', payModel: 'monthly', rateAmount: 31_000_000 });

  it('spreads the salary evenly across the days of its month', () => {
    // July has 31 days, so one day is worth 1/31 of the salary.
    expect(monthlySalaryOnDate(salaried, '2026-07-20')).toBe(1_000_000);
  });

  it('respects the start and end months', () => {
    const bounded = makeJob({
      ...salaried,
      salaryStartMonth: '2026-07',
      salaryEndMonth: '2026-08',
    });
    expect(isSalaryActiveInMonth(bounded, '2026-06')).toBe(false);
    expect(isSalaryActiveInMonth(bounded, '2026-07')).toBe(true);
    expect(isSalaryActiveInMonth(bounded, '2026-09')).toBe(false);
    expect(monthlySalaryOnDate(bounded, '2026-06-20')).toBe(0);
  });

  it('stops paying an archived job', () => {
    expect(isSalaryActiveInMonth(makeJob({ ...salaried, isArchived: true }), '2026-07')).toBe(false);
  });

  it('sums to exactly the salary over a full month', () => {
    const summary = computeEarningsSummary([], [salaried], [], {
      startDate: new Date(2026, 6, 1),
      endDate: new Date(2026, 6, 31),
    });
    expect(summary.total).toBe(31_000_000);
    // Salary is not a session: it must not inflate the session count.
    expect(summary.sessionCount).toBe(0);
    expect(summary.byJob).toEqual([
      { jobId: 'job-it', amount: 31_000_000, actualAmount: 31_000_000, sessionCount: 0, minutes: 0 },
    ]);
  });

  it('pays a week of a salaried month even with nothing on the calendar', () => {
    const summary = computeEarningsSummary([], [salaried], [], {
      startDate: new Date(2026, 6, 20),
      endDate: new Date(2026, 6, 26),
    });
    expect(summary.total).toBe(7_000_000);
  });

  it('counts salaried sessions as time worked but not as extra money', () => {
    const summary = computeEarningsSummary(
      [makeTask({ jobId: 'job-it' })],
      [salaried],
      [],
      { startDate: new Date(2026, 6, 20), endDate: new Date(2026, 6, 20) }
    );
    expect(summary.total).toBe(1_000_000);
    expect(summary.sessionCount).toBe(1);
    expect(summary.minutes).toBe(90);
  });
});

describe('computeEarningsSummary', () => {
  const range = { startDate: new Date(2026, 6, 20), endDate: new Date(2026, 6, 26) }; // Mon 20 - Sun 26 Jul

  it('totals a one-off session', () => {
    const job = makeJob({ payModel: 'per_session', rateAmount: 200_000 });
    const summary = computeEarningsSummary([makeTask({})], [job], [], range);
    expect(summary.total).toBe(200_000);
    expect(summary.sessionCount).toBe(1);
    expect(summary.byJob).toEqual([
      // Not marked done, so it is forecast income only.
      { jobId: 'job-teach', amount: 200_000, actualAmount: 0, sessionCount: 1, minutes: 90 },
    ]);
  });

  it('counts every occurrence of a recurring series in the range', () => {
    const job = makeJob({ payModel: 'per_session', rateAmount: 200_000 });
    // Mon + Wed + Fri within a Mon-Sun range = 3 sessions
    const task = makeTask({ isRecurring: true, recurrenceWeekdays: [1, 3, 5] });
    const summary = computeEarningsSummary([task], [job], [], range);
    expect(summary.sessionCount).toBe(3);
    expect(summary.total).toBe(600_000);
  });

  it('ignores tasks with no job', () => {
    const job = makeJob({ payModel: 'per_session', rateAmount: 200_000 });
    const summary = computeEarningsSummary([makeTask({ jobId: null })], [job], [], range);
    expect(summary.total).toBe(0);
    expect(summary.sessionCount).toBe(0);
  });

  it('flags manual sessions still missing an amount', () => {
    const job = makeJob({ payModel: 'manual', rateAmount: null });
    const summary = computeEarningsSummary([makeTask({})], [job], [], range);
    expect(summary.unpricedSessionCount).toBe(1);
  });

  it('reports a per-day breakdown covering the whole range', () => {
    const job = makeJob({ payModel: 'per_session', rateAmount: 200_000 });
    const summary = computeEarningsSummary([makeTask({})], [job], [], range);
    expect(summary.byDay).toHaveLength(7);
    expect(summary.byDay[0]).toEqual({ dateStr: '2026-07-20', amount: 200_000 });
    expect(summary.byDay[1]).toEqual({ dateStr: '2026-07-21', amount: 0 });
  });
});

describe('session status and money', () => {
  const range = { startDate: new Date(2026, 6, 20), endDate: new Date(2026, 6, 26) };
  const job = makeJob({ payModel: 'per_session', rateAmount: 200_000 });

  it('keeps a scheduled session in the forecast but out of actual income', () => {
    const summary = computeEarningsSummary([makeTask({})], [job], [], range);
    expect(summary.total).toBe(200_000);
    expect(summary.actualTotal).toBe(0);
    expect(summary.doneSessionCount).toBe(0);
  });

  it('moves a session into actual income once it is marked done', () => {
    const summary = computeEarningsSummary([makeTask({ doneDates: ['2026-07-20'] })], [job], [], range);
    expect(summary.total).toBe(200_000);
    expect(summary.actualTotal).toBe(200_000);
    expect(summary.doneSessionCount).toBe(1);
  });

  it('drops a cancelled session from the forecast too', () => {
    const summary = computeEarningsSummary([makeTask({ cancelledDates: ['2026-07-20'] })], [job], [], range);
    expect(summary.total).toBe(0);
    expect(summary.actualTotal).toBe(0);
    expect(summary.sessionCount).toBe(0);
    expect(summary.cancelledSessionCount).toBe(1);
  });

  it('does not count a cancelled session as time worked', () => {
    const summary = computeEarningsSummary([makeTask({ cancelledDates: ['2026-07-20'] })], [job], [], range);
    expect(summary.minutes).toBe(0);
  });

  it('prices only the taught sessions of a partly finished series', () => {
    const series = makeTask({
      isRecurring: true,
      recurrenceWeekdays: [1],
      doneDates: ['2026-07-20'],
      cancelledDates: ['2026-07-27'],
    });
    const summary = computeEarningsSummary([series], [job], [], {
      startDate: new Date(2026, 6, 20),
      endDate: new Date(2026, 7, 3),
    });
    // Three Mondays in range: one done, one cancelled, one still ahead.
    expect(summary.total).toBe(400_000);
    expect(summary.actualTotal).toBe(200_000);
  });

  it('splits per-job totals the same way', () => {
    const summary = computeEarningsSummary([makeTask({ doneDates: ['2026-07-20'] })], [job], [], range);
    expect(summary.byJob[0]?.actualAmount).toBe(200_000);
  });

  it('accrues a monthly salary without needing sessions ticked off', () => {
    const salaried = makeJob({ id: 'job-it', payModel: 'monthly', rateAmount: 31_000_000 });
    const summary = computeEarningsSummary([], [salaried], [], {
      startDate: new Date(2026, 6, 1),
      endDate: new Date(2026, 6, 31),
    });
    expect(summary.actualTotal).toBe(31_000_000);
  });
});
