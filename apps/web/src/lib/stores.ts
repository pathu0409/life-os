import {
  createAuthStore,
  createCategoryStore,
  createJobStore,
  createTaskStore,
  createTemplateStore,
  createTransactionStore,
} from '@life-os/core';
import { supabase } from './supabase';

// Composition root: the only place the web app wires @life-os/core's
// platform-agnostic store factories to a concrete Supabase client.
// A future mobile app would have its own copy of this file pointing at an
// AsyncStorage-backed client, importing the exact same store factories.
export const useAuthStore = createAuthStore(supabase);
export const useCategoryStore = createCategoryStore(supabase);
export const useTaskStore = createTaskStore(supabase);
export const useTemplateStore = createTemplateStore(supabase);
export const useJobStore = createJobStore(supabase);
export const useTransactionStore = createTransactionStore(supabase);
