import type { OccurrenceStatus, Task } from '../types';
import { diffInDays } from './dateUtils';
import { isCoveredOccurrence, listOccurrences } from './recurrence';

/**
 * What "the same class" means: one Mục con under one Mục. A task with no Mục
 * has no class, so nothing here applies to it.
 */
export interface ClassKey {
  jobId: string;
  activityId: string | null;
}

export function classKeyOf(task: Pick<Task, 'jobId' | 'activityId'>): ClassKey | null {
  if (task.jobId === null) return null;
  return { jobId: task.jobId, activityId: task.activityId };
}

export function sameClass(a: Pick<Task, 'jobId' | 'activityId'>, key: ClassKey): boolean {
  return a.jobId === key.jobId && a.activityId === key.activityId;
}

/** Points at one session of one row — the unit a drop or a status change works on. */
export interface SessionRef {
  taskId: string;
  dateStr: string;
}

/** One session of a class as the class sees it, whichever row it came from. */
export interface ClassSession extends SessionRef {
  startTime: string;
  endTime: string;
  title: string;
  status: OccurrenceStatus;
  /** Called off for me but taught by someone else, so it still has a number — see {@link OccurrenceMark}. */
  covered: boolean;
  /**
   * Position in the class, counting only sessions that actually run. Null for
   * a cancelled session (it carries a "Nghỉ" badge instead). Always filled
   * for the rest, even in a class nobody has chosen to number — see
   * {@link ClassTimeline.numbered} for whether to show it.
   */
  number: number | null;
  /** Beyond what the class was planned to run — the ones {@link ClassTimeline.surplus} lists. */
  isSurplus: boolean;
  /** From a recurring row: dropping it means ending that row there, not deleting a task. */
  fromSeries: boolean;
  /** The candidate handed to {@link buildClassTimeline}, when there was one. */
  isCandidate: boolean;
}

export interface ClassTimeline {
  /** Every session of the class in date order, earliest first. */
  sessions: ClassSession[];
  /** True when any row of the class has chosen to number its sessions. */
  numbered: boolean;
  /**
   * The number the class is meant to end on, or null when no row of it is
   * bounded by a session count (a class that just runs "until further
   * notice" has no notion of surplus).
   */
  plannedFinalNumber: number | null;
  /** The sessions past the plan, in order. Empty when the class fits its plan or has none. */
  surplus: ClassSession[];
  /**
   * The number of the last running session *before* the candidate — what a
   * hand-typed number for the candidate must exceed. Null with no candidate,
   * or when nothing runs before it.
   */
  previousNumber: number | null;
  /** The number the candidate ends up with, when there is a candidate that runs. */
  candidateNumber: number | null;
}

/** How far a class roster is willing to look for an open-ended series before giving up. */
const TIMELINE_MAX_PER_ROW = 400;

/**
 * The class as one course, however many rows it is stored across.
 *
 * Session numbers are per row in storage (`occurrenceOrdinal`), which is
 * exactly right for one series on its own and exactly wrong the moment a
 * make-up is slipped in between two of its dates: the make-up has no place in
 * the row's count, so it either goes unnumbered or repeats a number the row
 * already gave out. This walks every row of the class in date order and hands
 * out numbers as the class experiences them.
 *
 * `candidate` is a task about to be written — new (any id the store has never
 * seen) or an edit (its id replaces the stored row) — so the form can show
 * where it would land before it exists.
 *
 * Numbering rules, in walk order:
 * - The counter starts at 1.
 * - A row with its own `sessionStartNumber` re-anchors the counter at its
 *   first session, but only forward: "dạy thay từ buổi 5" starts the class
 *   at 5, while a stale lower number on some later row cannot drag the count
 *   back into numbers already given out.
 * - A cancelled session takes no number; the number passes on.
 *
 * The plan is the highest number any bounded row expects to reach — its
 * first number plus its `recurrenceCount` less one. Ending a row early with
 * an end date (how a drop is stored) leaves that intact, so the plan stays
 * the number the person typed in, not whatever happens to be left.
 */
