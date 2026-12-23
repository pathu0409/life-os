import { DndContext, useDroppable } from '@dnd-kit/core';
import { periodOfHour } from '../../lib/dayPeriods';
import { PeriodColumn } from './PeriodColumn';
import type { MilestoneKind, OccurrenceStatus, Task } from '@life-os/core';
import {
  addDays,
  formatDateYYYYMMDD,
  getTasksActiveOnDate,
  MILESTONE_LABEL,
  parseLocalDate as parseWeekDate,
} from '@life-os/core';
import { useCallback, useMemo, useRef, useState } from 'react';
import { assignLanes } from '../../lib/calendarLanes';
import {
  DEFAULT_SCROLL_HOUR,
  END_HOUR,
  HOUR_ROW_PX,
  SLOT_STEP_MINUTES,
  START_HOUR,
  shortDayName,
} from '../../lib/constants';
import { slotFromGridOffset, type TimeSpan } from '../../lib/dragTime';
import { isTaskVisible, presentTask, type CalendarLookups } from '../../lib/taskPresentation';
import { DragGhost } from './DragGhost';
import { EarlyHoursToggle } from './EarlyHoursToggle';
import { TaskCard } from './TaskCard';
import { useCalendarDrag, type DragCommit, type DragPreview } from './useCalendarDrag';
import { useFitHourHeight } from './useFitHourHeight';

interface WeekCalendarProps {
  monday: Date;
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

/** One milestone falling inside the week on screen. */
interface WeekMilestone {
  dateStr: string;
  kind: MilestoneKind;
  /** The lớp it belongs to — the name carrying the curriculum code. */
  label: string;
  sessionNumber: number | null;
}

interface WeekDayColumnProps {
  dateStr: string;
  dayTasks: Task[];
  lookups: CalendarLookups;
  preview: DragPreview | null;
  hourPx: number;
  /** The grid's own floor — 0 normally, or later while the grid hides 00h–06h. */
  startHour: number;
  /** How many hour bands the grid renders — the column's height depends on it directly. */
  rowsCount: number;
  /** Quarter-hour click-to-create snapping instead of the default half hour. */
  hideEarnings: boolean;
  onEmptySlotDoubleClick: (dateStr: string, startTime: string, endTime: string) => void;
  onTaskView: (task: Task, dateStr: string) => void;
  onTaskEdit: (taskId: string, dateStr: string) => void;
  /** True while the pointer is anywhere in this day — its column and its header light up together. */
  isHovered: boolean;
  /** This column is today, and the user has asked for today to stand out. */
  isToday: boolean;
  onHoverChange: (dateStr: string | null) => void;
  onTaskSetStatus: (taskId: string, dateStr: string, status: OccurrenceStatus) => void;
}

function WeekDayColumn({
  dateStr,
  dayTasks,
  lookups,
  preview,
  hourPx,
  startHour,
  rowsCount,
  hideEarnings,
  onEmptySlotDoubleClick,
  onTaskView,
  onTaskEdit,
  isHovered,
  isToday,
  onHoverChange,
  onTaskSetStatus,
}: WeekDayColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: dateStr });
  const showsGhost = preview?.dateStr === dateStr;
  // The slot a double-click would create — its pixel top and the times it means
  // — tracked only while this column is hovered.
  const [hint, setHint] = useState<(TimeSpan & { top: number }) | null>(null);
  const lanes = useMemo(() => assignLanes(dayTasks), [dayTasks]);
  const stepMinutes = SLOT_STEP_MINUTES;
  const stepPx = (hourPx / 60) * stepMinutes;

  return (
    <div
      ref={setNodeRef}
      onMouseEnter={() => onHoverChange(dateStr)}
      onMouseLeave={() => {
        onHoverChange(null);
        setHint(null);
      }}
      onMouseMove={(e) => {
        // Only over bare grid: `target` is a card whenever the pointer is on
        // one, and offering "add here" on top of an existing task is noise.
        if (isOver || showsGhost || e.target !== e.currentTarget) {
          setHint(null);
          return;
        }
        const rect = e.currentTarget.getBoundingClientRect();
        const offsetY = e.clientY - rect.top;
        // Snap to the same step the click itself would use, so the hint is a
        // preview of the slot rather than a dot following the cursor. The
        // times come from the very function the double-click calls, so the
        // label cannot promise a slot different from the one it creates.
        setHint({
          ...slotFromGridOffset(offsetY, hourPx, startHour, stepMinutes),
          top: Math.floor(offsetY / stepPx) * stepPx,
        });
      }}
      className={`col-span-1 relative border-r border-slate-100 dark:border-slate-800/60 h-full group last:border-r-0 transition-colors duration-150 ${
        // Drop target first, then hover, then today: each is more immediate
        // than the one below it, and today is a standing tint the other two
        // are allowed to paint over while they last.
        isOver
          ? 'bg-indigo-50/60 dark:bg-indigo-500/10'
          : isHovered
            ? 'bg-slate-50/80 dark:bg-slate-800/25'
            : isToday
              ? 'bg-indigo-500/[0.13] dark:bg-indigo-400/[0.16] ring-2 ring-inset ring-indigo-400/60 dark:ring-indigo-400/45'
              : ''
      }`}
      style={{ height: hourPx * rowsCount }}
      onDoubleClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const slot = slotFromGridOffset(e.clientY - rect.top, hourPx, startHour, stepMinutes);
        onEmptySlotDoubleClick(dateStr, slot.startTime, slot.endTime);
      }}
    >
      {/*
        "Bấm đúp để thêm" is otherwise invisible: an empty grid gives no sign
        it is clickable at all. This shows the slot that would be created,
        under the cards so it never covers one.
      */}
      {hint !== null && (
        <div
          className="absolute left-1.5 right-1.5 rounded-lg border border-dashed border-indigo-300 dark:border-indigo-500/50 bg-indigo-50/40 dark:bg-indigo-500/5 pointer-events-none flex flex-col items-center justify-center gap-0.5 z-0"
          style={{ top: hint.top + 2, height: hourPx - 4 }}
        >
          {/*
            The slot's own hours, spelled out on the spot. Reading them off the
            gutter on the far left meant looking away from the cursor and back
            — and by then the pointer had usually moved to another half hour.
          */}
          <span className="px-1.5 py-0.5 rounded-md bg-indigo-500 text-white text-[10px] font-extrabold tabular-nums whitespace-nowrap shadow-sm">
            {hint.startTime}–{hint.endTime}
          </span>
          {hourPx >= 44 && (
            <span className="text-[9px] font-bold text-indigo-400 dark:text-indigo-500/80 whitespace-nowrap">
              <i className="fa-solid fa-plus mr-1 text-[8px]" />
              Bấm đúp
            </span>
          )}
        </div>
      )}

      {dayTasks.map((task) => {
        const presentation = presentTask(task, lookups, dateStr);
        return (
          <TaskCard
            key={`${task.id}-${dateStr}`}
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
            // A move can drag a card out of its own column: dim the original wherever it sits.
            isDragTarget={preview?.taskId === task.id && !preview.copy}
            hourPx={hourPx}
            startHour={startHour}
            hideEarnings={hideEarnings}
            status={presentation.status}
            lane={lanes.get(task.id)}
            onView={() => onTaskView(task, dateStr)}
            onEdit={() => onTaskEdit(task.id, dateStr)}
            onSetStatus={(status) => onTaskSetStatus(task.id, dateStr, status)}
          />
        );
      })}
      {showsGhost && preview && <DragGhost preview={preview} hourPx={hourPx} startHour={startHour} />}
    </div>
  );
}

