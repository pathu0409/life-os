import type { SupabaseClient } from './supabaseClient';
import type { Task, TaskInput } from '../types';
import { defaultRecurrenceFor } from '../domain/recurrence';
import { hasChecklistColumns, isMissingColumnError, markChecklistColumnsMissing } from './schemaSupport';

export interface TaskRow {
  id: string;
  user_id: string;
  title: string;
  category_id: string | null;
  task_date: string;
  start_time: string;
  end_time: string;
  is_recurring: boolean;
  recurrence_freq: string | null;
  recurrence_weekdays: number[] | null;
  recurrence_interval: number | null;
  recurrence_end_date: string | null;
  recurrence_count: number | null;
  session_start_number: number | null;
  excluded_dates: string[] | null;
  done_dates: string[] | null;
  cancelled_dates: string[] | null;
  notes: string | null;
  job_id: string | null;
  activity_id: string | null;
  period_count: number | string | null;
  earning_override: number | string | null;
  is_makeup: boolean | null;
  is_judge?: boolean | null;
  detached_from_id: string | null;
  checklist_done: Record<string, string[]> | null;
  created_at?: string;
}

/**
 * Reads the `checklist_done` jsonb back defensively: it is free-form to
 * Postgres, and one malformed row must not take the whole calendar down.
 * Anything that is not "date → list of strings" is dropped.
 */
function toChecklistDone(value: TaskRow['checklist_done']): Record<string, string[]> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: Record<string, string[]> = {};
  for (const [dateStr, items] of Object.entries(value)) {
    if (!Array.isArray(items)) continue;
    const texts = items.filter((item): item is string => typeof item === 'string');
    if (texts.length > 0) result[dateStr] = texts;
  }
  return result;
}

/** Postgres `numeric` arrives as a string over the wire; normalize to a JS number (or null). */
function toNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Maps a DB row to a `Task`, normalizing recurrence so callers never see a
 * half-specified rule. Rows written before flexible recurrence existed have
 * null recurrence columns; they fall back to "weekly on the anchor date's own
 * weekday", which is exactly what those rows meant.
 */
export function rowToTask(row: TaskRow): Task {
  const defaults = defaultRecurrenceFor(row.task_date);
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    categoryId: row.category_id,
    date: row.task_date,
    startTime: row.start_time.substring(0, 5),
    endTime: row.end_time.substring(0, 5),
    isRecurring: row.is_recurring,
    recurrenceFreq: row.recurrence_freq === 'daily' ? 'daily' : defaults.recurrenceFreq,
    recurrenceWeekdays:
      row.recurrence_weekdays && row.recurrence_weekdays.length > 0
        ? row.recurrence_weekdays
        : defaults.recurrenceWeekdays,
    recurrenceInterval: row.recurrence_interval && row.recurrence_interval > 0 ? row.recurrence_interval : 1,
    recurrenceEndDate: row.recurrence_end_date,
    recurrenceCount: row.recurrence_count && row.recurrence_count > 0 ? row.recurrence_count : null,
    sessionStartNumber: row.session_start_number,
    excludedDates: row.excluded_dates ?? [],
    doneDates: row.done_dates ?? [],
    cancelledDates: row.cancelled_dates ?? [],
    notes: row.notes,
    jobId: row.job_id,
    activityId: row.activity_id,
    periodCount: toNumber(row.period_count),
    earningOverride: toNumber(row.earning_override),
    isMakeup: row.is_makeup ?? false,
    isJudge: row.is_judge ?? false,
    detachedFromId: row.detached_from_id,
    checklistDone: toChecklistDone(row.checklist_done),
    createdAt: row.created_at,
  };
}

