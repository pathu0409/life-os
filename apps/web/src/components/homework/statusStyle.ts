import type { HomeworkCellSummary, HomeworkStatus } from '@life-os/core';
import { HOMEWORK_STATUS_LABEL } from '@life-os/core';

/** The chip a status wears in the grid: solid when work was handed in, outlined when it is owed. */
export const STATUS_STYLE: Record<HomeworkStatus, string> = {
  missing:
    'bg-amber-50 dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-300',
  submitted: 'bg-blue-500 border-blue-500 text-white',
  graded: 'bg-emerald-500 border-emerald-500 text-white',
  redo: 'bg-violet-50 dark:bg-violet-500/10 border-violet-300 dark:border-violet-500/40 text-violet-700 dark:text-violet-300',
};

/**
 * A two-part homework with only some parts marked (1/2). It must not wear the
 * same solid green as a fully marked one — that reads as "done" at a glance
 * while a part is still owed — so it is outlined in the same green instead.
 */
const PARTIAL_GRADED = 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-400 dark:border-emerald-500/50 text-emerald-700 dark:text-emerald-300';

function isPartlyGraded(summary: Pick<HomeworkCellSummary, 'status' | 'count' | 'parts'>): boolean {
  return summary.status === 'graded' && summary.count < summary.parts;
}

/** The chip classes for one cell — a status, refined for a homework only partly marked. */
export function cellStyle(summary: Pick<HomeworkCellSummary, 'status' | 'count' | 'parts'>): string {
  return isPartlyGraded(summary) ? PARTIAL_GRADED : STATUS_STYLE[summary.status];
}

/** The small dot beside a status in the picker. */
export const STATUS_DOT: Record<HomeworkStatus, string> = {
  missing: 'bg-amber-400',
  submitted: 'bg-blue-500',
  graded: 'bg-emerald-500',
  redo: 'bg-violet-500',
};

/** "Đã nộp (1/2)", "Đã chấm (2/2)", "Chưa nộp" — the counts only where they say something. */
export function cellLabel(status: HomeworkStatus, count: number, parts: 1 | 2): string {
  const label = HOMEWORK_STATUS_LABEL[status];
  if (status === 'missing') return label;
  if (status === 'redo' && parts === 1) return label;
  return `${label} (${count}/${parts})`;
}