export function buildClassTimeline(tasks: Task[], key: ClassKey, candidate?: Task): ClassTimeline {
  // A judging session is not one of the class's own sessions: it takes no number and does not count toward x/N.
  const rows = tasks.filter((t) => sameClass(t, key) && t.id !== candidate?.id && !t.isJudge);
  if (candidate && sameClass(candidate, key) && !candidate.isJudge) rows.push(candidate);

  const sessions: ClassSession[] = [];
  for (const row of rows) {
    for (const entry of listOccurrences(row, { maxEntries: TIMELINE_MAX_PER_ROW })) {
      sessions.push({
        taskId: row.id,
        dateStr: entry.dateStr,
        startTime: row.startTime,
        endTime: row.endTime,
        title: row.title,
        status: entry.status,
        covered: entry.status === 'cancelled' && isCoveredOccurrence(row, entry.dateStr),
        number: null,
        isSurplus: false,
        fromSeries: row.isRecurring,
        isCandidate: row.id === candidate?.id,
      });
    }
  }
  sessions.sort(compareSessions);

  const byId = new Map(rows.map((r) => [r.id, r]));
  const anchored = new Set<string>();
  let counter = 1;
  let previousNumber: number | null = null;
  let candidateNumber: number | null = null;
  let reachedCandidate = false;

  for (const session of sessions) {
    const row = byId.get(session.taskId)!;
    if (row.sessionStartNumber !== null && !anchored.has(row.id)) {
      anchored.add(row.id);
      if (row.sessionStartNumber > counter) counter = row.sessionStartNumber;
    }
    if (session.isCandidate) reachedCandidate = true;
    // A covered session (nghỉ, giáo viên khác dạy thay) keeps its place in the course.
    if (session.status === 'cancelled' && !session.covered) continue;

    session.number = counter;
    counter += 1;
    if (session.isCandidate) candidateNumber = session.number;
    else if (!reachedCandidate) previousNumber = session.number;
  }

  // A row's plan is anchored on the number its own first running session got.
  let plannedFinalNumber: number | null = null;
  for (const row of rows) {
    if (!row.isRecurring || row.recurrenceCount === null || row.recurrenceCount <= 0) continue;
    const first = sessions.find((s) => s.taskId === row.id && s.number !== null);
    if (!first || first.number === null) continue;
    const final = first.number + row.recurrenceCount - 1;
    if (plannedFinalNumber === null || final > plannedFinalNumber) plannedFinalNumber = final;
  }

  const surplus: ClassSession[] = [];
  if (plannedFinalNumber !== null) {
    for (const session of sessions) {
      if (session.number !== null && session.number > plannedFinalNumber) {
        session.isSurplus = true;
        surplus.push(session);
      }
    }
  }

  return {
    sessions,
    numbered: rows.some((r) => r.sessionStartNumber !== null),
    plannedFinalNumber,
    surplus,
    previousNumber: candidate ? previousNumber : null,
    candidateNumber,
  };
}

/** How far along a class is — what the mục manager shows beside each lớp. */
export interface ClassProgress {
  /**
   * The number of the last session held on or before today — the "9" in "buổi
   * 9/14". Zero for a class that has not started. A number rather than a count
   * so a class taken over mid-course ("dạy thay từ buổi 5") reads as buổi 9,
   * not as the five sessions this calendar happens to know about.
   */
  held: number;
  /** The number its last scheduled session carries, however far ahead that is. */
  scheduled: number;
  /** The number the class is meant to end on, or null for an open-ended one. */
  planned: number | null;
  /** True once a bounded class has reached its final session. */
  isComplete: boolean;
  /** Date of its last session, or null for a class with none. */
  lastDateStr: string | null;
}

/**
 * The state of a class as a whole: "buổi 9/14", "đã xong", "còn chạy".
 *
 * Counted off the same timeline the calendar numbers sessions from, so the
 * manager and the cards can never disagree about which buổi a class is on. A
 * cancelled session is neither held nor numbered — a course pushed by Tết
 * reads as behind, which is exactly what it is.
 */
export function classProgress(tasks: Task[], key: ClassKey, todayStr: string): ClassProgress {
  const timeline = buildClassTimeline(tasks, key);
  const running = timeline.sessions.filter((s) => s.number !== null);

  let held = 0;
  let scheduled = 0;
  for (const session of running) {
    scheduled = Math.max(scheduled, session.number!);
    // `diffInDays(from, to)` is `to - from`, so this is "on or before today".
    if (diffInDays(session.dateStr, todayStr) >= 0) held = Math.max(held, session.number!);
  }

  return {
    held,
    scheduled,
    planned: timeline.plannedFinalNumber,
    isComplete: timeline.plannedFinalNumber !== null && held >= timeline.plannedFinalNumber,
    lastDateStr: running.length > 0 ? running[running.length - 1]!.dateStr : null,
  };
}

function compareSessions(a: ClassSession, b: ClassSession): number {
  const byDate = diffInDays(b.dateStr, a.dateStr);
  if (byDate !== 0) return byDate;
  const byTime = a.startTime.localeCompare(b.startTime);
  if (byTime !== 0) return byTime;
  // A candidate edit and the row it replaces never coexist, so this only
  // orders two genuinely simultaneous rows — keep it deterministic.
  return a.taskId.localeCompare(b.taskId);
}

/** The label a class-numbered session carries: "Buổi 3/14", or "Buổi 3" for a class with no plan. */
export function classSessionLabel(session: Pick<ClassSession, 'number'>, plannedFinalNumber: number | null): string | null {
  if (session.number === null) return null;
  return plannedFinalNumber !== null ? `Buổi ${session.number}/${plannedFinalNumber}` : `Buổi ${session.number}`;
}

