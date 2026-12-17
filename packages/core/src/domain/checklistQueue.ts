import type { DateRange, JobActivity, Task } from '../types';
import { enumerateDates } from './dateUtils';
import { getTasksActiveOnDate, occurrenceStatus } from './recurrence';
import { sessionChecklist, type SessionChecklistItem } from './sessionChecklist';

/** One session that owes its lớp something, resolved against a date. */
export interface ChecklistSession {
  taskId: string;
  dateStr: string;
  jobId: string | null;
  activityId: string | null;
  /** The lớp's name — what the chores actually belong to — falling back to the task's own title. */
  name: string;
  items: SessionChecklistItem[];
  doneCount: number;
  total: number;
  isComplete: boolean;
}

export interface ChecklistQueueSummary {
  sessions: number;
  /** Sessions with at least one chore still open. */
  outstandingSessions: number;
  outstandingItems: number;
  doneItems: number;
  totalItems: number;
}

/**
 * Every session in a date range whose lớp asks for chores after each meeting,
 * in date order.
 *
 * Cancelled sessions are left out: a class that never met owes no write-up.
 * A lớp with an empty checklist produces nothing rather than a row of zero
 * boxes, so the queue only ever contains work that exists.
 */
export function buildChecklistQueue(
  tasks: Task[],
  activitiesById: Map<string, JobActivity>,
  range: DateRange
): ChecklistSession[] {
  const out: ChecklistSession[] = [];

  for (const dateStr of enumerateDates(range)) {
    for (const task of getTasksActiveOnDate(tasks, dateStr)) {
      if (occurrenceStatus(task, dateStr) === 'cancelled') continue;
      const activity = task.activityId ? activitiesById.get(task.activityId) : undefined;
      const checklist = sessionChecklist(task, dateStr, activity);
      if (checklist.total === 0) continue;

      out.push({
        taskId: task.id,
        dateStr,
        jobId: task.jobId,
        activityId: task.activityId,
        name: activity?.name ?? task.title,
        items: checklist.items,
        doneCount: checklist.doneCount,
        total: checklist.total,
        isComplete: !checklist.hasOutstanding,
      });
    }
  }

  return out.sort((a, b) => a.dateStr.localeCompare(b.dateStr) || a.name.localeCompare(b.name));
}

export function summarizeChecklistQueue(sessions: ChecklistSession[]): ChecklistQueueSummary {
  let outstandingSessions = 0;
  let doneItems = 0;
  let totalItems = 0;

  for (const session of sessions) {
    if (!session.isComplete) outstandingSessions += 1;
    doneItems += session.doneCount;
    totalItems += session.total;
  }

  return {
    sessions: sessions.length,
    outstandingSessions,
    outstandingItems: totalItems - doneItems,
    doneItems,
    totalItems,
  };
}
