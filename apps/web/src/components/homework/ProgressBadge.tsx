import type { ProgressLevel } from '@life-os/core';
import { percentOf, progressLevel } from '@life-os/core';

interface ProgressBadgeProps {
  done: number;
  total: number;
}

/** "2/4" as a badge whose colour says the state at a glance: none yet, in progress, or complete. */
export function ProgressBadge({ done, total }: ProgressBadgeProps) {
  if (total === 0) return <span className="text-xs text-slate-400 dark:text-slate-500">—</span>;
  const tone =
    done >= total
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
      : done > 0
        ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400';
  return (
    <span className={`inline-block min-w-[2.75rem] px-2 py-0.5 rounded-full text-center text-[11px] font-bold tabular-nums ${tone}`}>
      {done}/{total}
    </span>
  );
}

/** Green when most work is in, amber in the middle, red when little is. */
const LEVEL_TEXT: Record<ProgressLevel, string> = {
  good: 'text-emerald-600 dark:text-emerald-400',
  fair: 'text-amber-600 dark:text-amber-400',
  poor: 'text-rose-600 dark:text-rose-400',
};

const LEVEL_FILL: Record<ProgressLevel, string> = {
  good: 'bg-emerald-500',
  fair: 'bg-amber-400',
  poor: 'bg-rose-500',
};

/**
 * Share of the work handed in so far, as a bar with its percentage — green,
 * amber or red by how much is in. `done` is pieces handed in, not only marked.
 */
export function ProgressBar({ done, total }: ProgressBadgeProps) {
  if (total === 0) return <span className="text-xs text-slate-400 dark:text-slate-500">—</span>;
  const pct = percentOf(done, total);
  const level = progressLevel(pct);
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 flex-1 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
        <span className={`block h-full rounded-full ${LEVEL_FILL[level]}`} style={{ width: `${pct}%` }} />
      </span>
      <span className={`w-9 text-right text-[11px] font-extrabold tabular-nums ${LEVEL_TEXT[level]}`}>{pct}%</span>
    </span>
  );
}

/** The big number for a grid row: "75%" in its level's colour, with "6/8 bài" beneath. */
export function RateValue({ done, total }: ProgressBadgeProps) {
  if (total === 0) return <span className="text-xs text-slate-400 dark:text-slate-500">—</span>;
  const pct = percentOf(done, total);
  return (
    <span className="block leading-tight">
      <span className={`block text-sm font-extrabold tabular-nums ${LEVEL_TEXT[progressLevel(pct)]}`}>{pct}%</span>
      <span className="block text-[10px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
        {done}/{total} bài
      </span>
    </span>
  );
}
