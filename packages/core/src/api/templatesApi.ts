import type { SupabaseClient } from './supabaseClient';
import type { ScheduleTemplate, ScheduleTemplateInput, ScheduleTemplateItem } from '../types';

export interface ScheduleTemplateRow {
  id: string;
  user_id: string;
  name: string;
  items: unknown;
  created_at?: string;
}

/**
 * `items` is a jsonb column, so Postgres hands back whatever was stored there.
 * Coerce defensively: a template written by an older/newer client, or hand-
 * edited in the SQL editor, must never crash the calendar.
 */
function coerceItems(raw: unknown): ScheduleTemplateItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry): ScheduleTemplateItem[] => {
    if (typeof entry !== 'object' || entry === null) return [];
    const item = entry as Record<string, unknown>;
    if (typeof item.title !== 'string' || typeof item.startTime !== 'string' || typeof item.endTime !== 'string') {
      return [];
    }
    return [
      {
        title: item.title,
        categoryId: typeof item.categoryId === 'string' ? item.categoryId : null,
        startTime: item.startTime,
        endTime: item.endTime,
        notes: typeof item.notes === 'string' ? item.notes : null,
      },
    ];
  });
}

export function rowToScheduleTemplate(row: ScheduleTemplateRow): ScheduleTemplate {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    items: coerceItems(row.items),
    createdAt: row.created_at,
  };
}

export async function listScheduleTemplates(client: SupabaseClient, userId: string): Promise<ScheduleTemplate[]> {
  const { data, error } = await client
    .from('schedule_templates')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => rowToScheduleTemplate(row as ScheduleTemplateRow));
}

export async function upsertScheduleTemplate(
  client: SupabaseClient,
  userId: string,
  input: ScheduleTemplateInput
): Promise<ScheduleTemplate> {
  const row: Partial<ScheduleTemplateRow> & { user_id: string } = {
    user_id: userId,
    name: input.name,
    items: input.items,
  };
  if (input.id) row.id = input.id;

  const { data, error } = await client.from('schedule_templates').upsert(row).select().single();
  if (error) throw error;
  return rowToScheduleTemplate(data as ScheduleTemplateRow);
}

export async function deleteScheduleTemplate(client: SupabaseClient, userId: string, id: string): Promise<void> {
  const { error } = await client.from('schedule_templates').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}
