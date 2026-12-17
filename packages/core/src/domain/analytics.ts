import type { AnalyticsPeriodType, AnalyticsSummary, Category, CategoryDurationStat, DateRange, Job, Task, TaskFrequencyStat } from '../types';
import { addDays, enumerateDates, formatDateYYYYMMDD, getMonday, getMonthRange, getQuarterRange, getYearRange, parseTimeToMinutes } from './dateUtils';
import { getTasksActiveOnDate, occurrenceStatus } from './recurrence';

/**
 * The sessions of a date that count as time spent.
 *
 * A cancelled session stays on the calendar for the record but no hours were
 * worked, so it must not inflate a breakdown or eat into a weekly goal — the
 * same rule the earnings side applies to money.
 */
function activeSessionsOn(tasks: Task[], dateStr: string): Task[] {
  return getTasksActiveOnDate(tasks, dateStr).filter((task) => occurrenceStatus(task, dateStr) !== 'cancelled');
}

/**
 * What a task is filed under for reporting — the **Danh mục**, the top of the
 * Danh mục → Mục → Lớp hierarchy. Time spent at MindX counts toward "Công
 * việc"; the mục itself is a level of detail, not a peer of the danh mục.
 *
 * Rows written before the hierarchy existed carry only a mục, so the mục's own
 * danh mục stands in. A mục that still belongs to none gets its own bucket
 * rather than dropping out of the breakdown while its minutes stay in the
 * total.
 */
export function taskBucketId(task: Task, jobsById?: Map<string, Job>): string | null {
  if (task.categoryId) return task.categoryId;
  if (task.jobId) return jobsById?.get(task.jobId)?.categoryId ?? task.jobId;
  return null;
}

/**
 * The rows a breakdown draws: every danh mục, plus any mục stranded outside one
 * so unmigrated or orphaned work stays visible.
 */
function resolveBuckets(categories: Category[], jobs: Job[]): { id: string }[] {
  const orphans = jobs.filter((j) => !j.categoryId || !categories.some((c) => c.id === j.categoryId));
  return [...categories, ...orphans];
}

/** Percent of a weekly category goal reached — not clamped to 100, so callers can tell "exceeded" apart from "met exactly". */
export function goalProgressPercent(minutes: number, goalMinutes: number): number {
  if (goalMinutes <= 0) return 0;
  return Math.round((minutes / goalMinutes) * 100);
}

/** The immediately-preceding period of the same length — used for "vs last period" comparisons. */
export function getPreviousPeriodRange(
  periodType: AnalyticsPeriodType,
  referenceDate: Date,
  weekStartsOn: 0 | 1 = 1
): DateRange {
  const prevReference = new Date(referenceDate);
  if (periodType === 'week') prevReference.setDate(prevReference.getDate() - 7);
  else if (periodType === 'month') prevReference.setMonth(prevReference.getMonth() - 1);
  else if (periodType === 'quarter') prevReference.setMonth(prevReference.getMonth() - 3);
  else prevReference.setFullYear(prevReference.getFullYear() - 1);
  return getPeriodRange(periodType, prevReference, weekStartsOn);
}

export function getPeriodRange(periodType: AnalyticsPeriodType, referenceDate: Date, weekStartsOn: 0 | 1 = 1): DateRange {
  switch (periodType) {
    case 'week': {
      const weekStart = getMonday(referenceDate, weekStartsOn);
      return { startDate: weekStart, endDate: addDays(weekStart, 6) };
    }
    case 'month':
      return getMonthRange(referenceDate.getFullYear(), referenceDate.getMonth());
    case 'quarter':
      return getQuarterRange(referenceDate.getFullYear(), Math.floor(referenceDate.getMonth() / 3) + 1);
    case 'year':
      return getYearRange(referenceDate.getFullYear());
  }
}

function durationMinutes(task: Task): number {
  return Math.max(0, parseTimeToMinutes(task.endTime) - parseTimeToMinutes(task.startTime));
}

