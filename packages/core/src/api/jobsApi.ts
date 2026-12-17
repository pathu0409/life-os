import type { SupabaseClient } from './supabaseClient';
import type { Job, JobActivity, JobActivityInput, JobInput, PayModel } from '../types';
import { normalizeFeedback } from '../domain/feedback';
import { normalizeHomework } from '../domain/homework';
import {
  hasChecklistColumns,
  hasFeedbackColumn,
  hasHomeworkColumn,
  isMissingColumnError,
  markChecklistColumnsMissing,
  markFeedbackColumnMissing,
  markHomeworkColumnMissing,
} from './schemaSupport';

export interface JobRow {
  id: string;
  user_id: string;
  category_id: string | null;
  name: string;
  color_preset: string | null;
  custom_color: string | null;
  pay_model: string;
  rate_amount: number | string | null;
  period_minutes: number | null;
  makeup_rate_percent: number | string | null;
  salary_start_month: string | null;
  salary_end_month: string | null;
  is_archived: boolean | null;
  created_at?: string;
}

export interface JobActivityRow {
  id: string;
  user_id: string;
  job_id: string;
  name: string;
  rate_amount: number | string | null;
  period_count: number | string | null;
  checklist: string[] | null;
  homework: unknown;
  feedback?: unknown;
  is_archived: boolean | null;
  created_at?: string;
}

const PAY_MODELS: PayModel[] = ['none', 'hourly', 'per_period', 'per_session', 'manual', 'monthly'];

/** Postgres `numeric` arrives as a string over the wire; normalize to a JS number (or null). */
function toNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function rowToJob(row: JobRow): Job {
  return {
    id: row.id,
    userId: row.user_id,
    categoryId: row.category_id,
    name: row.name,
    colorPreset: row.color_preset as Job['colorPreset'],
    customColor: row.custom_color,
    payModel: PAY_MODELS.includes(row.pay_model as PayModel) ? (row.pay_model as PayModel) : 'hourly',
    rateAmount: toNumber(row.rate_amount),
    periodMinutes: row.period_minutes,
    makeupRatePercent: toNumber(row.makeup_rate_percent),
    salaryStartMonth: row.salary_start_month,
    salaryEndMonth: row.salary_end_month,
    isArchived: row.is_archived ?? false,
    createdAt: row.created_at,
  };
}

export function rowToJobActivity(row: JobActivityRow): JobActivity {
  return {
    id: row.id,
    userId: row.user_id,
    jobId: row.job_id,
    name: row.name,
    rateAmount: toNumber(row.rate_amount),
    periodCount: toNumber(row.period_count),
    checklist: row.checklist ?? [],
    homework: normalizeHomework(row.homework),
    feedback: normalizeFeedback(row.feedback),
    isArchived: row.is_archived ?? false,
    createdAt: row.created_at,
  };
}

export async function listJobs(client: SupabaseClient, userId: string): Promise<Job[]> {
  const { data, error } = await client
    .from('jobs')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => rowToJob(row as JobRow));
}

export async function listJobActivities(client: SupabaseClient, userId: string): Promise<JobActivity[]> {
  const { data, error } = await client
    .from('job_activities')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => rowToJobActivity(row as JobActivityRow));
}

export async function upsertJob(client: SupabaseClient, userId: string, input: JobInput): Promise<Job> {
  const row: Partial<JobRow> & { user_id: string } = {
    user_id: userId,
    category_id: input.categoryId,
    name: input.name,
    color_preset: input.colorPreset,
    custom_color: input.customColor,
    pay_model: input.payModel,
    rate_amount: input.rateAmount,
    period_minutes: input.periodMinutes,
    makeup_rate_percent: input.makeupRatePercent,
    salary_start_month: input.salaryStartMonth,
    salary_end_month: input.salaryEndMonth,
    is_archived: input.isArchived,
  };
  if (input.id) row.id = input.id;

  const { data, error } = await client.from('jobs').upsert(row).select().single();
  if (error) throw error;
  return rowToJob(data as JobRow);
}

export async function upsertJobActivity(
  client: SupabaseClient,
  userId: string,
  input: JobActivityInput
): Promise<JobActivity> {
  const row: Partial<JobActivityRow> & { user_id: string } = {
    user_id: userId,
    job_id: input.jobId,
    name: input.name,
    rate_amount: input.rateAmount,
    period_count: input.periodCount,
    checklist: input.checklist,
    is_archived: input.isArchived,
  };
  if (input.id) row.id = input.id;
  // Left out unless given, so saving a class's name or rate never rewrites its homework.
  if (input.homework && hasHomeworkColumn()) row.homework = input.homework;
  if (input.feedback && hasFeedbackColumn()) row.feedback = input.feedback;
  // Same bargain as tasks: a mục con must stay saveable on a database that has
  // not had migrations 0010/0011 run against it — only those fields go missing.
  if (!hasChecklistColumns()) delete row.checklist;

  let { data, error } = await client.from('job_activities').upsert(row).select().single();
  for (let attempt = 0; attempt < 3 && error; attempt++) {
    if (isMissingColumnError(error, 'checklist')) {
      markChecklistColumnsMissing();
      delete row.checklist;
    } else if (isMissingColumnError(error, 'homework')) {
      markHomeworkColumnMissing();
      delete row.homework;
    } else if (isMissingColumnError(error, 'feedback')) {
      markFeedbackColumnMissing();
      delete row.feedback;
    } else {
      break;
    }
    ({ data, error } = await client.from('job_activities').upsert(row).select().single());
  }
  if (error) throw error;
  return rowToJobActivity(data as JobActivityRow);
}

export async function deleteJob(client: SupabaseClient, userId: string, id: string): Promise<void> {
  const { error } = await client.from('jobs').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}

export async function deleteJobActivity(client: SupabaseClient, userId: string, id: string): Promise<void> {
  const { error } = await client.from('job_activities').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}
