import { create } from 'zustand';
import type { SupabaseClient } from '../api/supabaseClient';
import type { Transaction, TransactionInput } from '../types';
import { deleteTransaction, listTransactions, upsertTransaction } from '../api/transactionsApi';

export interface TransactionState {
  transactions: Transaction[];
  loading: boolean;
  error: string | null;
  load: (userId: string) => Promise<void>;
  save: (userId: string, input: TransactionInput) => Promise<Transaction>;
  remove: (userId: string, id: string) => Promise<void>;
  /** Flips a settled pay period between "waiting" and "received". */
  setReceived: (userId: string, id: string, isReceived: boolean) => Promise<void>;
}

/** Newest first, matching how the ledger reads on screen. */
function byDateDesc(a: Transaction, b: Transaction): number {
  return b.occurredOn.localeCompare(a.occurredOn);
}

export function createTransactionStore(client: SupabaseClient) {
  return create<TransactionState>((set, get) => ({
    transactions: [],
    loading: false,
    error: null,

    load: async (userId) => {
      set({ loading: true, error: null });
      try {
        const transactions = await listTransactions(client, userId);
        set({ transactions, loading: false });
      } catch (err) {
        set({ error: (err as Error).message, loading: false });
      }
    },

    save: async (userId, input) => {
      const saved = await upsertTransaction(client, userId, input);
      const exists = get().transactions.some((t) => t.id === saved.id);
      const next = exists
        ? get().transactions.map((t) => (t.id === saved.id ? saved : t))
        : [...get().transactions, saved];
      set({ transactions: next.sort(byDateDesc) });
      return saved;
    },

    remove: async (userId, id) => {
      await deleteTransaction(client, userId, id);
      set({ transactions: get().transactions.filter((t) => t.id !== id) });
    },

    setReceived: async (userId, id, isReceived) => {
      const target = get().transactions.find((t) => t.id === id);
      if (!target) return;
      await get().save(userId, { ...target, isReceived });
    },
  }));
}

export type TransactionStore = ReturnType<typeof createTransactionStore>;
