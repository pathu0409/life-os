import { create } from 'zustand';

export type ToastTone = 'indigo' | 'emerald' | 'rose';

/** A single thing the user can do about what just happened — in practice, "Hoàn tác". */
export interface ToastAction {
  label: string;
  run: () => void;
}

interface ToastState {
  message: string | null;
  icon: string;
  tone: ToastTone;
  action: ToastAction | null;
  show: (message: string, tone?: ToastTone, icon?: string) => void;
  /**
   * A toast the user can act on. It stays up twice as long as a plain one,
   * because an offer to undo is worthless if it vanishes before it is read.
   */
  showWithAction: (message: string, action: ToastAction, tone?: ToastTone, icon?: string) => void;
  dismiss: () => void;
}

const DEFAULT_ICON: Record<ToastTone, string> = {
  indigo: 'fa-solid fa-circle-info',
  emerald: 'fa-solid fa-circle-check',
  rose: 'fa-solid fa-trash',
};

const PLAIN_DURATION_MS = 3500;
const ACTION_DURATION_MS = 8000;

let hideTimer: ReturnType<typeof setTimeout> | undefined;

export const useToastStore = create<ToastState>((set) => ({
  message: null,
  icon: DEFAULT_ICON.indigo,
  tone: 'indigo',
  action: null,
  show: (message, tone = 'indigo', icon) => {
    clearTimeout(hideTimer);
    set({ message, tone, icon: icon ?? DEFAULT_ICON[tone], action: null });
    hideTimer = setTimeout(() => set({ message: null, action: null }), PLAIN_DURATION_MS);
  },
  showWithAction: (message, action, tone = 'indigo', icon) => {
    clearTimeout(hideTimer);
    set({ message, tone, icon: icon ?? DEFAULT_ICON[tone], action });
    hideTimer = setTimeout(() => set({ message: null, action: null }), ACTION_DURATION_MS);
  },
  dismiss: () => {
    clearTimeout(hideTimer);
    set({ message: null, action: null });
  },
}));
