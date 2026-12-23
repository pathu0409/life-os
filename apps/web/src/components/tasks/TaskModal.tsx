import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  Category,
  EditScope,
  Job,
  JobActivity,
  MergeCandidate,
  RecurrenceFreq,
  SaveOptions,
  SaveTaskResult,
  SessionRef,
  Task,
  TaskInput,
} from '@life-os/core';
import {
  buildClassTimeline,
  classKeyOf,
  classProgress,
  classSessionLabel,
  type ClassProgress,
  defaultRecurrenceFor,
  describeRecurrence,
  formatDateYYYYMMDD,
  formatMinutesToTime,
  formatVietnameseDate,
  parseLocalDate,
  parseTimeToMinutes,
  planSessionDrops,
  sameTemplate,
  shiftRecurrenceForMove,
  shiftSeriesForMove,
  tasksWithoutOccurrence,
  VN_WEEKDAY_SHORT,
} from '@life-os/core';
import { DateField } from '../ui/DateField';
import { Modal } from '../ui/Modal';
import { NumberField } from '../ui/NumberField';
import { ClassKindPicker, type ClassKind, type MakeupOption } from './ClassKindPicker';
import { RequiredMark } from '../ui/RequiredMark';
import { categoryDotColor } from '../../lib/categoryColor';
import { DAY_END_MINUTES, SNAP_MINUTES, START_HOUR } from '../../lib/constants';
import { buildTimeOptions } from '../../lib/timeOptions';
import { RecurrenceEditor } from './RecurrenceEditor';
import { EditScopeModal } from './EditScopeModal';
import { TaxonomyPicker } from './TaxonomyPicker';
import { WorkAssignmentFields } from './WorkAssignmentFields';
import { ClassSessionsPanel, sessionKey } from './ClassSessionsPanel';

/** Stand-in id for the row being written, so it can sit in a class timeline before it exists. */
const CANDIDATE_ID = '__candidate__';

/** Pre-filled values when the form is opened from "Nhân bản" or "dạy bù". */
export interface TaskSeed {
  title: string;
  categoryId: string | null;
  notes: string | null;
  jobId?: string | null;
  activityId?: string | null;
  isMakeup?: boolean;
  /** The series this make-up stands in for, kept on the row for traceability. */
  detachedFromId?: string | null;
  /**
   * The session this new task replaces ("dời buổi"). The form checks and
   * numbers the new task as if that session were gone, and the store takes it
   * out only once the save lands — see `SaveOptions.replaces`.
   */
  replaces?: SessionRef;
}

interface TaskModalProps {
  open: boolean;
  onClose: () => void;
  taskId: string | null;
  initialDate: string;
  initialStartTime?: string;
  initialEndTime?: string;
  /** Pre-fills a new task's fields — only used when taskId is null. */
  duplicateSeed?: TaskSeed | null;
  tasks: Task[];
  categories: Category[];
  jobs: Job[];
  activities: JobActivity[];
  onSave: (
    input: TaskInput,
    scope: EditScope,
    occurrenceDate: string,
    followingUntil: string | null,
    options?: SaveOptions
  ) => Promise<SaveTaskResult>;
  /** Resolves a blocked save by folding the new task into the series it clashed with — see `MergeCandidate`. */
  onMergeAsMakeup: (
    input: TaskInput,
    targetTaskId: string,
    options?: Pick<SaveOptions, 'replaces'>
  ) => Promise<SaveTaskResult>;
  onRequestDelete: (taskId: string, dateStr: string) => void;
  onRequestCreateJob: (categoryId: string) => void;
  onCreateActivity: (name: string, jobId: string) => Promise<JobActivity>;
  /** A mục just created from the manager while this form was open — gets selected, then cleared. */
  autoSelectJobId: string | null;
  onAutoSelectConsumed: () => void;
  onOpenCategoryManager: () => void;
  onOpenJobManager: () => void;
  onToast: (message: string, tone?: 'indigo' | 'emerald' | 'rose') => void;
  /** Quarter-hour start/end options instead of the default half hour — matches the calendar grid's own toggle. */
}

