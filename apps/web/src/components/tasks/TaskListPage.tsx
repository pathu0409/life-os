import { useEffect, useMemo, useState } from 'react';
import type { Task } from '@life-os/core';
import { classProgress, formatDateYYYYMMDD, parseLocalDate } from '@life-os/core';
import { useAuthStore, useCategoryStore, useJobStore, useTaskStore } from '../../lib/stores';

export interface TaskTarget {
  /** Null = open the form for a new task. */
  taskId: string | null;
  dateStr: string;
}

interface TaskListPageProps {
  /** Opens the calendar on that task's date with its edit form (or the new-task form). */
  onOpenTask: (target: TaskTarget) => void;
}

type StateFilter = 'active' | 'ended' | 'all';

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

const fold = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase();

const dmy = (dateStr: string) => {
  const d = parseLocalDate(dateStr);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

/** One line saying when the task happens, e.g. "T2, T4 · 08:00–10:00 · từ 20/07/2026 · 14 buổi". */
function scheduleOf(t: Task): string {
  const time = `${t.startTime}–${t.endTime}`;
  if (!t.isRecurring) return `${dmy(t.date)} · ${time}`;
  const days =
    t.recurrenceFreq === 'weekly'
      ? [...t.recurrenceWeekdays].sort((a, b) => a - b).map((d) => WEEKDAYS[d]).join(', ')
      : t.recurrenceInterval > 1
        ? `mỗi ${t.recurrenceInterval} ngày`
        : 'hằng ngày';
  const extra = t.recurrenceCount ? ` · ${t.recurrenceCount} buổi` : t.recurrenceEndDate ? ` · đến ${dmy(t.recurrenceEndDate)}` : '';
  return `${days} · ${time} · từ ${dmy(t.date)}${extra}`;
}

/** The one place to see every task at once — the calendar shows what lands on a day, this shows what exists. */
export function TaskListPage({ onOpenTask }: TaskListPageProps) {
  const user = useAuthStore((s) => s.user);
  const tasks = useTaskStore((s) => s.tasks);
  const loadTasks = useTaskStore((s) => s.load);
  const categories = useCategoryStore((s) => s.categories);
  const loadCategories = useCategoryStore((s) => s.load);
  const jobs = useJobStore((s) => s.jobs);
  const activities = useJobStore((s) => s.activities);
  const loadJobs = useJobStore((s) => s.load);

  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [state, setState] = useState<StateFilter>('active');

  useEffect(() => {
    if (!user) return;
    loadTasks(user.id);
    loadJobs(user.id);
    loadCategories(user.id);
  }, [user, loadTasks, loadJobs, loadCategories]);

  const today = formatDateYYYYMMDD(new Date());
  const categoryName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const jobName = useMemo(() => new Map(jobs.map((j) => [j.id, j.name])), [jobs]);
  const activityById = useMemo(() => new Map(activities.map((a) => [a.id, a])), [activities]);

  const rows = useMemo(() => {
    return tasks.map((t) => {
      const activity = t.activityId ? activityById.get(t.activityId) : undefined;
      let ended: boolean;
      if (!t.isRecurring) ended = t.date < today;
      else if (t.jobId && t.activityId && t.recurrenceCount !== null) {
        ended = classProgress(tasks, { jobId: t.jobId, activityId: t.activityId }, today).isComplete;
      } else ended = t.recurrenceEndDate !== null && t.recurrenceEndDate < today;
      return { task: t, activity, ended };
    });
  }, [tasks, activityById, today]);

  const needle = fold(search.trim());
  const visible = rows
    .filter((r) => (state === 'all' ? true : state === 'ended' ? r.ended : !r.ended))
    .filter((r) => !categoryId || r.task.categoryId === categoryId)
    .filter((r) => {
      if (!needle) return true;
      const hay = `${r.task.title} ${r.activity?.name ?? ''} ${jobName.get(r.task.jobId ?? '') ?? ''} ${categoryName.get(r.task.categoryId ?? '') ?? ''} ${r.task.notes ?? ''}`;
      return fold(hay).includes(needle);
    })
    .sort((a, b) => (a.task.date < b.task.date ? 1 : a.task.date > b.task.date ? -1 : a.task.title.localeCompare(b.task.title)));

  const counts = { active: rows.filter((r) => !r.ended).length, ended: rows.filter((r) => r.ended).length, all: rows.length };
  const STATES: { key: StateFilter; label: string }[] = [
    { key: 'active', label: 'Đang chạy' },
    { key: 'ended', label: 'Đã kết thúc' },
    { key: 'all', label: 'Tất cả' },
  ];

  return (
    <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px] max-w-sm">
          <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên, lớp, mục, ghi chú…"
            aria-label="Tìm task"
            className="w-full pl-8 pr-3 py-2 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 dark:text-slate-100 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          aria-label="Lọc theo danh mục"
          className="px-3 py-2 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 dark:text-slate-100 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">Mọi danh mục</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div role="tablist" className="inline-flex rounded-lg border border-slate-300 dark:border-slate-600 overflow-hidden">
          {STATES.map((s) => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={state === s.key}
              onClick={() => setState(s.key)}
              className={`px-3 py-2 text-xs font-bold ${state === s.key ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
            >
              {s.label} <span className="opacity-70 tabular-nums">{counts[s.key]}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onOpenTask({ taskId: null, dateStr: today })}
          className="ml-auto shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold btn-brand"
        >
          <i className="fa-solid fa-plus text-[11px]" />
          Task mới
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="text-center py-14 text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
          <i className="fa-solid fa-list-check text-3xl opacity-50 block mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Không có task nào khớp</p>
          <p className="text-xs mt-1">Đổi bộ lọc hoặc từ khóa tìm kiếm.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {visible.map(({ task, activity, ended }) => {
            const where = [categoryName.get(task.categoryId ?? ''), jobName.get(task.jobId ?? ''), activity?.name].filter(Boolean).join(' › ');
            return (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => onOpenTask({ taskId: task.id, dateStr: task.date })}
                  className="w-full text-left rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 hover:border-indigo-400 hover:shadow-sm transition-all flex flex-wrap items-center gap-x-3 gap-y-1"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100 break-words">{task.title}</span>
                      {task.isRecurring && (
                        <span className="px-1.5 py-px rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">Lặp lại</span>
                      )}
                      {task.isMakeup && (
                        <span className="px-1.5 py-px rounded bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-bold">Dạy bù</span>
                      )}
                      {ended && (
                        <span className="px-1.5 py-px rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">Đã kết thúc</span>
                      )}
                    </span>
                    <span className="block text-xs text-slate-600 dark:text-slate-300 mt-0.5">{scheduleOf(task)}</span>
                    {where && <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 break-words">{where}</span>}
                  </span>
                  <i className="fa-solid fa-chevron-right text-xs text-slate-400 shrink-0" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
