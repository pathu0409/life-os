import type { AnalyticsSummary } from '@life-os/core';
import { categoryCardAppearance, type TaskBucket } from '../../lib/categoryColor';

interface TopTasksListProps {
  summary: AnalyticsSummary;
  categoryById: Map<string, TaskBucket>;
}

export function TopTasksList({ summary, categoryById }: TopTasksListProps) {
  return (
    <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 surface-2">
      <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
        <span>Top task tốn thời gian nhất</span>
        <i className="fa-solid fa-hourglass-start text-indigo-500" />
      </h4>
      <div className="space-y-3">
        {summary.topTasks.length === 0 && (
          <div className="text-center py-10 text-slate-400 dark:text-slate-500 space-y-2">
            <i className="fa-solid fa-folder-open text-3xl opacity-50 block" />
            <p className="text-xs">Chưa ghi nhận task nào</p>
          </div>
        )}
        {summary.topTasks.map((stat, idx) => {
          const cat = stat.categoryId ? categoryById.get(stat.categoryId) : undefined;
          const appearance = categoryCardAppearance(cat);
          return (
            <div
              key={stat.title}
              className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-100/80 dark:border-slate-800 rounded-xl hover:bg-slate-100/50 dark:hover:bg-slate-800 transition-colors"
            >
              <div className="flex items-center space-x-3 min-w-0">
                <div className="w-6 h-6 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs shrink-0">
                  {idx + 1}
                </div>
                <div className="min-w-0">
                  <h5 className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate" title={stat.title}>
                    {stat.title}
                  </h5>
                  <span
                    className={`inline-block px-1.5 py-0.5 text-[9px] font-semibold rounded-md mt-0.5 ${appearance.className}`}
                    style={appearance.style}
                  >
                    {cat?.name ?? 'Khác'}
                  </span>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  {(stat.durationMinutes / 60).toFixed(1)}h
                </span>
                <span className="text-[9px] text-slate-400 dark:text-slate-500 block">Lặp: {stat.count} lần</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
