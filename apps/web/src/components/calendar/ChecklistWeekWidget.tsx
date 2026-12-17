import { useMemo } from 'react';
import type { Task } from '@life-os/core';
import { addDays, buildChecklistQueue, parseLocalDate } from '@life-os/core';
import { shortDayName } from '../../lib/constants';
import type { CalendarLookups } from '../../lib/taskPresentation';
import { categoryDotColor } from '../../lib/categoryColor';

interface ChecklistWeekWidgetProps {
  monday: Date;
  tasks: Task[];
  lookups: CalendarLookups;
  onToggleItem: (taskId: string, dateStr: string, item: string, done: boolean) => void;
  /** Opens the full checklist page, where past weeks and setup live. */
  onOpenPage: () => void;
}

/**
 * Every session in the visible week that owes its class something, ticked
 * right here — the detail modal is one click too many for a box that gets
 * checked ten times a week. Anything older than this week belongs to the
 * checklist page, which this links out to.
 */
export function ChecklistWeekWidget({ monday, tasks, lookups, onToggleItem, onOpenPage }: ChecklistWeekWidgetProps) {
  const entries = useMemo(() => {
    const queue = buildChecklistQueue(tasks, lookups.activitiesById, {
      startDate: monday,
      endDate: addDays(monday, 6),
    });
    // What's still owed floats to the top; the rest stays in date order underneath.
    return [...queue].sort((a, b) => {
      if (a.isComplete !== b.isComplete) return a.isComplete ? 1 : -1;
      return a.dateStr.localeCompare(b.dateStr);
    });
  }, [monday, tasks, lookups]);

  const outstandingCount = entries.filter((e) => !e.isComplete).length;

  if (entries.length === 0) return null;

  return (
    <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 surface-2">
      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider mb-4 flex items-center gap-2">
        <span className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] bg-amber-100 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400">
          <i className="fa-solid fa-list-check" />
        </span>
        <button
          type="button"
          onClick={onOpenPage}
          className="min-w-0 truncate flex-1 text-left hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
          title="Mở trang Việc buổi"
        >
          Việc sau mỗi buổi
        </button>
        {outstandingCount > 0 && (
          <span className="shrink-0 text-[10px] font-black px-1.5 py-0.5 rounded-full bg-amber-400 text-amber-950">
            {outstandingCount}
          </span>
        )}
      </h3>

      <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1 -mr-1">
        {entries.map((entry) => {
          const date = parseLocalDate(entry.dateStr);
          const job = entry.jobId ? lookups.jobsById.get(entry.jobId) : undefined;
          return (
            <div
              key={`${entry.taskId}-${entry.dateStr}`}
              className={`rounded-xl border p-2.5 transition-opacity ${
                entry.isComplete
                  ? 'border-slate-100 dark:border-slate-800 opacity-60'
                  : 'border-amber-200 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-500/5'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: job ? categoryDotColor(job) : '#94a3b8' }}
                  />
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate" title={entry.name}>
                    {entry.name}
                  </span>
                </div>
                <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                  {shortDayName(date)} {date.getDate()}/{date.getMonth() + 1}
                </span>
              </div>
              <div className="space-y-1">
                {entry.items.map((item) => (
                  <label
                    key={item.text}
                    className="flex items-center gap-1.5 text-[11px] cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={(e) => onToggleItem(entry.taskId, entry.dateStr, item.text, e.target.checked)}
                      className="w-3.5 h-3.5 rounded accent-amber-500 shrink-0"
                    />
                    <span
                      className={
                        item.done
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-600 dark:text-slate-300'
                      }
                    >
                      {item.text}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
