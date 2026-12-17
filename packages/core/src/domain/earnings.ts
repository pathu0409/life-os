import type { DateRange, Job, JobActivity, Task } from '../types';
import { daysInMonth, enumerateDates, monthKey, parseTimeToMinutes } from './dateUtils';
import { getTasksActiveOnDate, occurrenceStatus } from './recurrence';

/** The pay-relevant subset of a task, so an unsaved form can be priced before it is saved. */
export interface EarningSpec {
  startTime: string;
  endTime: string;
  periodCount: number | null;
  earningOverride: number | null;
  isMakeup: boolean;
}

export function durationMinutes(spec: Pick<EarningSpec, 'startTime' | 'endTime'>): number {
  return Math.max(0, parseTimeToMinutes(spec.endTime) - parseTimeToMinutes(spec.startTime));
}

/**
 * Rate to apply, letting an activity override its job (e.g. "Lớp 9A1" pays more
 * than the job default), then scaling by the job's make-up percentage when this
 * is a stand-in session — a make-up class often pays a fraction of the normal rate.
 */
export function resolveRate(
  job: Job | undefined,
  activity: JobActivity | undefined,
  isMakeup = false
): number {
  const base = activity?.rateAmount ?? job?.rateAmount ?? 0;
  const percent = job?.makeupRatePercent;
  if (!isMakeup || percent === null || percent === undefined) return base;
  return (base * percent) / 100;
}

/**
 * Teaching periods a block of time is worth, rounded to the nearest half period
 * so a 70-minute lesson at 45'/period reads as 1.5 rather than 1.56.
 */
export function suggestPeriodCount(spec: Pick<EarningSpec, 'startTime' | 'endTime'>, periodMinutes: number | null): number {
  const unit = periodMinutes && periodMinutes > 0 ? periodMinutes : 45;
  return Math.round((durationMinutes(spec) / unit) * 2) / 2;
}

/**
 * Period count for a session: an explicit per-session figure wins, then the
 * activity's standing figure, then a guess from the clock. This is why a class
 * that is officially "2 tiết" stays 2 even when the block runs long.
 */
export function resolvePeriodCount(
  spec: EarningSpec,
  job: Job | undefined,
  activity: JobActivity | undefined
): number {
  return spec.periodCount ?? activity?.periodCount ?? suggestPeriodCount(spec, job?.periodMinutes ?? null);
}

/**
 * What one session pays. A per-session `earningOverride` always wins — that is
 * both how `manual` jobs (income that varies daily, e.g. Grab) work and how any
 * one-off adjustment to an otherwise-priced session is recorded.
 *
 * The one thing an override cannot do is turn an unpaid mục into income: a
 * stale amount left on a task whose mục was later switched to "không lương"
 * must not keep showing up in the ledger.
 */
export function computeTaskEarning(
  spec: EarningSpec,
  job: Job | undefined,
  activity: JobActivity | undefined
): number {
  if (job?.payModel === 'none') return 0;
  if (spec.earningOverride !== null) return spec.earningOverride;
  if (!job) return 0;

  const rate = resolveRate(job, activity, spec.isMakeup);
  switch (job.payModel) {
    case 'hourly':
      return (durationMinutes(spec) / 60) * rate;
    case 'per_period':
      return resolvePeriodCount(spec, job, activity) * rate;
    case 'per_session':
      return rate;
    case 'manual':
      // No override entered yet — the session is simply not priced.
      return 0;
    case 'monthly':
      // The salary is drawn per month, not per session: see `monthlySalaryOnDate`.
      return 0;
  }
}

/**
 * Whether a monthly-salary job is drawing pay in a given `YYYY-MM`.
 * An archived job stops earning, which is how "đã nghỉ việc" is expressed
 * without having to delete the job and lose its history.
 */
export function isSalaryActiveInMonth(job: Job, month: string): boolean {
  if (job.payModel !== 'monthly' || job.isArchived) return false;
  if (job.salaryStartMonth && month < job.salaryStartMonth) return false;
  if (job.salaryEndMonth && month > job.salaryEndMonth) return false;
  return true;
}

/**
 * A monthly job's share of pay for one calendar day.
 *
 * The salary is spread evenly across the days of its month rather than dropped
 * on the 1st, so a week view shows roughly a week's worth instead of the whole
 * month or nothing at all. Summed over a full month it comes back to exactly
 * the salary.
 */
