import { create } from 'zustand';
import type { SupabaseClient } from '../api/supabaseClient';
import type { Job, JobActivity, JobActivityInput, JobInput } from '../types';
import {
  deleteJob,
  deleteJobActivity,
  listJobActivities,
  listJobs,
  upsertJob,
  upsertJobActivity,
} from '../api/jobsApi';
import { probeChecklistColumns, probeFeedbackColumn, probeHomeworkColumn } from '../api/schemaSupport';

export interface JobState {
  jobs: Job[];
  activities: JobActivity[];
  loading: boolean;
  error: string | null;
  /**
   * False while migration `0010` has not been run: the checklist can be typed
   * but nothing will be stored, so the UI says so instead of silently losing
   * every tick.
   */
  checklistSupported: boolean;
  /** False while migration `0011` has not been run: homework can be marked but nothing is stored. */
  homeworkSupported: boolean;
  /** False while migration `0012` has not been run: feedback can be written but nothing is stored. */
  feedbackSupported: boolean;
  /** Loads jobs and their activities together — the two are never useful apart. */
  load: (userId: string) => Promise<void>;
  saveJob: (userId: string, input: JobInput) => Promise<Job>;
  removeJob: (userId: string, id: string) => Promise<void>;
  saveActivity: (userId: string, input: JobActivityInput) => Promise<JobActivity>;
  removeActivity: (userId: string, id: string) => Promise<void>;
}

export function createJobStore(client: SupabaseClient) {
  return create<JobState>((set, get) => ({
    jobs: [],
    activities: [],
    loading: false,
    error: null,
    checklistSupported: true,
    homeworkSupported: true,
    feedbackSupported: true,

    load: async (userId) => {
      set({ loading: true, error: null });
      try {
        const [jobs, activities, checklistSupported, homeworkSupported, feedbackSupported] = await Promise.all([
          listJobs(client, userId),
          listJobActivities(client, userId),
          probeChecklistColumns(client),
          probeHomeworkColumn(client),
          probeFeedbackColumn(client),
        ]);
        set({ jobs, activities, checklistSupported, homeworkSupported, feedbackSupported, loading: false });
      } catch (err) {
        set({ error: (err as Error).message, loading: false });
      }
    },

    saveJob: async (userId, input) => {
      const saved = await upsertJob(client, userId, input);
      const exists = get().jobs.some((j) => j.id === saved.id);
      set({ jobs: exists ? get().jobs.map((j) => (j.id === saved.id ? saved : j)) : [...get().jobs, saved] });
      return saved;
    },

    removeJob: async (userId, id) => {
      // job_activities cascade server-side; tasks fall back to no job (ON DELETE SET NULL).
      await deleteJob(client, userId, id);
      set({
        jobs: get().jobs.filter((j) => j.id !== id),
        activities: get().activities.filter((a) => a.jobId !== id),
      });
    },

    saveActivity: async (userId, input) => {
      let saved: JobActivity;
      try {
        saved = await upsertJobActivity(client, userId, input);
      } catch (err) {
        // The write was refused: resync so the list shows what the database really holds before the caller reports it.
        try {
          set({ jobs: await listJobs(client, userId), activities: await listJobActivities(client, userId) });
        } catch {
          /* keep the current list */
        }
        throw err;
      }
      const exists = get().activities.some((a) => a.id === saved.id);
      set({
        activities: exists
          ? get().activities.map((a) => (a.id === saved.id ? saved : a))
          : [...get().activities, saved],
      });
      return saved;
    },

    removeActivity: async (userId, id) => {
      await deleteJobActivity(client, userId, id);
      set({ activities: get().activities.filter((a) => a.id !== id) });
      // Take the database's word for what is left: a stale copy here (a class removed or re-added elsewhere) is what makes
      // a just-deleted class look still there, or a new one seem not to appear.
      try {
        set({ activities: await listJobActivities(client, userId) });
      } catch {
        /* the optimistic update above stands */
      }
    },
  }));
}

export type JobStore = ReturnType<typeof createJobStore>;