export function WeekCalendar({
  monday,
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
}: WeekCalendarProps) {
  const todayStr = formatDateYYYYMMDD(new Date());

  const scrollRef = useRef<HTMLDivElement>(null);
  const didInitialScroll = useRef(false);
  const [showEarlyHours, setShowEarlyHours] = useState(false);
  // Header and column live in two separate grids, so the cross-highlight can't
  // be done with a CSS `group` — one shared piece of state links them.
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  /*
    Outside full screen, 00h–06h is still rendered — the toggle only scrolls
    to it, since the whole day already scrolls and nothing is gained by
    unmounting rows nobody has to scroll past to find them anyway.

    Inside full screen there is no scroll: the grid is sized to fit the
    screen exactly, so "hidden" has to mean not rendered at all — which is
    also the point of hiding them there, since 18 hours in the same box get
    noticeably taller, more readable rows than 24 do.
  */
  const visibleStartHour = immersive && !showEarlyHours ? DEFAULT_SCROLL_HOUR : START_HOUR;
  const hours = useMemo(
    () => Array.from({ length: END_HOUR - visibleStartHour + 1 }, (_, i) => visibleStartHour + i),
    [visibleStartHour]
  );
  const earlyHoursHiddenBoundary = `${DEFAULT_SCROLL_HOUR.toString().padStart(2, '0')}:00`;

  const { boxRef, reserveRef, hourPx } = useFitHourHeight(immersive, hours.length);
  const { sensors, preview, handleDragMove, handleDragEnd, handleDragCancel } = useCalendarDrag({
    tasks,
    hourPx,
    startHour: visibleStartHour,
    onCommit: onDragCommit,
  });

  const defaultScrollTop = (DEFAULT_SCROLL_HOUR - START_HOUR) * hourPx;

  function toggleEarlyHours() {
    const next = !showEarlyHours;
    setShowEarlyHours(next);
    // Full screen has nothing to scroll — hours are added or removed instead.
    if (immersive) return;
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTo({ top: next ? 0 : defaultScrollTop, behavior: 'smooth' });
  }

  /*
    A checkpoint is worth preparing for before the day arrives, and the card
    carrying it may well be scrolled out of sight — the grid opens at 06:00 and
    a demo at 19:30 is below the fold. So the week states its own milestones up
    front, where they cannot be missed by not scrolling.
  */
  const weekMilestones = useMemo(() => {
    const found: WeekMilestone[] = [];
    for (let i = 0; i < 7; i++) {
      const dateStr = formatDateYYYYMMDD(addDays(monday, i));
      for (const task of getTasksActiveOnDate(tasks, dateStr)) {
        if (!isTaskVisible(task, activeFilters)) continue;
        const presentation = presentTask(task, lookups, dateStr);
        // A called-off session is nothing to prepare for.
        if (!presentation.milestone || presentation.status === 'cancelled') continue;
        found.push({
          dateStr,
          kind: presentation.milestone,
          label: presentation.label || presentation.heading,
          sessionNumber: presentation.sessionNumber,
        });
      }
    }
    return found;
  }, [monday, tasks, lookups, activeFilters]);

  /*
    Stable identity, and the jump to 06:00 happens once per mount.

    Both halves matter. A ref callback rebuilt every render is detached and
    re-attached by React every render, so an unguarded `scrollTop =` inside it
    fires every render too — and since hovering a day column sets state here,
    the grid snapped back to 06:00 the moment the pointer moved. Scrolling
    looked broken when in fact it was being undone.
  */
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

  return (
    <section
      className={`relative bg-white dark:bg-slate-900 flex flex-col overflow-hidden ${
        immersive
          ? 'h-full w-full'
          : 'flex-1 border border-slate-200 dark:border-slate-800 rounded-2xl surface-2 lg:min-h-0'
      }`}
    >
      {weekMilestones.length > 0 && (
        <div className="shrink-0 flex items-center gap-2 flex-wrap px-3 py-2 border-b border-amber-200/70 dark:border-amber-500/25 bg-amber-50/80 dark:bg-amber-500/10">
          <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 shrink-0">
            <i className="fa-solid fa-flag" />
            Buổi quan trọng tuần này
          </span>
          {weekMilestones.map((m) => (
            <span
              key={`${m.dateStr}-${m.label}-${m.kind}`}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                m.kind === 'demo'
                  ? 'bg-rose-500 text-white'
                  : 'bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300 ring-1 ring-amber-400/70'
              }`}
              title={m.sessionNumber === null ? undefined : `Buổi ${m.sessionNumber}`}
            >
              <span className="font-black uppercase">{shortDayName(parseWeekDate(m.dateStr))}</span>
              <span className="truncate max-w-[10rem]">{m.label}</span>
              <span className="opacity-80">· {MILESTONE_LABEL[m.kind]}</span>
            </span>
          ))}
        </div>
      )}

      {/*
        The header lives INSIDE the scrolling element on purpose. As a sibling
        above it, the header spanned the full width while the grid below lost
        the scrollbar's width — so all eight columns drifted left of their own
        headings, more and more toward Chủ Nhật. Sharing one scroll box makes
        both grids exactly as wide as each other, and `sticky` finally has a
        scroll container to stick to.
      */}
      <div
        ref={attachScroller}
        className={`flex-1 min-h-0 overflow-y-auto relative ${immersive ? '' : 'max-h-[calc(100dvh-16rem)] lg:max-h-none'}`}
      >
        <div
          ref={reserveRef}
          className="grid grid-cols-[2.5rem_repeat(8,minmax(0,1fr))] border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/95 backdrop-blur text-center sticky top-0 z-20"
        >
          {/* Inside the sticky header: it is covered by the header otherwise (same z-index, later in the DOM), and `top-full` follows the header's real height. */}
          <EarlyHoursToggle expanded={showEarlyHours} onToggle={toggleEarlyHours} className="top-full mt-2" />
          <div className="border-r border-slate-300 dark:border-slate-600 bg-slate-200/40 dark:bg-slate-800/40" />
          <div className="p-3 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-center items-center bg-slate-200/50 dark:bg-slate-800">
            <span className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300 uppercase">Mốc Giờ</span>
          </div>
          <div className="grid grid-cols-7 col-span-7">
            {Array.from({ length: 7 }, (_, i) => {
              const day = addDays(monday, i);
              const dayStr = formatDateYYYYMMDD(day);
              const isToday = dayStr === todayStr;
              const isHovered = hoveredDate === dayStr;
              return (
                <div
                  key={dayStr}
                  onMouseEnter={() => setHoveredDate(dayStr)}
                  onMouseLeave={() => setHoveredDate(null)}
                  className={`p-3 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-center items-center last:border-r-0 transition-colors duration-150 ${
                    isToday
                      ? isHovered
                        ? 'bg-indigo-300/60 dark:bg-indigo-500/35 shadow-[inset_0_3px_0_0_rgb(79_70_229)]'
                        : 'bg-indigo-200/60 dark:bg-indigo-500/25 shadow-[inset_0_3px_0_0_rgb(79_70_229)]'
                      : isHovered
                        ? 'bg-slate-100/80 dark:bg-slate-800/70'
                        : ''
                  }`}
                >
                  <span
                    className={`text-xs font-extrabold uppercase transition-colors ${
                      isToday
                        ? 'text-indigo-700 dark:text-indigo-300'
                        : isHovered
                          ? 'text-slate-800 dark:text-white'
                          : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {shortDayName(day)}
                  </span>
                  <span
                    className={`text-sm font-extrabold mt-1.5 transition-all duration-150 ${
                      isToday
                        ? `w-8 h-8 bg-gradient-to-br from-indigo-500 to-indigo-700 text-white rounded-full ring-4 ring-indigo-500/25 flex items-center justify-center shadow-[0_4px_12px_-4px_rgb(79_70_229/0.75)] ${
                            isHovered ? 'scale-110' : ''
                          }`
                        : isHovered
                          ? 'text-slate-900 dark:text-white scale-110'
                          : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {day.getDate()}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <DndContext
          sensors={sensors}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="grid grid-cols-[2.5rem_repeat(8,minmax(0,1fr))] relative">
            <PeriodColumn hours={hours} hourPx={hourPx} />
            <div className="col-span-1 border-r-2 border-slate-300 dark:border-slate-600 bg-slate-200/50 dark:bg-slate-800/50">
              {hours.map((h) => (
                <div
                  key={h}
                  style={{ height: hourPx }}
                  className={`flex items-center justify-center leading-none border-b border-slate-100 dark:border-slate-800/60 ${periodOfHour(h).band} text-[11px] font-extrabold text-slate-600 dark:text-slate-300 select-none tabular-nums`}
                >
                  {h.toString().padStart(2, '0')}:00
                </div>
              ))}
            </div>

            <div className="col-span-7 relative">
              <div className="absolute inset-0 pointer-events-none">
                {hours.map((h) => (
                  <div
                    key={h}
                    style={{ height: hourPx }}
                    className={`border-b border-slate-100 dark:border-slate-800/60 w-full ${periodOfHour(h).band}`}
                  />
                ))}
              </div>

              <div className="grid grid-cols-7 h-full relative">
                {Array.from({ length: 7 }, (_, i) => {
                  const day = addDays(monday, i);
                  const dateStr = formatDateYYYYMMDD(day);
                  let dayTasks = getTasksActiveOnDate(tasks, dateStr).filter((t) => isTaskVisible(t, activeFilters));
                  // Full screen with 00h–06h hidden does not render those rows at
                  // all, so a task sitting in them would float with nothing to
                  // measure its position against — leave it out rather than draw
                  // it in the wrong place.
                  if (visibleStartHour > START_HOUR) {
                    dayTasks = dayTasks.filter((t) => t.startTime >= earlyHoursHiddenBoundary);
                  }

                  return (
                    <WeekDayColumn
                      key={dateStr}
                      dateStr={dateStr}
                      dayTasks={dayTasks}
                      lookups={lookups}
                      preview={preview}
                      hourPx={hourPx}
                      startHour={visibleStartHour}
                      rowsCount={hours.length}
                      hideEarnings={hideEarnings}
                      onEmptySlotDoubleClick={onEmptySlotDoubleClick}
                      onTaskView={onTaskView}
                      onTaskEdit={onTaskEdit}
                      isHovered={hoveredDate === dateStr}
                      isToday={dateStr === todayStr}
                      onHoverChange={setHoveredDate}
                      onTaskSetStatus={onTaskSetStatus}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </DndContext>
      </div>
    </section>
  );
}