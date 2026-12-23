import { useDraggable } from '@dnd-kit/core';
import type { MilestoneKind, OccurrenceStatus, SessionChecklist, Task } from '@life-os/core';
import { isCoveredOccurrence, MILESTONE_LABEL, milestoneTitle, sessionHasEnded } from '@life-os/core';
import type { Lane } from '../../lib/calendarLanes';
import { minutesToOffsetPx, spanToHeightPx } from '../../lib/dragTime';
import { START_HOUR } from '../../lib/constants';
import { categoryCardAppearance, categoryDotColor, type ColorSource } from '../../lib/categoryColor';
import { formatVndCompact } from '../../lib/money';
import type { CalendarDragData } from './useCalendarDrag';

interface TaskCardProps {
  task: Task;
  dateStr: string;
  /** The mục (or danh mục) this card takes its colour and heading from. */
  colorSource: ColorSource;
  /** Big text: the mục — "MindX", "Gym". */
  heading: string;
  /** Supporting text: mục con and/or the task's own title. */
  label: string;
  /** "Buổi 3/14" for a numbered course, null otherwise. */
  session: string | null;
  /** This session lies past what its class was planned for — the badge turns amber so the extra is seen where it sits. */
  sessionSurplus?: boolean;
  /** Checkpoint or demo. These break the card out of its mục's colour on purpose — see the badge below. */
  milestone?: MilestoneKind | null;
  /** The chores this session owes its class; an unfinished one shows a counter on the card. */
  checklist?: SessionChecklist;
  /** Which session of the class this is — only for the milestone badge's tooltip. */
  sessionNumber?: number | null;
  /** Money this session is worth, or null when it is not paid work. */
  earning: number | null;
  /** True while the earnings-privacy toggle is on — shows a mask in its place instead. */
  hideEarnings?: boolean;
  /** True while this exact card is the one being dragged — it dims so the ghost reads as the real target. */
  isDragTarget: boolean;
  /** On-screen height of one hour — shrinks in full-screen mode, so it cannot be read off a constant. */
  hourPx: number;
  /** The grid's own floor — 0 normally, or later while the immersive grid hides 00h–06h. */
  startHour?: number;
  /** Whether this date was taught, called off, or is still ahead. */
  status: OccurrenceStatus;
  /** Its place among cards sharing these hours (see `assignLanes`); absent or `count` 1 means full width. */
  lane?: Lane;
  onView: () => void;
  onEdit: () => void;
  /** Records the outcome of this one session. Passing the current status again clears it back to "sắp tới". */
  onSetStatus: (status: OccurrenceStatus) => void;
}

/** One of the two outcome toggles in a card's footer. Inherits the card's colour via `bg-current`. */
function StatusButton({
  icon,
  title,
  active,
  onClick,
}: {
  icon: string;
  title: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      // The card itself is a drag handle; without this the press would start a
      // drag and the click would open the detail modal.
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`w-5 h-5 -my-0.5 shrink-0 rounded-md flex items-center justify-center text-[9px] transition-colors ${
        active ? 'bg-current/30' : 'bg-current/10 hover:bg-current/25'
      }`}
    >
      <i className={`fa-solid ${icon}`} />
    </button>
  );
}

