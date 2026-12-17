import type { SupabaseClient } from './supabaseClient';

/**
 * Whether the database has the two columns migration `0010` adds
 * (`job_activities.checklist`, `tasks.checklist_done`).
 *
 * Postgres rejects a whole statement over one unknown column, so while `0010`
 * is unapplied every task save — checklist or not — came back an error and the
 * calendar could not be written to at all. One optional feature must not be
 * able to do that, so writes drop the field and carry on when the column is
 * not there yet.
 *
 * Module state rather than a parameter threaded through every call: it is a
 * property of the database this build is talking to, and a page load after the
 * migration runs starts it clean again.
 */
let checklistSupported = true;

export function hasChecklistColumns(): boolean {
  return checklistSupported;
}

/**
 * True when the error is Postgres (`42703`, on reads and filters) or PostgREST
 * (`PGRST204`, on writes) saying the column simply is not there — as opposed to
 * a permission, network or constraint failure, which must still surface.
 */
export function isMissingColumnError(error: unknown, column: string): boolean {
  if (!error || typeof error !== 'object') return false;
  const { code, message } = error as { code?: string; message?: string };
  if (code !== '42703' && code !== 'PGRST204') return false;
  return typeof message === 'string' && message.includes(column);
}

/** Asks the database once whether `0010` has been applied. Never throws — an unreachable database is the caller's problem, not this probe's. */
export async function probeChecklistColumns(client: SupabaseClient): Promise<boolean> {
  const { error } = await client.from('job_activities').select('checklist').limit(1);
  if (error && isMissingColumnError(error, 'checklist')) {
    checklistSupported = false;
    return false;
  }
  return checklistSupported;
}

/** Called by a write that just learned the hard way. */
export function markChecklistColumnsMissing(): void {
  checklistSupported = false;
}

/** Same bargain for `job_activities.feedback` (migration `0012`). */
let feedbackSupported = true;

export function hasFeedbackColumn(): boolean {
  return feedbackSupported;
}

export async function probeFeedbackColumn(client: SupabaseClient): Promise<boolean> {
  const { error } = await client.from('job_activities').select('feedback').limit(1);
  if (error && isMissingColumnError(error, 'feedback')) feedbackSupported = false;
  return feedbackSupported;
}

export function markFeedbackColumnMissing(): void {
  feedbackSupported = false;
}

/** Same bargain for `job_activities.homework` (migration `0011`): a class must stay saveable without it. */
let homeworkSupported = true;

export function hasHomeworkColumn(): boolean {
  return homeworkSupported;
}

export async function probeHomeworkColumn(client: SupabaseClient): Promise<boolean> {
  const { error } = await client.from('job_activities').select('homework').limit(1);
  if (error && isMissingColumnError(error, 'homework')) homeworkSupported = false;
  return homeworkSupported;
}

export function markHomeworkColumnMissing(): void {
  homeworkSupported = false;
}
