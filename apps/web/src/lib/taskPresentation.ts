import type {
  Category,
  ClassSessionLabel,
  Job,
  JobActivity,
  MilestoneKind,
  OccurrenceStatus,
  SessionChecklist,
  Task,
} from '@life-os/core';
import { computeTaskEarning, milestoneFor, occurrenceStatus, sessionChecklist, sessionLabel } from '@life-os/core';
import { taskColorSource, type ColorSource } from './categoryColor';

/** The lookups every calendar surface needs to render a task fully. */
export interface CalendarLookups {
  categoriesById: Map<string, Category>;
  jobsById: Map<string, Job>;
  activitiesById: Map<string, JobActivity>;
  /**
   * Session labels settled per class rather than per row (`buildClassNumbering`),
   * keyed by task id then date. A row with no entry is not in a numbered class
   * and falls back to its own `sessionLabel`.
   */
  sessionNumbers: Map<string, Map<string, ClassSessionLabel>>;
}

/**
 * Whether a task passes the sidebar filters.
 *
 * Both levels of the hierarchy have to allow it: unchecking a danh mục hides
 * every mục beneath it, and unchecking one mục hides only that one. A task with
 * neither is always shown.
 */
export function isTaskVisible(
  task: Pick<Task, 'jobId' | 'categoryId'>,
  activeFilters: Record<string, boolean>
): boolean {
  if (task.categoryId && activeFilters[task.categoryId] === false) return false;
  if (task.jobId && activeFilters[task.jobId] === false) return false;
  return true;
}

export interface TaskPresentation {
  colorSource: ColorSource;
  /** The big text on a calendar card: the mục when there is a mục con to name below it, otherwise the task's own title. */
  heading: string;
  /** The smaller supporting line: the mục con. Empty when the task has none. */
  label: string;
  /** Full taxonomy trail, e.g. "Công việc · MindX · Lớp A" — for surfaces with room to show where a task sits. */
  path: string;
  /** "Buổi 3/14" for a numbered course, null when the task is not numbered. Depends on which date is being rendered. */
  session: string | null;
  /** Which session of its class this is, even when the class does not show its numbers. Null outside a class. */
  sessionNumber: number | null;
  /** True when this session lies past what its class was planned to run — "buổi dư". */
  sessionSurplus: boolean;
  /**
   * Checkpoint or demo, for a class whose curriculum fixes those by session
   * number (see `milestoneFor`). Null for an ordinary session.
   */
  milestone: MilestoneKind | null;
  /** What this session still owes its class — empty for a class with no checklist. */
  checklist: SessionChecklist;
  /** What this session pays, or null when it is not paid work. Zero for a cancelled session. */
  earning: number | null;
  /** Whether this particular date was taught, called off, or is still ahead. */
  status: OccurrenceStatus;
}

/** Joins the parts of the supporting line, dropping blanks and anything that just repeats the heading. */
function buildLabel(heading: string, parts: (string | undefined)[]): string {
  const seen = new Set([heading.trim().toLowerCase()]);
  const kept: string[] = [];
  for (const part of parts) {
    const trimmed = part?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(trimmed);
  }
  return kept.join(' · ');
}

/**
 * Resolves everything display-related about a task in one place, so the week
 * grid, day grid and detail view can't drift on how a task is labelled or
 * priced.
 *
 * A card has room for two lines. The second is the mục con, so it only exists
 * when there is one — and in that case the first line is the mục, giving the
 * pair that a week is scanned for ("MindX / Lớp A"). With no mục con there is
 * nothing to put underneath, so the card leads with the task's own title
 * instead of pushing it out of sight.
 */
export function presentTask(task: Task, lookups: CalendarLookups, dateStr: string): TaskPresentation {
  const { categoriesById, jobsById, activitiesById } = lookups;
  const colorSource = taskColorSource(task, categoriesById, jobsById);

  const category = task.categoryId ? categoriesById.get(task.categoryId) : undefined;
  const job = task.jobId ? jobsById.get(task.jobId) : undefined;
  const activity = task.activityId ? activitiesById.get(task.activityId) : undefined;
  const status = occurrenceStatus(task, dateStr);
  // An unpaid mục shows no money badge at all, rather than a bare "0 ₫"; a
  // cancelled session keeps its badge but at zero, so the loss is visible.
  const earning =
    job && job.payModel !== 'none' ? (status === 'cancelled' ? 0 : computeTaskEarning(task, job, activity)) : null;
  const path = [category?.name, job?.name, activity?.name].filter(Boolean).join(' · ');
  // Which session this is depends on the date being rendered, not on the row —
  // and, for a task in a class, on every other row of that class too.
  const classLabel = lookups.sessionNumbers.get(task.id)?.get(dateStr);
  const session = classLabel?.label ?? (task.jobId === null ? sessionLabel(task, dateStr) : null);
  const sessionNumber = classLabel?.number ?? null;
  const sessionSurplus = classLabel?.isSurplus ?? false;
  // The curriculum is named by the lớp, so a milestone can only exist where
  // there is one — and it is read off the class-wide number, which already
  // accounts for make-ups and cancelled sessions shifting the count along.
  const milestone = milestoneFor(activity?.name, sessionNumber);
  const checklist = sessionChecklist(task, dateStr, activity);

  const common = { path, session, sessionNumber, sessionSurplus, milestone, checklist, earning, status };

  if (job && activity) {
    // A title that is the name of a *different* class under the same mục is a
    // leftover from switching class, not a name of its own — showing it beside
    // the real class reads as if the session belonged to both.
    const title = task.title.trim();
    let staleTitle = false;
    for (const other of activitiesById.values()) {
      if (other.jobId === job.id && other.id !== activity.id && other.name.trim() === title) {
        staleTitle = true;
        break;
      }
    }
    return {
      colorSource,
      heading: job.name,
      label: buildLabel(job.name, [activity.name, staleTitle ? undefined : task.title]),
      ...common,
    };
  }

  return { colorSource, heading: task.title, label: '', ...common };
}