export function TaskCard({
  task,
  dateStr,
  colorSource,
  heading,
  label,
  session,
  sessionSurplus = false,
  milestone = null,
  checklist,
  sessionNumber = null,
  earning,
  hideEarnings = false,
  isDragTarget,
  hourPx,
  startHour = START_HOUR,
  status,
  lane,
  onView,
  onEdit,
  onSetStatus,
}: TaskCardProps) {
  const appearance = categoryCardAppearance(colorSource);
  const topOffset = minutesToOffsetPx(task.startTime, hourPx, startHour);
  const heightValue = spanToHeightPx(task.startTime, task.endTime, hourPx);
  // Cards sharing hours split the column between them, inside the same 6px
  // gutter a lone card keeps; the split is inline because Tailwind cannot
  // know the lane count ahead of time.
  const shared = lane !== undefined && lane.count > 1;
  const laneStyle = shared
    ? {
        left: `calc(0.375rem + ${lane.index} * (100% - 0.75rem) / ${lane.count})`,
        width: `calc((100% - 0.75rem) / ${lane.count} - 2px)`,
      }
    : undefined;

  const moveData: CalendarDragData = { kind: 'move', task, dateStr };
  const resizeData: CalendarDragData = { kind: 'resize', task, dateStr };

  const move = useDraggable({ id: `move::${task.id}::${dateStr}`, data: moveData });
  const resize = useDraggable({ id: `resize::${task.id}::${dateStr}`, data: resizeData });

  const isDragging = move.isDragging || resize.isDragging;
  const resizeListeners = resize.listeners ?? {};
  // Short blocks can't fit the footer row; hide it rather than let it overflow.
  const isCompact = heightValue < 56;
  // Squeezed full-screen rows can put a whole session in ~20px. At that size
  // only one line survives, and the name is the line worth keeping — the time
  // is already readable from where the block sits against the hour ruler.
  const isTiny = heightValue < 30;
  const isCancelled = status === 'cancelled';
  const isCovered = isCancelled && isCoveredOccurrence(task, dateStr);
  const isDone = status === 'done';
  // An ended session is done by itself, so un-ticking it can only mean it never happened.
  const hasEnded = sessionHasEnded(task, dateStr);
  /*
    A milestone is marked with an outline rather than the usual `ring`, because
    the card already spends its ring on hover — a ring here would vanish under
    the pointer, exactly when the session is being looked at. The outline sits
    outside the card's own colour too, so "quan trọng" reads at a glance
    without repainting the mục the session belongs to.

    A called-off session is not marked: a checkpoint nobody sat is not
    something to be drawn to.
  */
  const milestoneOutline =
    isCancelled || !milestone
      ? ''
      : milestone === 'demo'
        ? 'outline outline-2 outline-offset-1 outline-rose-500 dark:outline-rose-400'
        : 'outline outline-2 outline-offset-1 outline-amber-500 dark:outline-amber-400';
  // A strip of its own, not a badge in the heading row: that row already carries
  // "buổi N", "bù" and the recurring icon, and stacking CP/DEMO text in there too
  // was squeezing the mục name down to nothing. Only shown where a card has the
  // ~14px for it — a tiny block keeps the outline above as its only marker.
  const showMilestoneStrip = milestone && !isCancelled && !isTiny;
  const milestoneStripClass =
    milestone === 'demo'
      ? 'bg-rose-500 text-white'
      : 'bg-amber-400 text-amber-950';

  return (
    <div
      ref={move.setNodeRef}
      {...move.listeners}
      {...move.attributes}
      title={`${heading}${label ? ` — ${label}` : ''}\n${task.startTime} - ${task.endTime}`}
      className={`absolute ${shared ? '' : 'left-1.5 right-1.5'} ${isTiny ? 'px-1.5 py-0.5 rounded-lg' : 'p-2 rounded-xl'} border-l-4 task-card cursor-grab active:cursor-grabbing flex flex-col justify-between overflow-hidden group select-none touch-none ${appearance.className} ${
        isDragging
          ? // No hover transition while dragging: dnd-kit drives `transform` every
            // pointer move, and animating it would make the card lag the cursor.
            'z-30 !shadow-2xl opacity-40 !transition-none'
          : 'hover:z-20 hover:-translate-y-0.5 hover:ring-2 hover:ring-current/30 active:-translate-y-0'
      } ${milestoneOutline} ${isDragTarget && !isDragging ? 'opacity-40' : ''} ${
        // A cancelled session stays legible but visibly struck from the plan;
        // a finished one recedes so the eye lands on what is still ahead.
        isCancelled ? 'opacity-55 saturate-50' : isDone ? 'opacity-80' : ''
      }`}
      style={{
        top: topOffset + 2,
        height: Math.max(heightValue - 4, 20),
        transform: move.transform ? `translate3d(${move.transform.x}px, ${move.transform.y}px, 0)` : undefined,
        // The shadow a raised card casts is its own colour, not grey — so a
        // hovered lesson lifts in the hue it already wears on the grid.
        ['--card-glow' as string]: `${categoryDotColor(colorSource)}80`,
        ...laneStyle,
        ...appearance.style,
      }}
      onClick={(e) => {
        e.stopPropagation();
        onView();
      }}
    >
      <div className="min-w-0">
        {showMilestoneStrip && (
          <div
            className={`-mx-2 -mt-2 mb-1 px-2 py-0.5 flex items-center gap-1 text-[8px] font-black uppercase tracking-wide leading-none ${milestoneStripClass}`}
            title={milestoneTitle(milestone, sessionNumber)}
          >
            <i className="fa-solid fa-flag" />
            {milestone === 'demo' ? MILESTONE_LABEL.demo : `${MILESTONE_LABEL.checkpoint} — buổi ${sessionNumber ?? ''}`}
          </div>
        )}
        <div className="flex items-center justify-between gap-1">
          <h4 className={`text-xs font-extrabold truncate leading-tight text-slate-900 dark:text-slate-50 ${isCancelled ? 'line-through' : ''}`}>
            {heading}
          </h4>
          <span className="flex items-center gap-1 shrink-0">
            {isDone && (
              <i className="fa-solid fa-circle-check text-[10px]" title="Đã xong" />
            )}
            {isCancelled && (
              <span
                className="text-[8px] font-black uppercase px-1 py-px rounded bg-current/20 leading-none"
                title={isCovered ? 'Nghỉ — giáo viên khác dạy thay, giữ nguyên số buổi' : 'Buổi này đã nghỉ'}
              >
                {isCovered ? 'GV khác' : 'Nghỉ'}
              </span>
            )}
            {session && (
              <span
                className={`text-[8px] font-black uppercase px-1 py-px rounded leading-none tabular-nums ${
                  sessionSurplus ? 'bg-amber-400 text-amber-950 ring-1 ring-amber-500' : 'bg-current/15'
                }`}
                title={sessionSurplus ? `${session} — buổi dư, quá số buổi của lớp` : session}
              >
                {session.replace('Buổi ', 'B')}
                {sessionSurplus ? ' dư' : ''}
              </span>
            )}
            {task.isMakeup && (
              <span
                className="text-[8px] font-black uppercase px-1 py-px rounded bg-current/15 leading-none"
                title="Buổi dạy bù / phát sinh"
              >
                Bù
              </span>
            )}
            {task.isJudge && (
              <span className="text-[8px] font-black uppercase px-1 py-px rounded bg-current/15 leading-none" title="Buổi làm giám khảo">
                Judge
              </span>
            )}
            {task.isRecurring && (
              <i className="fa-solid fa-arrows-rotate text-[10px] opacity-80" title="Task lặp lại" />
            )}
          </span>
        </div>
        {label && !isCompact && <p className="text-[9px] font-semibold text-slate-700 dark:text-slate-200 truncate leading-tight">{label}</p>}
        {!isTiny && (
          <p className="text-[9px] font-semibold text-slate-700 dark:text-slate-200 mt-0.5 flex items-center justify-between gap-1">
            <span className="truncate">
              {task.startTime} - {task.endTime}
            </span>
            {/*
              The class's chores, counted on the card itself. Kept out of the
              badge row above because that row answers "what is this session",
              while this answers "what do I still owe for it" — and because an
              unfinished count only earns attention once the hour is over,
              which is where the eye already is.
            */}
            {checklist && checklist.total > 0 && (
              <span
                className={`shrink-0 tabular-nums font-extrabold px-1 py-px rounded leading-none ${
                  checklist.hasOutstanding ? 'bg-amber-400 text-amber-950' : 'bg-current/15'
                }`}
                title={
                  checklist.hasOutstanding
                    ? `Còn thiếu: ${checklist.items
                        .filter((i) => !i.done)
                        .map((i) => i.text)
                        .join(', ')}`
                    : 'Đã xong mọi việc của buổi này'
                }
              >
                <i className={`fa-solid ${checklist.hasOutstanding ? 'fa-list-check' : 'fa-check'} mr-0.5`} />
                {checklist.doneCount}/{checklist.total}
              </span>
            )}
            {earning !== null && earning > 0 && !hideEarnings && (
              <span className="font-extrabold shrink-0 tabular-nums">{formatVndCompact(earning)}</span>
            )}
          </p>
        )}
      </div>

      {!isCompact && (
        <div
          className={`flex items-center justify-end gap-1 mt-1 pt-1 border-t border-black/5 dark:border-white/10 transition-all duration-150 ease-out ${
            isCancelled ? '' : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
          }`}
        >
          {isCancelled && (
            <button
              type="button"
              title="Buổi này không còn nghỉ nữa — trả về như ban đầu"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onSetStatus('upcoming');
              }}
              className="mr-auto text-[10px] font-bold shrink-0 px-1.5 py-0.5 -my-0.5 rounded-md bg-current/10 hover:bg-current/25 transition-colors"
            >
              <i className="fa-solid fa-rotate-left text-[8px] mr-1" />
              Hoàn lại
            </button>
          )}
          {/*
            One tap, right on the card. Behind a modal these would go unused,
            and a status nobody records is worse than no status at all —
            "Dự kiến" and "Thực tế" would silently drift apart.
          */}
          <StatusButton
            icon="fa-check"
            title={isDone ? (hasEnded ? 'Không diễn ra — đánh dấu nghỉ' : 'Bỏ đánh dấu đã xong') : 'Đánh dấu đã xong'}
            active={isDone}
            onClick={() => onSetStatus(isDone ? (hasEnded ? 'cancelled' : 'upcoming') : 'done')}
          />
          <StatusButton
            icon="fa-xmark"
            title={isCancelled ? 'Bỏ đánh dấu nghỉ' : 'Đánh dấu buổi này nghỉ'}
            active={isCancelled}
            onClick={() => onSetStatus(isCancelled ? 'upcoming' : 'cancelled')}
          />
          <span
            className="text-[10px] font-bold shrink-0 px-1.5 py-0.5 -my-0.5 rounded-md bg-current/10 hover:bg-current/25 cursor-pointer transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
          >
            Sửa <i className="fa-solid fa-pencil text-[8px]" />
          </span>
        </div>
      )}

      {/*
        Bottom-edge resize grip. It is its own draggable so dnd-kit reports a
        `resize` intent instead of moving the card, and it swallows the click so
        finishing a resize doesn't also open the detail modal.

        Dropped entirely on a tiny block: a 10px grip on a 20px card would claim
        half its surface, turning most attempts to *move* the session into a
        resize instead.
      */}
      {!isTiny && (
      <div
        ref={resize.setNodeRef}
        {...resize.attributes}
        {...resizeListeners}
        onPointerDown={(e) => {
          // This grip lives inside the card, whose own listener would otherwise
          // also fire and start a *move* on the same gesture.
          e.stopPropagation();
          resizeListeners.onPointerDown?.(e);
        }}
        onClick={(e) => e.stopPropagation()}
        title="Kéo để đổi thời lượng"
        className="absolute bottom-0 left-0 right-0 h-2.5 cursor-ns-resize touch-none flex items-end justify-center pb-0.5 group/grip"
      >
        <span
          className={`h-1 w-8 max-w-[60%] rounded-full bg-current transition-all duration-150 ${
            resize.isDragging
              ? 'opacity-80 w-12'
              : // The grip fades in with the card, then lights up on its own hover so
                // it is obvious which gesture the bottom edge is offering.
                'opacity-0 group-hover:opacity-40 group-hover/grip:!opacity-90 group-hover/grip:w-12'
          }`}
        />
      </div>
      )}
    </div>
  );
}
