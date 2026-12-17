import { useMemo } from 'react';
import type { ClassSession, OccurrenceMark, SessionDrop, Task } from '@life-os/core';
import {
  buildClassTimeline,
  classKeyOf,
  classSessionLabel,
  computeTaskEarning,
  describeRecurrence,
  formatDateYYYYMMDD,
  parseLocalDate,
  planSessionDrops,
  timelineAround,
  VN_WEEKDAY_SHORT,
} from '@life-os/core';
import { Modal } from '../ui/Modal';
import { categoryDotColor } from '../../lib/categoryColor';
import { formatVnd } from '../../lib/money';
import { presentTask, type CalendarLookups } from '../../lib/taskPresentation';

/** Sessions of one row to move to one status — the roster batches by row so a whole class is one write per row. */
export interface StatusChange {
  taskId: string;
  dateStrs: string[];
}

interface CoursePanelProps {
  open: boolean;
  onClose: () => void;
  task: Task | null;
  /** Every task — the roster shows the whole class, not only the row that was clicked. */
  tasks: Task[];
  lookups: CalendarLookups;
  /** Masks every earning figure in the roster — for a screen someone else can see. */
  hideEarnings: boolean;
  onSetStatus: (changes: StatusChange[], status: OccurrenceMark) => void;
  /** Removes surplus sessions — a one-off is deleted, a series ended before the date. */
  onDropSessions: (drops: SessionDrop[]) => void;
}

/** "T2 06/07" — compact enough for a list of 14 without wrapping. */
function shortDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  const day = d.getDate().toString().padStart(2, '0');
  const month = (d.getMonth() + 1).toString().padStart(2, '0');
  return `${VN_WEEKDAY_SHORT[d.getDay()]} ${day}/${month}`;
}

function StatusToggle({
  icon,
  title,
  active,
  activeClass,
  onClick,
}: {
  icon: string;
  title: string;
  active: boolean;
  activeClass: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`w-6 h-6 shrink-0 rounded-md flex items-center justify-center text-[10px] transition-colors ${
        active
          ? activeClass
          : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700'
      }`}
    >
      <i className={`fa-solid ${icon}`} />
    </button>
  );
}

function SessionRow({
  session,
  label,
  isNext,
  isPast,
  amount,
  hideEarnings,
  onSetStatus,
}: {
  session: ClassSession;
  label: string | null;
  isNext: boolean;
  isPast: boolean;
  amount: number | null;
  hideEarnings: boolean;
  onSetStatus: (status: OccurrenceMark) => void;
}) {
  const done = session.status === 'done';
  const cancelled = session.status === 'cancelled';
  const covered = cancelled && session.covered;

  return (
    <div
      className={`flex items-center gap-2 px-2 py-1.5 rounded-lg transition-colors ${
        isNext ? 'bg-indigo-50 dark:bg-indigo-500/10 ring-1 ring-indigo-200 dark:ring-indigo-500/30' : ''
      } ${session.isSurplus && !cancelled ? 'bg-amber-50 dark:bg-amber-500/10' : ''} ${
        cancelled ? 'opacity-55' : ''
      } hover:bg-slate-50 dark:hover:bg-slate-800/60`}
    >
      <span
        className={`text-[11px] font-bold tabular-nums w-[68px] shrink-0 ${
          cancelled ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-300'
        }`}
      >
        {shortDate(session.dateStr)}
      </span>
      <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
        {session.startTime}
      </span>
      <span
        className={`text-[10px] font-medium flex-1 min-w-0 truncate ${
          session.isSurplus && !cancelled ? 'text-amber-700 dark:text-amber-400' : 'text-slate-400 dark:text-slate-500'
        }`}
      >
        {cancelled ? (covered ? `${label ?? 'Nghỉ'} · GV khác dạy` : 'Nghỉ') : (label ?? (isNext ? 'Tiếp theo' : ''))}
        {session.isSurplus && !cancelled ? ' · dư' : ''}
        {!session.fromSeries && !cancelled ? ' · lẻ' : ''}
      </span>
      {amount !== null && !cancelled && !hideEarnings && (
        <span className="text-[10px] font-bold tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
          {formatVnd(amount)}
        </span>
      )}
      {/*
        A session in the past that was never marked is the case worth nudging:
        it is exactly the gap between "dự kiến" and "thực tế".
      */}
      {isPast && session.status === 'upcoming' && (
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" title="Đã qua nhưng chưa đánh dấu" />
      )}
      <StatusToggle
        icon="fa-check"
        title={done ? (isPast ? 'Không diễn ra — đánh dấu nghỉ' : 'Bỏ đánh dấu đã xong') : 'Đánh dấu đã xong'}
        active={done}
        activeClass="bg-emerald-500 text-white"
        onClick={() => onSetStatus(done ? (isPast ? 'cancelled' : 'upcoming') : 'done')}
      />
      {cancelled ? (
        <button
          type="button"
          title={covered ? 'Bỏ đánh dấu nghỉ (giáo viên khác dạy) — trả buổi về như ban đầu' : 'Bỏ đánh dấu nghỉ — trả buổi về như ban đầu'}
          onClick={() => onSetStatus('upcoming')}
          className={`shrink-0 inline-flex items-center gap-1 h-6 px-2 rounded-md text-[10px] font-bold text-white ${
            covered ? 'bg-indigo-500 hover:bg-indigo-600' : 'bg-rose-500 hover:bg-rose-600'
          }`}
        >
          <i className="fa-solid fa-rotate-left text-[9px]" />
          Hoàn lại
        </button>
      ) : (
        <>
          <StatusToggle
            icon="fa-people-arrows"
            title="Nghỉ — mình bận, giáo viên khác dạy (giữ số buổi)"
            active={false}
            activeClass="bg-indigo-500 text-white"
            onClick={() => onSetStatus('covered')}
          />
          <StatusToggle
            icon="fa-xmark"
            title="Nghỉ — dời lịch (dồn số buổi lên)"
            active={false}
            activeClass="bg-rose-500 text-white"
            onClick={() => onSetStatus('cancelled')}
          />
        </>
      )}
    </div>
  );
}

