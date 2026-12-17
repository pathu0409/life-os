import { Bar } from 'react-chartjs-2';
import type { DailyFlow } from '@life-os/core';
import { parseLocalDate } from '@life-os/core';
import '../../lib/chartSetup';
import { formatVnd, formatVndCompact } from '../../lib/money';

interface CashFlowChartProps {
  flow: DailyFlow[];
}

/**
 * Income against spending, day by day.
 *
 * Side by side rather than stacked: the question a cash-flow chart answers is
 * "did the day pay for itself", and two bars of the same baseline height are
 * read at a glance where a stack has to be decoded.
 */
export function CashFlowChart({ flow }: CashFlowChartProps) {
  const totalIncome = flow.reduce((sum, d) => sum + d.income, 0);
  const totalExpense = flow.reduce((sum, d) => sum + d.expense, 0);
  const hasData = totalIncome > 0 || totalExpense > 0;

  const data = {
    labels: flow.map((entry) => {
      const d = parseLocalDate(entry.dateStr);
      return `${d.getDate()}/${d.getMonth() + 1}`;
    }),
    datasets: [
      {
        label: 'Thu',
        data: flow.map((entry) => entry.income),
        backgroundColor: 'rgba(16, 185, 129, 0.2)',
        borderColor: '#10b981',
        borderWidth: 2,
        borderRadius: 5,
        hoverBackgroundColor: '#10b981',
        barPercentage: 0.9,
        categoryPercentage: 0.7,
      },
      {
        label: 'Chi',
        data: flow.map((entry) => entry.expense),
        backgroundColor: 'rgba(244, 63, 94, 0.2)',
        borderColor: '#f43f5e',
        borderWidth: 2,
        borderRadius: 5,
        hoverBackgroundColor: '#f43f5e',
        barPercentage: 0.9,
        categoryPercentage: 0.7,
      },
    ],
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 surface-2">
      <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
          Dòng tiền theo ngày
        </h4>
        <div className="flex items-center gap-3 text-[11px] font-bold shrink-0">
          <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
            <span className="w-2 h-2 rounded-sm bg-emerald-500" />
            {formatVndCompact(totalIncome)}
          </span>
          <span className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
            <span className="w-2 h-2 rounded-sm bg-rose-500" />
            {formatVndCompact(totalExpense)}
          </span>
        </div>
      </div>

      {!hasData ? (
        <div className="h-56 flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 gap-2">
          <i className="fa-solid fa-chart-column text-3xl opacity-50" />
          <p className="text-xs">Kỳ này chưa có thu hay chi nào.</p>
        </div>
      ) : (
        <div className="relative h-56 w-full">
          <Bar
            data={data}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              interaction: { mode: 'index', intersect: false },
              scales: {
                y: {
                  beginAtZero: true,
                  grid: { color: '#f1f5f9' },
                  ticks: {
                    color: '#94a3b8',
                    font: { family: "'Inter', sans-serif", weight: 500, size: 11 },
                    callback: (value) => formatVndCompact(Number(value)),
                  },
                },
                x: {
                  grid: { display: false },
                  ticks: {
                    color: '#64748b',
                    font: { family: "'Inter', sans-serif", weight: 600, size: 10 },
                    maxRotation: 0,
                    autoSkipPadding: 12,
                  },
                },
              },
              plugins: {
                legend: { display: false },
                tooltip: {
                  backgroundColor: '#0f172a',
                  titleFont: { family: "'Inter', sans-serif", size: 12, weight: 'bold' },
                  bodyFont: { family: "'Inter', sans-serif", size: 12 },
                  padding: 10,
                  cornerRadius: 8,
                  callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${formatVnd(Number(ctx.raw))}` },
                },
              },
            }}
          />
        </div>
      )}
    </div>
  );
}
