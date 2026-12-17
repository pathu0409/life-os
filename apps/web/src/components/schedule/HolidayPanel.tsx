import { useEffect, useMemo, useState } from 'react';
import type { OccurrenceStatus, Task } from '@life-os/core';
import {
  RANGE_SCAN_MAX_DAYS,
  addDays,
  diffInDays,
  formatDateYYYYMMDD,
  formatVietnameseDate,
  listOccurrencesInRange,
  parseLocalDate,
} from '@life-os/core';
import { categoryDotColor } from '../../lib/categoryColor';
import { presentTask, type CalendarLookups } from '../../lib/taskPresentation';

interface HolidayPanelProps {
  tasks: Task[];
  lookups: CalendarLookups;
  focusDate: Date;
  busy: boolean;
  onApply: (taskIds: string[], startDateStr: string, endDateStr: string, status: OccurrenceStatus) => void;
}

interface AffectedRow {
  taskId: string;
  title: string;
  detail: string;
  dotColor: string;
  total: number;
  cancelledCount: number;
}

/**
 * Marks a block of days off across the whole calendar — Tết, a public holiday,
 * a week away.
 *
 * The sessions are **cancelled, not deleted**: they stay in the record at 0đ,
 * and because a cancelled session consumes no session number, a course pushed
 * by a holiday simply runs longer instead of losing sessions.
 */
