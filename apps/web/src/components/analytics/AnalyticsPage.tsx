import { useMemo, useState } from 'react';
import type { AnalyticsPeriodType } from '@life-os/core';
import {
  computeAnalyticsSummary,
  computeEarningsSummary,
  getPeriodRange,
  getPreviousPeriodRange,
  tasksToCsv,
} from '@life-os/core';
import { useAuthStore, useCategoryStore, useJobStore, useTaskStore } from '../../lib/stores';
import { formatVnd } from '../../lib/money';
import { useMinuteTick } from '../../lib/useMinuteTick';
import type { TaskBucket } from '../../lib/categoryColor';
import { KpiCards } from './KpiCards';
import { CategoryBreakdown } from './CategoryBreakdown';
import { TrendChart } from './TrendChart';
import { TopTasksList } from './TopTasksList';

const PERIOD_TABS: { key: AnalyticsPeriodType; label: string }[] = [
  { key: 'week', label: 'Tuần' },
  { key: 'month', label: 'Tháng' },
  { key: 'quarter', label: 'Quý' },
  { key: 'year', label: 'Năm' },
];

function formatPeriodLabel(periodType: AnalyticsPeriodType, referenceDate: Date, range: { startDate: Date; endDate: Date }): string {
  if (periodType === 'week') {
    const { startDate, endDate } = range;
    return `Tuần: ${startDate.getDate()}/${startDate.getMonth() + 1} - ${endDate.getDate()}/${endDate.getMonth() + 1}/${endDate.getFullYear()}`;
  }
  if (periodType === 'month') {
    return `Tháng ${referenceDate.getMonth() + 1} / Năm ${referenceDate.getFullYear()}`;
  }
  if (periodType === 'quarter') {
    const quarterNum = Math.floor(referenceDate.getMonth() / 3) + 1;
    return `Quý ${quarterNum} - Năm ${referenceDate.getFullYear()}`;
  }
  return `Năm ${referenceDate.getFullYear()}`;
}

function shiftReferenceDate(periodType: AnalyticsPeriodType, referenceDate: Date, direction: 1 | -1): Date {
  const d = new Date(referenceDate);
  if (periodType === 'week') {
    d.setDate(d.getDate() + direction * 7);
  } else if (periodType === 'month') {
    return new Date(d.getFullYear(), d.getMonth() + direction, 1);
  } else if (periodType === 'quarter') {
    return new Date(d.getFullYear(), d.getMonth() + direction * 3, 1);
  } else {
    return new Date(d.getFullYear() + direction, 0, 1);
  }
  return d;
}

