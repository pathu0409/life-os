import { create } from 'zustand';
import type { SupabaseClient } from '../api/supabaseClient';
import type { Category, CategoryInput } from '../types';
import {
  deleteCategory,
  insertDefaultCategories,
  listCategories,
  rowToCategory,
  upsertCategory,
  type CategoryRow,
} from '../api/categoriesApi';
import { DEFAULT_CATEGORY_SEEDS } from '../domain/colorPresets';

export interface CategoryState {
  categories: Category[];
  loading: boolean;
  error: string | null;
  load: (userId: string) => Promise<void>;
  save: (userId: string, input: CategoryInput) => Promise<void>;
  remove: (userId: string, id: string) => Promise<void>;
  /** Subscribes to realtime changes on this user's categories (other tabs/devices). Returns an unsubscribe function. */
  subscribe: (userId: string) => () => void;
}

export function createCategoryStore(client: SupabaseClient) {
  return create<CategoryState>((set, get) => ({
    categories: [],
    loading: false,
    error: null,
    load: async (userId) => {
      set({ loading: true, error: null });
      try {
        let categories = await listCategories(client, userId);
        // First-ever login: seed the default category set once, on the cloud row itself.
        if (categories.length === 0) {
          categories = await insertDefaultCategories(client, userId, DEFAULT_CATEGORY_SEEDS);
        }
        set({ categories, loading: false });
      } catch (err) {
        set({ error: (err as Error).message, loading: false });
      }
    },
    save: async (userId, input) => {
      const saved = await upsertCategory(client, userId, input);
      const exists = get().categories.some((c) => c.id === saved.id);
      set({
        categories: exists ? get().categories.map((c) => (c.id === saved.id ? saved : c)) : [...get().categories, saved],
      });
    },
    remove: async (userId, id) => {
      // The categories→tasks FK is ON DELETE SET NULL (see supabase/migrations),
      // so tasks referencing this category fall back to "no category" server-side.
      await deleteCategory(client, userId, id);
      set({ categories: get().categories.filter((c) => c.id !== id) });
    },

    subscribe: (userId) => {
      const channel = client
        .channel(`categories-changes-${userId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'categories', filter: `user_id=eq.${userId}` },
          (payload) => {
            if (payload.eventType === 'DELETE') {
              const oldId = (payload.old as { id?: string }).id;
              if (!oldId) return;
              set({ categories: get().categories.filter((c) => c.id !== oldId) });
              return;
            }
            const category = rowToCategory(payload.new as CategoryRow);
            const exists = get().categories.some((c) => c.id === category.id);
            set({
              categories: exists
                ? get().categories.map((c) => (c.id === category.id ? category : c))
                : [...get().categories, category],
            });
          }
        )
        .subscribe();

      return () => {
        client.removeChannel(channel);
      };
    },
  }));
}

export type CategoryStore = ReturnType<typeof createCategoryStore>;
