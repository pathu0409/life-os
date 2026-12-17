import { DndContext, useDroppable } from '@dnd-kit/core';
import { periodOfHour } from '../../lib/dayPeriods';
import { PeriodColumn } from './PeriodColumn';
import type { OccurrenceStatus, Task } from '@life-os/core';
import { formatDateYYYYMMDD, getTasksActiveOnDate } from '@life-os/core';
import { useCallback, useMemo, useRef, useState } from 'react';
import { assignLanes } from '../../lib/calendarLanes';
import {
  DEFAULT_SCROLL_HOUR,
  END_HOUR,
  HOUR_ROW_PX,
  SLOT_STEP_MINUTES,
  START_HOUR,
} from '../../lib/constants';
import { slotFromGridOffset } from '../../lib/dragTime';
import { isTaskVisible, presentTask, type CalendarLookups } from '../../lib/taskPresentation';
import { DragGhost } from './DragGhost';
import { EarlyHoursToggle } from './EarlyHoursToggle';
import { TaskCard } from './TaskCard';
import { useCalendarDrag, type DragCommit } from './useCalendarDrag';
import { useFitHourHeight } from './useFitHourHeight';

interface DayCalendarProps {
  focusDate: Date;
  tasks: Task[];
  lookups: CalendarLookups;
  activeFilters: Record<string, boolean>;
  /** Full-screen: the grid owns the viewport and squeezes all 24 hours into it. */
  immersive: boolean;
  /** Masks every earning figure on the grid — for a screen someone else can see. */
  hideEarnings: boolean;
  /** Quarter-hour click-to-create snapping instead of the default half hour. */
  onEmptySlotDoubleClick: (dateStr: string, startTime: string, endTime: string) => void;
  onTaskView: (task: Task, dateStr: string) => void;
  onTaskEdit: (taskId: string, dateStr: string) => void;
  onTaskSetStatus: (taskId: string, dateStr: string, status: OccurrenceStatus) => void;
  onDragCommit: (commit: DragCommit) => void;
}

