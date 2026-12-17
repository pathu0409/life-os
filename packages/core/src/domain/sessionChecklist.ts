import type { JobActivity, Task } from '../types';

/**
 * The chores owed after one session, and which of them are done.
 *
 * The list belongs to the lớp (mục con) and the ticks belong to the date, so
 * neither half can be read alone: the class says *what* is owed, the task says
 * *which dates* have settled it. Everything here takes both.
 */

/** What one session still owes its class. */
export interface SessionChecklist {
  items: SessionChecklistItem[];
  doneCount: number;
  total: number;
  /** True when the class asks for something and this session has not finished all of it. */
  hasOutstanding: boolean;
}

export interface SessionChecklistItem {
  text: string;
  done: boolean;
}

/** The chores a class owes per session — blank entries and duplicates dropped. */
export function normalizeChecklist(items: string[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const raw of items) {
    const text = raw.trim();
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    kept.push(text);
  }
  return kept;
}

/** Which items `dateStr` has ticked. Empty for a date nothing was recorded against. */
export function checklistDoneOn(task: Pick<Task, 'checklistDone'>, dateStr: string): string[] {
  return task.checklistDone[dateStr] ?? [];
}

/**
 * One session's standing against its class's list.
 *
 * `activity` is the lớp the session belongs to; a session with no lớp, or one
 * whose lớp asks for nothing, comes back empty rather than as a special case
 * every caller has to check for.
 */
export function sessionChecklist(
  task: Pick<Task, 'checklistDone'>,
  dateStr: string,
  activity: Pick<JobActivity, 'checklist'> | null | undefined
): SessionChecklist {
  const wanted = normalizeChecklist(activity?.checklist ?? []);
  const done = new Set(checklistDoneOn(task, dateStr));
  const items = wanted.map((text) => ({ text, done: done.has(text) }));
  const doneCount = items.filter((item) => item.done).length;
  return {
    items,
    doneCount,
    total: items.length,
    hasOutstanding: items.length > 0 && doneCount < items.length,
  };
}

/**
 * The map with one item ticked or un-ticked on one date.
 *
 * Returns a new map; a date left with nothing ticked is removed entirely
 * rather than kept as an empty list, so the stored jsonb does not accumulate
 * one key per session ever looked at.
 */
export function setChecklistItemDone(
  checklistDone: Record<string, string[]>,
  dateStr: string,
  item: string,
  done: boolean
): Record<string, string[]> {
  const current = checklistDone[dateStr] ?? [];
  const next = done ? (current.includes(item) ? current : [...current, item]) : current.filter((t) => t !== item);

  const result = { ...checklistDone };
  if (next.length === 0) delete result[dateStr];
  else result[dateStr] = next;
  return result;
}