/** Everything a calendar needs to label one occurrence, resolved once per class. */
export interface ClassSessionLabel {
  /** "Buổi 3/14" — null when no row of the class has chosen to number its sessions. */
  label: string | null;
  /**
   * Which session of the class this is, always filled.
   *
   * Separate from `label` because the number is known for every class, while
   * showing it is a choice: milestones (`milestoneFor`) are read off a
   * curriculum's session numbers and must work whether or not the user turned
   * numbering on.
   */
  number: number;
  isSurplus: boolean;
}

/**
 * Session numbers for every class, keyed by row then date — built once per
 * change to the task list, then read per card. Rows outside a class are
 * absent, so callers fall back to the row's own label.
 */
export function buildClassNumbering(tasks: Task[]): Map<string, Map<string, ClassSessionLabel>> {
  const result = new Map<string, Map<string, ClassSessionLabel>>();
  const seen = new Set<string>();

  for (const task of tasks) {
    const key = classKeyOf(task);
    if (!key) continue;
    const id = `${key.jobId}::${key.activityId ?? ''}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const timeline = buildClassTimeline(tasks, key);

    for (const session of timeline.sessions) {
      // A cancelled session takes no number and so has nothing to record here.
      if (session.number === null) continue;
      let byDate = result.get(session.taskId);
      if (!byDate) {
        byDate = new Map();
        result.set(session.taskId, byDate);
      }
      byDate.set(session.dateStr, {
        label: timeline.numbered ? classSessionLabel(session, timeline.plannedFinalNumber) : null,
        number: session.number,
        isSurplus: session.isSurplus,
      });
    }
  }

  return result;
}

/**
 * The timeline `task` is numbered within: its class, or — for a task with no
 * Mục — the row on its own, so a continuation split off it or an occurrence
 * detached from it can still be numbered the same way either way.
 *
 * `extraRows` are rows not yet stored (a continuation about to be written)
 * that must take part in the count; `candidate` behaves as in
 * {@link buildClassTimeline}.
 */
export function timelineAround(tasks: Task[], task: Task, options: { extraRows?: Task[]; candidate?: Task } = {}): ClassTimeline {
  const extra = options.extraRows ?? [];
  const key = classKeyOf(task);
  if (key) return buildClassTimeline([...tasks, ...extra], key, options.candidate);

  const solo: ClassKey = { jobId: '__row__', activityId: null };
  const asSolo = (t: Task): Task => ({ ...t, jobId: solo.jobId, activityId: null });
  return buildClassTimeline(
    [task, ...extra].map(asSolo),
    solo,
    options.candidate ? asSolo(options.candidate) : undefined
  );
}

/**
 * The number the first running session of `taskId` on or after `fromDate`
 * carries in `timeline` — what a row starting there must be anchored on so
 * the class neither restarts at 1 nor skips a make-up slipped in before the
 * cut. Null when the row has no running session from that date on.
 */
export function firstNumberFrom(timeline: ClassTimeline, taskId: string, fromDate: string): number | null {
  for (const s of timeline.sessions) {
    if (s.taskId !== taskId || s.number === null) continue;
    if (diffInDays(fromDate, s.dateStr) >= 0) return s.number;
  }
  return null;
}

/** One write that removes a surplus session: a one-off is deleted, a series is ended the day before. */
export type SessionDrop =
  | { kind: 'delete'; taskId: string }
  | { kind: 'end-before'; taskId: string; dateStr: string };

/**
 * Turns a set of chosen sessions into the smallest set of writes that removes
 * them. A series can only be cut, not have a hole punched in it (a hole would
 * just push the count along), so choosing any of its sessions ends it at the
 * earliest one chosen — the form mirrors this by ticking everything after.
 */
export function planSessionDrops(sessions: ClassSession[], chosen: SessionRef[]): SessionDrop[] {
  const wanted = new Set(chosen.map((c) => `${c.taskId}@${c.dateStr}`));
  const earliestPerSeries = new Map<string, string>();
  const drops: SessionDrop[] = [];

  for (const session of sessions) {
    if (!wanted.has(`${session.taskId}@${session.dateStr}`)) continue;
    if (!session.fromSeries) {
      drops.push({ kind: 'delete', taskId: session.taskId });
      continue;
    }
    const current = earliestPerSeries.get(session.taskId);
    if (current === undefined || diffInDays(session.dateStr, current) > 0) {
      earliestPerSeries.set(session.taskId, session.dateStr);
    }
  }

  for (const [taskId, dateStr] of earliestPerSeries) drops.push({ kind: 'end-before', taskId, dateStr });
  return drops;
}
