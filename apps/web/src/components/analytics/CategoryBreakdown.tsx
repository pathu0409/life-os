import { Doughnut } from 'react-chartjs-2';
import type { CategoryDurationStat } from '@life-os/core';
import { NO_JOB_BUCKET_ID } from '@life-os/core';
import { categoryDotColor, type TaskBucket } from '../../lib/categoryColor';
import '../../lib/chartSetup';

interface CategoryBreakdownProps {
  categoryDurations: CategoryDurationStat[];
  categoryById: Map<string, TaskBucket>;
}

/** Grey, so the catch-all bucket never looks like a real mục with a chosen colour. */
const UNASSIGNED_COLOR = '#94a3b8';

function formatHoursMinutes(minutes: number): string {
  if (minutes <= 0) return '0m';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours > 0 ? hours + 'h ' : ''}${mins > 0 ? mins + 'm' : ''}`.trim();
}

export function CategoryBreakdown({ categoryDurations, categoryById }: CategoryBreakdownProps) {
  const stats = categoryDurations;

  /** Name and colour for a bucket id, covering the synthetic "no mục" one. */
  function resolve(categoryId: string): { name: string; color: string } {
    if (categoryId === NO_JOB_BUCKET_ID) return { name: 'Không thuộc mục nào', color: UNASSIGNED_COLOR };
    const bucket = categoryById.get(categoryId);
    return { name: bucket?.name ?? 'Khác', color: bucket ? categoryDotColor(bucket) : UNASSIGNED_COLOR };
  }

  const withData = stats.filter((s) => s.minutes > 0);
  const chartData = {
    labels: withData.map((s) => resolve(s.categoryId).name),
    datasets: [
      {
        data: withData.map((s) => +(s.minutes / 60).toFixed(1)),
        backgroundColor: withData.map((s) => resolve(s.categoryId).color),
        borderWidth: 2,
        borderColor: '#ffffff',
        hoverOffset: 6,
      },
    ],
  };

  return (
    <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 surface-2">
      <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
          Phân bổ thời gian theo Danh mục
        </h4>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-5 relative h-40">
          {withData.length > 0 ? (
            <Doughnut
              data={chartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                cutout: '70%',
                plugins: {
                  legend: { display: false },
                  tooltip: { callbacks: { label: (ctx) => ` ${ctx.label}: ${ctx.raw} giờ` } },
                },
              }}
            />
          ) : (
            <div className="text-center py-10 text-slate-400 dark:text-slate-500 space-y-2">
              <i className="fa-solid fa-chart-pie text-3xl opacity-50 block" />
              <p className="text-xs">Chưa có dữ liệu phân bổ trong thời gian này</p>
            </div>
          )}
        </div>
        <div className="md:col-span-7 space-y-3.5 max-h-56 overflow-y-auto">
          {stats.map((stat) => {
            const { name, color } = resolve(stat.categoryId);
            return (
              <div key={stat.categoryId} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <div className="flex items-center space-x-2 min-w-0">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
                    <span className="text-slate-700 dark:text-slate-300 truncate">{name}</span>
                  </div>
                  <span className="text-slate-500 dark:text-slate-400 font-bold shrink-0">
                    {formatHoursMinutes(stat.minutes)}{' '}
                    <span className="text-slate-400 dark:text-slate-500 font-medium">({stat.percentage}%)</span>
                  </span>
                </div>
                <div className="w-full seg-track bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                  <div
                    className="meter-fill h-full rounded-full transition-all duration-500"
                    style={{ width: `${stat.percentage}%`, backgroundColor: color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
