import { create } from 'zustand';
import type { SupabaseClient } from '../api/supabaseClient';
import type {
  BulkScheduleResult,
  EditScope,
  OccurrenceMark,
  OccurrenceStatus,
  ScheduleTemplateItem,
  Task,
  TaskInput,
} from '../types';
import {
  deleteTaskById,
  deleteTasksByIds,
  insertTasks,
  listTasks,
  rowToTask,
  upsertTask,
  type TaskRow,
} from '../api/tasksApi';
import { findConflict, mergeableCollision, type Conflict, type MergeCandidate } from '../domain/overlap';
import {
  buildClassTimeline,
  classKeyOf,
  firstNumberFrom,
  planSessionDrops,
  sameClass,
  timelineAround,
  type SessionDrop,
  type SessionRef,
} from '../domain/classSessions';
import { diffInDays, parseTimeToMinutes } from '../domain/dateUtils';
import { setChecklistItemDone } from '../domain/sessionChecklist';
import {
  applyOccurrenceStatus,
  detachOccurrence,
  getTasksActiveOnDate,
  listOccurrences,
  nextDayAfter,
  storedOccurrenceMark,
  planRangeStatusChange,
  shiftDateBy,
  shiftSeriesForMove,
  splitSeriesAt,
  tasksWithoutOccurrence,
} from '../domain/recurrence';

/**
 * `busy` is not produced by the store itself — the UI layer returns it when a
 * save was refused because another write was still in flight. It exists so
 * that case cannot be smuggled in as a fake collision, which would tell the
 * user their schedule clashes when nothing of the sort happened.
 */
export type SaveTaskResult =
  | { ok: true; task: Task; synced: boolean }
  | {
      ok: false;
      /**
       * `collision` — an hour clash with another task.
       * `same-class` — the same Mục con already meets that day at another hour
       * (see `findSameClassTask`); the only refusal a caller may override.
       * `session-number` — a hand-typed session number that is not past the
       * class's last session before it (see `buildClassTimeline`).
       */
      reason: 'invalid-time' | 'collision' | 'same-class' | 'session-number' | 'busy';
      message: string;
      /**
       * Present only for a `collision` / `same-class` where the clashing task
       * is a recurring series sharing this task's Mục/Mục con — the UI can
       * offer "gộp làm buổi bù" instead of just blocking. Absent (or null) for
       * every other failure and for a clash against anything else.
       */
      mergeCandidate?: MergeCandidate | null;
    };

export interface SaveOptions {
  /**
   * Write even though the same class already meets that day — the user was
   * shown the `same-class` refusal and chose "vẫn giữ 2 buổi" (an exam-week
   * double session, a second shift). Never waives an hour clash.
   */
  allowSameClass?: boolean;
  /**
   * Sessions to remove once the write has landed — the surplus the form
   * listed (see `buildClassTimeline`) and the user ticked. Applied only on
   * success, so a refused save leaves the class exactly as it was.
   */
  dropSessions?: SessionDrop[];
  /**
   * The session this write stands in for — "dời buổi này": the row is checked
   * and numbered as if that session were already gone, and the session is
   * taken out (excluded from its series, or deleted when it is a one-off) only
   * once the write has landed. Closing the form leaves the calendar untouched.
   */
  replaces?: SessionRef;
}

/**
 * What deleting one session of a planned course does to the rest of it.
 *
 * Taking "buổi 5 of 14" off the calendar can mean three different things to a
 * teacher, and the calendar cannot guess which:
 * - `shift` — **dồn buổi**: the session simply did not happen; the next one
 *   becomes buổi 5 and the course runs one session longer to still reach 14.
 * - `keep-numbers` — **giữ số**: buổi 5 is gone but the numbers after it stay
 *   (the next session is still buổi 6) and the course ends on its old date.
 * - `shrink-plan` — **xoá hẳn**: the session is taken out of the plan itself;
 *   the course becomes 13 sessions, renumbered, ending on its old date.
 */
export type ClassDeleteMode = 'shift' | 'keep-numbers' | 'shrink-plan';

/** What an undo needs after a delete: the rows as they were, and any rows the delete created. */
export interface DeleteOutcome {
  snapshots: Task[];
  createdIds: string[];
}

/** A row about to be written, given a throwaway id so it can take part in a class timeline before it exists. */
function pendingRow(slot: Omit<TaskInput, 'id'>, id: string): Task {
  return { ...slot, id, userId: '' };
}

/**
 * How many sessions a bounded row has left once its first session is known
 * to carry `firstNumber` in the class: the class must end on `intendedFinal`,
 * whatever row happens to hold the last of it. Null when the row is unbounded.
 */
function countToReach(intendedFinal: number | null, firstNumber: number | null): number | null {
  if (intendedFinal === null) return null;
  return Math.max(1, intendedFinal - (firstNumber ?? intendedFinal) + 1);
}

/** Whether two weekday selections are the same set, whatever order they were ticked in. */
function sameWeekdaySet(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const seen = new Set(a);
  return b.every((day) => seen.has(day));
}

/** The outcome one session held, as the date lists of a row that carries only that session. */
function statusAsDates(status: OccurrenceMark, dateStr: string): Pick<Task, 'doneDates' | 'cancelledDates'> {
  return {
    doneDates: status === 'done' || status === 'covered' ? [dateStr] : [],
    cancelledDates: status === 'cancelled' || status === 'covered' ? [dateStr] : [],
  };
}

type SaveFailure = Extract<SaveTaskResult, { ok: false }>;

/** The refusal a {@link Conflict} turns into, with the merge offer attached when it applies. */
function conflictFailure(conflict: Conflict, input: Pick<TaskInput, 'isRecurring' | 'date' | 'jobId' | 'activityId'>): SaveFailure {
  const mergeCandidate = mergeableCollision(input, conflict.task);
  if (conflict.kind === 'time') {
    return {
      ok: false,
      reason: 'collision',
      message: 'Mốc thời gian này đã bị trùng lặp với công việc khác trên lịch!',
      mergeCandidate,
    };
  }
  return {
    ok: false,
    reason: 'same-class',
    message: `Lớp này đã có một buổi khác trong cùng ngày (${conflict.task.startTime}–${conflict.task.endTime}, "${conflict.task.title}") — một lớp không nên có hai buổi ở hai khung giờ.`,
    mergeCandidate,
  };
}

/** Drops a `same-class` conflict the caller has chosen to accept; an hour clash always stands. */
function blockingConflict(conflict: Conflict | null, options: SaveOptions | undefined): Conflict | null {
  if (conflict?.kind === 'same-class' && options?.allowSameClass) return null;
  return conflict;
}