function sameTitle(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Minutes between two "HH:MM" boundaries, or null when they do not make a real span. */
function spanMinutes(startTime: string, endTime: string): number | null {
  const mins = parseTimeToMinutes(endTime) - parseTimeToMinutes(startTime);
  return mins > 0 ? mins : null;
}

/** An end time `durationMins` after `startTime`, never running past the end of the day. */
function endAfter(startTime: string, durationMins: number): string {
  return formatMinutesToTime(Math.min(parseTimeToMinutes(startTime) + durationMins, DAY_END_MINUTES));
}

/** "2 giờ", "1 giờ 30", "45 phút" — the length shown beside the two time boxes. */
function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins} phút`;
  return mins === 0 ? `${hours} giờ` : `${hours} giờ ${mins}`;
}

/**
 * How long a session under this mục usually runs, read back off the calendar.
 *
 * A MindX class is two hours, a gym slot is one, and re-setting that on every
 * new session is exactly the kind of typing the app is supposed to absorb. The
 * length is learned rather than configured: no field to fill in when a mục is
 * created, and it follows on its own if the class later moves to a new length.
 *
 * A mục con is more specific than the mục above it, so its own sessions are
 * consulted first; the whole mục is only fallen back on when the class is new
 * and has none yet. Null when there is nothing to learn from at all.
 */
/**
 * The title a reopened task should show. When it is the name of some other
 * mục con under the same mục (left over from switching class), it was never
 * the user's own words — it is replaced by the current mục con's name.
 */
function repairedTitle(task: Task, jobs: Job[], activities: JobActivity[]): string {
  if (!task.jobId) return task.title;
  const current = task.activityId ? activities.find((a) => a.id === task.activityId) : undefined;
  const ownName = current?.name ?? jobs.find((j) => j.id === task.jobId)?.name;
  if (!ownName) return task.title;
  const title = task.title.trim();
  const isOtherClassName = activities.some(
    (a) => a.jobId === task.jobId && a.id !== task.activityId && a.name.trim() === title
  );
  return isOtherClassName ? ownName : task.title;
}

function typicalDurationMinutes(tasks: Task[], jobId: string | null, activityId: string | null): number | null {
  if (!jobId) return null;
  const sameJob = tasks.filter((t) => t.jobId === jobId);
  const scoped = activityId ? sameJob.filter((t) => t.activityId === activityId) : sameJob;
  const pool = scoped.length > 0 ? scoped : sameJob;

  // The most common length wins, not the latest — one session stretched by hand
  // should not redefine what the class normally is.
  const counts = new Map<number, number>();
  for (const task of pool) {
    const mins = spanMinutes(task.startTime, task.endTime);
    if (mins !== null) counts.set(mins, (counts.get(mins) ?? 0) + 1);
  }
  let best: number | null = null;
  let bestCount = 0;
  for (const [mins, count] of counts) {
    if (count > bestCount) {
      best = mins;
      bestCount = count;
    }
  }
  return best;
}

/** "T2 14/09" — the compact form the roster and the session list use. */
function shortDateLabel(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return `${VN_WEEKDAY_SHORT[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function TaskModal({
  open,
  onClose,
  taskId,
  initialDate,
  initialStartTime,
  initialEndTime,
  duplicateSeed,
  tasks,
  categories,
  jobs,
  activities,
  onSave,
  onMergeAsMakeup,
  onRequestDelete,
  onRequestCreateJob,
  onCreateActivity,
  autoSelectJobId,
  onAutoSelectConsumed,
  onOpenCategoryManager,
  onOpenJobManager,
  onToast,
}: TaskModalProps) {
  // Quarter-hour steps, matching drag-and-drop. End times run one step past start times so a task can finish at midnight.
  const startTimeOptions = useMemo(
    () => buildTimeOptions(START_HOUR * 60, DAY_END_MINUTES - SNAP_MINUTES, SNAP_MINUTES),
    []
  );
  const endTimeOptions = useMemo(
    () => buildTimeOptions(START_HOUR * 60 + SNAP_MINUTES, DAY_END_MINUTES, SNAP_MINUTES),
    []
  );

  // A select whose value is not one of its options shows none selected — a
  // task saved on an off-grid minute (the other step, or data from before
  // this toggle existed) must still appear as itself rather than going blank.
  function withCurrentValue(options: string[], current: string): string[] {
    return options.includes(current) ? options : [...options, current].sort();
  }

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(initialDate);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('09:00');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceFreq, setRecurrenceFreq] = useState<RecurrenceFreq>('weekly');
  const [recurrenceWeekdays, setRecurrenceWeekdays] = useState<number[]>([]);
  const [recurrenceInterval, setRecurrenceInterval] = useState(1);
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('');
  const [recurrenceCount, setRecurrenceCount] = useState<number | null>(null);
  const [sessionStartNumber, setSessionStartNumber] = useState<number | null>(null);
  const [collisionMessage, setCollisionMessage] = useState<string | null>(null);
  // Present only when the collision above is against a recurring series for
  // the same Mục con — offers "Gộp làm buổi bù" instead of a plain dead end.
  const [mergeCandidate, setMergeCandidate] = useState<MergeCandidate | null>(null);
  // The save that was just refused as `same-class`, kept so "Vẫn giữ 2 buổi"
  // can replay exactly it (same scope, same bound) with the override set.
  const [keepBothAttempt, setKeepBothAttempt] = useState<{
    input: TaskInput;
    scope: EditScope;
    followingUntil: string | null;
  } | null>(null);
  // Surplus sessions of the class ticked in the panel below, dropped once the
  // save lands (`taskId@dateStr` keys, see `sessionKey`).
  const [dropKeys, setDropKeys] = useState<Set<string>>(() => new Set());
  const [saving, setSaving] = useState(false);
  // Not directly editable in this form — preserved as-is so editing a recurring
  // task never silently un-deletes occurrences removed via "delete this date only".
  const [excludedDates, setExcludedDates] = useState<string[]>([]);
  // Carried through the form untouched: statuses are recorded on the calendar,
  // but a save rebuilds the whole row, so losing them here would wipe them.
  const [doneDates, setDoneDates] = useState<string[]>([]);
  const [cancelledDates, setCancelledDates] = useState<string[]>([]);
  // Also carried through untouched: the class's chores are ticked per session
  // from the detail view, and a save rebuilds the whole row.
  const [checklistDone, setChecklistDone] = useState<Record<string, string[]>>({});
  // Until the user picks weekdays themselves, a weekly rule tracks whatever date
  // is chosen — moving the task to a Wednesday should make it repeat Wednesdays.
  const [weekdaysTouched, setWeekdaysTouched] = useState(false);
  // Set once the end time is chosen by hand: a length typed by the user is an
  // answer, and picking a mục afterwards must not quietly overwrite it.
  const [durationTouched, setDurationTouched] = useState(false);

  const [jobId, setJobId] = useState<string | null>(null);
  const [activityId, setActivityId] = useState<string | null>(null);
  // True while the title is still whatever picking a job/class produced. Once the
  // user types their own title we stop touching it, so "Lớp 9A1 — Kiểm tra giữa
  // kỳ" survives switching class afterwards.
  const [titleIsDerived, setTitleIsDerived] = useState(false);
  // Set by "Đặt tên khác": keeps the box open for the rest of this edit even
  // while the name still matches the mục it came from.
  const [renamingTitle, setRenamingTitle] = useState(false);
  // A reopened task shows its filing as one line; a level's chips come back
  // when its segment is clicked. A new task opens on the chips — filing is
  // the first decision.
  const [taxonomyCollapsed, setTaxonomyCollapsed] = useState(false);
  const [periodCount, setPeriodCount] = useState<number | null>(null);
  const [earningOverride, setEarningOverride] = useState<number | null>(null);
  const [isMakeup, setIsMakeup] = useState(false);
  // "Supply" (dạy thay 1 buổi) leaves no flag on the row — it is a one-off — so the form remembers the choice itself.
  const [supplyKind, setSupplyKind] = useState(false);
  const [isJudge, setIsJudge] = useState(false);
  const [detachedFromId, setDetachedFromId] = useState<string | null>(null);
  // The session this new task stands in for, when opened from "dời buổi".
  const [replaces, setReplaces] = useState<SessionRef | null>(null);

  // Set while an edit to a recurring task waits for the user to pick its scope.
  const [pendingInput, setPendingInput] = useState<TaskInput | null>(null);

  const isEdit = taskId !== null;
  // The stored row being edited — the reference every recurring edit is
  // measured against (see `saveWithScope`: the form shows one session's date,
  // and the series moves by however far that session is moved).
  const original = useMemo(() => (taskId ? tasks.find((t) => t.id === taskId) : undefined), [tasks, taskId]);
  const editingRecurring = original?.isRecurring === true;

  // What the calendar looks like for this form: without the session being
  // replaced, so it can neither block its own stand-in nor be counted beside it.
  const calendarTasks = useMemo(
    () => (replaces ? tasksWithoutOccurrence(tasks, replaces) : tasks),
    [tasks, replaces]
  );
  const replacedTask = replaces ? tasks.find((t) => t.id === replaces.taskId) : undefined;

  useEffect(() => {
    if (!open) return;
    setCollisionMessage(null);
    setMergeCandidate(null);
    setKeepBothAttempt(null);
    setDropKeys(new Set());
    setWeekdaysTouched(false);
    // A reopened task's stored times are the user's own, so a mục picked while
    // editing must leave them alone. On a new form even the slot a double-click
    // proposed is only a default, so filing it under a mục may still resize it.
    setDurationTouched(taskId !== null);
    // Whatever title we load below is the user's, not one we generated.
    setTitleIsDerived(false);
    setRenamingTitle(false);
    setReplaces(taskId ? null : (duplicateSeed?.replaces ?? null));
    setSupplyKind(false);
    setIsJudge(false);

    if (taskId) {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;
      setTaxonomyCollapsed(task.categoryId !== null);
      // Rows saved before the fix in `deriveTitle` may still carry the name of
      // a class they were moved away from. Opening one restores its class's
      // own name, so saving it repairs the row.
      setTitle(repairedTitle(task, jobs, activities));
      setDate(initialDate || task.date);
      setStartTime(task.startTime);
      setEndTime(task.endTime);
      setCategoryId(task.categoryId);
      setNotes(task.notes ?? '');
      setIsRecurring(task.isRecurring);
      setRecurrenceFreq(task.recurrenceFreq);
      setRecurrenceWeekdays(task.recurrenceWeekdays);
      setRecurrenceInterval(task.recurrenceInterval);
      setRecurrenceEndDate(task.recurrenceEndDate ?? '');
      setRecurrenceCount(task.recurrenceCount);
      setSessionStartNumber(task.sessionStartNumber);
      setExcludedDates(task.excludedDates);
      setDoneDates(task.doneDates);
      setCancelledDates(task.cancelledDates);
      setChecklistDone(task.checklistDone);
      setJobId(task.jobId);
      setActivityId(task.activityId);
      setPeriodCount(task.periodCount);
      setEarningOverride(task.earningOverride);
      setIsMakeup(task.isMakeup);
      setIsJudge(task.isJudge ?? false);
      setDetachedFromId(task.detachedFromId);
    } else {
      // A duplicate / make-up arrives already filed under its class.
      setTaxonomyCollapsed(Boolean(duplicateSeed?.jobId));
      setTitle(duplicateSeed?.title ?? '');
      setDate(initialDate);
      setStartTime(initialStartTime ?? '08:00');
      setEndTime(initialEndTime ?? '09:00');
      setCategoryId(duplicateSeed?.categoryId ?? categories[0]?.id ?? null);
      setNotes(duplicateSeed?.notes ?? '');
      // A duplicate always starts as a plain one-off — ticking "lặp lại" is an
      // explicit choice, not something duplicating a recurring task should imply.
      setIsRecurring(false);
      setRecurrenceFreq('weekly');
      setRecurrenceWeekdays(defaultRecurrenceFor(initialDate).recurrenceWeekdays);
      setRecurrenceInterval(1);
      setRecurrenceEndDate('');
      setRecurrenceCount(null);
      setSessionStartNumber(null);
      setExcludedDates([]);
      setDoneDates([]);
      setCancelledDates([]);
      setChecklistDone({});
      setJobId(duplicateSeed?.jobId ?? null);
      setActivityId(duplicateSeed?.activityId ?? null);
      setPeriodCount(null);
      setEarningOverride(null);
      setIsMakeup(duplicateSeed?.isMakeup ?? false);
      setDetachedFromId(duplicateSeed?.detachedFromId ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, taskId, initialDate, initialStartTime, initialEndTime, duplicateSeed]);

  const currentDuration = spanMinutes(startTime, endTime);

  const selectedJob = useMemo(() => (jobId ? jobs.find((j) => j.id === jobId) : undefined), [jobs, jobId]);
  const selectedActivity = useMemo(
    () => (activityId ? activities.find((a) => a.id === activityId) : undefined),
    [activities, activityId]
  );

  // How far each class under the chosen mục has got — what lets the picker
  // show "Buổi 9/14" and fold finished classes under "Hoàn tất". Only the
  // chosen mục's classes: each one expands that class's whole timeline.
  const activityProgress = useMemo(() => {
    const result = new Map<string, ClassProgress>();
    if (!open || !jobId) return result;
    const today = formatDateYYYYMMDD(new Date());
    for (const activity of activities) {
      if (activity.jobId !== jobId || activity.isArchived) continue;
      result.set(activity.id, classProgress(tasks, { jobId, activityId: activity.id }, today));
    }
    return result;
  }, [open, jobId, activities, tasks]);

  /** The name the chosen mục / mục con gives this task on its own. */
  const derivedTitle = selectedActivity?.name ?? selectedJob?.name ?? '';
  /*
    Collapse only while the title still says exactly what the mục above already
    says. Comparing against the derived name rather than tracking a flag means
    reopening a task saved earlier collapses too — the flag is only known for
    names this session produced.
  */
  const titleCollapsed = !renamingTitle && derivedTitle !== '' && title.trim() === derivedTitle;

  // Siblings are instances of the same thing — same name under the same mục
  // (see `sameTemplate`); a same-named class under another mục is not one.
  const templateTask = useMemo(() => {
    if (!title.trim()) return null;
    const probe = { title, jobId, activityId: jobId ? activityId : null };
    return calendarTasks.find((t) => t.id !== taskId && sameTemplate(t, probe)) ?? null;
  }, [calendarTasks, title, jobId, activityId, taskId]);

  const duplicateOnDay = useMemo(() => {
    if (!title.trim()) return false;
    const probe = { title, jobId, activityId: jobId ? activityId : null };
    return calendarTasks.some((t) => t.id !== taskId && sameTemplate(t, probe) && t.date === date);
  }, [calendarTasks, title, jobId, activityId, date, taskId]);

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    setTitleIsDerived(false);
    const template = calendarTasks.find(
      (t) => t.id !== taskId && sameTemplate(t, { title: nextTitle, jobId, activityId: jobId ? activityId : null })
    );
    if (template) {
      // Only adopt the sibling's danh mục while the cascade is still empty —
      // otherwise it could contradict a mục the user already picked.
      if (!jobId && template.categoryId) setCategoryId(template.categoryId);
      setNotes(template.notes ?? '');
    }
  }

  /**
   * Names the session after the class it belongs to, so a paid task is not typed
   * out twice. Only fills a blank box or one this function wrote itself.
   */
  function deriveTitle(nextJobId: string | null, nextActivityId: string | null) {
    // A title that still reads exactly what the previous mục / mục con gave it
    // is that filing's name, not one the user chose — so it follows the new
    // filing too. Without this, reopening a task under "Cơ sở dữ liệu" and
    // switching it to "Cấu trúc dữ liệu" kept the old name as the title, and
    // the card showed both ("Cấu trúc dữ liệu · Cơ sở dữ liệu").
    const stillDerived = derivedTitle !== '' && title.trim() === derivedTitle;
    if (!title.trim() || titleIsDerived || stillDerived) {
      const derived =
        activities.find((a) => a.id === nextActivityId)?.name ??
        jobs.find((j) => j.id === nextJobId)?.name ??
        '';
      if (derived) {
        setTitle(derived);
        setTitleIsDerived(true);
      }
    }
  }

  function handleStartTimeChange(nextStart: string) {
    setStartTime(nextStart);
    // The end follows the start by however long the session already was: a
    // two-hour class moved from 08:00 to 14:00 is 14:00–16:00, not one whose
    // end was left behind — sometimes before its own start.
    const duration = spanMinutes(startTime, endTime);
    if (duration !== null) setEndTime(endAfter(nextStart, duration));
  }

  function handleEndTimeChange(nextEnd: string) {
    setEndTime(nextEnd);
    setDurationTouched(true);
  }

  /**
   * Picking a mục brings its usual session length with it — see
   * {@link typicalDurationMinutes}. Only on a new task, and only while the
   * length is still whatever the form opened with.
   */
  function adoptTypicalDuration(nextJobId: string | null, nextActivityId: string | null) {
    if (isEdit || durationTouched) return;
    const mins = typicalDurationMinutes(calendarTasks, nextJobId, nextActivityId);
    if (mins !== null) setEndTime(endAfter(startTime, mins));
  }

  // Switching job invalidates the class and its period count, so the cascade is
  // resolved here rather than in the field component — everything below reads
  // the id passed in, never state that has not re-rendered yet.
  function handleJobChange(nextJobId: string | null) {
    setJobId(nextJobId);
    setActivityId(null);
    setPeriodCount(null);
    deriveTitle(nextJobId, null);
    adoptTypicalDuration(nextJobId, null);
  }

  function handleActivityChange(nextActivityId: string | null) {
    setActivityId(nextActivityId);
    // The new class carries its own standing period count.
    setPeriodCount(null);
    deriveTitle(jobId, nextActivityId);
    adoptTypicalDuration(jobId, nextActivityId);
  }

  // A mục created in the manager while this form was open is what the user went
  // there to pick, so select it on the way back instead of making them find it.
  useEffect(() => {
    if (!autoSelectJobId) return;
    const created = jobs.find((j) => j.id === autoSelectJobId);
    if (created) {
      if (created.categoryId) setCategoryId(created.categoryId);
      handleJobChange(autoSelectJobId);
    }
    onAutoSelectConsumed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSelectJobId, jobs]);

  // Changing danh mục invalidates everything below it in the cascade.
  function handleCategoryChange(nextCategoryId: string | null) {
    setCategoryId(nextCategoryId);
    setJobId(null);
    setActivityId(null);
    setPeriodCount(null);
    setEarningOverride(null);
  }

  function handleDateChange(nextDate: string) {
    setDate(nextDate);
    if (weekdaysTouched) return;
    // A stored series keeps its shape and moves with the session — Mon+Wed
    // dragged to Tuesday is Tue+Thu, not "Tuesdays only". A new task has no
    // shape yet, so its rule follows the date.
    setRecurrenceWeekdays(
      original?.isRecurring
        ? shiftRecurrenceForMove(original, initialDate, nextDate).recurrenceWeekdays
        : defaultRecurrenceFor(nextDate).recurrenceWeekdays
    );
  }

  function handleWeekdaysChange(next: number[]) {
    setWeekdaysTouched(true);
    setRecurrenceWeekdays(next);
  }

  function applyAutoSuffix() {
    const base = title.trim();
    let n = 2;
    let candidate = `${base} (Lần ${n})`;
    while (tasks.some((t) => sameTitle(t.title, candidate) && t.date === date)) {
      n++;
      candidate = `${base} (Lần ${n})`;
    }
    setTitle(candidate);
    onToast('Đã nâng cấp hậu tố mới!', 'indigo');
  }

  function buildInput(): TaskInput {
    // Pay fields only mean something under a paid mục; drop them otherwise so
    // switching a mục to "không lương" cannot leave money behind on its tasks.
    const paid = selectedJob !== undefined && selectedJob.payModel !== 'none';
    return {
      id: taskId,
      title: title.trim(),
      date,
      startTime,
      endTime,
      categoryId,
      notes: notes.trim() || null,
      isRecurring,
      recurrenceFreq,
      recurrenceWeekdays:
        recurrenceWeekdays.length > 0 ? recurrenceWeekdays : defaultRecurrenceFor(date).recurrenceWeekdays,
      recurrenceInterval,
      recurrenceEndDate: isRecurring ? recurrenceEndDate || null : null,
      recurrenceCount: isRecurring ? recurrenceCount : null,
      sessionStartNumber,
      excludedDates,
      doneDates,
      cancelledDates,
      jobId,
      activityId: jobId ? activityId : null,
      periodCount: paid ? periodCount : null,
      earningOverride: paid ? earningOverride : null,
      isMakeup: paid && isMakeup,
      isJudge: isJudge && !isRecurring,
      detachedFromId,
      checklistDone,
    };
  }

  const todayStr = formatDateYYYYMMDD(new Date());

  // The class this row belongs to, with the row itself placed where it would
  // land — recomputed as the fields change so the panel stays live. Null when
  // the row has no class, or when it would be the class's only session (a list
  // of one says nothing).
  const fullTimeline = useMemo(() => {
    if (!open || !jobId) return null;
    const input = buildInput();
    // A recurring row is shown as "cả chuỗi" would write it: the form holds
    // one session's date, so the whole series is moved by however far that
    // session was moved — otherwise the sessions before it would drop out of
    // the list and the numbering would restart here.
    const asSeries =
      original?.isRecurring && input.isRecurring
        ? { ...shiftSeriesForMove(original, initialDate, date), recurrenceWeekdays: input.recurrenceWeekdays }
        : {};
    const candidate: Task = { ...input, ...asSeries, id: taskId ?? CANDIDATE_ID, userId: '' };
    const key = classKeyOf(candidate);
    if (!key) return null;
    return buildClassTimeline(calendarTasks, key, candidate);
    // buildInput reads every field below; listing them keeps the memo honest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    calendarTasks,
    original,
    initialDate,
    taskId,
    title,
    date,
    startTime,
    endTime,
    isRecurring,
    recurrenceFreq,
    recurrenceWeekdays,
    recurrenceInterval,
    recurrenceEndDate,
    recurrenceCount,
    sessionStartNumber,
    excludedDates,
    doneDates,
    cancelledDates,
    jobId,
    activityId,
  ]);

  // A list of one says nothing, so the panel only appears once the class has a session besides this row.
  const classTimeline = useMemo(
    () => (fullTimeline && fullTimeline.sessions.some((s) => !s.isCandidate) ? fullTimeline : null),
    [fullTimeline]
  );

  // Where this row really sits in its class right now: the session being edited, and the row's first one.
  // A row that never typed a number still has one, and the form must open on it rather than on a blank to retype.
  const ownSessions = fullTimeline ? fullTimeline.sessions.filter((s) => s.taskId === (taskId ?? CANDIDATE_ID) && s.number !== null) : [];
  const ownNumber = ownSessions.find((s) => s.dateStr === date)?.number ?? ownSessions[0]?.number ?? null;
  const rowFirstNumber = ownSessions[0]?.number ?? null;

  const classKind: ClassKind | null = isJudge ? 'judge' : isMakeup ? 'makeup' : isRecurring ? 'lec' : supplyKind ? 'supply' : null;

  // The sessions a make-up can stand in for: still-running ones of the class, taken from the real calendar (the
  // one for the form already leaves the chosen session out, which would make it vanish from its own list).
  const makeupOptions: MakeupOption[] = useMemo(() => {
    if (!open || !jobId || !activityId || classKind !== 'makeup') return [];
    const timeline = buildClassTimeline(tasks, { jobId, activityId });
    return timeline.sessions
      .filter((s) => s.taskId !== taskId && s.number !== null && s.status !== 'done')
      .map((s) => ({ key: `${s.taskId}@${s.dateStr}`, label: `Buổi ${s.number} · ${shortDateLabel(s.dateStr)}` }));
  }, [open, jobId, activityId, classKind, tasks, taskId]);

  function chooseClassKind(next: ClassKind | null) {
    setSupplyKind(next === 'supply');
    setIsJudge(next === 'judge');
    if (next !== 'makeup') {
      setIsMakeup(false);
      setReplaces(null);
    }
    if (next === 'lec') {
      setIsRecurring(true);
      setRecurrenceEndDate('');
      if (recurrenceCount === null) setRecurrenceCount(14);
      if (sessionStartNumber === null) setSessionStartNumber(classTimeline?.candidateNumber ?? 1);
    } else {
      setIsRecurring(false);
      setRecurrenceCount(null);
      if (next === 'makeup') setIsMakeup(true);
    }
  }

  function chooseReplace(key: string) {
    const [replacedTaskId, dateStr] = key.split('@');
    setReplaces(key ? { taskId: replacedTaskId, dateStr } : null);
  }

  // A tick set is only meaningful against the timeline it was made on; when
  // the fields move and the surplus changes, forget stale ticks.
  const surplusKeys = classTimeline ? classTimeline.surplus.map(sessionKey).join('|') : '';
  useEffect(() => {
    setDropKeys((current) => {
      const allowed = new Set(surplusKeys ? surplusKeys.split('|') : []);
      const next = new Set([...current].filter((k) => allowed.has(k)));
      return next.size === current.size ? current : next;
    });
  }, [surplusKeys]);

  /** The writes that remove the ticked surplus, to run after a successful save. */
  function chosenDrops() {
    if (!classTimeline || dropKeys.size === 0) return [];
    const chosen = classTimeline.sessions.filter((s) => dropKeys.has(sessionKey(s)));
    return planSessionDrops(classTimeline.sessions, chosen);
  }

  async function commit(
    input: TaskInput,
    scope: EditScope,
    followingUntil: string | null,
    options?: SaveOptions
  ) {
    setCollisionMessage(null);
    setMergeCandidate(null);
    setKeepBothAttempt(null);
    setSaving(true);
    try {
      const result = await onSave(input, scope, initialDate, followingUntil, {
        ...options,
        dropSessions: chosenDrops(),
        replaces: replaces ?? undefined,
      });
      if (!result.ok) {
        setCollisionMessage(result.message);
        setMergeCandidate(result.mergeCandidate ?? null);
        if (result.reason === 'same-class') setKeepBothAttempt({ input, scope, followingUntil });
        return;
      }
      onToast(result.synced ? 'Đã đồng bộ thay đổi đến các task cùng tên!' : 'Lưu thành công!', 'emerald');
      onClose();
    } finally {
      setSaving(false);
    }
  }

  /** Replays the refused save with the same-class rule waived — the person has read the warning and means it. */
  function handleKeepBoth() {
    if (!keepBothAttempt) return;
    const { input, scope, followingUntil } = keepBothAttempt;
    void commit(input, scope, followingUntil, { allowSameClass: true });
  }

  /** Resolves the collision above by folding this task into the series it clashed with, as a make-up session. */
  async function handleMergeAsMakeup() {
    if (!mergeCandidate) return;
    setSaving(true);
    try {
      const result = await onMergeAsMakeup(buildInput(), mergeCandidate.taskId, { replaces: replaces ?? undefined });
      if (!result.ok) {
        setCollisionMessage(result.message);
        setMergeCandidate(result.mergeCandidate ?? null);
        return;
      }
      onToast('Đã gộp thành buổi dạy bù — buổi gốc trong chuỗi được thay bằng buổi này.', 'emerald');
      onClose();
    } finally {
      setSaving(false);
    }
  }

  // Danh mục is the one level of the cascade that is not optional — without it
  // the task shows up in no filter and no breakdown.
  const missingCategory = categoryId === null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (missingCategory) {
      setCollisionMessage('Hãy chọn danh mục cho task này.');
      return;
    }
    const input = buildInput();

    // Editing an existing recurring task is ambiguous — a change could mean this
    // week only, from here on, or every week. Ask instead of guessing.
    if (editingRecurring) {
      setPendingInput(input);
      return;
    }

    await commit(input, 'series', null);
  }

  const formId = 'task-modal-form';

  // What the calendar card will say, kept in view while the fields change so
  // the columns on the left never have to be re-read to know the answer.
  const selectedCategory = categoryId ? categories.find((c) => c.id === categoryId) : undefined;
  const previewColor = categoryDotColor(selectedJob ?? selectedCategory);
  const recurrenceSummary = isRecurring
    ? describeRecurrence({
        date,
        isRecurring,
        recurrenceFreq,
        recurrenceWeekdays,
        recurrenceInterval,
        recurrenceEndDate: recurrenceEndDate || null,
        recurrenceCount,
        excludedDates: [],
      })
    : null;
  const candidateLabel =
    classTimeline && classTimeline.candidateNumber !== null
      ? classSessionLabel({ number: classTimeline.candidateNumber }, classTimeline.plannedFinalNumber)
      : sessionStartNumber !== null
        ? `Buổi ${sessionStartNumber}`
        : null;

  const columnClass = 'p-5 space-y-4 lg:overflow-y-auto lg:min-h-0';
  const columnTitleClass =
    'flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500';

  return (
    <>
    <EditScopeModal
      open={pendingInput !== null}
      onClose={() => setPendingInput(null)}
      taskTitle={title.trim()}
      occurrenceDate={initialDate}
      occurrenceDateLabel={formatVietnameseDate(parseLocalDate(initialDate))}
      onConfirm={(scope, followingUntil) => {
        const input = pendingInput;
        setPendingInput(null);
        if (input) void commit(input, scope, followingUntil);
      }}
    />
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-7xl"
      zIndexClass="z-40"
      fillHeight
      bodyClassName="md:flex md:flex-col"
      header={
        <div className="bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-600 text-white px-5 sm:px-6 py-4 flex items-center justify-between gap-4 shrink-0 shadow-[inset_0_-1px_0_0_rgb(255_255_255/0.15)]">
          <div className="min-w-0">
            <h3 className="text-lg font-bold leading-tight">{isEdit ? 'Cập Nhật Task' : 'Thêm Task Mới'}</h3>
            <p className="text-[11px] text-indigo-200 truncate">
              {formatVietnameseDate(parseLocalDate(date))} · {startTime}–{endTime}
              {recurrenceSummary ? ` · ${recurrenceSummary}` : ''}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="text-indigo-200 hover:text-white transition-all text-xl shrink-0">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-end gap-3 px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 shrink-0">
          {/*
            A refused save is answered here, next to the button that was just
            pressed, rather than at the bottom of a column that may be scrolled
            elsewhere — and its "Gộp làm buổi bù" / "Vẫn giữ 2 buổi" sit beside
            it as the other ways out.
          */}
          {collisionMessage && (
            <div className="basis-full md:basis-auto md:flex-1 min-w-0 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-400 px-3.5 py-2 rounded-xl text-xs flex flex-wrap items-center gap-x-3 gap-y-1.5 animate-fadeIn">
              <span className="flex items-start gap-2 min-w-0 flex-1">
                <i className="fa-solid fa-triangle-exclamation text-rose-500 shrink-0 mt-0.5" />
                <span className="font-medium leading-snug">
                  {collisionMessage}
                  {mergeCandidate && (
                    <span className="block text-rose-600/80 dark:text-rose-400/80 font-normal">
                      Buổi trùng thuộc chuỗi lặp của chính lớp này — có thể gộp task này thành buổi dạy bù thay cho buổi
                      đó: buổi gốc trong chuỗi được thay thế và chuỗi vẫn đủ số buổi.
                    </span>
                  )}
                </span>
              </span>
              {(mergeCandidate || keepBothAttempt) && (
                <span className="flex flex-wrap gap-2 shrink-0">
                  {mergeCandidate && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleMergeAsMakeup}
                      className="px-3 py-1.5 rounded-lg btn-danger disabled:opacity-60 text-xs font-bold transition-colors"
                    >
                      Gộp làm buổi bù
                    </button>
                  )}
                  {keepBothAttempt && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleKeepBoth}
                      title="Chỉ khi lớp thật sự học hai buổi trong ngày (ôn thi, học dồn…)"
                      className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-500/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/20 disabled:opacity-60 text-xs font-bold transition-colors"
                    >
                      Vẫn giữ 2 buổi
                    </button>
                  )}
                </span>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-sm font-semibold transition-all"
          >
            Hủy
          </button>
          {isEdit && taskId && (
            <button
              type="button"
              // The session the form was opened on — not the date field, which
              // may hold an unsaved move.
              onClick={() => onRequestDelete(taskId, initialDate)}
              className="px-4 py-2 bg-rose-50 dark:bg-rose-500/10 border border-rose-100 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 rounded-xl text-sm font-semibold transition-all"
            >
              Xoá Task
            </button>
          )}
          <button
            type="submit"
            form={formId}
            disabled={saving || missingCategory}
            title={missingCategory ? 'Hãy chọn danh mục cho task này' : undefined}
            className="px-5 py-2 btn-brand disabled:opacity-60 rounded-xl text-sm font-semibold transition-all"
          >
            {saving ? <i className="fa-solid fa-spinner fa-spin mr-1.5" /> : null}
            Lưu
          </button>
        </div>
      }
    >
      {/*
        Three columns on a wide screen — what it is, when it happens, and the
        class it lands in — each scrolling on its own, so a long class roster
        never pushes the date fields off screen and a tall taxonomy never hides
        the roster. From `md` (a laptop at 150% scaling is ~900 CSS px wide)
        the last two share one scrolling column; below `md` everything stacks
        and the body scrolls as one.
      */}
      <form
        id={formId}
        onSubmit={handleSubmit}
        className="md:flex-1 md:min-h-0 md:grid md:grid-cols-2 lg:grid-cols-[minmax(0,4fr)_minmax(300px,5fr)_minmax(0,4fr)]"
      >
      <div className={`${columnClass} md:overflow-y-auto md:min-h-0 md:border-r border-slate-100 dark:border-slate-800`}>
        <h4 className={columnTitleClass}>
          <i className="fa-solid fa-folder-tree" /> Nội dung
        </h4>
        <TaxonomyPicker
          categories={categories}
          jobs={jobs}
          activities={activities}
          activityProgress={activityProgress}
          categoryId={categoryId}
          jobId={jobId}
          activityId={activityId}
          onChangeCategory={handleCategoryChange}
          onChangeJob={handleJobChange}
          onChangeActivity={handleActivityChange}
          onRequestCreateJob={onRequestCreateJob}
          onCreateActivity={onCreateActivity}
          onOpenCategoryManager={onOpenCategoryManager}
          onOpenJobManager={onOpenJobManager}
          startCollapsed={taxonomyCollapsed}
        />

        {/*
          With a mục picked, its name IS the task name — the box above already
          says "MindX · Lớp 9A1", and asking for it again produced the same words
          typed twice. So the field collapses to a read-only line here, and only
          opens back up on request, for the occasional session that needs a name
          of its own ("Lớp 9A1 — Kiểm tra giữa kỳ").
        */}
        {titleCollapsed ? (
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <i className="fa-solid fa-tag text-slate-400 text-xs shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">
                Chữ hiện trên lịch
              </span>
              <span className="block text-sm font-bold text-slate-700 dark:text-slate-200 truncate">
                {title}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setRenamingTitle(true)}
              className="shrink-0 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Đặt tên khác
            </button>
          </div>
        ) : (
          <div>
            <label className="flex items-baseline justify-between text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              <span>
                Tên task <RequiredMark />
              </span>
              <span className="text-[10px] font-medium normal-case text-slate-400 dark:text-slate-500">
                Chữ hiện trên lịch
              </span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder={jobId ? 'Tự điền theo mục / mục con — sửa được' : 'Ví dụ: Họp nội bộ team Design'}
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm outline-none transition-all"
            />
            {templateTask && (
              <div className="mt-1.5 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/30 text-indigo-900 dark:text-indigo-300 px-3 py-2 rounded-xl text-xs flex items-center space-x-2 elev-1 animate-fadeIn">
                <i className="fa-solid fa-wand-magic-sparkles text-indigo-500" />
                <span className="font-medium text-indigo-800 dark:text-indigo-300">
                  Đã đồng bộ danh mục &amp; ghi chú từ task cùng tên.
                </span>
              </div>
            )}
            {duplicateOnDay && (
              <div className="mt-1.5 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-850 px-3 py-2 rounded-xl text-xs flex items-center justify-between elev-1 animate-fadeIn">
                <div className="flex items-center space-x-2">
                  <i className="fa-solid fa-circle-exclamation text-amber-500 animate-pulse" />
                  <span className="font-medium text-amber-800 dark:text-amber-400">
                    Task này đã tồn tại trong ngày!
                  </span>
                </div>
                <button
                  type="button"
                  onClick={applyAutoSuffix}
                  className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-bold underline transition-colors focus:outline-none"
                >
                  Thêm hậu tố
                </button>
              </div>
            )}
          </div>
        )}

        {selectedJob && selectedJob.payModel !== 'none' && (
          <WorkAssignmentFields
            job={selectedJob}
            activity={selectedActivity}
            periodCount={periodCount}
            earningOverride={earningOverride}
            isMakeup={isMakeup}
            startTime={startTime}
            endTime={endTime}
            onChangePeriodCount={setPeriodCount}
            onChangeEarningOverride={setEarningOverride}
            onChangeIsMakeup={setIsMakeup}
          />
        )}

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Ghi Chú</label>
            {templateTask && (
              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                <i className="fa-solid fa-lock text-slate-300 dark:text-slate-600" /> Đang đồng bộ chung
              </span>
            )}
          </div>
          <textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Chi tiết task…"
            className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none resize-y min-h-[80px]"
          />
        </div>
      </div>

      {/* One scrolling column at `md`; at `lg` this box dissolves and its two children become columns of their own. */}
      <div className="md:overflow-y-auto md:min-h-0 lg:contents border-t md:border-t-0 border-slate-100 dark:border-slate-800">
      <div className={`${columnClass} lg:border-r border-slate-100 dark:border-slate-800`}>
        <h4 className={columnTitleClass}>
          <i className="fa-solid fa-clock" /> Thời gian
        </h4>

        {/* Opened from "dời buổi": say which session this one stands in for, and that it is safe to close. */}
        {replaces && replacedTask && (
          <div className="rounded-xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/30 px-3 py-2 text-[11px] text-indigo-800 dark:text-indigo-300 leading-relaxed">
            <i className="fa-solid fa-calendar-plus mr-1" />
            Buổi bù thay cho buổi <b>{shortDateLabel(replaces.dateStr)}</b> ({replacedTask.startTime}–{replacedTask.endTime}
            ). Buổi đó chỉ bị bỏ khi buổi bù này được lưu — đóng form thì lịch giữ nguyên.
          </div>
        )}

        {selectedActivity && (
          <ClassKindPicker
            kind={classKind}
            onChange={chooseClassKind}
            sessionCount={recurrenceCount ?? 14}
            onSessionCount={setRecurrenceCount}
            makeupOptions={makeupOptions}
            replaceKey={replaces ? `${replaces.taskId}@${replaces.dateStr}` : ''}
            onReplace={chooseReplace}
          />
        )}

        {/* A stored series is edited through one of its sessions: say which, so "Ngày" reads as that session's date. */}
        {editingRecurring && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed -mt-1">
            <i className="fa-solid fa-arrows-rotate mr-1 text-indigo-400" />
            Đang sửa buổi <b>{shortDateLabel(initialDate)}</b> của chuỗi. Đổi ngày ở đây là dời buổi này — chọn phạm vi
            áp dụng khi lưu.
          </p>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            {editingRecurring ? 'Ngày của buổi này' : 'Ngày Thực Hiện'} <RequiredMark />
          </label>
          <DateField value={date} onChange={handleDateChange} />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              Bắt Đầu <RequiredMark />
            </label>
            <select
              value={startTime}
              onChange={(e) => handleStartTimeChange(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
            >
              {withCurrentValue(startTimeOptions, startTime).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              <span>
                Kết Thúc <RequiredMark />
              </span>
              {/* The length is what the user actually means; the two boundaries
                  only spell it out. Showing it saves the mental subtraction —
                  and makes an adopted length visible instead of surprising. */}
              {currentDuration !== null && (
                <span className="normal-case font-bold text-[10px] px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                  {durationLabel(currentDuration)}
                </span>
              )}
            </label>
            <select
              value={endTime}
              onChange={(e) => handleEndTimeChange(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
            >
              {withCurrentValue(endTimeOptions, endTime).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <RecurrenceEditor
          anchorDate={date}
          isRecurring={isRecurring}
          freq={recurrenceFreq}
          weekdays={recurrenceWeekdays}
          interval={recurrenceInterval}
          endDate={recurrenceEndDate}
          count={recurrenceCount}
          sessionStartNumber={sessionStartNumber}
          onChangeIsRecurring={setIsRecurring}
          onChangeFreq={setRecurrenceFreq}
          onChangeWeekdays={handleWeekdaysChange}
          onChangeInterval={setRecurrenceInterval}
          onChangeEndDate={setRecurrenceEndDate}
          onChangeCount={setRecurrenceCount}
        />

        <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800">
          <label className="flex items-center space-x-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={sessionStartNumber !== null}
              onChange={(e) =>
                // A class that already counts hands the new row its place; the
                // box then opens on that number rather than on a "1" that would
                // be refused for sitting below the session before it.
                setSessionStartNumber(e.target.checked ? (isEdit ? (rowFirstNumber ?? classTimeline?.candidateNumber ?? 1) : (classTimeline?.candidateNumber ?? 1)) : null)
              }
              className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-600 dark:bg-slate-900 transition-all"
            />
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">
              {classTimeline?.numbered && !isRecurring ? 'Ép số buổi khác' : 'Đánh số buổi'}
            </span>
          </label>

          {isEdit && ownNumber !== null && fullTimeline?.numbered && (
            <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 mt-1.5">
              <i className="fa-solid fa-hashtag text-[9px] mr-1" />
              Đang sửa Buổi {ownNumber}
              {isRecurring && rowFirstNumber !== null && rowFirstNumber !== ownNumber ? ` · chuỗi này bắt đầu từ buổi ${rowFirstNumber}` : ''}
            </p>
          )}

          {classTimeline?.numbered && sessionStartNumber === null && (
            <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1.5 leading-relaxed">
              Lớp này đã đánh số — buổi này tự nhận số theo vị trí trong danh sách bên dưới. Chỉ bật khi cần ép một số
              khác (phải lớn hơn buổi ngay trước).
            </p>
          )}

          {sessionStartNumber !== null && (
            <div className="mt-3 animate-fadeIn">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  {isRecurring ? 'Bắt đầu từ buổi' : 'Là buổi số'}
                </span>
                <NumberField value={sessionStartNumber} min={1} max={500} onChange={setSessionStartNumber} aria-label="Số buổi" />
                {classTimeline?.previousNumber !== null && classTimeline?.previousNumber !== undefined && (
                  <span
                    className={`text-[10px] font-semibold ${
                      sessionStartNumber <= classTimeline.previousNumber
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    buổi trước: {classTimeline.previousNumber}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 leading-relaxed">
                Thẻ trên lịch sẽ hiện &quot;Buổi 1&quot;, &quot;Buổi 2&quot;… Dạy thay lớp khác từ giữa khoá thì đặt
                đúng số buổi của lớp đó. Khi khoá bị giới hạn &quot;Đủ số buổi&quot; ở trên, đổi số bắt đầu ở đây
                sẽ tự cập nhật lại ô đó để cùng đọc &quot;đến buổi mấy&quot;.
              </p>
            </div>
          )}
        </div>

      </div>

      <div
        className={`${columnClass} lg:flex lg:flex-col bg-slate-50/50 dark:bg-slate-950/30 border-t lg:border-t-0 border-slate-100 dark:border-slate-800`}
      >
        <h4 className={`${columnTitleClass} shrink-0`}>
          <i className="fa-solid fa-list-ol" /> Lớp &amp; buổi
        </h4>

        {/* The card as the calendar will draw it — the one-line answer to "did I fill this in right". */}
        <div
          className="shrink-0 rounded-xl border-l-4 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 px-3.5 py-3 surface-2"
          style={{ borderLeftColor: previewColor }}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">
                Trên lịch sẽ hiện
              </span>
              <span
                className={`block text-sm font-bold truncate ${
                  title.trim() ? 'text-slate-800 dark:text-slate-100' : 'text-slate-300 dark:text-slate-600 italic'
                }`}
              >
                {title.trim() || 'Chưa có tên'}
              </span>
            </span>
            {candidateLabel && (
              <span className="shrink-0 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold tabular-nums">
                {candidateLabel}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <i className="fa-regular fa-calendar mr-1 text-slate-400" />
            {formatVietnameseDate(parseLocalDate(date))} · {startTime}–{endTime}
          </p>
          {recurrenceSummary && (
            <p className="mt-0.5 text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
              <i className="fa-solid fa-arrows-rotate mr-1" />
              {recurrenceSummary}
            </p>
          )}
          {selectedJob && (
            <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 truncate">
              <i className="fa-solid fa-briefcase mr-1" />
              {selectedJob.name}
              {selectedActivity ? ` › ${selectedActivity.name}` : ''}
              {isMakeup ? ' · dạy bù' : ''}
            </p>
          )}
        </div>

        {classTimeline ? (
          <div className="lg:flex-1 lg:min-h-0">
            <ClassSessionsPanel
              timeline={classTimeline}
              typedNumber={sessionStartNumber}
              dropKeys={dropKeys}
              onChangeDropKeys={setDropKeys}
              todayStr={todayStr}
              fill
            />
          </div>
        ) : (
          <div className="border border-dashed border-slate-200 dark:border-slate-700 rounded-xl px-4 py-6 text-center">
            <i className="fa-solid fa-list-ol text-2xl text-slate-300 dark:text-slate-600" />
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-2 leading-relaxed">
              {jobId
                ? 'Đây là buổi đầu tiên của lớp — danh sách buổi sẽ hiện ở đây từ buổi thứ hai, kèm số buổi và cảnh báo buổi dư.'
                : 'Chọn Mục (bước 2) để thấy danh sách buổi của lớp: buổi này sẽ được xếp đúng chỗ, báo là buổi mấy và có dư so với kế hoạch không.'}
            </p>
          </div>
        )}
      </div>
      </div>
      </form>
    </Modal>
    </>
  );
}
