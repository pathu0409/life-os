import type { Category, Job, Task } from '@life-os/core';
import { computeWeekCategoryStats, goalProgressPercent } from '@life-os/core';
import { categoryDotColor } from '../../lib/categoryColor';

interface WeekStatsWidgetProps {
  monday: Date;
  tasks: Task[];
  categories: Category[];
  jobs: Job[];
}

function formatDuration(minutes: number): string {
  if (minutes <= 0) return '0 giờ';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours > 0 ? hours + 'h' : ''}${mins > 0 ? mins + 'm' : ''}`;
}

export function WeekStatsWidget({ monday, tasks, categories, jobs }: WeekStatsWidgetProps) {
  const stats = computeWeekCategoryStats(tasks, categories, jobs, monday);
  const hasData = stats.some((s) => s.minutes > 0);
  // Rows are danh mục, plus any mục that belongs to none — so the lookup has to
  // cover both levels even though most rows resolve to a category.
  const bucketById = new Map<string, Category | Job>([
    ...categories.map((c) => [c.id, c] as const),
    ...jobs.map((j) => [j.id, j] as const),
  ]);

  return (
    <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 surface-2">
      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider mb-4 flex items-center gap-2">
        <span className="tile-brand w-7 h-7 rounded-lg flex items-center justify-center text-[11px]">
          <i className="fa-solid fa-chart-pie" />
        </span>
        <span className="min-w-0 truncate">Phân bổ thời gian tuần</span>
      </h3>

      {!hasData && (
        <div className="text-center py-6 text-slate-400 dark:text-slate-500">
          <i className="fa-solid fa-calendar-minus text-xl mb-1 block" />
          <p className="text-xs">Không có task trong tuần này</p>
        </div>
      )}

      {hasData && (
        <div className="space-y-4">
          {stats.map((stat) => {
            const cat = bucketById.get(stat.categoryId);
            if (!cat) return null;
            // Only categories carry a weekly goal; a job has no target hours.
            const goal = 'weeklyGoalMinutes' in cat ? cat.weeklyGoalMinutes : null;
            const pct = goal !== null ? goalProgressPercent(stat.minutes, goal) : 0;
            const goalExceeded = goal !== null && stat.minutes >= goal;
            return (
              <div key={stat.categoryId} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-600 dark:text-slate-300 truncate max-w-[150px]">{cat.name}</span>
                  <span className="text-slate-500 dark:text-slate-400 shrink-0">
                    {formatDuration(stat.minutes)}{' '}
                    <span className="text-slate-400 dark:text-slate-500 font-normal">({stat.percentage}%)</span>
                  </span>
                </div>
                <div className="w-full seg-track bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                  <div
                    className="meter-fill h-full rounded-full transition-all duration-500"
                    style={{ width: `${stat.percentage}%`, backgroundColor: categoryDotColor(cat) }}
                  />
                </div>
                {goal !== null && (
                  <div className="flex items-center justify-between">
                    <div className="flex-1 bg-slate-100 dark:bg-slate-800 rounded-full h-1 overflow-hidden mr-2">
                      <div
                        className={`meter-fill h-full rounded-full transition-all duration-500 ${goalExceeded ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600'}`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <span
                      className={`text-[9px] font-bold shrink-0 ${goalExceeded ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`}
                    >
                      {pct}% mục tiêu
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
