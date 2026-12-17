import { Bar } from 'react-chartjs-2';
import type { AnalyticsSummary } from '@life-os/core';
import '../../lib/chartSetup';

interface TrendChartProps {
  summary: AnalyticsSummary;
}

export function TrendChart({ summary }: TrendChartProps) {
  const data = {
    labels: summary.trend.map((t) => t.label),
    datasets: [
      {
        label: 'Thời lượng hoạt động',
        data: summary.trend.map((t) => +(t.minutes / 60).toFixed(1)),
        backgroundColor: 'rgba(99, 102, 241, 0.15)',
        borderColor: '#6366f1',
        borderWidth: 2,
        borderRadius: 6,
        hoverBackgroundColor: '#6366f1',
        barPercentage: 0.65,
      },
    ],
  };

  return (
    <div className="lg:col-span-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 surface-2">
      <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
        <span>Xu hướng phân bổ thời gian (Giờ hoạt động)</span>
        <i className="fa-solid fa-chart-line text-indigo-500" />
      </h4>
      <div className="relative h-64 w-full">
        <Bar
          data={data}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              y: {
                beginAtZero: true,
                grid: { color: '#f1f5f9' },
                ticks: {
                  color: '#94a3b8',
                  font: { family: "'Inter', sans-serif", weight: 500, size: 11 },
                  callback: (value) => `${value} h`,
                },
              },
              x: {
                grid: { display: false },
                ticks: { color: '#64748b', font: { family: "'Inter', sans-serif", weight: 600, size: 11 } },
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
                callbacks: { label: (ctx) => ` ${ctx.raw} giờ hoạt động` },
              },
            },
          }}
        />
      </div>
    </div>
  );
}