/** A source day and the day it should be stamped onto. */
export interface CopyDayPair {
  from: string;
  to: string;
}

/** How much a bulk status change actually touched — reported back so the toast can be specific. */
export interface RangeStatusResult {
  taskCount: number;
  sessionCount: number;
}

/** Every editable field of an existing task, as a save payload. Keeps callers from re-listing fields each time one is added. */
export function taskToInput(task: Task): TaskInput {
  return {
    id: task.id,
    title: task.title,
    categoryId: task.categoryId,
    date: task.date,
    startTime: task.startTime,
    endTime: task.endTime,
    isRecurring: task.isRecurring,
    recurrenceFreq: task.recurrenceFreq,
    recurrenceWeekdays: task.recurrenceWeekdays,
    recurrenceInterval: task.recurrenceInterval,
    recurrenceEndDate: task.recurrenceEndDate,
    recurrenceCount: task.recurrenceCount,
    sessionStartNumber: task.sessionStartNumber,
    excludedDates: task.excludedDates,
    doneDates: task.doneDates,
    cancelledDates: task.cancelledDates,
    notes: task.notes,
    jobId: task.jobId,
    activityId: task.activityId,
    periodCount: task.periodCount,
    earningOverride: task.earningOverride,
    isMakeup: task.isMakeup,
    isJudge: task.isJudge,
    detachedFromId: task.detachedFromId,
    checklistDone: task.checklistDone,
  };
}

/** Field defaults for a task that carries no paid-work or make-up information. */
export const BLANK_WORK_FIELDS = {
  jobId: null,
  activityId: null,
  periodCount: null,
  earningOverride: null,
  isMakeup: false,
  detachedFromId: null,
  // A copy owes its own chores; inheriting the original's ticks would mark
  // work done for a session that has not happened.
  checklistDone: {},
} satisfies Pick<
  TaskInput,
  'jobId' | 'activityId' | 'periodCount' | 'earningOverride' | 'isMakeup' | 'detachedFromId' | 'checklistDone'
>;

export interface TaskState {
  tasks: Task[];
  loading: boolean;
  error: string | null;
  load: (userId: string) => Promise<void>;
  save: (userId: string, input: TaskInput, options?: SaveOptions) => Promise<SaveTaskResult>;
  /**
   * Saves an edit to a recurring task under a chosen scope. `occurrenceDate` is
   * the specific day the user was looking at when they made the edit, and
   * `input.date` is where that session now goes — the caller never has to
   * know or compute the series' anchor. Whatever the row stores by date
   * (exclusions, outcomes) moves the same distance as that session.
   *
   * - `series`     — rewrite the row in place, the whole rule shifted so the
   *                  edited session lands on `input.date`.
   * - `occurrence` — skip that date on the series and write the edit as a new
   *                  standalone one-off, leaving every other date untouched.
   * - `following`  — end the series the day before and start a new one carrying
   *                  the edit. With `followingUntil` set, that new series stops
   *                  there and a third row resumes the original values after.
   *
   * A non-recurring task ignores the scope entirely.
   */
  saveWithScope: (
    userId: string,
    input: TaskInput,
    scope: EditScope,
    occurrenceDate: string,
    followingUntil?: string | null,
    options?: SaveOptions
  ) => Promise<SaveTaskResult>;
  /**
   * Resolves a blocked save (see {@link MergeCandidate}) by folding the task
   * into the clashing series as a make-up: the series' own occurrence on
   * `input.date` is detached (same as "chỉ sửa buổi này"), `input` is saved
   * as a standalone `isMakeup` task carrying `detachedFromId` back to the
   * series (rewritten in place when it already exists), and the series is
   * then cut where the class's plan ends so the make-up does not leave it a
   * session long.
   */
  mergeAsMakeup: (
    userId: string,
    input: TaskInput,
    targetTaskId: string,
    options?: Pick<SaveOptions, 'replaces'>
  ) => Promise<SaveTaskResult>;
  /**
   * Removes sessions a class no longer needs — the "buổi dư" past its plan.
   * A one-off is deleted; a series is ended the day before the chosen date
   * (its `recurrenceCount` is left alone, so the plan still reads what was
   * typed in). Same writes `SaveOptions.dropSessions` performs after a save.
   */
  dropSessions: (userId: string, drops: SessionDrop[]) => Promise<void>;
  /** Deletes the whole row — for a recurring task this ends the entire series. */
  deleteSingle: (userId: string, id: string) => Promise<void>;
  /**
   * Deletes just one occurrence date of a recurring task (adds it to
   * `excludedDates` and keeps the row); for a non-recurring task this is
   * equivalent to `deleteSingle`.
   */
  deleteOccurrence: (userId: string, id: string, dateStr: string) => Promise<void>;
  /**
   * Ends a series at `dateStr`: that occurrence and every later one go, while
   * everything before it stays. The row survives with an earlier end date —
   * this is "học sinh nghỉ giữa khoá", not "khoá này chưa từng tồn tại".
   *
   * When nothing precedes the cut there is no head worth keeping, so the row is
   * deleted outright, and a non-recurring task has no "sau đó" at all.
   */
  deleteFollowing: (userId: string, id: string, dateStr: string) => Promise<void>;
  deleteAllInstances: (userId: string, id: string) => Promise<void>;
  /**
   * Deletes one session of a planned course (a series bounded by "đủ N buổi"),
   * with the person choosing what the rest of the course does about it — see
   * {@link ClassDeleteMode}. Returns what an undo needs: the rows as they were
   * before the write, and the ids of any rows the write created.
   */
  deleteOccurrenceInClass: (
    userId: string,
    id: string,
    dateStr: string,
    mode: ClassDeleteMode
  ) => Promise<DeleteOutcome>;
  /**
   * Puts a set of tasks back exactly as they were — the undo behind every
   * delete.
   *
   * A row that still exists (a series merely truncated, an occurrence merely
   * excluded) is rewritten in place; one that was removed outright is written
   * back under its original id, so anything pointing at it via
   * `detachedFromId` still resolves.
   */
  restoreTasks: (userId: string, snapshots: Task[], removeIds?: string[]) => Promise<void>;
  /**
   * Records what happened to one or more sessions — đã xong / nghỉ / trở lại
   * sắp tới.
   *
   * Scoped to dates rather than to the row, because that is the whole point: a
   * course is one row and each of its sessions has its own outcome. Takes a
   * list so marking up a whole week of a course is a single write instead of
   * one round trip per session.
   */
  setOccurrenceStatus: (
    userId: string,
    id: string,
    dateStrs: string[],
    status: OccurrenceMark
  ) => Promise<void>;
  /**
   * Applies a status to every session inside a date window — Tết, a public
   * holiday, a week away. `taskIds` narrows it to chosen mục; `null` means the
   * whole calendar.
   *
   * Marking a session `cancelled` (rather than deleting it) is what makes a
   * holiday behave the way a real course does: the session stays in the record
   * at 0đ, and because a cancelled session consumes no session number, a
   * 14-buổi course pushed by Tết simply runs a week longer.
   *
   * One write per affected task, and tasks already at that status are skipped
   * entirely.
   */
  /**
   * Ticks (or un-ticks) checklist items of the class for one session.
   *
   * Keyed by date, not by row, for the same reason the statuses are: a course
   * is one row and each of its sessions owes its own "Nhận xét LMS". Takes a
   * list so "xong hết" is one write rather than a race between three.
   */
  setChecklistItems: (
    userId: string,
    id: string,
    dateStr: string,
    items: string[],
    done: boolean
  ) => Promise<void>;
  setRangeStatus: (
    userId: string,
    taskIds: string[] | null,
    startDateStr: string,
    endDateStr: string,
    status: OccurrenceStatus
  ) => Promise<RangeStatusResult>;
  /** ids of the other instances of the same thing (see {@link sameTemplate}) — used to offer "delete all instances". */
  findSiblingIds: (id: string) => string[];
  /**
   * Stamps the tasks showing on each `from` day onto its paired `to` day as
   * plain one-off tasks. Slots that would collide are skipped rather than
   * failing the whole operation.
   */
  copyDays: (userId: string, pairs: CopyDayPair[]) => Promise<BulkScheduleResult>;
  /** Creates a one-off task on `dateStr` for each template item, skipping colliding slots. */
  applyTemplate: (userId: string, dateStr: string, items: ScheduleTemplateItem[]) => Promise<BulkScheduleResult>;
  /** Subscribes to realtime changes on this user's tasks (other tabs/devices). Returns an unsubscribe function. */
  subscribe: (userId: string) => () => void;
}

