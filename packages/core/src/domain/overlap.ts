import type { RecurrenceFreq, Task } from '../types';
import { parseTimeToMinutes } from './dateUtils';
import { defaultRecurrenceFor, recurrencesIntersect, type RecurrenceSpec } from './recurrence';

export interface OverlapCandidate {
  dateStr: string;
  startStr: string;
  endStr: string;
  ignoreTaskId?: string | null;
  isRecurring?: boolean;
  recurrenceFreq?: RecurrenceFreq;
  recurrenceWeekdays?: number[];
  recurrenceInterval?: number;
  recurrenceEndDateStr?: string | null;
  recurrenceCount?: number | null;
  excludedDates?: string[];
  /**
   * Which Mục / Mục con the candidate belongs to. Enables the same-class check
   * in {@link findConflict}; leave `jobId` unset for a time-only check.
   */
  jobId?: string | null;
  activityId?: string | null;
  /** Sessions the candidate has already called off — a Nghỉ is not the class meeting. */
  cancelledDates?: string[];
}

function candidateToSpec(candidate: OverlapCandidate): RecurrenceSpec {
  const defaults = defaultRecurrenceFor(candidate.dateStr);
  return {
    date: candidate.dateStr,
    isRecurring: candidate.isRecurring ?? false,
    recurrenceFreq: candidate.recurrenceFreq ?? defaults.recurrenceFreq,
    recurrenceWeekdays: candidate.recurrenceWeekdays ?? defaults.recurrenceWeekdays,
    recurrenceInterval: candidate.recurrenceInterval ?? defaults.recurrenceInterval,
    recurrenceEndDate: candidate.recurrenceEndDateStr ?? null,
    recurrenceCount: candidate.recurrenceCount ?? null,
    excludedDates: candidate.excludedDates ?? [],
  };
}

/**
 * The same rule with its called-off dates treated as skipped. A Nghỉ session
 * is the record of a class that did *not* happen: it holds no hour, so it can
 * neither clash with what is put in its place (a Grab shift, a trip over a
 * holiday week) nor count as the class meeting that day (a make-up at
 * another hour is exactly right, not a duplicate).
 *
 * Moving dates from `cancelledDates` into `excludedDates` leaves every other
 * date's ordinal unchanged: `occurrenceOrdinal` already refuses to let either
 * kind consume a session number.
 */
function withoutCancelled(spec: RecurrenceSpec): RecurrenceSpec {
  const cancelled = spec.cancelledDates ?? [];
  if (cancelled.length === 0) return spec;
  return { ...spec, excludedDates: [...spec.excludedDates, ...cancelled], cancelledDates: [] };
}

/**
 * The first existing task `candidate` collides with in time, or null when the
 * slot is free. Recurrence is expanded on both sides, so a one-off can clash
 * with a weekly series and two series can clash with each other. Sessions
 * called off on either side hold no hour (see {@link withoutCancelled}); the
 * calendar draws whatever shares a slot with one side by side.
 */
export function findOverlappingTask(tasks: Task[], candidate: OverlapCandidate): Task | null {
  const startMin = parseTimeToMinutes(candidate.startStr);
  const endMin = parseTimeToMinutes(candidate.endStr);
  const ignoreTaskId = candidate.ignoreTaskId ?? null;
  const spec = withoutCancelled({ ...candidateToSpec(candidate), cancelledDates: candidate.cancelledDates });

  for (const task of tasks) {
    if (task.id === ignoreTaskId) continue;

    const taskStartMin = parseTimeToMinutes(task.startTime);
    const taskEndMin = parseTimeToMinutes(task.endTime);
    // Touching slots (one ends exactly when the next starts) are not a clash.
    if (!(startMin < taskEndMin && endMin > taskStartMin)) continue;

    if (recurrencesIntersect(spec, withoutCancelled(task))) return task;
  }

  return null;
}

/**
 * The first existing task for the *same Mục con* that already meets on a day
 * the candidate would land on — at any hour. Null when there is none, or when
 * the candidate carries no `jobId` (unclassified tasks have no "class" to
 * duplicate).
 *
 * Two plain one-offs of the same class on one day are left alone: that is a
 * double shift, not a scheduling slip. The check fires only when at least one
 * side is a series, because that is where "lớp này đã có buổi hôm đó" is a
 * fact the series knows and the person typing the new session may not.
 */
export function findSameClassTask(tasks: Task[], candidate: OverlapCandidate): Task | null {
  if (!candidate.jobId) return null;
  const ignoreTaskId = candidate.ignoreTaskId ?? null;
  const activityId = candidate.activityId ?? null;
  const spec = withoutCancelled({ ...candidateToSpec(candidate), cancelledDates: candidate.cancelledDates });

  for (const task of tasks) {
    if (task.id === ignoreTaskId) continue;
    if (task.jobId !== candidate.jobId || task.activityId !== activityId) continue;
    if (!task.isRecurring && !spec.isRecurring) continue;
    if (recurrencesIntersect(spec, withoutCancelled(task))) return task;
  }

  return null;
}

/** Why a candidate cannot be written as-is. `time` is a clash of hours; `same-class` is the same Mục con twice in one day. */
export type ConflictKind = 'time' | 'same-class';

export interface Conflict {
  kind: ConflictKind;
  task: Task;
}

/**
 * Everything that stands in the way of writing `candidate`, most serious
 * first: an hour clash with anything beats a same-day repeat of one class,
 * because the first can never be right while the second occasionally is.
 */
export function findConflict(tasks: Task[], candidate: OverlapCandidate): Conflict | null {
  const overlapping = findOverlappingTask(tasks, candidate);
  if (overlapping) return { kind: 'time', task: overlapping };
  const sameClass = findSameClassTask(tasks, candidate);
  if (sameClass) return { kind: 'same-class', task: sameClass };
  return null;
}

/** A recurring series a blocked save could be folded into as a make-up session. */
export interface MergeCandidate {
  taskId: string;
  /** The date on that series the new task's own date collided with. */
  occurrenceDate: string;
}

/** The subset of a save's input `mergeableCollision` needs to look at. */
export interface MergeCandidateInput {
  isRecurring: boolean;
  date: string;
  jobId: string | null;
  activityId: string | null;
}

/**
 * Whether a blocked save can be offered as "gộp làm buổi bù" into the series
 * it clashed with, instead of just refused.
 *
 * Deliberately narrow: only a plain (non-recurring) new task clashing with a
 * recurring series for the exact same Mục/Mục con qualifies. Matching on time
 * alone would offer a merge into any unrelated job that happens to sit in the
 * same slot, which is a coincidence, not the same class running late.
 */
export function mergeableCollision(input: MergeCandidateInput, overlapping: Task): MergeCandidate | null {
  if (input.isRecurring || !overlapping.isRecurring) return null;
  if (overlapping.jobId === null || overlapping.jobId !== input.jobId) return null;
  if (overlapping.activityId !== input.activityId) return null;
  return { taskId: overlapping.id, occurrenceDate: input.date };
}
