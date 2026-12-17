import { create } from 'zustand';

interface ActionLockState {
  /** True while a write is in flight. */
  busy: boolean;
  /**
   * Runs `fn` only if nothing else is running.
   *
   * Repeats are **dropped, not queued**. A queue would be the wrong answer
   * here: the presses that pile up are almost always the same press repeated
   * because the first one had no visible effect yet, and replaying them would
   * delete the same session twice or write the same status twice. Dropping
   * makes an impatient double-click mean exactly what one click meant.
   *
   * Returns `undefined` when the call was dropped, so a caller that needs to
   * report something to the user can tell the two cases apart.
   */
  run: <T>(fn: () => Promise<T>) => Promise<T | undefined>;
}

export const useActionLock = create<ActionLockState>((set, get) => ({
  busy: false,
  run: async (fn) => {
    if (get().busy) return undefined;
    set({ busy: true });
    try {
      return await fn();
    } finally {
      set({ busy: false });
    }
  },
}));
