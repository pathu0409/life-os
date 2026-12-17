import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  EditScope,
  JobInput,
  OccurrenceMark,
  OccurrenceStatus,
  ScheduleTemplate,
  SessionDrop,
  Task,
  TaskInput,
} from '@life-os/core';
import {
  addDays,
  addMonths,
  buildClassNumbering,
  cancelHasTwoKinds,
  formatDateYYYYMMDD,
  formatVietnameseDate,
  getMonday,
  getTasksActiveOnDate,
  oneOffCopyOf,
  parseLocalDate,
  taskToInput,
  timelineAround,
  type ClassDeleteMode,
} from '@life-os/core';
import { useAuthStore, useCategoryStore, useJobStore, useTaskStore, useTemplateStore } from '../../lib/stores';
import { useToastStore } from '../../lib/toastStore';
import { scheduleTaskReminders } from '../../lib/notifications';
import { useKeyboardShortcuts } from '../../lib/useKeyboardShortcuts';
import { useImmersiveMode } from '../../lib/useImmersiveMode';
import { useActionLock } from '../../lib/actionLock';
import {
  captureNodeToPng,
  copyPngToClipboard,
  downloadPng,
  imageFileName,
  primeCaptureFonts,
} from '../../lib/captureImage';
import { CalendarToolbar, type CalendarViewMode } from './CalendarToolbar';
import { CalendarRail } from './CalendarRail';
import { ToolbarHost } from './ToolbarHost';
import { useMinuteTick } from '../../lib/useMinuteTick';
import { WeekCalendar } from './WeekCalendar';
import { DayCalendar } from './DayCalendar';
import { MonthCalendar } from './MonthCalendar';
import { CalendarSkeleton } from './CalendarSkeleton';
import { ImmersiveBar } from './ImmersiveBar';
import { calendarRangeLabel, todayButtonLabel } from './calendarLabels';
import { WeekStatsWidget } from './WeekStatsWidget';
import { ChecklistWeekWidget } from './ChecklistWeekWidget';
import type { DragCommit } from './useCalendarDrag';
import { CategoryFilterList } from '../categories/CategoryFilterList';
import { CategoryManagerModal } from '../categories/CategoryManagerModal';
import { TaskModal, type TaskSeed } from '../tasks/TaskModal';
import { EditScopeModal } from '../tasks/EditScopeModal';
import { DragConfirmModal } from '../tasks/DragConfirmModal';
import { JobManagerModal } from '../jobs/JobManagerModal';
import { TaskDetailModal } from '../tasks/TaskDetailModal';
import { CoursePanel, type StatusChange } from '../tasks/CoursePanel';
import { CancelChoiceModal } from '../tasks/CancelChoiceModal';
import { DeleteChoiceModal } from '../tasks/DeleteChoiceModal';
import { ScheduleToolsModal, type ScheduleToolsTab } from '../schedule/ScheduleToolsModal';
import { ShortcutsModal } from '../ui/ShortcutsModal';
import { categoryDotColor } from '../../lib/categoryColor';
import { presentTask } from '../../lib/taskPresentation';

interface TaskModalState {
  taskId: string | null;
  date: string;
  startTime?: string;
  endTime?: string;
}

interface ViewState {
  task: Task;
  dateStr: string;
}

/** Remembers week-vs-month between visits — the choice is a habit, not a per-session decision. */
const CALENDAR_VIEW_KEY = 'life-os-calendar-view';

function readStoredViewMode(): CalendarViewMode {
  try {
    return localStorage.getItem(CALENDAR_VIEW_KEY) === 'month' ? 'month' : 'week';
  } catch {
    return 'week';
  }
}

/** For a recurring task, finds the next occurrence on/after today (bounded scan, reuses the same expansion logic the calendar renders with) — falls back to the task's own anchor date if the recurrence has already ended. */
function findRelevantDateForSearch(task: Task): string {
  if (!task.isRecurring) return task.date;
  const today = new Date();
  for (let i = 0; i < 370; i++) {
    const d = formatDateYYYYMMDD(addDays(today, i));
    if (getTasksActiveOnDate([task], d).length > 0) return d;
  }
  return task.date;
}

/** "Thứ Hai - Ngày 20/7/2026 · 08:00 - 09:30" — the before/after lines of the drag confirmation. */
function describeSlot(dateStr: string, startTime: string, endTime: string): string {
  return `${formatVietnameseDate(parseLocalDate(dateStr))} · ${startTime} - ${endTime}`;
}

interface CalendarViewProps {
  onOpenFinance: () => void;
  onOpenAnalytics: () => void;
  onOpenChecklist: () => void;
  /** A task chosen in the task list: opened here once, then reported as consumed. */
  pendingTask?: { taskId: string | null; dateStr: string } | null;
  onPendingTaskConsumed?: () => void;
}

