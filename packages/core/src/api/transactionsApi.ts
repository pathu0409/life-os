import type { SupabaseClient } from './supabaseClient';
import type { Transaction, TransactionInput, TransactionKind } from '../types';

export interface TransactionRow {
  id: string;
  user_id: string;
  kind: string;
  amount: number | string;
  occurred_on: string;
  category: string | null;
  note: string | null;
  job_id: string | null;
  period_start: string | null;
  period_end: string | null;
  is_received: boolean | null;
  created_at?: string;
}

export function rowToTransaction(row: TransactionRow): Transaction {
  const amount = typeof row.amount === 'number' ? row.amount : Number(row.amount);
  return {
    id: row.id,
    userId: row.user_id,
    kind: (row.kind === 'expense' ? 'expense' : 'income') as TransactionKind,
    amount: Number.isFinite(amount) ? amount : 0,
    occurredOn: row.occurred_on,
    category: row.category,
    note: row.note,
    jobId: row.job_id,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    isReceived: row.is_received ?? true,
    createdAt: row.created_at,
  };
}

export async function listTransactions(client: SupabaseClient, userId: string): Promise<Transaction[]> {
  const { data, error } = await client
    .from('transactions')
    .select('*')
    .eq('user_id', userId)
    .order('occurred_on', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => rowToTransaction(row as TransactionRow));
}

export async function upsertTransaction(
  client: SupabaseClient,
  userId: string,
  input: TransactionInput
): Promise<Transaction> {
  const row: Partial<TransactionRow> & { user_id: string } = {
    user_id: userId,
    kind: input.kind,
    amount: input.amount,
    occurred_on: input.occurredOn,
    category: input.category,
    note: input.note,
    job_id: input.jobId,
    period_start: input.periodStart,
    period_end: input.periodEnd,
    is_received: input.isReceived,
  };
  if (input.id) row.id = input.id;

  const { data, error } = await client.from('transactions').upsert(row).select().single();
  if (error) throw error;
  return rowToTransaction(data as TransactionRow);
}

export async function deleteTransaction(client: SupabaseClient, userId: string, id: string): Promise<void> {
  const { error } = await client.from('transactions').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}
