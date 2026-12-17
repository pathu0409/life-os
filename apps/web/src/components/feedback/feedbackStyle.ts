import type { AttendanceStatus, FeedbackScore, FeedbackSessionType } from '@life-os/core';

/** Score buttons: a cool-to-warm ramp so a row of scores reads at a glance. */
export const SCORE_ACTIVE: Record<FeedbackScore, string> = {
  1: 'bg-rose-500 border-rose-500 text-white shadow-sm',
  2: 'bg-orange-500 border-orange-500 text-white shadow-sm',
  3: 'bg-amber-400 border-amber-400 text-slate-900 shadow-sm',
  4: 'bg-lime-500 border-lime-500 text-white shadow-sm',
  5: 'bg-emerald-500 border-emerald-500 text-white shadow-sm',
};

export const SCORE_IDLE =
  'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300';

export const ATTENDANCE_META: Record<
  AttendanceStatus,
  { label: string; short: string; icon: string; text: string; active: string }
> = {
  present: {
    label: 'Đúng giờ',
    short: 'Đúng giờ',
    icon: 'fa-check',
    text: 'text-emerald-600 dark:text-emerald-400',
    active: 'bg-emerald-500 border-emerald-500 text-white',
  },
  late: {
    label: 'Đi trễ',
    short: 'Trễ',
    icon: 'fa-clock',
    text: 'text-amber-500 dark:text-amber-400',
    active: 'bg-amber-500 border-amber-500 text-white',
  },
  absent: {
    label: 'Vắng',
    short: 'Vắng',
    icon: 'fa-xmark',
    text: 'text-rose-500 dark:text-rose-400',
    active: 'bg-rose-500 border-rose-500 text-white',
  },
};

export const TYPE_META: Record<FeedbackSessionType, { label: string; chip: string }> = {
  programming: {
    label: 'Lập trình',
    chip: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
  },
  robotics: {
    label: 'Robotics',
    chip: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
  },
  project: {
    label: 'Dự án',
    chip: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
  },
  summary: {
    label: 'Demo · Cuối khóa',
    chip: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  // The demo session's scoring kinds; the session itself is typed 'summary'.
  demoProgramming: {
    label: 'Demo · Cuối khóa',
    chip: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  demoRobotics: {
    label: 'Demo · Cuối khóa',
    chip: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
};

export const FIELD_CLASS =
  'w-full resize-none px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-400';