/** Single-day version of WeekCalendar, used below the `md` breakpoint. Drag can only change time here (one column = one day). */
export function DayCalendar({
  focusDate,
  tasks,
  lookups,
  activeFilters,
  immersive,
  hideEarnings,
  onEmptySlotDoubleClick,
  onTaskView,
  onTaskEdit,
  onTaskSetStatus,
  onDragCommit,
}: DayCalendarProps) {
  const dateStr = formatDateYYYYMMDD(focusDate);
  const stepMinutes = SLOT_STEP_MINUTES;

  const scrollRef = useRef<HTMLDivElement>(null);
  const didInitialScroll = useRef(false);
  const [showEarlyHours, setShowEarlyHours] = useState(false);

  // See the matching comment in WeekCalendar: outside full screen the hidden
  // hours are still rendered and just scrolled past; inside it they are not
  // rendered at all, since there is no scroll to hide them with, and dropping
  // them is what buys the remaining hours bigger, more readable rows.
  const visibleStartHour = immersive && !showEarlyHours ? DEFAULT_SCROLL_HOUR : START_HOUR;
  const hours = useMemo(
    () => Array.from({ length: END_HOUR - visibleStartHour + 1 }, (_, i) => visibleStartHour + i),
    [visibleStartHour]
  );
  const earlyHoursHiddenBoundary = `${DEFAULT_SCROLL_HOUR.toString().padStart(2, '0')}:00`;

  let dayTasks = getTasksActiveOnDate(tasks, dateStr).filter((t) => isTaskVisible(t, activeFilters));
  if (visibleStartHour > START_HOUR) {
    dayTasks = dayTasks.filter((t) => t.startTime >= earlyHoursHiddenBoundary);
  }
  const lanes = assignLanes(dayTasks);
  const { setNodeRef, isOver } = useDroppable({ id: dateStr });
  const { boxRef, hourPx } = useFitHourHeight(immersive, hours.length);
  const { sensors, preview, handleDragMove, handleDragEnd, handleDragCancel } = useCalendarDrag({
    tasks,
    hourPx,
    startHour: visibleStartHour,
    onCommit: onDragCommit,
  });

  const totalGridHeight = hourPx * hours.length;
  const defaultScrollTop = (DEFAULT_SCROLL_HOUR - START_HOUR) * hourPx;

  /** Stable, and the jump to 06:00 runs once per mount — see the note in WeekCalendar. */
  const attachScroller = useCallback(
    (node: HTMLDivElement | null) => {
      scrollRef.current = node;
      boxRef(node);
      if (node && !didInitialScroll.current) {
        didInitialScroll.current = true;
        node.scrollTop = (DEFAULT_SCROLL_HOUR - START_HOUR) * HOUR_ROW_PX;
      }
    },
    [boxRef]
  );

  function toggleEarlyHours() {
    const next = !showEarlyHours;
    setShowEarlyHours(next);
    if (immersive) return;
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTo({ top: next ? 0 : defaultScrollTop, behavior: 'smooth' });
  }

  return (
    <section
      className={`relative bg-white dark:bg-slate-900 flex flex-col overflow-hidden ${
        immersive
          ? 'h-full w-full'
          : 'flex-1 border border-slate-200 dark:border-slate-800 rounded-2xl surface-2 lg:min-h-0'
      }`}
    >
      <EarlyHoursToggle expanded={showEarlyHours} onToggle={toggleEarlyHours} />

      <div
        ref={attachScroller}
        className={`flex-1 min-h-0 overflow-y-auto relative ${immersive ? '' : 'max-h-[calc(100dvh-14rem)] lg:max-h-none'}`}
      >
        <DndContext
          sensors={sensors}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="grid grid-cols-[1.75rem_48px_1fr] sm:grid-cols-[2.25rem_64px_1fr] relative">
            <PeriodColumn hours={hours} hourPx={hourPx} />
            <div className="border-r border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20">
              {hours.map((h) => (
                <div
                  key={h}
                  className={`flex items-center justify-center leading-none border-b border-slate-100 dark:border-slate-800/60 ${periodOfHour(h).band} text-[11px] font-extrabold text-slate-600 dark:text-slate-300 select-none`}
                  style={{ height: hourPx }}
                >
                  {h.toString().padStart(2, '0')}:00
                </div>
              ))}
            </div>

            <div className="relative">
              <div className="absolute inset-0 pointer-events-none">
                {hours.map((h) => (
                  <div
                    key={h}
                    className={`border-b border-slate-100 dark:border-slate-800/60 w-full ${periodOfHour(h).band}`}
                    style={{ height: hourPx }}
                  />
                ))}
              </div>

              <div
                ref={setNodeRef}
                className={`relative group transition-colors duration-150 ${
                  isOver ? 'bg-indigo-50/60 dark:bg-indigo-500/10' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/20'
                }`}
                style={{ height: totalGridHeight }}
                onDoubleClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const slot = slotFromGridOffset(e.clientY - rect.top, hourPx, visibleStartHour, stepMinutes);
                  onEmptySlotDoubleClick(dateStr, slot.startTime, slot.endTime);
                }}
              >
                {dayTasks.map((task) => {
                  const presentation = presentTask(task, lookups, dateStr);
                  return (
                    <TaskCard
                      key={task.id}
                      task={task}
                      dateStr={dateStr}
                      colorSource={presentation.colorSource}
                      heading={presentation.heading}
                      label={presentation.label}
                      session={presentation.session}
                      sessionSurplus={presentation.sessionSurplus}
                      milestone={presentation.milestone}
                      checklist={presentation.checklist}
                      sessionNumber={presentation.sessionNumber}
                      earning={presentation.earning}
                      isDragTarget={preview?.taskId === task.id && !preview.copy}
                      hourPx={hourPx}
                      startHour={visibleStartHour}
                      hideEarnings={hideEarnings}
                      status={presentation.status}
                      lane={lanes.get(task.id)}
                      onView={() => onTaskView(task, dateStr)}
                      onEdit={() => onTaskEdit(task.id, dateStr)}
                      onSetStatus={(status) => onTaskSetStatus(task.id, dateStr, status)}
                    />
                  );
                })}
                {preview?.dateStr === dateStr && (
                  <DragGhost preview={preview} hourPx={hourPx} startHour={visibleStartHour} />
                )}
                {dayTasks.length === 0 && (
                  <div className="absolute inset-0 flex items-center justify-center text-slate-300 dark:text-slate-700 text-xs pointer-events-none">
                    Chạm đúp để thêm task
                  </div>
                )}
              </div>
            </div>
          </div>
        </DndContext>
      </div>
    </section>
  );
}