function taskInputToRow(userId: string, input: TaskInput): Partial<TaskRow> & { user_id: string } {
  const row: Partial<TaskRow> & { user_id: string } = {
    user_id: userId,
    title: input.title,
    category_id: input.categoryId,
    task_date: input.date,
    start_time: input.startTime,
    end_time: input.endTime,
    is_recurring: input.isRecurring,
    recurrence_freq: input.isRecurring ? input.recurrenceFreq : null,
    recurrence_weekdays: input.isRecurring && input.recurrenceFreq === 'weekly' ? input.recurrenceWeekdays : null,
    recurrence_interval: input.isRecurring && input.recurrenceFreq === 'daily' ? input.recurrenceInterval : null,
    recurrence_end_date: input.recurrenceEndDate,
    recurrence_count: input.isRecurring ? input.recurrenceCount : null,
    session_start_number: input.sessionStartNumber,
    excluded_dates: input.excludedDates,
    done_dates: input.doneDates,
    cancelled_dates: input.cancelledDates,
    notes: input.notes,
    job_id: input.jobId,
    activity_id: input.activityId,
    period_count: input.periodCount,
    earning_override: input.earningOverride,
    is_makeup: input.isMakeup,
    detached_from_id: input.detachedFromId,
    checklist_done: input.checklistDone,
  };
  // Sending a column the database has not got fails the whole row, so a
  // schedule cannot be saved at all until migration 0010 runs. The schedule
  // matters more than the ticks.
  if (!hasChecklistColumns()) delete row.checklist_done;
  // Only sent when set: a database that has not run the judge migration yet must keep saving ordinary sessions.
  if (input.isJudge) row.is_judge = true;
  return row;
}

/**
 * Runs a write, and if it bounced only because `checklist_done` is missing,
 * remembers that and runs it once more without the field. The retry costs one
 * round trip on the first save of a session and nothing afterwards.
 */
async function withChecklistFallback(
  rows: (Partial<TaskRow> & { user_id: string })[],
  run: () => PromiseLike<{ data: unknown; error: unknown }>
): Promise<unknown> {
  let { data, error } = await run();
  if (error && isMissingColumnError(error, 'checklist_done')) {
    markChecklistColumnsMissing();
    for (const row of rows) delete row.checklist_done;
    ({ data, error } = await run());
  }
  if (error) throw error;
  return data;
}

export async function listTasks(client: SupabaseClient, userId: string): Promise<Task[]> {
  const { data, error } = await client
    .from('tasks')
    .select('*')
    .eq('user_id', userId)
    .order('task_date', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(rowToTask);
}

/**
 * Create or update a task. When `input.id` is set this is a real update
 * (the row's primary key is sent so Supabase updates in place instead of
 * inserting a duplicate row) — this is the fix for the old app's bug where
 * every save upserted only the last task in the in-memory array with no id.
 */
export async function upsertTask(client: SupabaseClient, userId: string, input: TaskInput): Promise<Task> {
  const row = taskInputToRow(userId, input);
  if (input.id) row.id = input.id;

  const data = await withChecklistFallback([row], () => client.from('tasks').upsert(row).select().single());
  return rowToTask(data as TaskRow);
}

/**
 * Inserts many brand-new tasks in one round trip — used by "copy this
 * day/week" and "apply template", where writing one row at a time would mean
 * dozens of sequential requests. Any `id` on the inputs is ignored: these are
 * always new rows.
 */
export async function insertTasks(client: SupabaseClient, userId: string, inputs: TaskInput[]): Promise<Task[]> {
  if (inputs.length === 0) return [];
  const rows = inputs.map((input) => taskInputToRow(userId, input));
  const data = await withChecklistFallback(rows, () => client.from('tasks').insert(rows).select());
  return ((data ?? []) as TaskRow[]).map(rowToTask);
}

export async function deleteTaskById(client: SupabaseClient, userId: string, id: string): Promise<void> {
  const { error } = await client.from('tasks').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

/** Bulk delete by explicit id list (used for "delete all instances of this recurring task"). */
export async function deleteTasksByIds(client: SupabaseClient, userId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await client.from('tasks').delete().eq('user_id', userId).in('id', ids);
  if (error) throw error;
}
