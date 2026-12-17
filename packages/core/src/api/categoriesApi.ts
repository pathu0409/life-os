import type { SupabaseClient } from './supabaseClient';
import type { Category, CategoryInput } from '../types';

export interface CategoryRow {
  id: string;
  user_id: string;
  name: string;
  color_preset: string | null;
  custom_color: string | null;
  weekly_goal_minutes: number | null;
  created_at?: string;
}

export function rowToCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    colorPreset: row.color_preset as Category['colorPreset'],
    customColor: row.custom_color,
    weeklyGoalMinutes: row.weekly_goal_minutes,
    createdAt: row.created_at,
  };
}

export async function listCategories(client: SupabaseClient, userId: string): Promise<Category[]> {
  const { data, error } = await client
    .from('categories')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(rowToCategory);
}

export async function upsertCategory(client: SupabaseClient, userId: string, input: CategoryInput): Promise<Category> {
  const row: CategoryRow = {
    id: input.id,
    user_id: userId,
    name: input.name,
    color_preset: input.colorPreset,
    custom_color: input.customColor,
    weekly_goal_minutes: input.weeklyGoalMinutes,
  };
  const { data, error } = await client.from('categories').upsert(row).select().single();
  if (error) throw error;
  return rowToCategory(data as CategoryRow);
}

export async function insertDefaultCategories(
  client: SupabaseClient,
  userId: string,
  seeds: CategoryInput[]
): Promise<Category[]> {
  const rows: CategoryRow[] = seeds.map((s) => ({
    id: s.id,
    user_id: userId,
    name: s.name,
    color_preset: s.colorPreset,
    custom_color: s.customColor,
    weekly_goal_minutes: s.weeklyGoalMinutes,
  }));
  const { data, error } = await client.from('categories').insert(rows).select();
  if (error) throw error;
  return (data ?? []).map(rowToCategory);
}

export async function deleteCategory(client: SupabaseClient, userId: string, id: string): Promise<void> {
  const { error } = await client.from('categories').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}
