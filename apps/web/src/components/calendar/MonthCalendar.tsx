import { useMemo } from 'react';
import type { Task } from '@life-os/core';
import {
  durationMinutes,
  formatDateYYYYMMDD,
  getMonthGrid,
  getTasksActiveOnDate,
  milestoneTitle,
  parseLocalDate,
} from '@life-os/core';
import { MONTH_CELL_MAX_CHIPS, shortDayName } from '../../lib/constants';
import { categoryDotColor } from '../../lib/categoryColor';
import { formatVnd, formatVndCompact } from '../../lib/money';
import { isTaskVisible, presentTask, type CalendarLookups, type TaskPresentation } from '../../lib/taskPresentation';

interface MonthCalendarProps {
  focusDate: Date;
  weekStartsOn: 0 | 1;
  tasks: Task[];
  lookups: CalendarLookups;
  activeFilters: Record<string, boolean>;
  /** Masks every earning figure on the grid — for a screen someone else can see. */
  hideEarnings: boolean;
  /** Opening a day in the week/day grid — the month view is for scanning, not for editing times. */
  onSelectDay: (dateStr: string) => void;
  onCreateOnDay: (dateStr: string) => void;
  onTaskView: (task: Task, dateStr: string) => void;
}

interface MonthEntry {
  task: Task;
  presentation: TaskPresentation;
}

interface MonthDay {
  dateStr: string;
  dayOfMonth: number;
  /** False for the neighbouring-month days that pad the grid out to whole weeks. */
  inMonth: boolean;
  isToday: boolean;
  entries: MonthEntry[];
  minutes: number;
  earning: number;
}

/**
 * Keeps a double-click on a chip from also reaching the cell behind it, which
 * would open the "new task" form on top of the task the user just opened.
 */
function stopDoubleClick(event: { stopPropagation: () => void }): void {
  event.stopPropagation();
}

