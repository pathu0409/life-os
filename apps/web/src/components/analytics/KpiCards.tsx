import type { AnalyticsSummary } from '@life-os/core';
import type { TaskBucket } from '../../lib/categoryColor';

interface KpiCardsProps {
  summary: AnalyticsSummary;
  categoryById: Map<string, TaskBucket>;
  comparisonPercent: number | null;
}

function ComparisonBadge({ percent }: { percent: number | null }) {
  if (percent === null) return null;
  const isUp = percent >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded-md mt-1 ${
        isUp
          ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
          : 'bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400'
      }`}
    >
      <i className={`fa-solid ${isUp ? 'fa-arrow-up' : 'fa-arrow-down'}`} />
      {Math.abs(percent)}% so với kỳ trước
    </span>
  );
}

export function KpiCards({ summary, categoryById, comparisonPercent }: KpiCardsProps) {
  const totalHours = (summary.totalMinutes / 60).toFixed(1);
  const avgH = Math.floor(summary.dailyAverageMinutes / 60);
  const avgM = summary.dailyAverageMinutes % 60;
  const topCategory = summary.topCategoryId ? categoryById.get(summary.topCategoryId) : undefined;
  const topCategoryMinutes = summary.categoryDurations.find((c) => c.categoryId === summary.topCategoryId)?.minutes ?? 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="bg-gradient-to-br from-indigo-50 to-indigo-100/50 dark:from-indigo-500/10 dark:to-indigo-500/5 stat-card p-4 rounded-2xl border border-indigo-100/60 dark:border-indigo-500/20">
        <span className="text-[10px] uppercase font-bold text-indigo-500 dark:text-indigo-400 tracking-wider">
          Tổng thời gian
        </span>
        <p className="text-2xl font-black text-indigo-950 dark:text-indigo-200 mt-1">{totalHours}h</p>
        <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-1">Được tích lũy trong chu kỳ</span>
        <ComparisonBadge percent={comparisonPercent} />
      </div>
      <div className="bg-gradient-to-br from-emerald-50 to-emerald-100/50 dark:from-emerald-500/10 dark:to-emerald-500/5 stat-card p-4 rounded-2xl border border-emerald-100/60 dark:border-emerald-500/20">
        <span className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400 tracking-wider">
          Trung bình ngày
        </span>
        <p className="text-2xl font-black text-emerald-950 dark:text-emerald-200 mt-1">
          {avgH}h {avgM}m
        </p>
        <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-1">Nỗ lực trung bình hàng ngày</span>
      </div>
      <div className="bg-gradient-to-br from-amber-50 to-amber-100/50 dark:from-amber-500/10 dark:to-amber-500/5 stat-card p-4 rounded-2xl border border-amber-100/60 dark:border-amber-500/20">
        <span className="text-[10px] uppercase font-bold text-amber-600 dark:text-amber-400 tracking-wider">
          Đầu tư nhiều nhất
        </span>
        <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate mt-2">
          {topCategory?.name ?? 'Không có'}
        </p>
        <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
          {topCategory ? `${(topCategoryMinutes / 60).toFixed(1)} giờ hoạt động` : '0 giờ hoạt động'}
        </span>
      </div>
      <div className="bg-gradient-to-br from-purple-50 to-purple-100/50 dark:from-purple-500/10 dark:to-purple-500/5 stat-card p-4 rounded-2xl border border-purple-100/60 dark:border-purple-500/20">
        <span className="text-[10px] uppercase font-bold text-purple-600 dark:text-purple-400 tracking-wider">
          Tổng số lượt task
        </span>
        <p className="text-2xl font-black text-purple-950 dark:text-purple-200 mt-1">{summary.totalTaskCount} lượt</p>
        <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-1">Tần suất xuất hiện trên lịch</span>
      </div>
    </div>
  );
}