export function HolidayPanel({ tasks, lookups, focusDate, busy, onApply }: HolidayPanelProps) {
  const [startDate, setStartDate] = useState(() => formatDateYYYYMMDD(focusDate));
  const [endDate, setEndDate] = useState(() => formatDateYYYYMMDD(addDays(focusDate, 6)));
  // Which mục the holiday applies to. Empty until the range produces rows.
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  const span = diffInDays(startDate, endDate);
  const rangeInverted = span < 0;
  const rangeTooLong = span >= RANGE_SCAN_MAX_DAYS;

  const rows = useMemo<AffectedRow[]>(() => {
    if (rangeInverted || rangeTooLong) return [];
    const byId = new Map(tasks.map((t) => [t.id, t]));
    return listOccurrencesInRange(tasks, startDate, endDate)
      .map((entry) => {
        const task = byId.get(entry.taskId)!;
        const presentation = presentTask(task, lookups, entry.dateStrs[0]!);
        return {
          taskId: entry.taskId,
          title: presentation.heading,
          detail: presentation.label || presentation.path,
          dotColor: categoryDotColor(presentation.colorSource),
          total: entry.dateStrs.length,
          cancelledCount: entry.cancelledCount,
        };
      })
      .sort((a, b) => b.total - a.total || a.title.localeCompare(b.title));
  }, [tasks, lookups, startDate, endDate, rangeInverted, rangeTooLong]);

  // Everything in the window is ticked by default — a holiday normally stops
  // the whole calendar, and unticking the exceptions is the shorter path. An
  // exception the user already unticked survives a rescan.
  useEffect(() => {
    setSelected((prev) => Object.fromEntries(rows.map((row) => [row.taskId, prev[row.taskId] ?? true])));
  }, [rows]);

  const selectedRows = rows.filter((row) => selected[row.taskId]);
  const selectedSessions = selectedRows.reduce((sum, row) => sum + row.total, 0);
  // Only sessions not already off can be newly cancelled, and vice versa.
  const toCancel = selectedRows.reduce((sum, row) => sum + (row.total - row.cancelledCount), 0);
  const toRestore = selectedRows.reduce((sum, row) => sum + row.cancelledCount, 0);
  const selectedIds = selectedRows.map((row) => row.taskId);
  const allSelected = rows.length > 0 && selectedRows.length === rows.length;

  return (
    <div className="p-6 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-end gap-3">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Nghỉ từ</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
          />
        </div>
        <div className="hidden sm:flex items-center justify-center pb-2.5 text-slate-300 dark:text-slate-600">
          <i className="fa-solid fa-arrow-right" />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Đến hết</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
          />
        </div>
      </div>

      {rangeInverted || rangeTooLong ? (
        <p className="flex items-start gap-2 text-[11px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-3 py-2 rounded-xl">
          <i className="fa-solid fa-circle-exclamation mt-0.5" />
          {rangeInverted
            ? 'Ngày kết thúc đang trước ngày bắt đầu.'
            : `Khoảng nghỉ tối đa là ${RANGE_SCAN_MAX_DAYS} ngày — hãy chia thành nhiều đợt.`}
        </p>
      ) : (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {formatVietnameseDate(parseLocalDate(startDate))} → {formatVietnameseDate(parseLocalDate(endDate))} ·{' '}
          <b className="text-slate-700 dark:text-slate-300">{span + 1} ngày</b>
        </p>
      )}

      <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
            Buổi trong khoảng này
          </span>
          {rows.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setSelected(Object.fromEntries(rows.map((row) => [row.taskId, !allSelected])))
              }
              className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              {allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
            </button>
          )}
        </div>

        <div className="max-h-56 overflow-y-auto divide-y divide-slate-50 dark:divide-slate-800">
          {rows.length === 0 ? (
            <div className="px-3.5 py-4 text-xs text-slate-400 dark:text-slate-500 text-center">
              Không có buổi nào trong khoảng này.
            </div>
          ) : (
            rows.map((row) => (
              <label
                key={row.taskId}
                className="flex items-center gap-2.5 px-3.5 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                <input
                  type="checkbox"
                  checked={selected[row.taskId] ?? false}
                  onChange={(e) => setSelected((prev) => ({ ...prev, [row.taskId]: e.target.checked }))}
                  className="w-4 h-4 accent-indigo-600 shrink-0"
                />
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: row.dotColor }} />
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {row.title}
                  </span>
                  {row.detail && (
                    <span className="block text-[10px] text-slate-400 dark:text-slate-500 truncate">{row.detail}</span>
                  )}
                </span>
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                  {row.total} buổi
                  {row.cancelledCount > 0 && (
                    <span className="ml-1 font-semibold text-rose-500 dark:text-rose-400">
                      ({row.cancelledCount} đã nghỉ)
                    </span>
                  )}
                </span>
              </label>
            ))
          )}
        </div>

        {selectedSessions > 0 && (
          <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 text-right">
            Đang chọn <b className="text-slate-800 dark:text-slate-200">{selectedSessions} buổi</b> của{' '}
            {selectedRows.length} mục
          </div>
        )}
      </div>

      <p className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 px-3 py-2 rounded-xl">
        <i className="fa-solid fa-circle-info mt-0.5 text-slate-400" />
        Buổi được đánh dấu <b>nghỉ</b> chứ không bị xoá: vẫn nằm trên lịch để giữ lịch sử, tính 0đ, và{' '}
        <b>không tiêu một suất</b> — khoá 14 buổi gặp Tết sẽ chạy dài thêm chứ không mất buổi.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy || toCancel === 0}
          onClick={() => onApply(selectedIds, startDate, endDate, 'cancelled')}
          className="w-full py-2.5 btn-danger disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-sm font-semibold transition-all"
        >
          {busy ? 'Đang xử lý…' : toCancel > 0 ? `Đánh dấu nghỉ ${toCancel} buổi` : 'Đánh dấu nghỉ'}
        </button>
        <button
          type="button"
          disabled={busy || toRestore === 0}
          onClick={() => onApply(selectedIds, startDate, endDate, 'upcoming')}
          className="w-full py-2.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 dark:text-slate-300 rounded-xl text-sm font-semibold transition-all"
        >
          {toRestore > 0 ? `Bỏ nghỉ ${toRestore} buổi` : 'Bỏ đánh dấu nghỉ'}
        </button>
      </div>
    </div>
  );
}