/** Groups refs by row so each row is one write. */
function groupByRow(sessions: ClassSession[]): StatusChange[] {
  const byRow = new Map<string, string[]>();
  for (const s of sessions) {
    const dates = byRow.get(s.taskId) ?? [];
    dates.push(s.dateStr);
    byRow.set(s.taskId, dates);
  }
  return [...byRow].map(([taskId, dateStrs]) => ({ taskId, dateStrs }));
}

/**
 * A class seen as the course it is: every session in one list — the series,
 * the make-ups slipped in between, a continuation split off it — with what
 * happened to each and where it stands against the plan.
 *
 * The calendar answers "what is on Thursday". It cannot answer "how far into
 * Lớp A am I" — a 14-session course is spread over seven week views and, once
 * a make-up or a mid-course edit exists, over several rows. This is that
 * second question, and it is where a whole course gets marked up after a
 * week of teaching rather than one card at a time.
 */
export function CoursePanel({
  open,
  onClose,
  task,
  tasks,
  lookups,
  hideEarnings,
  onSetStatus,
  onDropSessions,
}: CoursePanelProps) {
  const todayStr = formatDateYYYYMMDD(new Date());

  const model = useMemo(() => {
    if (!task) return null;
    const key = classKeyOf(task);
    const timeline = key ? buildClassTimeline(tasks, key) : timelineAround(tasks, task);
    const { sessions, plannedFinalNumber, numbered, surplus } = timeline;

    const rowsById = new Map(tasks.map((t) => [t.id, t]));
    // Each row prices its own sessions — a make-up with its own amount, a
    // continuation under a new rate — so the roster asks per row, once.
    const earningByRow = new Map<string, number | null>();
    for (const s of sessions) {
      if (earningByRow.has(s.taskId)) continue;
      const row = rowsById.get(s.taskId);
      const job = row?.jobId ? lookups.jobsById.get(row.jobId) : undefined;
      const activity = row?.activityId ? lookups.activitiesById.get(row.activityId) : undefined;
      earningByRow.set(
        s.taskId,
        row && job && job.payModel !== 'none' && job.payModel !== 'monthly' ? computeTaskEarning(row, job, activity) : null
      );
    }

    const running = sessions.filter((s) => s.status !== 'cancelled');
    const doneSessions = running.filter((s) => s.status === 'done');
    const firstNumber = running.find((s) => s.number !== null)?.number ?? 1;
    const total = plannedFinalNumber !== null ? plannedFinalNumber - firstNumber + 1 : running.length;
    const next = running.find((s) => s.status === 'upcoming' && s.dateStr >= todayStr) ?? null;
    // The gap the amber dots mark: sessions already in the past that nobody
    // ever recorded. Catching all of them up is one button, not one tap each.
    const stale = running.filter((s) => s.status === 'upcoming' && s.dateStr < todayStr);
    const earned = doneSessions.reduce<number | null>((sum, s) => {
      const amount = earningByRow.get(s.taskId) ?? null;
      if (amount === null) return sum;
      return (sum ?? 0) + amount;
    }, null);

    return {
      sessions,
      numbered,
      plannedFinalNumber,
      surplus,
      earningByRow,
      doneCount: doneSessions.length,
      cancelledCount: sessions.length - running.length,
      total,
      remaining: plannedFinalNumber !== null ? Math.max(0, total - doneSessions.length) : null,
      nextKey: next ? `${next.taskId}@${next.dateStr}` : null,
      stale,
      earned,
      rowCount: new Set(sessions.map((s) => s.taskId)).size,
      presentation: presentTask(task, lookups, task.date),
    };
  }, [task, tasks, lookups, todayStr]);

  if (!task || !model) return null;

  const { sessions, presentation, surplus, stale } = model;
  const percent = model.total > 0 ? Math.round((model.doneCount / model.total) * 100) : 0;

  return (
    <Modal open={open} onClose={onClose} maxWidthClass="max-w-md" zIndexClass="z-40">
      <div className="p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <span
            className="w-3 h-3 rounded-full shrink-0 mt-1"
            style={{ backgroundColor: categoryDotColor(presentation.colorSource) }}
          />
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100 truncate">
              {presentation.heading}
            </h3>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">{presentation.path}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
          aria-label="Đóng"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors shrink-0"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3 space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Đã xong {model.doneCount}/{model.total} buổi
            </span>
            {model.remaining !== null && (
              <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                còn {model.remaining}
              </span>
            )}
          </div>
          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="meter-fill h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${Math.min(100, percent)}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[10px] font-semibold">
            <span className="text-slate-400 dark:text-slate-500 truncate">
              {task.isRecurring ? describeRecurrence(task) : 'Buổi lẻ'}
              {model.rowCount > 1 ? ` · ${model.rowCount} hàng gộp lại` : ''}
            </span>
            {model.cancelledCount > 0 && (
              <span className="text-rose-500 dark:text-rose-400 shrink-0">nghỉ {model.cancelledCount}</span>
            )}
          </div>
          {model.earned !== null && !hideEarnings && (
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-[11px]">
              <span className="font-semibold text-slate-500 dark:text-slate-400">Đã kiếm được</span>
              <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatVnd(model.earned)}
              </span>
            </div>
          )}
        </div>

        {surplus.length > 0 && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 space-y-1.5">
            <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 leading-relaxed">
              <i className="fa-solid fa-triangle-exclamation mr-1" />
              Lớp đang có <b>{surplus.length} buổi dư</b> so với kế hoạch (đến buổi {model.plannedFinalNumber}) — các
              dòng vàng bên dưới.
            </p>
            <button
              type="button"
              onClick={() => onDropSessions(planSessionDrops(sessions, surplus))}
              className="px-2.5 py-1 rounded-md btn-warn text-[11px] font-bold transition-colors"
            >
              Bỏ cả {surplus.length} buổi dư
            </button>
          </div>
        )}

        {stale.length > 0 && (
          <button
            type="button"
            onClick={() => onSetStatus(groupByRow(stale), 'done')}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/20 transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              <i className="fa-solid fa-check-double text-amber-600 dark:text-amber-400 text-xs shrink-0" />
              <span className="text-xs font-bold text-amber-800 dark:text-amber-300 truncate">
                Đánh dấu {stale.length} buổi đã qua là đã xong
              </span>
            </span>
            <i className="fa-solid fa-chevron-right text-[9px] text-amber-500 shrink-0" />
          </button>
        )}

        <div className="max-h-[320px] overflow-y-auto -mx-1 px-1 space-y-0.5">
          {sessions.map((session) => {
            const key = `${session.taskId}@${session.dateStr}`;
            return (
              <SessionRow
                key={key}
                session={session}
                label={model.numbered ? classSessionLabel(session, model.plannedFinalNumber) : null}
                isNext={key === model.nextKey}
                isPast={session.dateStr < todayStr}
                amount={model.earningByRow.get(session.taskId) ?? null}
                hideEarnings={hideEarnings}
                onSetStatus={(status) => onSetStatus([{ taskId: session.taskId, dateStrs: [session.dateStr] }], status)}
              />
            );
          })}
        </div>

        <p className="text-[10px] text-slate-400 dark:text-slate-500 leading-relaxed">
          Buổi đánh dấu nghỉ không tính tiền và không tiêu một suất — khoá vẫn chạy đủ số buổi, chỉ kết thúc muộn hơn.
          Buổi dư là buổi vượt quá kế hoạch (thường do chèn thêm buổi bù); bỏ đi thì chuỗi được cắt ở đó, số buổi kế
          hoạch giữ nguyên.
        </p>
      </div>
    </Modal>
  );
}