function sameTitle(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Whether two tasks are instances of the same thing — what "xoá tất cả cùng
 * tên" removes together and what a category/notes edit is synced across.
 *
 * The title alone is not enough once tasks are named after their Mục con:
 * "Lớp 9A1" under MindX and "Lớp 9A1" under VAS are two classes that happen
 * to share a name, and syncing one's danh mục onto the other would file a
 * task under a danh mục its own mục does not belong to.
 */
export function sameTemplate(
  a: Pick<Task, 'title' | 'jobId' | 'activityId'>,
  b: Pick<Task, 'title' | 'jobId' | 'activityId'>
): boolean {
  return sameTitle(a.title, b.title) && a.jobId === b.jobId && a.activityId === b.activityId;
}

/** A task to be created, before it has an id. */
type NewTaskSlot = Omit<TaskInput, 'id'>;

/**
 * Filters `slots` down to the ones that actually fit, checking each candidate
 * against the calendar *plus* the slots already accepted in this batch — so a
 * bulk copy can't create a batch that collides with itself.
 */
function planBulkCreate(existing: Task[], slots: NewTaskSlot[]): { inputs: TaskInput[]; skipped: number } {
  const pool = [...existing];
  const inputs: TaskInput[] = [];
  let skipped = 0;

  for (const slot of slots) {
    // Same rules as a hand-made save, same-class included: copying Monday onto
    // Tuesday must not give a class a second session on a day its series
    // already covers.
    const conflict = findConflict(pool, {
      dateStr: slot.date,
      startStr: slot.startTime,
      endStr: slot.endTime,
      isRecurring: slot.isRecurring,
      recurrenceFreq: slot.recurrenceFreq,
      recurrenceWeekdays: slot.recurrenceWeekdays,
      recurrenceInterval: slot.recurrenceInterval,
      recurrenceEndDateStr: slot.recurrenceEndDate,
      excludedDates: slot.excludedDates,
      jobId: slot.jobId,
      activityId: slot.activityId,
    });
    if (conflict) {
      skipped++;
      continue;
    }
    inputs.push({ ...slot, id: null });
    // Placeholder id: never persisted, only so later slots in this batch see it.
    pool.push({ ...slot, id: `pending-${inputs.length}`, userId: '' });
  }

  return { inputs, skipped };
}

/**
 * Turns an occurrence of `task` into a plain one-off slot on `dateStr` — what
 * "copy this day", "apply template" and an Alt-drag duplicate all write.
 * Copies never inherit recurrence, a session number, an outcome, or the
 * make-up flag: the copy is a new session that has not happened yet.
 */
export function oneOffCopyOf(task: Task, dateStr: string, startTime = task.startTime, endTime = task.endTime): NewTaskSlot {
  return {
    title: task.title,
    categoryId: task.categoryId,
    date: dateStr,
    startTime,
    endTime,
    isRecurring: false,
    recurrenceFreq: 'weekly',
    recurrenceWeekdays: [],
    recurrenceInterval: 1,
    recurrenceEndDate: null,
    recurrenceCount: null,
    // A copied occurrence is not part of the course's run, so it carries no
    // session number — numbering it would double up with the real session.
    sessionStartNumber: null,
    excludedDates: [],
    // A fresh copy has not happened yet, whatever the source session's outcome was.
    doneDates: [],
    cancelledDates: [],
    notes: task.notes,
    // The copy keeps its paid-work link so earnings still add up, but is not
    // itself a make-up session nor a detached instance of anything.
    jobId: task.jobId,
    activityId: task.activityId,
    periodCount: task.periodCount,
    earningOverride: task.earningOverride,
    isMakeup: false,
    isJudge: task.isJudge,
    detachedFromId: null,
    // Same reasoning as the outcome above: the copy owes its class's chores
    // afresh, so it starts with nothing ticked.
    checklistDone: {},
  };
}

export function createTaskStore(client: SupabaseClient) {
  return create<TaskState>((set, get) => ({
    tasks: [],
    loading: false,
    error: null,

    load: async (userId) => {
      set({ loading: true, error: null });
      try {
        const tasks = await listTasks(client, userId);
        set({ tasks, loading: false });
      } catch (err) {
        set({ error: (err as Error).message, loading: false });
      }
    },

    save: async (userId, input, options) => {
      const startMin = parseTimeToMinutes(input.startTime);
      const endMin = parseTimeToMinutes(input.endTime);
      if (startMin >= endMin) {
        return { ok: false, reason: 'invalid-time', message: 'Thời gian kết thúc phải lớn hơn thời gian bắt đầu!' };
      }

      const tasksBefore = get().tasks;
      // A session this write replaces is already out of the picture for every
      // check below — it must not block its own stand-in.
      const pool = options?.replaces ? tasksWithoutOccurrence(tasksBefore, options.replaces) : tasksBefore;
      const conflict = blockingConflict(
        findConflict(pool, {
          dateStr: input.date,
          startStr: input.startTime,
          endStr: input.endTime,
          ignoreTaskId: input.id,
          isRecurring: input.isRecurring,
          recurrenceFreq: input.recurrenceFreq,
          recurrenceWeekdays: input.recurrenceWeekdays,
          recurrenceInterval: input.recurrenceInterval,
          recurrenceEndDateStr: input.recurrenceEndDate,
          excludedDates: input.excludedDates,
          cancelledDates: input.cancelledDates,
          jobId: input.jobId,
          activityId: input.activityId,
        }),
        options
      );
      if (conflict) return conflictFailure(conflict, input);

      // A number typed by hand must land after the class's last session
      // before it, or the class would count backwards. Only a brand-new row is
      // held to this: an existing one may already sit in a class that grew a
      // session in front of it, and refusing every later edit would not fix
      // that — the form warns, and the timeline numbers forward regardless.
      if (input.id === null && input.sessionStartNumber !== null) {
        const key = classKeyOf(input);
        if (key) {
          const candidate: Task = { ...input, id: '__candidate__', userId };
          const timeline = buildClassTimeline(pool, key, candidate);
          if (timeline.previousNumber !== null && input.sessionStartNumber <= timeline.previousNumber) {
            return {
              ok: false,
              reason: 'session-number',
              message: `Lớp này đã có buổi ${timeline.previousNumber} trước ngày này — buổi đang tạo phải mang số lớn hơn (ít nhất ${timeline.previousNumber + 1}).`,
            };
          }
        }
      }

      // "Shared template" sync: instances of the same thing (see `sameTemplate`)
      // share category + notes. If this save changes either, cascade the change
      // to every sibling instance — and actually persist that cascade.
      const sibling = tasksBefore.find((t) => t.id !== input.id && sameTemplate(t, input));
      const needsSync =
        !!sibling && (sibling.categoryId !== input.categoryId || (sibling.notes ?? '') !== (input.notes ?? ''));

      const saved = await upsertTask(client, userId, input);
      let nextTasks = input.id ? tasksBefore.map((t) => (t.id === saved.id ? saved : t)) : [...tasksBefore, saved];

      if (needsSync) {
        const siblings = nextTasks.filter((t) => t.id !== saved.id && sameTemplate(t, input));
        const updatedSiblings = await Promise.all(
          siblings.map((t) =>
            upsertTask(client, userId, { ...taskToInput(t), categoryId: input.categoryId, notes: input.notes })
          )
        );
        const updatedById = new Map(updatedSiblings.map((t) => [t.id, t]));
        nextTasks = nextTasks.map((t) => updatedById.get(t.id) ?? t);
      }

      set({ tasks: nextTasks });
      // The replaced session goes only now that its stand-in exists.
      if (options?.replaces) {
        await get().deleteOccurrence(userId, options.replaces.taskId, options.replaces.dateStr);
        // A make-up covers that session, so its series must not run a week longer to refill the slot
        // (a plain deletion does that on purpose): cut it where the class's plan ends, as `mergeAsMakeup` does.
        if (saved.isMakeup) {
          const series = get().tasks.find((t) => t.id === options.replaces!.taskId);
          const key = series ? classKeyOf(series) : null;
          if (series && key) {
            const timeline = buildClassTimeline(get().tasks, key);
            const drops = planSessionDrops(
              timeline.sessions,
              timeline.surplus.filter((x) => x.taskId === series.id)
            );
            if (drops.length > 0) await get().dropSessions(userId, drops);
          }
        }
      }
      if (options?.dropSessions?.length) await get().dropSessions(userId, options.dropSessions);
      return { ok: true, task: saved, synced: needsSync };
    },

    saveWithScope: async (userId, input, scope, occurrenceDate, followingUntil = null, options) => {
      const original = input.id ? get().tasks.find((t) => t.id === input.id) : undefined;

      // Scope is meaningless for a brand-new task or a one-off — save straight through.
      if (!original || !original.isRecurring) {
        return get().save(userId, input, options);
      }

      // `input.date` is where the session that sat on `occurrenceDate` now
      // goes — the one date the person edited or dragged — never the series'
      // anchor, which they may not even have been shown. Everything the row
      // stores by date moves by that same distance.
      const delta = diffInDays(occurrenceDate, input.date);
      const moved = shiftSeriesForMove(original, occurrenceDate, input.date);
      // Weekdays the caller left as they were shift along with the anchor;
      // a set the caller chose is taken as chosen.
      const weekdaysUntouched = sameWeekdaySet(input.recurrenceWeekdays, original.recurrenceWeekdays);
      const recurrenceWeekdays = weekdaysUntouched ? moved.recurrenceWeekdays : input.recurrenceWeekdays;

      if (scope === 'series') {
        // Un-ticking "lặp lại" collapses the series into the one session being
        // looked at, wherever it was moved to — with only that session's outcome.
        if (!input.isRecurring) {
          return get().save(
            userId,
            { ...input, excludedDates: [], ...statusAsDates(storedOccurrenceMark(original, occurrenceDate), input.date) },
            options
          );
        }
        return get().save(
          userId,
          {
            ...input,
            date: moved.date,
            recurrenceWeekdays,
            excludedDates: moved.excludedDates,
            doneDates: moved.doneDates,
            cancelledDates: moved.cancelledDates,
          },
          options
        );
      }

      const startMin = parseTimeToMinutes(input.startTime);
      const endMin = parseTimeToMinutes(input.endTime);
      if (startMin >= endMin) {
        return { ok: false, reason: 'invalid-time', message: 'Thời gian kết thúc phải lớn hơn thời gian bắt đầu!' };
      }

      /** What blocks a candidate on the calendar as it will look once `original` has been rewritten. */
      function conflictAfterRewrite(rewritten: Task, candidate: Omit<TaskInput, 'id'>): Conflict | null {
        const pool = get().tasks.map((t) => (t.id === rewritten.id ? rewritten : t));
        return blockingConflict(
          findConflict(pool, {
            dateStr: candidate.date,
            startStr: candidate.startTime,
            endStr: candidate.endTime,
            ignoreTaskId: null,
            isRecurring: candidate.isRecurring,
            recurrenceFreq: candidate.recurrenceFreq,
            recurrenceWeekdays: candidate.recurrenceWeekdays,
            recurrenceInterval: candidate.recurrenceInterval,
            recurrenceEndDateStr: candidate.recurrenceEndDate,
            excludedDates: candidate.excludedDates,
            cancelledDates: candidate.cancelledDates,
            jobId: candidate.jobId,
            activityId: candidate.activityId,
          }),
          options
        );
      }

      if (scope === 'occurrence') {
        const trimmed = detachOccurrence(original, occurrenceDate);
        const trimmedSeries: Task = { ...original, ...trimmed };

        // The number this occurrence carried in its class, read before it is
        // cut loose. A numbered row's copy keeps that number explicitly; an
        // unnumbered one stays unnumbered and takes its place from position.
        const numberBefore =
          original.sessionStartNumber !== null
            ? (timelineAround(get().tasks, original).sessions.find(
                (s) => s.taskId === original.id && s.dateStr === occurrenceDate
              )?.number ?? null)
            : null;

        // The edit becomes a standalone one-off; it must not inherit the rule,
        // and of the series' outcomes it carries only its own.
        const detached: Omit<TaskInput, 'id'> = {
          ...input,
          isRecurring: false,
          recurrenceEndDate: null,
          recurrenceCount: null,
          sessionStartNumber: numberBefore,
          excludedDates: [],
          ...statusAsDates(storedOccurrenceMark(original, occurrenceDate), input.date),
          detachedFromId: original.id,
        };

        // No merge offer here: a detached edit never merges into another series.
        const conflict = conflictAfterRewrite(trimmedSeries, detached);
        if (conflict) return { ...conflictFailure(conflict, detached), mergeCandidate: null };

        const savedSeries = await upsertTask(client, userId, { ...taskToInput(original), ...trimmed });
        const created = await insertTasks(client, userId, [{ ...detached, id: null }]);
        set({
          tasks: [...get().tasks.map((t) => (t.id === savedSeries.id ? savedSeries : t)), ...created],
        });
        return { ok: true, task: created[0] ?? savedSeries, synced: false };
      }

      // scope === 'following'
      const split = splitSeriesAt(original, occurrenceDate);

      // Nothing precedes the cut, so there is no head row to keep — this is
      // simply an edit of the whole series.
      if (!split.hasHead) return get().saveWithScope(userId, input, 'series', occurrenceDate, null, options);

      // The continuation starts where the edited session now sits; whatever
      // the tail stored by date moves the same distance (a holiday already
      // marked three weeks ahead stays three weeks ahead).
      const tailStart = input.date;
      const shiftTail = (dates: string[]) => dates.map((d) => shiftDateBy(d, delta));

      const head: Task = {
        ...original,
        recurrenceEndDate: split.headEndDate,
        excludedDates: split.headExcludedDates,
        doneDates: split.headDoneDates,
        cancelledDates: split.headCancelledDates,
      };

      // Numbers and counts are settled class-wide, not per row. "Đủ N buổi"
      // is a total for the whole course: with the row's first session at
      // number F the course must end on F+N−1, and every row split off it
      // gets however many sessions remain from wherever its own first session
      // lands — make-ups slipped in between included, so the plan never grows
      // by being cut. A start number the user left alone is likewise carried
      // over as the class number at the cut; one they changed is respected.
      const before = timelineAround(get().tasks, original);
      const originalFirst = firstNumberFrom(before, original.id, original.date);
      const intendedFinal =
        input.recurrenceCount !== null && input.recurrenceCount > 0
          ? (originalFirst ?? input.sessionStartNumber ?? 1) + input.recurrenceCount - 1
          : null;
      const startNumberUntouched = input.sessionStartNumber === original.sessionStartNumber;
      const tailFirst = firstNumberFrom(before, original.id, split.tailStartDate);
      const tailStartNumber =
        startNumberUntouched && input.sessionStartNumber !== null ? (tailFirst ?? input.sessionStartNumber) : input.sessionStartNumber;

      // Un-ticking "lặp lại" here makes the tail a single session: the one
      // being looked at, with only its own outcome.
      const tailDates: Pick<Task, 'excludedDates' | 'doneDates' | 'cancelledDates'> = input.isRecurring
        ? {
            excludedDates: shiftTail(split.tailExcludedDates),
            doneDates: shiftTail(split.tailDoneDates),
            cancelledDates: shiftTail(split.tailCancelledDates),
          }
        : { excludedDates: [], ...statusAsDates(storedOccurrenceMark(original, occurrenceDate), input.date) };

      const tail: Omit<TaskInput, 'id'> = {
        ...input,
        date: tailStart,
        recurrenceWeekdays,
        recurrenceCount: countToReach(intendedFinal, tailFirst),
        sessionStartNumber: tailStartNumber,
        ...tailDates,
        recurrenceEndDate: followingUntil ?? input.recurrenceEndDate,
        detachedFromId: original.id,
      };

      const tailConflict = conflictAfterRewrite(head, tail);
      if (tailConflict) return { ...conflictFailure(tailConflict, tail), mergeCandidate: null };

      const pending: Omit<TaskInput, 'id'>[] = [tail];

      // A bounded "this and following" edit hands control back to the original
      // rule afterwards, so the untouched tail of the series survives.
      if (followingUntil) {
        const resumeFrom = nextDayAfter(followingUntil);
        const stillRuns = !original.recurrenceEndDate || diffInDays(resumeFrom, original.recurrenceEndDate) >= 0;
        if (stillRuns) {
          const originalFields: Omit<TaskInput, 'id'> = taskToInput(original);
          // Back on the original rule, so its dates are not shifted — only
          // narrowed to the stretch this row covers.
          const fromResume = (dates: string[]) => dates.filter((d) => diffInDays(resumeFrom, d) >= 0);
          const resume: Omit<TaskInput, 'id'> = {
            ...originalFields,
            date: resumeFrom,
            excludedDates: fromResume(split.tailExcludedDates),
            doneDates: fromResume(split.tailDoneDates),
            cancelledDates: fromResume(split.tailCancelledDates),
            detachedFromId: original.id,
          };
          // Where the resumed rule's first session lands once head and the
          // bounded tail are both counted — so it continues the numbering and
          // takes only what the plan still has left.
          const after = timelineAround(get().tasks, head, {
            extraRows: [pendingRow(tail, '__tail__'), pendingRow(resume, '__resume__')],
            candidate: head,
          });
          const resumeFirst = firstNumberFrom(after, '__resume__', resumeFrom);
          const resumeCount = countToReach(intendedFinal, resumeFirst);
          const stillNeeded = intendedFinal === null || resumeFirst === null || resumeFirst <= intendedFinal;
          if (stillNeeded) {
            pending.push({
              ...resume,
              recurrenceCount: resumeCount,
              sessionStartNumber: original.sessionStartNumber !== null ? (resumeFirst ?? original.sessionStartNumber) : null,
            });
          }
        }
      }

      const savedHead = await upsertTask(client, userId, taskToInput(head));
      const created = await insertTasks(
        client,
        userId,
        pending.map((slot) => ({ ...slot, id: null }))
      );
      set({
        tasks: [...get().tasks.map((t) => (t.id === savedHead.id ? savedHead : t)), ...created],
      });
      return { ok: true, task: created[0] ?? savedHead, synced: false };
    },

    mergeAsMakeup: async (userId, input, targetTaskId, options) => {
      // A stand-in that itself replaces another session is checked, as in
      // `save`, against the calendar without that session.
      const base = options?.replaces ? tasksWithoutOccurrence(get().tasks, options.replaces) : get().tasks;
      const target = base.find((t) => t.id === targetTaskId);
      if (!target) {
        return { ok: false, reason: 'collision', message: 'Chuỗi gốc không còn tồn tại — thử lại.' };
      }

      // Same move as "chỉ sửa buổi này": the clashing date comes out of the
      // series (not just marked Nghỉ) because the new task is standing in for
      // it, not merely skipping it — nothing should still occupy that slot.
      const occurrenceDate = input.date;
      const trimmed = detachOccurrence(target, occurrenceDate);
      const trimmedSeries: Task = { ...target, ...trimmed };

      // A make-up carries no rule and no number of its own. An existing task
      // being folded in keeps the outcome it already had, on its new date.
      const existing = input.id ? get().tasks.find((t) => t.id === input.id) : undefined;
      const makeup: Omit<TaskInput, 'id'> = {
        ...input,
        isRecurring: false,
        recurrenceEndDate: null,
        recurrenceCount: null,
        sessionStartNumber: null,
        excludedDates: [],
        ...statusAsDates(existing ? storedOccurrenceMark(existing, existing.date) : 'upcoming', input.date),
        isMakeup: true,
        detachedFromId: target.id,
      };

      // With that date gone from the series the make-up cannot repeat *this*
      // class that day — but it can still clash with anything else, including
      // a second series of the same class, so the full check runs again.
      const pool = base.map((t) => (t.id === trimmedSeries.id ? trimmedSeries : t));
      const remaining = findConflict(pool, {
        dateStr: makeup.date,
        startStr: makeup.startTime,
        endStr: makeup.endTime,
        ignoreTaskId: input.id ?? null,
        isRecurring: false,
        jobId: makeup.jobId,
        activityId: makeup.activityId,
      });
      if (remaining) {
        const failure = conflictFailure(remaining, makeup);
        return {
          ...failure,
          mergeCandidate: null,
          message:
            remaining.kind === 'time' ? 'Buổi bù vẫn trùng giờ với một việc khác trên lịch!' : failure.message,
        };
      }

      const savedSeries = await upsertTask(client, userId, { ...taskToInput(target), ...trimmed });
      // An existing task is rewritten in place — inserting would leave the
      // row it was edited from standing next to its make-up copy.
      const created = existing
        ? [await upsertTask(client, userId, { ...makeup, id: existing.id })]
        : await insertTasks(client, userId, [{ ...makeup, id: null }]);
      const createdById = new Map(created.map((t) => [t.id, t]));
      set({
        tasks: [
          ...get().tasks.map((t) => (t.id === savedSeries.id ? savedSeries : (createdById.get(t.id) ?? t))),
          ...created.filter((t) => !existing || t.id !== existing.id),
        ],
      });
      // The session this make-up was standing in for goes now that it exists.
      if (options?.replaces) await get().deleteOccurrence(userId, options.replaces.taskId, options.replaces.dateStr);

      // The series would now run a week longer to reach its own count — the
      // "skipped dates don't consume a slot" rule, right for a plain Nghỉ with
      // no replacement — while the make-up already covers that session. Cut
      // the series where the class's plan ends. Only *this* series is cut:
      // a stray one-off past the plan was put there by someone on purpose,
      // and the form lists it for them to decide on.
      const key = classKeyOf(savedSeries);
      if (key) {
        const timeline = buildClassTimeline(get().tasks, key);
        const ownSurplus = timeline.surplus.filter((s) => s.taskId === savedSeries.id);
        const drops = planSessionDrops(timeline.sessions, ownSurplus);
        if (drops.length > 0) await get().dropSessions(userId, drops);
      }

      return { ok: true, task: created[0] ?? savedSeries, synced: false };
    },

    dropSessions: async (userId, drops) => {
      for (const drop of drops) {
        if (drop.kind === 'delete') await get().deleteSingle(userId, drop.taskId);
        else await get().deleteFollowing(userId, drop.taskId, drop.dateStr);
      }
    },

    deleteSingle: async (userId, id) => {
      await deleteTaskById(client, userId, id);
      set({ tasks: get().tasks.filter((t) => t.id !== id) });
    },

    deleteOccurrence: async (userId, id, dateStr) => {
      const target = get().tasks.find((t) => t.id === id);
      if (!target) return;

      if (!target.isRecurring) {
        await deleteTaskById(client, userId, id);
        set({ tasks: get().tasks.filter((t) => t.id !== id) });
        return;
      }

      const saved = await upsertTask(client, userId, { ...taskToInput(target), ...detachOccurrence(target, dateStr) });
      set({ tasks: get().tasks.map((t) => (t.id === saved.id ? saved : t)) });
    },

    setOccurrenceStatus: async (userId, id, dateStrs, status) => {
      const target = get().tasks.find((t) => t.id === id);
      if (!target || dateStrs.length === 0) return;

      let dates = { doneDates: target.doneDates, cancelledDates: target.cancelledDates };
      for (const dateStr of dateStrs) {
        dates = applyOccurrenceStatus(dates, dateStr, status);
      }
      // Optimistic: a status tick is a one-tap action on the calendar, so the
      // card must not wait a round trip to change.
      set({ tasks: get().tasks.map((t) => (t.id === id ? { ...t, ...dates } : t)) });
      try {
        const saved = await upsertTask(client, userId, { ...taskToInput(target), ...dates });
        set({ tasks: get().tasks.map((t) => (t.id === saved.id ? saved : t)) });
      } catch (err) {
        set({ tasks: get().tasks.map((t) => (t.id === id ? target : t)), error: (err as Error).message });
        throw err;
      }
    },

    setChecklistItems: async (userId, id, dateStr, items, done) => {
      const target = get().tasks.find((t) => t.id === id);
      if (!target || items.length === 0) return;

      let checklistDone = target.checklistDone;
      for (const item of items) checklistDone = setChecklistItemDone(checklistDone, dateStr, item, done);
      // Optimistic for the same reason the status toggles are: ticking a chore
      // is a one-tap action, and a checkbox that waits on the network reads as
      // a click that did not register — inviting a second one.
      set({ tasks: get().tasks.map((t) => (t.id === id ? { ...t, checklistDone } : t)) });
      try {
        const saved = await upsertTask(client, userId, { ...taskToInput(target), checklistDone });
        set({ tasks: get().tasks.map((t) => (t.id === saved.id ? saved : t)) });
      } catch (err) {
        set({ tasks: get().tasks.map((t) => (t.id === id ? target : t)), error: (err as Error).message });
        throw err;
      }
    },

    setRangeStatus: async (userId, taskIds, startDateStr, endDateStr, status) => {
      const allowed = taskIds ? new Set(taskIds) : null;
      const pool = allowed ? get().tasks.filter((t) => allowed.has(t.id)) : get().tasks;
      const changes = planRangeStatusChange(pool, startDateStr, endDateStr, status);
      if (changes.length === 0) return { taskCount: 0, sessionCount: 0 };

      const byId = new Map(get().tasks.map((t) => [t.id, t]));
      const payloads: TaskInput[] = [];
      let sessionCount = 0;

      for (const change of changes) {
        const target = byId.get(change.taskId);
        if (!target) continue;
        let dates = { doneDates: target.doneDates, cancelledDates: target.cancelledDates };
        for (const dateStr of change.dateStrs) dates = applyOccurrenceStatus(dates, dateStr, status);
        payloads.push({ ...taskToInput(target), ...dates });
        sessionCount += change.dateStrs.length;
      }

      // Not optimistic, unlike the single-session tick: this runs behind a
      // dialog with its own busy state, so waiting for the server costs nothing
      // and a half-applied holiday is never shown as if it had landed.
      try {
        const saved = await Promise.all(payloads.map((payload) => upsertTask(client, userId, payload)));
        const savedById = new Map(saved.map((t) => [t.id, t]));
        set({ tasks: get().tasks.map((t) => savedById.get(t.id) ?? t) });
        return { taskCount: saved.length, sessionCount };
      } catch (err) {
        set({ error: (err as Error).message });
        throw err;
      }
    },

    deleteFollowing: async (userId, id, dateStr) => {
      const target = get().tasks.find((t) => t.id === id);
      if (!target) return;

      const split = target.isRecurring ? splitSeriesAt(target, dateStr) : null;

      // A one-off has nothing after it, and a cut at the very first occurrence
      // leaves no head — either way the whole row goes.
      if (!split || !split.hasHead) {
        await deleteTaskById(client, userId, id);
        set({ tasks: get().tasks.filter((t) => t.id !== id) });
        return;
      }

      // `recurrenceCount` is deliberately left alone: the course was planned for
      // that many buổi and simply stopped early, which is what the roster should
      // keep saying. Outcomes past the cut go with the sessions they belonged to.
      const saved = await upsertTask(client, userId, {
        ...taskToInput(target),
        recurrenceEndDate: split.headEndDate,
        excludedDates: split.headExcludedDates,
        doneDates: split.headDoneDates,
        cancelledDates: split.headCancelledDates,
      });
      set({ tasks: get().tasks.map((t) => (t.id === saved.id ? saved : t)) });
    },

    deleteAllInstances: async (userId, id) => {
      const target = get().tasks.find((t) => t.id === id);
      if (!target) return;
      const ids = get()
        .tasks.filter((t) => sameTemplate(t, target))
        .map((t) => t.id);
      await deleteTasksByIds(client, userId, ids);
      const idSet = new Set(ids);
      set({ tasks: get().tasks.filter((t) => !idSet.has(t.id)) });
    },

    deleteOccurrenceInClass: async (userId, id, dateStr, mode) => {
      const target = get().tasks.find((t) => t.id === id);
      if (!target) return { snapshots: [], createdIds: [] };

      const planned = target.isRecurring && target.recurrenceCount !== null && target.recurrenceCount > 0;
      // Only a bounded series has a plan to keep or shrink; anything else is
      // the ordinary "skip this date", which already shifts what follows.
      if (!planned || mode === 'shift') {
        await get().deleteOccurrence(userId, id, dateStr);
        return { snapshots: [target], createdIds: [] };
      }

      const afterCut = (d: string) => diffInDays(dateStr, d) > 0;

      if (mode === 'shrink-plan') {
        const count = target.recurrenceCount!;
        if (count <= 1) {
          await get().deleteSingle(userId, id);
          return { snapshots: [target], createdIds: [] };
        }
        // The excluded date stops counting and the count drops by one, so the
        // row still ends on the same last session — one fewer in the plan.
        // Rows of the class anchored after the cut ("buổi 8 trở đi" on a
        // continuation) slide down with it, or they would leave a gap where
        // the removed number used to be.
        const key = classKeyOf(target);
        const firstDate = (row: Task) => listOccurrences(row, { maxEntries: 1 })[0]?.dateStr ?? row.date;
        const laterAnchored = key
          ? get().tasks.filter(
              (t) =>
                t.id !== target.id &&
                sameClass(t, key) &&
                t.sessionStartNumber !== null &&
                t.sessionStartNumber > 1 &&
                afterCut(firstDate(t))
            )
          : [];

        const saved = await upsertTask(client, userId, {
          ...taskToInput(target),
          ...detachOccurrence(target, dateStr),
          recurrenceCount: count - 1,
        });
        const shifted = await Promise.all(
          laterAnchored.map((row) =>
            upsertTask(client, userId, { ...taskToInput(row), sessionStartNumber: row.sessionStartNumber! - 1 })
          )
        );
        const savedById = new Map([saved, ...shifted].map((t) => [t.id, t]));
        set({ tasks: get().tasks.map((t) => savedById.get(t.id) ?? t) });
        return { snapshots: [target, ...laterAnchored], createdIds: [] };
      }

      // mode === 'keep-numbers': the row is cut around the date and resumes
      // on its next session, anchored on the number that session already
      // carries — so nothing after the gap is renumbered, and the plan's
      // final number is reached on the same date as before.
      const timeline = timelineAround(get().tasks, target);
      const removed = timeline.sessions.find((s) => s.taskId === target.id && s.dateStr === dateStr);
      const next = listOccurrences(target, { maxEntries: 400 }).find((e) => afterCut(e.dateStr));
      if (!removed || removed.number === null) {
        // A cancelled session holds no number, so there is none to keep.
        await get().deleteOccurrence(userId, id, dateStr);
        return { snapshots: [target], createdIds: [] };
      }
      if (!next) {
        // The last session: keeping the numbers just means the course ends one short.
        await get().deleteFollowing(userId, id, dateStr);
        return { snapshots: [target], createdIds: [] };
      }

      const originalFirst = firstNumberFrom(timeline, target.id, target.date) ?? removed.number;
      const intendedFinal = originalFirst + target.recurrenceCount! - 1;
      const resumeNumber = firstNumberFrom(timeline, target.id, next.dateStr) ?? removed.number + 1;
      const split = splitSeriesAt(target, dateStr);

      const resume: Omit<TaskInput, 'id'> = {
        ...taskToInput(target),
        date: next.dateStr,
        sessionStartNumber: resumeNumber,
        recurrenceCount: countToReach(intendedFinal, resumeNumber),
        excludedDates: target.excludedDates.filter(afterCut),
        doneDates: target.doneDates.filter(afterCut),
        cancelledDates: target.cancelledDates.filter(afterCut),
        checklistDone: Object.fromEntries(Object.entries(target.checklistDone).filter(([d]) => afterCut(d))),
        detachedFromId: split.hasHead ? target.id : target.detachedFromId,
      };

      if (!split.hasHead) {
        // The very first session: nothing to keep before it, so the row itself moves on.
        const saved = await upsertTask(client, userId, { ...resume, id: target.id });
        set({ tasks: get().tasks.map((t) => (t.id === saved.id ? saved : t)) });
        return { snapshots: [target], createdIds: [] };
      }

      const savedHead = await upsertTask(client, userId, {
        ...taskToInput(target),
        recurrenceEndDate: split.headEndDate,
        excludedDates: split.headExcludedDates,
        doneDates: split.headDoneDates,
        cancelledDates: split.headCancelledDates,
      });
      const created = await insertTasks(client, userId, [{ ...resume, id: null }]);
      set({
        tasks: [...get().tasks.map((t) => (t.id === savedHead.id ? savedHead : t)), ...created],
      });
      return { snapshots: [target], createdIds: created.map((t) => t.id) };
    },

    restoreTasks: async (userId, snapshots, removeIds = []) => {
      // Rows a delete created (the continuation of a series cut around a
      // removed session) are not in any snapshot — undo has to take them out.
      if (removeIds.length > 0) {
        await deleteTasksByIds(client, userId, removeIds);
        const gone = new Set(removeIds);
        set({ tasks: get().tasks.filter((t) => !gone.has(t.id)) });
      }
      if (snapshots.length === 0) return;
      // `upsertTask` sends the original primary key, so a deleted row comes back
      // under the id it had rather than as a look-alike copy.
      const restored = await Promise.all(snapshots.map((task) => upsertTask(client, userId, taskToInput(task))));
      const restoredById = new Map(restored.map((t) => [t.id, t]));
      const present = new Set(get().tasks.map((t) => t.id));
      set({
        tasks: [
          ...get().tasks.map((t) => restoredById.get(t.id) ?? t),
          ...restored.filter((t) => !present.has(t.id)),
        ],
      });
    },

    copyDays: async (userId, pairs) => {
      const existing = get().tasks;
      const slots: NewTaskSlot[] = [];

      for (const { from, to } of pairs) {
        if (from === to) continue;
        const dayTasks = [...getTasksActiveOnDate(existing, from)].sort((a, b) =>
          a.startTime.localeCompare(b.startTime)
        );
        for (const task of dayTasks) slots.push(oneOffCopyOf(task, to));
      }

      const { inputs, skipped } = planBulkCreate(existing, slots);
      const created = await insertTasks(client, userId, inputs);
      if (created.length > 0) set({ tasks: [...get().tasks, ...created] });
      return { created: created.length, skipped };
    },

    applyTemplate: async (userId, dateStr, items) => {
      const existing = get().tasks;
      const slots: NewTaskSlot[] = [...items]
        .sort((a, b) => a.startTime.localeCompare(b.startTime))
        .map((item) => ({
          title: item.title,
          categoryId: item.categoryId,
          date: dateStr,
          startTime: item.startTime,
          endTime: item.endTime,
          isRecurring: false,
          recurrenceFreq: 'weekly' as const,
          recurrenceWeekdays: [],
          recurrenceInterval: 1,
          recurrenceEndDate: null,
          recurrenceCount: null,
          sessionStartNumber: null,
          excludedDates: [],
          doneDates: [],
          cancelledDates: [],
          notes: item.notes,
          ...BLANK_WORK_FIELDS,
        }));

      const { inputs, skipped } = planBulkCreate(existing, slots);
      const created = await insertTasks(client, userId, inputs);
      if (created.length > 0) set({ tasks: [...get().tasks, ...created] });
      return { created: created.length, skipped };
    },

    findSiblingIds: (id) => {
      const target = get().tasks.find((t) => t.id === id);
      if (!target) return [];
      return get()
        .tasks.filter((t) => t.id !== id && sameTemplate(t, target))
        .map((t) => t.id);
    },

    subscribe: (userId) => {
      const channel = client
        .channel(`tasks-changes-${userId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'tasks', filter: `user_id=eq.${userId}` },
          (payload) => {
            if (payload.eventType === 'DELETE') {
              const oldId = (payload.old as { id?: string }).id;
              if (!oldId) return;
              set({ tasks: get().tasks.filter((t) => t.id !== oldId) });
              return;
            }
            const task = rowToTask(payload.new as TaskRow);
            const exists = get().tasks.some((t) => t.id === task.id);
            set({
              tasks: exists ? get().tasks.map((t) => (t.id === task.id ? task : t)) : [...get().tasks, task],
            });
          }
        )
        .subscribe();

      return () => {
        client.removeChannel(channel);
      };
    },
  }));
}

export type TaskStore = ReturnType<typeof createTaskStore>;