/** Time-budget report on a page of its own, so the charts get the whole width instead of a dialog's. */
export function AnalyticsPage() {
  const user = useAuthStore((s) => s.user);
  const weekStartsOn: 0 | 1 = user?.user_metadata?.week_starts_on === 0 ? 0 : 1;
  const tasks = useTaskStore((s) => s.tasks);
  const categories = useCategoryStore((s) => s.categories);
  const jobs = useJobStore((s) => s.jobs);
  const activities = useJobStore((s) => s.activities);

  const tick = useMinuteTick();
  const [periodType, setPeriodType] = useState<AnalyticsPeriodType>('month');
  const [referenceDate, setReferenceDate] = useState(new Date());

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  // Analytics files a task under its job when it is paid work, its category
  // otherwise — so the display lookups have to span both lists.
  const bucketById = useMemo(
    () => new Map<string, TaskBucket>([...categories, ...jobs].map((b) => [b.id, b])),
    [categories, jobs]
  );
  const jobsById = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);
  const activitiesById = useMemo(() => new Map(activities.map((a) => [a.id, a])), [activities]);
  const range = useMemo(
    () => getPeriodRange(periodType, referenceDate, weekStartsOn),
    [periodType, referenceDate, weekStartsOn]
  );
  const summary = useMemo(
    () => computeAnalyticsSummary(tasks, categories, jobs, periodType, range),
    [tasks, categories, jobs, periodType, range]
  );
  const comparisonPercent = useMemo(() => {
    const prevRange = getPreviousPeriodRange(periodType, referenceDate, weekStartsOn);
    const prevSummary = computeAnalyticsSummary(tasks, categories, jobs, periodType, prevRange);
    if (prevSummary.totalMinutes <= 0) return null;
    return Math.round(((summary.totalMinutes - prevSummary.totalMinutes) / prevSummary.totalMinutes) * 100);
  }, [tasks, categories, jobs, periodType, referenceDate, weekStartsOn, summary.totalMinutes]);

  const earnings = useMemo(
    () => {
      // Reading `tick` re-derives who is done as the clock moves.
      void tick;
      return computeEarningsSummary(tasks, jobs, activities, range);
    },
    [tasks, jobs, activities, range, tick]
  );

  function handleExportCsv() {
    const csv = tasksToCsv(tasks, { categoriesById: categoryById, jobsById, activitiesById }, range);
    const bom = String.fromCharCode(0xfeff); // lets Excel detect UTF-8 and render Vietnamese diacritics correctly
    const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `life-os-bao-cao-${formatPeriodLabel(periodType, referenceDate, range).replace(/[^\p{L}\p{N}]+/gu, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight truncate">
            Báo Cáo Phân Tích Quỹ Thời Gian
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">Thống kê phân bổ thời lượng thông minh</p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="btn-soft shrink-0 px-4 py-2.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5"
        >
          <i className="fa-solid fa-file-csv" />
          <span className="hidden sm:inline">Xuất CSV</span>
        </button>
      </div>

      <div className="surface-1 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
        <div className="seg-track flex bg-slate-200/60 dark:bg-slate-900 p-1 rounded-xl shrink-0 self-start">
          {PERIOD_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setPeriodType(tab.key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                periodType === tab.key
                  ? 'seg-on bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 justify-between md:justify-end w-full">
          <button
            type="button"
            onClick={() => setReferenceDate((d) => shiftReferenceDate(periodType, d, -1))}
            className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-300 btn-soft"
            title="Kỳ trước"
          >
            <i className="fa-solid fa-chevron-left text-xs" />
          </button>
          <span className="text-sm font-bold text-slate-800 dark:text-slate-100 tracking-tight text-center min-w-[150px]">
            {formatPeriodLabel(periodType, referenceDate, range)}
          </span>
          <button
            type="button"
            onClick={() => setReferenceDate((d) => shiftReferenceDate(periodType, d, 1))}
            className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-300 btn-soft"
            title="Kỳ sau"
          >
            <i className="fa-solid fa-chevron-right text-xs" />
          </button>
        </div>
      </div>

      <KpiCards summary={summary} categoryById={bucketById} comparisonPercent={comparisonPercent} />

      {earnings.sessionCount > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Thu nhập kỳ này', value: formatVnd(earnings.total), icon: 'fa-coins' },
            { label: 'Số buổi có lương', value: `${earnings.sessionCount} buổi`, icon: 'fa-briefcase' },
            {
              label: 'Giờ làm có lương',
              value: `${(earnings.minutes / 60).toFixed(1)} giờ`,
              icon: 'fa-business-time',
            },
            {
              label: 'Bình quân / buổi',
              value: formatVnd(earnings.total / earnings.sessionCount),
              icon: 'fa-divide',
            },
          ].map((card) => (
            <div
              key={card.label}
              className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/30 rounded-2xl p-4"
            >
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <i className={`fa-solid ${card.icon} text-[11px]`} />
                </span>
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide leading-tight">
                  {card.label}
                </span>
              </div>
              <p className="mt-2 text-base font-extrabold text-emerald-800 dark:text-emerald-300 tabular-nums truncate">
                {card.value}
              </p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <CategoryBreakdown categoryDurations={summary.categoryDurations} categoryById={bucketById} />
        <TopTasksList summary={summary} categoryById={bucketById} />
        <TrendChart summary={summary} />
      </div>
    </main>
  );
}
