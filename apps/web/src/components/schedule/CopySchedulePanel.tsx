import type { Task } from '@life-os/core';
import {
  addDays,
  formatDateYYYYMMDD,
  formatVietnameseDate,
  getMonday,
  getTasksActiveOnDate,
  parseLocalDate,
} from '@life-os/core';
import { useMemo, useState } from 'react';
import { VN_SHORT_DAY_NAMES } from '../../lib/constants';

export type CopyScope = 'day' | 'week';

interface CopySchedulePanelProps {
  tasks: Task[];
  focusDate: Date;
  weekStartsOn: 0 | 1;
  busy: boolean;
  onCopy: (pairs: { from: string; to: string }[]) => void;
}

/** Day-of-week labels for a week starting on `weekStartsOn` (VN_SHORT_DAY_NAMES is Monday-first). */
function weekdayLabels(weekStartsOn: 0 | 1): string[] {
  return weekStartsOn === 1 ? VN_SHORT_DAY_NAMES : [VN_SHORT_DAY_NAMES[6], ...VN_SHORT_DAY_NAMES.slice(0, 6)];
}

/**
 * Copies an existing day or week onto another date. Recurring occurrences are
 * flattened into plain one-off tasks at the destination, so stamping a routine
 * onto a new week never entangles it with the original series.
 */
export function CopySchedulePanel({ tasks, focusDate, weekStartsOn, busy, onCopy }: CopySchedulePanelProps) {
  const [scope, setScope] = useState<CopyScope>('day');
  const [sourceDate, setSourceDate] = useState(() => formatDateYYYYMMDD(focusDate));
  const [targetDate, setTargetDate] = useState(() => formatDateYYYYMMDD(addDays(focusDate, 7)));

  const pairs = useMemo(() => {
    if (scope === 'day') return [{ from: sourceDate, to: targetDate }];
    const sourceMonday = getMonday(parseLocalDate(sourceDate), weekStartsOn);
    const targetMonday = getMonday(parseLocalDate(targetDate), weekStartsOn);
    return Array.from({ length: 7 }, (_, i) => ({
      from: formatDateYYYYMMDD(addDays(sourceMonday, i)),
      to: formatDateYYYYMMDD(addDays(targetMonday, i)),
    }));
  }, [scope, sourceDate, targetDate, weekStartsOn]);

  const breakdown = useMemo(
    () => pairs.map((pair) => ({ ...pair, count: getTasksActiveOnDate(tasks, pair.from).length })),
    [pairs, tasks]
  );
  const totalToCopy = breakdown.reduce((sum, row) => sum + row.count, 0);
  const overlaps = pairs.some((p) => p.from === p.to);
  const labels = weekdayLabels(weekStartsOn);

  return (
    <div className="p-6 space-y-4">
      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
        {(
          [
            { value: 'day', label: 'Sao chép 1 ngày', icon: 'fa-calendar-day' },
            { value: 'week', label: 'Sao chép cả tuần', icon: 'fa-calendar-week' },
          ] as const
        ).map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setScope(option.value)}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
              scope === option.value
                ? 'seg-on bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <i className={`fa-solid ${option.icon} text-[11px]`} />
            {option.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-end gap-3">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            {scope === 'day' ? 'Ngày nguồn' : 'Tuần nguồn'}
          </label>
          <input
            type="date"
            value={sourceDate}
            onChange={(e) => setSourceDate(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
          />
        </div>
        <div className="hidden sm:flex items-center justify-center pb-2.5 text-slate-300 dark:text-slate-600">
          <i className="fa-solid fa-arrow-right" />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            {scope === 'day' ? 'Ngày đích' : 'Tuần đích'}
          </label>
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
          />
        </div>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
            Sẽ sao chép
          </span>
          <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">{totalToCopy} task</span>
        </div>
        <div className="max-h-44 overflow-y-auto divide-y divide-slate-50 dark:divide-slate-800">
          {scope === 'day' ? (
            <div className="px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-400">
              {breakdown[0].count > 0 ? (
                <>
                  <b className="text-slate-800 dark:text-slate-200">{breakdown[0].count} task</b> từ{' '}
                  {formatVietnameseDate(parseLocalDate(sourceDate))}
                </>
              ) : (
                'Ngày nguồn không có task nào.'
              )}
            </div>
          ) : (
            breakdown.map((row, i) => (
              <div key={row.from} className="px-3.5 py-2 flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-400">
                  <b className="text-slate-800 dark:text-slate-200">{labels[i]}</b>{' '}
                  <span className="text-slate-400 dark:text-slate-500">
                    {row.from.slice(8)}/{row.from.slice(5, 7)} → {row.to.slice(8)}/{row.to.slice(5, 7)}
                  </span>
                </span>
                <span className={row.count > 0 ? 'font-bold text-slate-700 dark:text-slate-300' : 'text-slate-300 dark:text-slate-600'}>
                  {row.count}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {overlaps ? (
        <p className="flex items-start gap-2 text-[11px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-3 py-2 rounded-xl">
          <i className="fa-solid fa-circle-exclamation mt-0.5" />
          Ngày nguồn và ngày đích đang trùng nhau — hãy chọn ngày khác.
        </p>
      ) : (
        <p className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 px-3 py-2 rounded-xl">
          <i className="fa-solid fa-circle-info mt-0.5 text-slate-400" />
          Bản sao được tạo dưới dạng task riêng lẻ (không lặp lại). Khung giờ nào bị trùng lịch ở ngày đích sẽ được
          bỏ qua.
        </p>
      )}

      <button
        type="button"
        disabled={busy || totalToCopy === 0 || overlaps}
        onClick={() => onCopy(pairs)}
        className="w-full py-2.5 btn-brand disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-sm font-semibold transition-all"
      >
        {busy ? 'Đang sao chép…' : `Sao chép ${totalToCopy} task`}
      </button>
    </div>
  );
}
