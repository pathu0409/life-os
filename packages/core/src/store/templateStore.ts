import { create } from 'zustand';
import type { SupabaseClient } from '../api/supabaseClient';
import type { ScheduleTemplate, ScheduleTemplateInput } from '../types';
import {
  deleteScheduleTemplate,
  listScheduleTemplates,
  upsertScheduleTemplate,
} from '../api/templatesApi';

export interface TemplateState {
  templates: ScheduleTemplate[];
  loading: boolean;
  error: string | null;
  load: (userId: string) => Promise<void>;
  save: (userId: string, input: ScheduleTemplateInput) => Promise<ScheduleTemplate>;
  remove: (userId: string, id: string) => Promise<void>;
}

export function createTemplateStore(client: SupabaseClient) {
  return create<TemplateState>((set, get) => ({
    templates: [],
    loading: false,
    error: null,

    load: async (userId) => {
      set({ loading: true, error: null });
      try {
        const templates = await listScheduleTemplates(client, userId);
        set({ templates, loading: false });
      } catch (err) {
        set({ error: (err as Error).message, loading: false });
      }
    },

    save: async (userId, input) => {
      const saved = await upsertScheduleTemplate(client, userId, input);
      const exists = get().templates.some((t) => t.id === saved.id);
      set({
        templates: exists ? get().templates.map((t) => (t.id === saved.id ? saved : t)) : [...get().templates, saved],
      });
      return saved;
    },

    remove: async (userId, id) => {
      await deleteScheduleTemplate(client, userId, id);
      set({ templates: get().templates.filter((t) => t.id !== id) });
    },
  }));
}

export type TemplateStore = ReturnType<typeof createTemplateStore>;
