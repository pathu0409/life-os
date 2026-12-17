import type { BudgetStatus } from '@life-os/core';
import { formatVnd } from '../../lib/money';

interface BudgetPanelProps {
  /** Budgeted buckets only — unbudgeted spending belongs in the breakdown below, not here. */
  rows: BudgetStatus[];
  totalLimit: number;
  totalSpent: number;
  /** Budgets are monthly figures, so the panel only means anything on a month. */
  isMonthPeriod: boolean;
  onEdit: () => void;
}

/** Green until 80% of the limit, amber while it is running out, rose once it is past. */
function barColor(status: BudgetStatus): string {
  if (status.isOver) return 'bg-rose-500';
  if (status.percent >= 80) return 'bg-amber-500';
  return 'bg-emerald-500';
}

/**
 * Spending against the monthly limits the user set.
 *
 * Limits are deliberately monthly only: pro-rating "3 triệu ăn uống" onto a
 * week or a quarter would produce a number the user never agreed to, so on any
 * other period the panel says so instead of inventing one.
 */
export function BudgetPanel({ rows, totalLimit, totalSpent, isMonthPeriod, onEdit }: BudgetPanelProps) {
  const overCount = rows.filter((r) => r.isOver).length;
  const totalPercent = totalLimit > 0 ? Math.round((totalSpent / totalLimit) * 100) : 0;

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 surface-2">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
        <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
          Ngân sách tháng
        </h3>
        <button
          type="button"
          onClick={onEdit}
          className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
        >
          <i className="fa-solid fa-sliders mr-1" />
          Đặt hạn mức
        </button>
      </div>

      {!isMonthPeriod ? (
        <p className="text-xs text-slate-400 dark:text-slate-500 py-6 text-center leading-relaxed">
          Hạn mức được đặt theo <b>tháng</b>.<br />
          Chuyển kỳ xem sang <b>Tháng</b> để đối chiếu.
        </p>
      ) : totalLimit === 0 ? (
        <p className="text-xs text-slate-400 dark:text-slate-500 py-6 text-center leading-relaxed">
          Chưa đặt hạn mức nào.
          <br />
          Bấm <b>Đặt hạn mức</b> để giới hạn từng nhóm chi.
        </p>
      ) : (
        <div className="mt-3 space-y-4">
          <div>
            <div className="flex items-center justify-between text-[11px] font-bold mb-1.5">
              <span className="text-slate-500 dark:text-slate-400 uppercase tracking-wide">Tổng</span>
              <span
                className={
                  totalSpent > totalLimit
                    ? 'text-rose-600 dark:text-rose-400 tabular-nums'
                    : 'text-slate-700 dark:text-slate-300 tabular-nums'
                }
              >
                {formatVnd(totalSpent)} / {formatVnd(totalLimit)}
              </span>
            </div>
            <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`meter-fill h-full rounded-full transition-all duration-500 ${
                  totalSpent > totalLimit ? 'bg-rose-500' : 'bg-indigo-500'
                }`}
                style={{ width: `${Math.min(100, totalPercent)}%` }}
              />
            </div>
            <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
              {totalSpent > totalLimit
                ? `Vượt ${formatVnd(totalSpent - totalLimit)}`
                : `Còn ${formatVnd(totalLimit - totalSpent)} · đã dùng ${totalPercent}%`}
            </p>
          </div>

          {overCount > 0 && (
            <p className="flex items-start gap-2 text-[11px] font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-2.5 py-2 rounded-xl">
              <i className="fa-solid fa-circle-exclamation mt-0.5 shrink-0" />
              {overCount} nhóm đã vượt hạn mức.
            </p>
          )}

          <ul className="space-y-3">
            {rows.map((row) => (
              <li key={row.category}>
                <div className="flex items-center justify-between gap-2 text-xs mb-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">{row.category}</span>
                  <span className="text-[11px] font-bold tabular-nums shrink-0 text-slate-600 dark:text-slate-400">
                    {formatVnd(row.spent)}
                    <span className="text-slate-400 dark:text-slate-500 font-medium"> / {formatVnd(row.limit)}</span>
                  </span>
                </div>
                <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`meter-fill h-full rounded-full transition-all duration-500 ${barColor(row)}`}
                    style={{ width: `${Math.min(100, row.percent)}%` }}
                  />
                </div>
                <p
                  className={`text-[10px] mt-0.5 ${
                    row.isOver ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {row.isOver ? `Vượt ${formatVnd(-row.remaining)}` : `Còn ${formatVnd(row.remaining)} · ${row.percent}%`}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