export function monthlySalaryOnDate(job: Job, dateStr: string): number {
  const month = monthKey(dateStr);
  if (!isSalaryActiveInMonth(job, month) || !job.rateAmount) return 0;
  return job.rateAmount / daysInMonth(month);
}

export interface JobEarningStat {
  jobId: string;
  /** Scheduled value over the range — the forecast. */
  amount: number;
  /** The part of `amount` from sessions actually marked done, plus any salary. What a settlement should be based on. */
  actualAmount: number;
  sessionCount: number;
  minutes: number;
}

export interface EarningsSummary {
  range: DateRange;
  /** What the schedule is worth if every remaining session happens. Cancelled sessions are already excluded. */
  total: number;
  /**
   * What was actually earned — only sessions marked done, plus salary, which is
   * drawn whether or not anything was ticked off. This is the figure to settle
   * against; `total` is a forecast.
   */
  actualTotal: number;
  sessionCount: number;
  doneSessionCount: number;
  cancelledSessionCount: number;
  minutes: number;
  byJob: JobEarningStat[];
  byDay: { dateStr: string; amount: number }[];
  /** Sessions on `manual` jobs still missing an amount — surfaced so income is not silently undercounted. */
  unpricedSessionCount: number;
}

/**
 * Totals what the calendar is worth over a date range, expanding recurrence the
 * same way the grid renders it. Nothing is persisted: earnings are always
 * derived from the current schedule, so editing a task can never leave a stale
 * money figure behind.
 */
export function computeEarningsSummary(
  tasks: Task[],
  jobs: Job[],
  activities: JobActivity[],
  range: DateRange
): EarningsSummary {
  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const activityById = new Map(activities.map((a) => [a.id, a]));

  const perJob = new Map<string, JobEarningStat>();
  const byDay: { dateStr: string; amount: number }[] = [];
  let total = 0;
  let actualTotal = 0;
  let sessionCount = 0;
  let doneSessionCount = 0;
  let cancelledSessionCount = 0;
  let minutes = 0;
  let unpricedSessionCount = 0;

  const salariedJobs = jobs.filter((j) => j.payModel === 'monthly');

  function addToJob(job: Job, amount: number, actualAmount: number, sessions: number, mins: number) {
    const stat = perJob.get(job.id);
    if (stat) {
      stat.amount += amount;
      stat.actualAmount += actualAmount;
      stat.sessionCount += sessions;
      stat.minutes += mins;
    } else {
      perJob.set(job.id, { jobId: job.id, amount, actualAmount, sessionCount: sessions, minutes: mins });
    }
  }

  for (const dateStr of enumerateDates(range)) {
    let dayAmount = 0;

    // Salaried work pays whether or not anything is on the calendar that day.
    for (const job of salariedJobs) {
      const share = monthlySalaryOnDate(job, dateStr);
      if (share === 0) continue;
      dayAmount += share;
      total += share;
      // Salary is not something you tick off session by session — it accrues.
      actualTotal += share;
      addToJob(job, share, share, 0, 0);
    }

    for (const task of getTasksActiveOnDate(tasks, dateStr)) {
      if (!task.jobId) continue;
      const job = jobById.get(task.jobId);
      // An unpaid mục organises the calendar but is not work-for-money, so it
      // must not show up in session counts or hours-worked totals.
      if (!job || job.payModel === 'none') continue;

      const status = occurrenceStatus(task, dateStr);
      if (status === 'cancelled') {
        // Still on the calendar for the record, but it earned nothing and no
        // time was worked, so it stays out of every total.
        cancelledSessionCount += 1;
        continue;
      }

      const activity = task.activityId ? activityById.get(task.activityId) : undefined;
      const amount = computeTaskEarning(task, job, activity);
      const mins = durationMinutes(task);

      if (job.payModel === 'manual' && task.earningOverride === null) unpricedSessionCount += 1;

      dayAmount += amount;
      total += amount;
      sessionCount += 1;
      minutes += mins;
      if (status === 'done') {
        actualTotal += amount;
        doneSessionCount += 1;
      }

      addToJob(job, amount, status === 'done' ? amount : 0, 1, mins);
    }

    byDay.push({ dateStr, amount: dayAmount });
  }

  return {
    range,
    total,
    actualTotal,
    sessionCount,
    doneSessionCount,
    cancelledSessionCount,
    minutes,
    byJob: Array.from(perJob.values()).sort((a, b) => b.amount - a.amount),
    byDay,
    unpricedSessionCount,
  };
}