export function CalendarView({ onOpenFinance, onOpenAnalytics, onOpenChecklist, pendingTask, onPendingTaskConsumed }: CalendarViewProps) {
  const user = useAuthStore((s) => s.user);
  const weekStartsOn: 0 | 1 = user?.user_metadata?.week_starts_on === 0 ? 0 : 1;
  const notificationsEnabled = user?.user_metadata?.notifications_enabled === true;
  // Off by default: masking money is a "someone's looking" switch, not the
  // resting state — the figures were always plainly visible before this.
  const hideEarnings = user?.user_metadata?.hide_earnings === true;
  const updatePreferences = useAuthStore((s) => s.updatePreferences);

  const tasks = useTaskStore((s) => s.tasks);
  const tasksLoading = useTaskStore((s) => s.loading);
  const loadTasks = useTaskStore((s) => s.load);
  const subscribeTasks = useTaskStore((s) => s.subscribe);
  const saveTask = useTaskStore((s) => s.save);
  const saveTaskWithScope = useTaskStore((s) => s.saveWithScope);
  const mergeTaskAsMakeup = useTaskStore((s) => s.mergeAsMakeup);
  const dropTaskSessions = useTaskStore((s) => s.dropSessions);
  const deleteSingleTask = useTaskStore((s) => s.deleteSingle);
  const deleteOccurrenceTask = useTaskStore((s) => s.deleteOccurrence);
  const deleteFollowingTask = useTaskStore((s) => s.deleteFollowing);
  const deleteAllInstances = useTaskStore((s) => s.deleteAllInstances);
  const restoreTasks = useTaskStore((s) => s.restoreTasks);
  const deleteOccurrenceInClass = useTaskStore((s) => s.deleteOccurrenceInClass);
  const setOccurrenceStatus = useTaskStore((s) => s.setOccurrenceStatus);
  const setChecklistItems = useTaskStore((s) => s.setChecklistItems);
  const setRangeStatus = useTaskStore((s) => s.setRangeStatus);
  const findSiblingIds = useTaskStore((s) => s.findSiblingIds);
  const copyDays = useTaskStore((s) => s.copyDays);
  const applyTemplate = useTaskStore((s) => s.applyTemplate);

  const templates = useTemplateStore((s) => s.templates);
  const loadTemplates = useTemplateStore((s) => s.load);
  const saveTemplate = useTemplateStore((s) => s.save);
  const removeTemplate = useTemplateStore((s) => s.remove);

  const jobs = useJobStore((s) => s.jobs);
  const activities = useJobStore((s) => s.activities);
  const loadJobs = useJobStore((s) => s.load);
  const saveJob = useJobStore((s) => s.saveJob);
  const removeJob = useJobStore((s) => s.removeJob);
  const saveActivity = useJobStore((s) => s.saveActivity);
  const removeActivity = useJobStore((s) => s.removeActivity);

  const categories = useCategoryStore((s) => s.categories);
  const loadCategories = useCategoryStore((s) => s.load);
  const subscribeCategories = useCategoryStore((s) => s.subscribe);
  const saveCategory = useCategoryStore((s) => s.save);
  const removeCategory = useCategoryStore((s) => s.remove);

  const showToast = useToastStore((s) => s.show);
  const showToastWithAction = useToastStore((s) => s.showWithAction);
  // Every write on this page goes through here, so two of them can never be in
  // flight at once — an impatient double-click on a card, or a delete pressed
  // again while the first one is still travelling, used to produce two writes.
  const runExclusive = useActionLock((s) => s.run);

  useEffect(() => {
    if (!user) return;
    loadTasks(user.id);
    loadCategories(user.id);
    loadTemplates(user.id);
    loadJobs(user.id);
  }, [user, loadTasks, loadCategories, loadTemplates, loadJobs]);

  useEffect(() => {
    if (!user) return;
    const unsubTasks = subscribeTasks(user.id);
    const unsubCategories = subscribeCategories(user.id);
    return () => {
      unsubTasks();
      unsubCategories();
    };
  }, [user, subscribeTasks, subscribeCategories]);

  const [focusDate, setFocusDate] = useState(() => new Date());
  const [viewMode, setViewMode] = useState<CalendarViewMode>(readStoredViewMode);
  const [activeFilters, setActiveFilters] = useState<Record<string, boolean>>({});
  const [taskModalState, setTaskModalState] = useState<TaskModalState | null>(null);
  const [duplicateSeed, setDuplicateSeed] = useState<TaskSeed | null>(null);
  const [viewState, setViewState] = useState<ViewState | null>(null);
  const [courseTaskId, setCourseTaskId] = useState<string | null>(null);
  const [deleteChoiceState, setDeleteChoiceState] = useState<{ taskId: string; dateStr: string } | null>(null);
  const [cancelChoiceState, setCancelChoiceState] = useState<{ taskId: string; dateStr: string } | null>(null);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  // Danh mục a "Mục mới…" jump came from, and the mục it produced.
  const [jobManagerSeed, setJobManagerSeed] = useState<string | null>(null);
  const [pendingJobSelection, setPendingJobSelection] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [scheduleTools, setScheduleTools] = useState<ScheduleToolsTab | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [jobManagerOpen, setJobManagerOpen] = useState(false);
  // A drag on a recurring task waits here until the user picks an edit scope.
  const [pendingDrag, setPendingDrag] = useState<DragCommit | null>(null);
  // A drag on a one-off task waits here for a plain yes/no.
  const [pendingSimpleDrag, setPendingSimpleDrag] = useState<DragCommit | null>(null);

  const { immersive, toggle: toggleImmersive, exit: exitImmersive, nodeRef: immersiveRef } = useImmersiveMode();
  const [capturing, setCapturing] = useState(false);

  // Categories and jobs share one filter map; anything newly created starts visible.
  useEffect(() => {
    setActiveFilters((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const entry of [...categories, ...jobs]) {
        if (!(entry.id in next)) {
          next[entry.id] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [categories, jobs]);

  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const jobsById = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);
  const activitiesById = useMemo(() => new Map(activities.map((a) => [a.id, a])), [activities]);
  // Numbers are settled per class, across every row of it, once per change to
  // the task list — a card then just looks its own date up.
  const sessionNumbers = useMemo(() => buildClassNumbering(tasks), [tasks]);
  const lookups = useMemo(
    () => ({ categoriesById, jobsById, activitiesById, sessionNumbers }),
    [categoriesById, jobsById, activitiesById, sessionNumbers]
  );

  useEffect(() => {
    if (!notificationsEnabled) return;
    return scheduleTaskReminders(tasks, categoriesById);
  }, [tasks, categoriesById, notificationsEnabled]);

  const monday = getMonday(focusDate, weekStartsOn);
  const weekEnd = addDays(monday, 6);

  // The live row behind the open detail modal. Falls back to the snapshot the
  // card handed over, so a task deleted underneath still renders while the
  // modal plays its closing transition.
  const viewedTask = viewState ? (tasks.find((t) => t.id === viewState.task.id) ?? viewState.task) : null;

  const deleteChoiceTask = deleteChoiceState ? tasks.find((t) => t.id === deleteChoiceState.taskId) : undefined;
  const deleteChoiceSiblingCount = deleteChoiceState ? findSiblingIds(deleteChoiceState.taskId).length : 0;
  // A session of a course planned as "đủ N buổi" can leave in three ways (see
  // `ClassDeleteMode`), and the dialog spells each out with this session's real
  // number and the course's real plan rather than an abstract description.
  const deleteChoiceCourse = useMemo(() => {
    if (!deleteChoiceState || !deleteChoiceTask) return null;
    const task = deleteChoiceTask;
    if (!task.isRecurring || task.recurrenceCount === null || task.recurrenceCount <= 0) return null;
    const timeline = timelineAround(tasks, task);
    const session = timeline.sessions.find((s) => s.taskId === task.id && s.dateStr === deleteChoiceState.dateStr);
    if (!session || session.number === null || timeline.plannedFinalNumber === null) return null;
    return { number: session.number, planned: timeline.plannedFinalNumber };
  }, [deleteChoiceState, deleteChoiceTask, tasks]);

  // Cancelling a counted course's session means "mình bận, người khác dạy" (the
  // number stays) or "dời lịch" (the number goes) — the dialog spells out this
  // session's real numbers for both.
  const cancelChoiceTask = cancelChoiceState ? tasks.find((t) => t.id === cancelChoiceState.taskId) : undefined;
  const cancelChoiceCourse = useMemo(() => {
    if (!cancelChoiceState || !cancelChoiceTask) return { number: null, planned: null };
    const timeline = timelineAround(tasks, cancelChoiceTask);
    const session = timeline.sessions.find((s) => s.taskId === cancelChoiceTask.id && s.dateStr === cancelChoiceState.dateStr);
    return { number: session?.number ?? null, planned: timeline.plannedFinalNumber };
  }, [cancelChoiceState, cancelChoiceTask, tasks]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return tasks
      .filter((t) => t.title.toLowerCase().includes(q))
      .map((t) => ({ task: t, dateStr: findRelevantDateForSearch(t) }))
      .sort((a, b) => Math.abs(+new Date(a.dateStr) - Date.now()) - Math.abs(+new Date(b.dateStr) - Date.now()))
      .slice(0, 8);
  }, [tasks, searchQuery]);

  const changeViewMode = useCallback((mode: CalendarViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem(CALENDAR_VIEW_KEY, mode);
    } catch {
      // Private browsing can refuse writes; the view still works, it just forgets.
    }
  }, []);

  /**
   * A month cell has no clock, so drilling in means handing the day to the grid
   * that does — where the task can actually be dragged, resized or opened.
   */
  function handleSelectDay(dateStr: string) {
    setFocusDate(parseLocalDate(dateStr));
    changeViewMode('week');
  }

  function openCreateModal(date?: string, startTime?: string, endTime?: string) {
    setDuplicateSeed(null);
    setTaskModalState({ taskId: null, date: date ?? formatDateYYYYMMDD(new Date()), startTime, endTime });
  }

  function openEditModal(taskId: string, dateStr: string) {
    setDuplicateSeed(null);
    setTaskModalState({ taskId, date: dateStr });
  }

  useEffect(() => {
    if (!pendingTask) return;
    setFocusDate(parseLocalDate(pendingTask.dateStr));
    if (pendingTask.taskId) openEditModal(pendingTask.taskId, pendingTask.dateStr);
    else openCreateModal(pendingTask.dateStr);
    onPendingTaskConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingTask]);

  function handleDuplicateTask(task: Task, dateStr: string) {
    setViewState(null);
    setDuplicateSeed({
      title: task.title,
      categoryId: task.categoryId,
      notes: task.notes,
      jobId: task.jobId,
      activityId: task.activityId,
    });
    setTaskModalState({ taskId: null, date: dateStr, startTime: task.startTime, endTime: task.endTime });
  }

  function handleSearchSelect(task: Task, dateStr: string) {
    setFocusDate(new Date(dateStr));
    setViewState({ task, dateStr });
    setSearchOpen(false);
    setSearchQuery('');
  }

  /**
   * The task payload a finished drag would write, before any scope decision.
   * `date` is where the dragged session was dropped; the store moves the rest
   * of a series (anchor, weekdays, stored dates) the same distance itself.
   */
  function dragToInput(commit: DragCommit): TaskInput {
    return {
      ...taskToInput(commit.task),
      date: commit.dateStr,
      startTime: commit.startTime,
      endTime: commit.endTime,
    };
  }

  const applyDrag = useCallback(
    async (commit: DragCommit, scope: EditScope, followingUntil: string | null) => {
      if (!user) return;

      await runExclusive(async () => {
        const result = await saveTaskWithScope(user.id, dragToInput(commit), scope, commit.sourceDateStr, followingUntil);
        if (!result.ok) {
          showToast(result.message, 'rose');
          return;
        }

        if (scope === 'occurrence') showToast('Đã tách riêng buổi này — các buổi khác giữ nguyên.', 'emerald');
        else if (scope === 'following') showToast('Đã áp dụng từ buổi này trở đi.', 'emerald');
        else if (commit.kind === 'resize') showToast('Đã đổi thời lượng task.', 'indigo');
        else if (commit.task.isRecurring) showToast('Đã dời lịch — áp dụng cho cả chuỗi lặp lại.', 'indigo');
        else showToast('Đã dời task.', 'indigo');
      });
    },
    [user, saveTaskWithScope, showToast, runExclusive]
  );

  const handleDragCommit = useCallback(
    async (commit: DragCommit) => {
      if (!user) return;

      // The ghost already showed this in red; refuse the drop rather than
      // letting the store reject it with a less specific message.
      if (commit.conflictTitle) {
        showToast(`Trùng lịch với "${commit.conflictTitle}" — hãy chọn khung giờ khác.`, 'rose');
        return;
      }

      if (commit.copy) {
        await runExclusive(async () => {
          // A duplicate is a fresh one-off — never a second series, and never
          // carrying the original's number, outcome or make-up flag.
          const result = await saveTask(user.id, {
            ...oneOffCopyOf(commit.task, commit.dateStr, commit.startTime, commit.endTime),
            id: null,
          });
          if (!result.ok) showToast(result.message, 'rose');
          else showToast('Đã nhân bản task sang khung giờ mới.', 'emerald');
        });
        return;
      }

      // Weeks are rarely identical, so moving one occurrence of a series must
      // not silently move every other week too — ask what the drag meant.
      if (commit.task.isRecurring) {
        setPendingDrag(commit);
        return;
      }

      // A one-off has no scope to choose, but the change is immediate and had
      // no way back — confirm it before it lands.
      setPendingSimpleDrag(commit);
    },
    [user, saveTask, showToast, runExclusive]
  );

  /** Shared reporting for the bulk writes — both can partially succeed when some slots collide. */
  function reportBulkResult(result: { created: number; skipped: number }, emptyMessage: string) {
    if (result.created === 0) {
      showToast(result.skipped > 0 ? `Tất cả ${result.skipped} khung giờ đều bị trùng lịch.` : emptyMessage, 'rose');
      return;
    }
    showToast(
      result.skipped > 0
        ? `Đã thêm ${result.created} task, bỏ qua ${result.skipped} khung giờ bị trùng.`
        : `Đã thêm ${result.created} task.`,
      'emerald'
    );
  }

  /**
   * The schedule tools keep their own in-dialog busy flag *and* take the global
   * lock: the flag disables the dialog's own buttons, the lock stops anything
   * elsewhere on the page from writing while a bulk job is mid-flight.
   */
  function runBulk(fn: () => Promise<void>) {
    return runExclusive(async () => {
      setBulkBusy(true);
      try {
        await fn();
      } finally {
        setBulkBusy(false);
      }
    });
  }

  async function handleCopySchedule(pairs: { from: string; to: string }[]) {
    if (!user) return;
    await runBulk(async () => {
      try {
        reportBulkResult(await copyDays(user.id, pairs), 'Không có task nào để sao chép.');
      } catch (err) {
        showToast(`Sao chép thất bại: ${(err as Error).message}`, 'rose');
      }
    });
  }

  async function handleSaveTemplateFromDay(name: string, dateStr: string) {
    if (!user) return;
    await runBulk(async () => {
      try {
        const items = getTasksActiveOnDate(tasks, dateStr)
          .sort((a, b) => a.startTime.localeCompare(b.startTime))
          .map((task) => ({
            title: task.title,
            categoryId: task.categoryId,
            startTime: task.startTime,
            endTime: task.endTime,
            notes: task.notes,
          }));
        await saveTemplate(user.id, { id: null, name, items });
        showToast(`Đã lưu mẫu "${name}" với ${items.length} khung giờ.`, 'emerald');
      } catch (err) {
        showToast(`Lưu mẫu thất bại: ${(err as Error).message}`, 'rose');
      }
    });
  }

  async function handleApplyTemplate(template: ScheduleTemplate, dateStr: string) {
    if (!user) return;
    await runBulk(async () => {
      try {
        reportBulkResult(await applyTemplate(user.id, dateStr, template.items), 'Mẫu này không có khung giờ nào.');
      } catch (err) {
        showToast(`Áp mẫu thất bại: ${(err as Error).message}`, 'rose');
      }
    });
  }

  /**
   * Tết, a public holiday, a week away — one range, every affected mục at once.
   * Sessions are cancelled rather than deleted, so the history survives and a
   * numbered course simply runs longer.
   */
  async function handleApplyHoliday(
    taskIds: string[],
    startDateStr: string,
    endDateStr: string,
    status: OccurrenceStatus
  ) {
    if (!user) return;
    await runBulk(async () => {
      try {
        const result = await setRangeStatus(user.id, taskIds, startDateStr, endDateStr, status);
        if (result.sessionCount === 0) {
          showToast('Không có buổi nào cần đổi trạng thái.', 'indigo');
          return;
        }
        showToast(
          status === 'cancelled'
            ? `Đã đánh dấu nghỉ ${result.sessionCount} buổi của ${result.taskCount} mục.`
            : `Đã bỏ nghỉ ${result.sessionCount} buổi của ${result.taskCount} mục.`,
          status === 'cancelled' ? 'rose' : 'emerald'
        );
      } catch (err) {
        showToast(`Cập nhật thất bại: ${(err as Error).message}`, 'rose');
      }
    });
  }

  async function handleDeleteTemplate(template: ScheduleTemplate) {
    if (!user) return;
    await runBulk(async () => {
      try {
        await removeTemplate(user.id, template.id);
        showToast(`Đã xoá mẫu "${template.name}".`, 'rose');
      } catch (err) {
        showToast(`Xoá mẫu thất bại: ${(err as Error).message}`, 'rose');
      }
    });
  }

  /**
   * "Mục mới…" in the task form opens the manager rather than taking a name
   * inline: a mục carries a colour and a pay rule, and guessing those would
   * quietly produce unpaid, grey mục the user then has to go fix.
   */
  function handleRequestCreateJob(categoryId: string) {
    setJobManagerSeed(categoryId);
    setJobManagerOpen(true);
  }

  /** Records a mục created while the task form was open, so it can be selected on return. */
  async function handleSaveJobFromManager(input: JobInput) {
    const saved = await saveJob(user!.id, input);
    if (input.id === null && taskModalState !== null) setPendingJobSelection(saved.id);
    return saved;
  }

  async function handleCreateActivity(name: string, jobId: string) {
    return saveActivity(user!.id, {
      id: null,
      jobId,
      name,
      rateAmount: null,
      periodCount: null,
      // A class created inline from the task form owes nothing yet; its
      // checklist is set up in the mục manager when there is one to set up.
      checklist: [],
      isArchived: false,
    });
  }

  /**
   * A delete toast that can put the rows back exactly as they were.
   *
   * Every delete path goes through here, because none of them is reversible on
   * its own: excluding an occurrence, truncating a series and dropping a row
   * all lose information that only a snapshot taken beforehand still holds.
   */
  function showUndoableDelete(message: string, snapshots: Task[], createdIds: string[] = []) {
    if (snapshots.length === 0) {
      showToast(message, 'rose');
      return;
    }
    showToastWithAction(message, {
      label: 'Hoàn tác',
      run: () => {
        void runExclusive(() => restoreTasks(user!.id, snapshots, createdIds))
          .then(() => showToast('Đã hoàn tác — lịch trở lại như cũ.', 'emerald'))
          .catch((err) => showToast(`Hoàn tác thất bại: ${(err as Error).message}`, 'rose'));
      },
    });
  }

  async function handleRequestDelete(taskId: string, dateStr: string) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const siblingIds = findSiblingIds(taskId);
    if (task.isRecurring || siblingIds.length > 0) {
      setTaskModalState(null);
      setDeleteChoiceState({ taskId, dateStr });
      return;
    }
    if (!user) return;
    await runExclusive(async () => {
      await deleteSingleTask(user.id, taskId);
      setTaskModalState(null);
      showUndoableDelete('Đã xoá task.', [task]);
    });
  }

  /** From a calendar card, where the change is small and a toast confirms it landed. */
  async function handleSetOccurrenceStatus(taskId: string, dateStr: string, status: OccurrenceMark) {
    if (!user) return;
    // A counted course asks which kind of nghỉ it is before writing anything.
    if (status === 'cancelled') {
      const task = tasks.find((t) => t.id === taskId);
      if (task && cancelHasTwoKinds(task)) {
        setCancelChoiceState({ taskId, dateStr });
        return;
      }
    }
    await runExclusive(async () => {
      await setOccurrenceStatus(user.id, taskId, [dateStr], status);
      if (status === 'done') showToast('Đã đánh dấu xong buổi này.', 'emerald');
      else if (status === 'covered') showToast('Đã đánh dấu nghỉ — giáo viên khác dạy, giữ nguyên số buổi.', 'rose');
      else if (status === 'cancelled') showToast('Đã đánh dấu buổi này nghỉ — không tính tiền.', 'rose');
      else showToast('Đã bỏ đánh dấu.', 'indigo');
    });
  }

  async function handleChooseCancelKind(kind: 'covered' | 'cancelled') {
    const target = cancelChoiceState;
    setCancelChoiceState(null);
    if (!user || !target) return;
    await runExclusive(async () => {
      await setOccurrenceStatus(user.id, target.taskId, [target.dateStr], kind);
      showToast(
        kind === 'covered'
          ? 'Đã đánh dấu nghỉ — giáo viên khác dạy, giữ nguyên số buổi.'
          : 'Đã đánh dấu nghỉ — dời lịch, các buổi sau dồn số lên.',
        'rose'
      );
    });
  }

  /**
   * Ticks one of the lớp's chores for one session.
   *
   * Outside the action lock on purpose: the write is optimistic and touches
   * one field of one row, and a teacher clearing three boxes in a row should
   * not have the second click swallowed because the first is still in flight.
   * No toast either — the box itself is the feedback.
   */
  function handleToggleChecklistItem(taskId: string, dateStr: string, item: string, done: boolean) {
    if (!user) return;
    void setChecklistItems(user.id, taskId, dateStr, [item], done).catch(() => {
      showToast('Không lưu được, thử lại nhé.', 'rose');
    });
  }

  /**
   * From the course roster. No toast: the rows themselves visibly change, and
   * marking up a course would otherwise fire a stack of identical toasts. One
   * lock for all rows: the roster spans a class, and the action lock drops
   * (not queues) anything that arrives while a write is in flight.
   */
  async function handleSetOccurrenceStatuses(changes: StatusChange[], status: OccurrenceMark) {
    if (!user) return;
    await runExclusive(async () => {
      for (const change of changes) await setOccurrenceStatus(user.id, change.taskId, change.dateStrs, status);
    });
  }

  /** From the roster's "bỏ buổi dư": the class keeps its plan, the extra sessions go. */
  async function handleDropSessions(drops: SessionDrop[]) {
    if (!user || drops.length === 0) return;
    await runExclusive(async () => {
      await dropTaskSessions(user.id, drops);
      showToast(`Đã bỏ ${drops.length === 1 ? 'buổi dư' : 'các buổi dư'} — lớp về đúng kế hoạch.`, 'emerald');
    });
  }

  async function handleDeleteOccurrence() {
    if (!user || !deleteChoiceState || !deleteChoiceTask) return;
    const snapshot = deleteChoiceTask;
    const target = deleteChoiceState;
    await runExclusive(async () => {
      await deleteOccurrenceTask(user.id, target.taskId, target.dateStr);
      setDeleteChoiceState(null);
      showUndoableDelete('Đã xoá lịch hẹn ngày này.', [snapshot]);
    });
  }

  /** One session of a planned course, with the rest of the course handled the way the person chose. */
  async function handleDeleteClassOccurrence(mode: ClassDeleteMode) {
    if (!user || !deleteChoiceState || !deleteChoiceTask) return;
    const target = deleteChoiceState;
    const messages: Record<ClassDeleteMode, string> = {
      shift: 'Đã xoá buổi — các buổi sau dồn lên, khoá kéo dài để đủ số buổi.',
      'keep-numbers': 'Đã xoá buổi — các buổi sau giữ nguyên số buổi.',
      'shrink-plan': 'Đã xoá hẳn buổi khỏi kế hoạch của lớp.',
    };
    await runExclusive(async () => {
      const outcome = await deleteOccurrenceInClass(user.id, target.taskId, target.dateStr, mode);
      setDeleteChoiceState(null);
      showUndoableDelete(messages[mode], outcome.snapshots, outcome.createdIds);
    });
  }

  /** Ends the series at this date: earlier sessions stay, this one and everything after go. */
  async function handleDeleteFollowing() {
    if (!user || !deleteChoiceState || !deleteChoiceTask) return;
    const snapshot = deleteChoiceTask;
    const target = deleteChoiceState;
    await runExclusive(async () => {
      await deleteFollowingTask(user.id, target.taskId, target.dateStr);
      setDeleteChoiceState(null);
      showUndoableDelete('Đã kết thúc chuỗi từ buổi này — các buổi trước vẫn còn.', [snapshot]);
    });
  }

  /**
   * Opens the form pre-filled to schedule the stand-in for this session. The
   * session itself is taken out only when the stand-in is saved (see
   * `SaveOptions.replaces`) — closing the form changes nothing, so there is
   * no half-done state to undo.
   */
  function handleRescheduleOccurrence() {
    if (!deleteChoiceState || !deleteChoiceTask) return;
    const source = deleteChoiceTask;
    const target = deleteChoiceState;
    setDeleteChoiceState(null);
    setDuplicateSeed({
      title: source.title,
      categoryId: source.categoryId,
      notes: source.notes,
      jobId: source.jobId,
      activityId: source.activityId,
      isMakeup: true,
      detachedFromId: source.id,
      replaces: { taskId: source.id, dateStr: target.dateStr },
    });
    setTaskModalState({
      taskId: null,
      date: target.dateStr,
      startTime: source.startTime,
      endTime: source.endTime,
    });
  }

  async function handleDeleteThisRow() {
    if (!user || !deleteChoiceState || !deleteChoiceTask) return;
    const snapshot = deleteChoiceTask;
    const target = deleteChoiceState;
    await runExclusive(async () => {
      await deleteSingleTask(user.id, target.taskId);
      setDeleteChoiceState(null);
      showUndoableDelete('Đã xoá task.', [snapshot]);
    });
  }

  async function handleDeleteAll() {
    if (!user || !deleteChoiceState) return;
    // Snapshot every row the bulk delete will match, not just the one clicked.
    const target = deleteChoiceState;
    const doomed = new Set([target.taskId, ...findSiblingIds(target.taskId)]);
    const snapshots = tasks.filter((t) => doomed.has(t.id));
    await runExclusive(async () => {
      await deleteAllInstances(user.id, target.taskId);
      setDeleteChoiceState(null);
      showUndoableDelete(`Đã xoá ${snapshots.length} task cùng tên.`, snapshots);
    });
  }

  /*
    Going full screen is the signal that an export may be coming, so the font
    embedding — the slow, calendar-independent half of a capture — starts now,
    while the user is still looking at their week. By the time a button is
    pressed the work is usually already done and paid for.

    On an idle callback so it cannot compete with the layout of the grid that
    just went full screen.
  */
  useEffect(() => {
    if (!immersive) return;
    const node = immersiveRef.current;
    if (!node) return;
    const start = () => void primeCaptureFonts(node);
    if (typeof requestIdleCallback === 'function') {
      const handle = requestIdleCallback(start, { timeout: 2000 });
      return () => cancelIdleCallback(handle);
    }
    const timer = setTimeout(start, 500);
    return () => clearTimeout(timer);
  }, [immersive, immersiveRef]);

  /**
   * Renders the full-screen calendar to a PNG.
   *
   * Not routed through the global action lock: this writes nothing, so it has
   * no conflict to avoid — but the two buttons still share `capturing`, since
   * rasterising the same grid twice at once would just burn CPU.
   */
  async function withCapture(action: (blob: Blob) => Promise<void> | void, failure: string) {
    const node = immersiveRef.current;
    if (!node || capturing) return;
    setCapturing(true);
    try {
      await action(await captureNodeToPng(node));
    } catch (err) {
      showToast(`${failure}: ${(err as Error).message}`, 'rose');
    } finally {
      setCapturing(false);
    }
  }

  function handleCopyImage() {
    void withCapture(async (blob) => {
      await copyPngToClipboard(blob);
      showToast('Đã chép ảnh lịch — dán thẳng vào Zalo, Messenger hay tài liệu.', 'emerald');
    }, 'Chép ảnh thất bại — thử nút Lưu ảnh');
  }

  function handleSaveImage() {
    const fileName = imageFileName(calendarRangeLabel(viewMode, monday, weekEnd, focusDate));
    void withCapture((blob) => {
      downloadPng(blob, fileName);
      showToast(`Đã lưu ${fileName}.`, 'emerald');
    }, 'Lưu ảnh thất bại');
  }

  // Arrow keys step by whatever the visible grid shows: a week on desktop, a day on the single-column mobile view.
  const [isWeekView, setIsWeekView] = useState(() => window.matchMedia('(min-width: 768px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsWeekView(e.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  // The toolbar moves into the app header only where the header has room for it.
  // Sessions turn done by the clock, so the calendar repaints once a minute.
  useMinuteTick();

  const [isWideScreen, setIsWideScreen] = useState(() => window.matchMedia('(min-width: 1536px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1536px)');
    const onChange = (e: MediaQueryListEvent) => setIsWideScreen(e.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  const [headerSlotNode, setHeaderSlotNode] = useState<HTMLElement | null>(null);
  useEffect(() => setHeaderSlotNode(document.getElementById('header-tools')), []);
  const headerSlot = isWideScreen ? headerSlotNode : null;
  const inHeader = headerSlot !== null;

  const anyModalOpen =
    taskModalState !== null ||
    viewState !== null ||
    courseTaskId !== null ||
    deleteChoiceState !== null ||
    pendingDrag !== null ||
    pendingSimpleDrag !== null ||
    categoryManagerOpen ||
    jobManagerOpen ||
    scheduleTools !== null ||
    shortcutsOpen;

  // A month view is a month wide at every breakpoint; the week view narrows to a
  // single day on a phone, so there the arrows have to step a day.
  const step = isWeekView ? 7 : 1;
  // Full screen is a flex column that owns the viewport, so the grid slot has to
  // be allowed to shrink; on the normal page it must NOT be, or the calendar
  // stops contributing its height and the page can no longer scroll.
  const gridSlotClass = immersive ? 'flex-1 min-h-0' : 'flex-1 lg:min-h-0';

  function shiftFocus(direction: 1 | -1) {
    setFocusDate((d) => (viewMode === 'month' ? addMonths(d, direction) : addDays(d, direction * step)));
  }

  useKeyboardShortcuts(!anyModalOpen, {
    onNewTask: () => openCreateModal(formatDateYYYYMMDD(focusDate)),
    onPrev: () => shiftFocus(-1),
    onNext: () => shiftFocus(1),
    onToday: () => setFocusDate(new Date()),
    onToggleMonth: () => changeViewMode(viewMode === 'month' ? 'week' : 'month'),
    onToggleImmersive: toggleImmersive,
    onSearch: () => setSearchOpen(true),
    onScheduleTools: () => setScheduleTools('copy'),
    onAnalytics: onOpenAnalytics,
    onJobManager: () => setJobManagerOpen(true),
    onFinance: onOpenFinance,
    onHelp: () => setShortcutsOpen(true),
  });

  return (
    <>
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-2 sm:px-6 lg:px-8 pt-3 pb-[5.5rem] lg:py-4 flex flex-col lg:flex-row gap-3 lg:gap-4">
        <CalendarRail
          hideEarnings={hideEarnings}
          onToggleHideEarnings={() => {
            void updatePreferences({ hide_earnings: !hideEarnings });
          }}
          searchOpen={searchOpen}
          onToggleSearch={() => setSearchOpen((v) => !v)}
          onOpenScheduleTools={() => setScheduleTools('copy')}
          onToggleImmersive={toggleImmersive}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onOpenAnalytics={onOpenAnalytics}
          onAddTask={() => openCreateModal(formatDateYYYYMMDD(new Date()))}
          statsPanel={<WeekStatsWidget monday={monday} tasks={tasks} categories={categories} jobs={jobs} />}
          checklistPanel={
            <ChecklistWeekWidget
              monday={monday}
              tasks={tasks}
              lookups={lookups}
              onToggleItem={handleToggleChecklistItem}
              onOpenPage={onOpenChecklist}
            />
          }
          filtersPanel={
            <CategoryFilterList
              categories={categories}
              jobs={jobs}
              activeFilters={activeFilters}
              onToggle={(id) => setActiveFilters((prev) => ({ ...prev, [id]: prev[id] === false }))}
              onApply={(updates) => setActiveFilters((prev) => ({ ...prev, ...updates }))}
              onOpenManager={() => setCategoryManagerOpen(true)}
              onOpenJobManager={() => setJobManagerOpen(true)}
            />
          }
        />

        <div className="relative z-0 flex-1 min-w-0 flex flex-col gap-2 lg:gap-4 lg:h-[calc(100vh-6rem)]">
          {searchOpen && (
            <div className="relative">
              <div className="relative">
                <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm" />
                <input
                  autoFocus
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm task theo tên…"
                  className="w-full pl-10 pr-10 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 dark:text-slate-100 rounded-xl text-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchQuery('');
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <i className="fa-solid fa-xmark" />
                </button>
              </div>
              {searchQuery.trim() && (
                <div className="absolute z-20 top-full mt-1.5 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-80 overflow-y-auto">
                  {searchMatches.length === 0 ? (
                    <div className="p-4 text-xs text-slate-400 dark:text-slate-500 text-center">
                      Không tìm thấy task nào.
                    </div>
                  ) : (
                    searchMatches.map(({ task, dateStr }) => {
                      const presentation = presentTask(task, lookups, dateStr);
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => handleSearchSelect(task, dateStr)}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-left transition-colors border-b border-slate-50 dark:border-slate-800 last:border-b-0"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: categoryDotColor(presentation.colorSource) }}
                          />
                          <span className="flex-1 min-w-0">
                            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {task.title}
                            </span>
                            {presentation.path && (
                              <span className="block text-[10px] text-slate-400 dark:text-slate-500 truncate">
                                {presentation.path}
                              </span>
                            )}
                          </span>
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                            {formatVietnameseDate(new Date(dateStr))}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}

          <ToolbarHost headerSlot={headerSlot}>
            <CalendarToolbar
              inHeader={inHeader}
              viewMode={viewMode}
              onViewModeChange={changeViewMode}
              monday={monday}
              sunday={weekEnd}
              focusDate={focusDate}
              onPrev={() => setFocusDate((d) => (viewMode === 'month' ? addMonths(d, -1) : addDays(d, -7)))}
              onNext={() => setFocusDate((d) => (viewMode === 'month' ? addMonths(d, 1) : addDays(d, 7)))}
              onToday={() => setFocusDate(new Date())}
              onPrevDay={() => setFocusDate((d) => addDays(d, -1))}
              onNextDay={() => setFocusDate((d) => addDays(d, 1))}
            />
          </ToolbarHost>

          {/*
            The same element in both modes, never remounted — `requestFullscreen`
            needs a node that already exists at the moment of the click, and
            swapping trees here would also throw away the grid's scroll position
            every time the user goes in or out.

            Out of full screen it is `display: contents`, so it generates no box
            at all and the grid stays a direct child of this column exactly as
            before. An earlier version made it a real flex item instead, and its
            `min-h-0` stopped the calendar from adding its height to the page —
            which silently killed page scrolling on the normal view.
          */}
          <div
            ref={(node) => {
              immersiveRef.current = node;
            }}
            className={
              immersive
                ? 'fixed inset-0 z-50 flex flex-col bg-white dark:bg-slate-950'
                : 'contents'
            }
          >
            {immersive && (
              <ImmersiveBar
                label={calendarRangeLabel(viewMode, monday, weekEnd, focusDate)}
                todayLabel={todayButtonLabel(viewMode, monday, weekEnd, focusDate)}
                viewMode={viewMode}
                onViewModeChange={changeViewMode}
                onPrev={() => shiftFocus(-1)}
                onNext={() => shiftFocus(1)}
                onToday={() => setFocusDate(new Date())}
                onCopyImage={handleCopyImage}
                onSaveImage={handleSaveImage}
                capturing={capturing}
                onExit={exitImmersive}
              />
            )}

            {tasksLoading ? (
              <>
                <div className={`hidden md:block ${gridSlotClass} ${immersive ? '' : 'lg:flex lg:flex-col'}`}>
                  <CalendarSkeleton columns={7} />
                </div>
                <div className={`md:hidden ${gridSlotClass}`}>
                  <CalendarSkeleton columns={1} />
                </div>
              </>
            ) : viewMode === 'month' ? (
              <MonthCalendar
                focusDate={focusDate}
                weekStartsOn={weekStartsOn}
                tasks={tasks}
                lookups={lookups}
                activeFilters={activeFilters}
                hideEarnings={hideEarnings}
                onSelectDay={handleSelectDay}
                onCreateOnDay={(dateStr) => openCreateModal(dateStr)}
                onTaskView={(task, dateStr) => setViewState({ task, dateStr })}
              />
            ) : (
              <>
                <div className={`hidden md:block ${gridSlotClass} ${immersive ? '' : 'lg:flex lg:flex-col'}`}>
                  <WeekCalendar
                    monday={monday}
                    tasks={tasks}
                    lookups={lookups}
                    activeFilters={activeFilters}
                    immersive={immersive}
                    hideEarnings={hideEarnings}
                    onEmptySlotDoubleClick={(dateStr, start, end) => openCreateModal(dateStr, start, end)}
                    onTaskView={(task, dateStr) => setViewState({ task, dateStr })}
                    onTaskEdit={(taskId, dateStr) => openEditModal(taskId, dateStr)}
                    onTaskSetStatus={handleSetOccurrenceStatus}
                    onDragCommit={handleDragCommit}
                  />
                </div>
                <div className={`md:hidden ${gridSlotClass}`}>
                  <DayCalendar
                    focusDate={focusDate}
                    tasks={tasks}
                    lookups={lookups}
                    activeFilters={activeFilters}
                    immersive={immersive}
                    hideEarnings={hideEarnings}
                    onEmptySlotDoubleClick={(dateStr, start, end) => openCreateModal(dateStr, start, end)}
                    onTaskView={(task, dateStr) => setViewState({ task, dateStr })}
                    onTaskEdit={(taskId, dateStr) => openEditModal(taskId, dateStr)}
                    onTaskSetStatus={handleSetOccurrenceStatus}
                    onDragCommit={handleDragCommit}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </main>

      <TaskModal
        open={taskModalState !== null}
        onClose={() => {
          setTaskModalState(null);
          setDuplicateSeed(null);
        }}
        taskId={taskModalState?.taskId ?? null}
        initialDate={taskModalState?.date ?? formatDateYYYYMMDD(new Date())}
        initialStartTime={taskModalState?.startTime}
        initialEndTime={taskModalState?.endTime}
        duplicateSeed={duplicateSeed}
        tasks={tasks}
        categories={categories}
        jobs={jobs}
        activities={activities}
        onSave={async (input, scope, occurrenceDate, followingUntil, options) =>
          // A dropped call (something else was already writing) must not read as
          // success, or the form would close on a save that never happened.
          (await runExclusive(() =>
            saveTaskWithScope(user!.id, input, scope, occurrenceDate, followingUntil, options)
          )) ?? {
            ok: false as const,
            reason: 'busy' as const,
            message: 'Đang xử lý một thao tác khác — thử lại sau một giây.',
          }
        }
        onMergeAsMakeup={async (input, targetTaskId, options) =>
          (await runExclusive(() => mergeTaskAsMakeup(user!.id, input, targetTaskId, options))) ?? {
            ok: false as const,
            reason: 'busy' as const,
            message: 'Đang xử lý một thao tác khác — thử lại sau một giây.',
          }
        }
        onRequestDelete={handleRequestDelete}
        onRequestCreateJob={handleRequestCreateJob}
        onCreateActivity={handleCreateActivity}
        autoSelectJobId={pendingJobSelection}
        onAutoSelectConsumed={() => setPendingJobSelection(null)}
        onOpenCategoryManager={() => setCategoryManagerOpen(true)}
        onOpenJobManager={() => {
          setJobManagerSeed(null);
          setJobManagerOpen(true);
        }}
        onToast={showToast}
      />

      <TaskDetailModal
        open={viewState !== null}
        onClose={() => setViewState(null)}
        // Re-read from the store rather than showing the snapshot taken when
        // the card was clicked: the checklist below is ticked inside this
        // modal, and a frozen copy would leave every box where it was.
        task={viewedTask}
        dateStr={viewState?.dateStr ?? null}
        lookups={lookups}
        hideEarnings={hideEarnings}
        onToggleChecklistItem={handleToggleChecklistItem}
        onEdit={() => {
          if (!viewState) return;
          openEditModal(viewState.task.id, viewState.dateStr);
          setViewState(null);
        }}
        onDuplicate={() => {
          if (!viewState) return;
          handleDuplicateTask(viewState.task, viewState.dateStr);
        }}
        onOpenCourse={() => {
          if (!viewState) return;
          setCourseTaskId(viewState.task.id);
          setViewState(null);
        }}
      />

      <CoursePanel
        open={courseTaskId !== null}
        onClose={() => setCourseTaskId(null)}
        // Read live from the store, not captured: ticking a session inside the
        // roster has to re-render the roster it was ticked in.
        task={courseTaskId ? (tasks.find((t) => t.id === courseTaskId) ?? null) : null}
        tasks={tasks}
        lookups={lookups}
        hideEarnings={hideEarnings}
        onSetStatus={handleSetOccurrenceStatuses}
        onDropSessions={handleDropSessions}
      />

      <CancelChoiceModal
        open={cancelChoiceState !== null}
        onClose={() => setCancelChoiceState(null)}
        taskTitle={cancelChoiceTask?.title ?? ''}
        dateLabel={cancelChoiceState ? formatVietnameseDate(new Date(cancelChoiceState.dateStr)) : ''}
        number={cancelChoiceCourse.number}
        planned={cancelChoiceCourse.planned}
        onCovered={() => void handleChooseCancelKind('covered')}
        onRescheduled={() => void handleChooseCancelKind('cancelled')}
      />

      <DeleteChoiceModal
        open={deleteChoiceState !== null}
        onClose={() => setDeleteChoiceState(null)}
        taskTitle={deleteChoiceTask?.title ?? ''}
        isRecurring={deleteChoiceTask?.isRecurring ?? false}
        occurrenceDateLabel={deleteChoiceState ? formatVietnameseDate(new Date(deleteChoiceState.dateStr)) : ''}
        siblingCount={deleteChoiceSiblingCount}
        canReschedule={deleteChoiceTask?.jobId !== null && deleteChoiceTask?.jobId !== undefined}
        course={deleteChoiceCourse}
        onDeleteOccurrence={handleDeleteOccurrence}
        onDeleteClassOccurrence={handleDeleteClassOccurrence}
        onRescheduleOccurrence={handleRescheduleOccurrence}
        onDeleteFollowing={handleDeleteFollowing}
        onDeleteThisRow={handleDeleteThisRow}
        onDeleteAllSameName={handleDeleteAll}
      />

      <DragConfirmModal
        open={pendingSimpleDrag !== null}
        onClose={() => setPendingSimpleDrag(null)}
        taskTitle={pendingSimpleDrag?.task.title ?? ''}
        kind={pendingSimpleDrag?.kind ?? 'move'}
        fromLabel={
          pendingSimpleDrag
            ? describeSlot(
                pendingSimpleDrag.sourceDateStr,
                pendingSimpleDrag.task.startTime,
                pendingSimpleDrag.task.endTime
              )
            : ''
        }
        toLabel={
          pendingSimpleDrag
            ? describeSlot(pendingSimpleDrag.dateStr, pendingSimpleDrag.startTime, pendingSimpleDrag.endTime)
            : ''
        }
        onConfirm={() => {
          const commit = pendingSimpleDrag;
          setPendingSimpleDrag(null);
          if (commit) void applyDrag(commit, 'series', null);
        }}
      />

      <EditScopeModal
        open={pendingDrag !== null}
        onClose={() => setPendingDrag(null)}
        taskTitle={pendingDrag?.task.title ?? ''}
        occurrenceDate={pendingDrag?.sourceDateStr ?? ''}
        occurrenceDateLabel={
          pendingDrag ? formatVietnameseDate(parseLocalDate(pendingDrag.sourceDateStr)) : ''
        }
        changeSummary={
          pendingDrag
            ? `${pendingDrag.task.startTime} - ${pendingDrag.task.endTime} → ${pendingDrag.startTime} - ${pendingDrag.endTime}`
            : undefined
        }
        onConfirm={(scope, followingUntil) => {
          const commit = pendingDrag;
          setPendingDrag(null);
          if (commit) void applyDrag(commit, scope, followingUntil);
        }}
      />

      <JobManagerModal
        open={jobManagerOpen}
        onClose={() => {
          setJobManagerOpen(false);
          setJobManagerSeed(null);
        }}
        seedCategoryId={jobManagerSeed}
        categories={categories}
        jobs={jobs}
        tasks={tasks}
        activities={activities}
        onSaveJob={handleSaveJobFromManager}
        onDeleteJob={(id) => removeJob(user!.id, id)}
        onSaveActivity={(input) => saveActivity(user!.id, input)}
        onDeleteActivity={(id) => removeActivity(user!.id, id)}
      />

      <CategoryManagerModal
        open={categoryManagerOpen}
        onClose={() => setCategoryManagerOpen(false)}
        categories={categories}
        onSave={(input) => saveCategory(user!.id, input)}
        onDelete={(id) => removeCategory(user!.id, id)}
      />

      <ScheduleToolsModal
        open={scheduleTools !== null}
        initialTab={scheduleTools ?? 'copy'}
        onClose={() => setScheduleTools(null)}
        tasks={tasks}
        templates={templates}
        categoriesById={categoriesById}
        lookups={lookups}
        focusDate={focusDate}
        weekStartsOn={weekStartsOn}
        busy={bulkBusy}
        onCopy={handleCopySchedule}
        onSaveTemplateFromDay={handleSaveTemplateFromDay}
        onApplyTemplate={handleApplyTemplate}
        onDeleteTemplate={handleDeleteTemplate}
        onApplyHoliday={handleApplyHoliday}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </>
  );
}