/** "5h30", "45m" — compact enough for a corner of a month cell. */
function formatDuration(minutes: number): string {
  if (minutes <= 0) return '';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins}m`;
  return mins === 0 ? `${hours}h` : `${hours}h${mins}`;
}

export function MonthCalendar({
  focusDate,
  weekStartsOn,
  tasks,
  lookups,
  activeFilters,
  hideEarnings,
  onSelectDay,
  onCreateOnDay,
  onTaskView,
}: MonthCalendarProps) {
  const todayStr = formatDateYYYYMMDD(new Date());
  const focusMonth = focusDate.getMonth();

  const days = useMemo<MonthDay[]>(() => {
    return getMonthGrid(focusDate, weekStartsOn).map((dateStr) => {
      const date = parseLocalDate(dateStr);
      const entries = getTasksActiveOnDate(tasks, dateStr)
        .filter((task) => isTaskVisible(task, activeFilters))
        .sort((a, b) => a.startTime.localeCompare(b.startTime))
        .map((task) => ({ task, presentation: presentTask(task, lookups, dateStr) }));

      let minutes = 0;
      let earning = 0;
      for (const { task, presentation } of entries) {
        // A cancelled session still shows on the grid for the record, but it
        // contributes neither hours nor money — the same rule the totals use.
        if (presentation.status === 'cancelled') continue;
        minutes += durationMinutes(task);
        earning += presentation.earning ?? 0;
      }

      return {
        dateStr,
        dayOfMonth: date.getDate(),
        inMonth: date.getMonth() === focusMonth,
        isToday: dateStr === todayStr,
        entries,
        minutes,
        earning,
      };
    });
  }, [focusDate, focusMonth, weekStartsOn, tasks, lookups, activeFilters, todayStr]);

  // Only the month itself, so the padding weeks can't inflate the footer.
  const summary = useMemo(() => {
    let minutes = 0;
    let earning = 0;
    let sessions = 0;
    let done = 0;
    let cancelled = 0;
    for (const day of days) {
      if (!day.inMonth) continue;
      minutes += day.minutes;
      earning += day.earning;
      for (const { presentation } of day.entries) {
        if (presentation.status === 'cancelled') cancelled += 1;
        else {
          sessions += 1;
          if (presentation.status === 'done') done += 1;
        }
      }
    }
    return { minutes, earning, sessions, done, cancelled };
  }, [days]);

  const headerDays = days.slice(0, 7);

  return (
    <section className="relative flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl surface-2 flex flex-col overflow-hidden min-h-[600px] lg:min-h-0 lg:overflow-y-auto">
      <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 shrink-0">
        {headerDays.map((day) => (
          <div
            key={day.dateStr}
            className="py-2.5 text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800 last:border-r-0"
          >
            {shortDayName(parseLocalDate(day.dateStr))}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 auto-rows-fr flex-1">
        {days.map((day) => (
          <div
            key={day.dateStr}
            onDoubleClick={() => onCreateOnDay(day.dateStr)}
            title="Bấm đúp để thêm task vào ngày này"
            className={`relative min-h-[104px] flex flex-col gap-1 p-1.5 border-r border-b border-slate-100 dark:border-slate-800/60 transition-colors duration-150 group ${
              day.inMonth ? 'hover:bg-slate-50 dark:hover:bg-slate-800/30' : 'bg-slate-50/60 dark:bg-slate-950/40'
            } ${day.isToday ? 'bg-indigo-50/50 dark:bg-indigo-500/10' : ''}`}
          >
            <div className="flex items-center justify-between gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onSelectDay(day.dateStr)}
                onDoubleClick={stopDoubleClick}
                title="Mở ngày này trên lịch tuần"
                className={`text-[11px] font-extrabold rounded-full w-6 h-6 flex items-center justify-center transition-all ${
                  day.isToday
                    ? 'bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-[0_4px_12px_-4px_rgb(79_70_229/0.7)] group-hover:scale-110'
                    : day.inMonth
                      ? 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      : 'text-slate-300 dark:text-slate-600 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {day.dayOfMonth}
              </button>
              {day.minutes > 0 && (
                // No room beside the date pill on a phone; the dot row below carries the load there.
                <span className="hidden sm:inline text-[9px] font-bold text-slate-400 dark:text-slate-500 tabular-nums">
                  {formatDuration(day.minutes)}
                </span>
              )}
            </div>

            {/*
              A phone gives each cell about 50px — not enough for a time and a
              title. Dots still answer the question a month view is opened for:
              which days are busy. Tapping the day number opens the real grid.
            */}
            <button
              type="button"
              onClick={() => onSelectDay(day.dateStr)}
              onDoubleClick={stopDoubleClick}
              className="sm:hidden flex-1 min-h-0 flex flex-wrap content-start gap-1 px-0.5"
              aria-label={`${day.entries.length} công việc ngày ${day.dayOfMonth}`}
            >
              {day.entries.map(({ task, presentation }) => (
                <span
                  key={`${task.id}-${day.dateStr}`}
                  className={`w-1.5 h-1.5 rounded-full ${presentation.status === 'cancelled' ? 'opacity-40' : ''}`}
                  style={{ backgroundColor: categoryDotColor(presentation.colorSource) }}
                />
              ))}
            </button>

            <div className="hidden sm:block flex-1 min-h-0 space-y-0.5">
              {day.entries.slice(0, MONTH_CELL_MAX_CHIPS).map(({ task, presentation }) => (
                <button
                  key={`${task.id}-${day.dateStr}`}
                  type="button"
                  onClick={() => onTaskView(task, day.dateStr)}
                  onDoubleClick={stopDoubleClick}
                  className={`w-full flex items-center gap-1 px-1 py-[3px] rounded-md text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-700/60 ${
                    presentation.status === 'cancelled'
                      ? 'opacity-55 saturate-50'
                      : presentation.status === 'done'
                        ? 'opacity-75'
                        : ''
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: categoryDotColor(presentation.colorSource) }}
                  />
                  <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                    {task.startTime}
                  </span>
                  <span
                    className={`text-[10px] font-semibold text-slate-700 dark:text-slate-300 truncate ${
                      presentation.status === 'cancelled' ? 'line-through' : ''
                    }`}
                  >
                    {presentation.heading}
                  </span>
                  {/* A month cell has no room for the week grid's badge, but a
                      checkpoint must not be invisible in the view used to plan
                      ahead — so it becomes a flag at the end of the chip. */}
                  {presentation.milestone && presentation.status !== 'cancelled' && (
                    <i
                      className={`fa-solid fa-flag text-[8px] shrink-0 ml-auto ${
                        presentation.milestone === 'demo'
                          ? 'text-rose-500'
                          : 'text-amber-500'
                      }`}
                      title={milestoneTitle(presentation.milestone, presentation.sessionNumber)}
                    />
                  )}
                </button>
              ))}

              {day.entries.length > MONTH_CELL_MAX_CHIPS && (
                <button
                  type="button"
                  onClick={() => onSelectDay(day.dateStr)}
                  onDoubleClick={stopDoubleClick}
                  className="w-full text-left px-1 text-[9px] font-bold text-indigo-500 dark:text-indigo-400 hover:underline"
                >
                  +{day.entries.length - MONTH_CELL_MAX_CHIPS} nữa
                </button>
              )}
            </div>

            {/* An empty cell gives no sign it is clickable — the week grid says the same thing with its ghost slot. */}
            {day.entries.length === 0 && (
              <span className="hidden sm:flex absolute inset-0 items-center justify-center text-[9px] font-bold text-indigo-400 dark:text-indigo-500/80 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                <i className="fa-solid fa-plus mr-1 text-[8px]" />
                Bấm đúp
              </span>
            )}

            {day.earning > 0 && !hideEarnings && (
              <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 text-right tabular-nums shrink-0">
                {formatVndCompact(day.earning)}
              </span>
            )}
          </div>
        ))}
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
        <span>
          <b className="text-slate-800 dark:text-slate-200">{summary.sessions}</b> công việc
        </span>
        <span>
          Tổng <b className="text-slate-800 dark:text-slate-200">{formatDuration(summary.minutes) || '0h'}</b>
        </span>
        {summary.earning > 0 && !hideEarnings && (
          <span>
            Dự kiến <b className="text-emerald-600 dark:text-emerald-400">{formatVnd(summary.earning)}</b>
          </span>
        )}
        {summary.done > 0 && (
          <span className="text-emerald-600 dark:text-emerald-400">
            <i className="fa-solid fa-check mr-1" />
            {summary.done} đã xong
          </span>
        )}
        {summary.cancelled > 0 && (
          <span className="text-rose-500 dark:text-rose-400">
            <i className="fa-solid fa-ban mr-1" />
            {summary.cancelled} nghỉ
          </span>
        )}
      </div>
    </section>
  );
}