/** Pure computation of every analytics figure shown in the dashboard, for a given task set and period. */
export function computeAnalyticsSummary(
  tasks: Task[],
  categories: Category[],
  jobs: Job[],
  periodType: AnalyticsPeriodType,
  range: DateRange
): AnalyticsSummary {
  const dateStrings = enumerateDates(range);

  const buckets = resolveBuckets(categories, jobs);
  const jobsById = new Map(jobs.map((j) => [j.id, j]));
  const categoryMinutes = new Map<string, number>();
  buckets.forEach((b) => categoryMinutes.set(b.id, 0));

  const taskFrequency = new Map<string, TaskFrequencyStat>();
  let totalMinutes = 0;
  let totalTaskCount = 0;

  const dailyTotals = new Map<string, number>();
  const monthlyTotals = new Map<string, number>();

  for (const dateStr of dateStrings) {
    const activeTasks = activeSessionsOn(tasks, dateStr);
    let dayMinutes = 0;

    for (const task of activeTasks) {
      const mins = durationMinutes(task);
      dayMinutes += mins;
      totalMinutes += mins;
      totalTaskCount += 1;

      const bucketId = taskBucketId(task, jobsById);
      if (bucketId) {
        categoryMinutes.set(bucketId, (categoryMinutes.get(bucketId) ?? 0) + mins);
      }

      const key = task.title.trim();
      const existing = taskFrequency.get(key);
      if (existing) {
        existing.durationMinutes += mins;
        existing.count += 1;
      } else {
        taskFrequency.set(key, { title: key, categoryId: bucketId, durationMinutes: mins, count: 1 });
      }
    }

    dailyTotals.set(dateStr, dayMinutes);
    const monthKey = `Th. ${new Date(dateStr).getMonth() + 1}`;
    monthlyTotals.set(monthKey, (monthlyTotals.get(monthKey) ?? 0) + dayMinutes);
  }

  const categoryDurations: CategoryDurationStat[] = buckets.map((b) => {
    const minutes = categoryMinutes.get(b.id) ?? 0;
    return { categoryId: b.id, minutes, percentage: totalMinutes > 0 ? Math.round((minutes / totalMinutes) * 100) : 0 };
  });

  let topCategoryId: string | null = null;
  let topMinutes = -1;
  for (const stat of categoryDurations) {
    if (stat.minutes > topMinutes) {
      topMinutes = stat.minutes;
      topCategoryId = stat.categoryId;
    }
  }
  if (topMinutes <= 0) topCategoryId = null;

  const topTasks = Array.from(taskFrequency.values())
    .sort((a, b) => b.durationMinutes - a.durationMinutes)
    .slice(0, 5);

  const trend =
    periodType === 'week' || periodType === 'month'
      ? dateStrings.map((dateStr) => ({
          label:
            periodType === 'week'
              ? (['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(dateStr).getDay()] ?? '')
              : `${new Date(dateStr).getDate()}/${new Date(dateStr).getMonth() + 1}`,
          minutes: dailyTotals.get(dateStr) ?? 0,
        }))
      : Array.from(monthlyTotals.entries()).map(([label, minutes]) => ({ label, minutes }));

  return {
    range,
    totalMinutes,
    totalTaskCount,
    dailyAverageMinutes: dateStrings.length > 0 ? Math.round(totalMinutes / dateStrings.length) : 0,
    categoryDurations,
    topCategoryId,
    topTasks,
    trend,
  };
}

/** Bucket every task without a mục falls into, so the percentages still add up to 100. */
export const NO_JOB_BUCKET_ID = '__no-job__';

/** Weekly per-category duration breakdown used by the sidebar widget. `weekStart` must already be the configured first day of the week (see `getMonday`). */
export function computeWeekCategoryStats(
  tasks: Task[],
  categories: Category[],
  jobs: Job[],
  weekStart: Date
): CategoryDurationStat[] {
  const dates = Array.from({ length: 7 }, (_, i) => formatDateYYYYMMDD(addDays(weekStart, i)));
  const buckets = resolveBuckets(categories, jobs);
  const jobsById = new Map(jobs.map((j) => [j.id, j]));
  const minutesByCategory = new Map<string, number>();
  buckets.forEach((b) => minutesByCategory.set(b.id, 0));
  let total = 0;

  for (const dateStr of dates) {
    for (const task of activeSessionsOn(tasks, dateStr)) {
      const mins = durationMinutes(task);
      total += mins;
      const bucketId = taskBucketId(task, jobsById);
      if (bucketId) {
        minutesByCategory.set(bucketId, (minutesByCategory.get(bucketId) ?? 0) + mins);
      }
    }
  }

  return buckets.map((b) => {
    const minutes = minutesByCategory.get(b.id) ?? 0;
    return { categoryId: b.id, minutes, percentage: total > 0 ? Math.round((minutes / total) * 100) : 0 };
  });
}
