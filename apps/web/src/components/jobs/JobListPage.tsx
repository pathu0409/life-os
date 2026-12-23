import { useEffect, useMemo, useState } from 'react';
import type { ClassProgress, Job, JobActivity, JobInput, Task } from '@life-os/core';
import { addDays, classProgress, formatDateYYYYMMDD, getMonday, getTasksActiveOnDate, parseLocalDate } from '@life-os/core';
import { useAuthStore, useCategoryStore, useJobStore, useTaskStore } from '../../lib/stores';
import { categoryDotColor } from '../../lib/categoryColor';
import { formatVnd } from '../../lib/money';
import { payModelLabel, payModelUnit } from '../../lib/payModels';
import { JobManagerModal, type JobSelection } from './JobManagerModal';

type StateFilter = 'all' | 'running' | 'unscheduled' | 'done';
type RowState = 'running' | 'unscheduled' | 'done';
type Period = 'week' | 'nextWeek' | 'month' | 'nextMonth';

interface Row {
  key: string;
  job: Job;
  /** Null = the row is the mục itself (it has no lớp). */
  activity: JobActivity | null;
  progress: ClassProgress | null;
  state: RowState;
  schedule: string;
  students: number;
}

const STATE_BADGE: Record<RowState, { label: string; cls: string }> = {
  running: { label: 'Đang chạy', cls: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300' },
  unscheduled: { label: 'Chưa xếp lịch', cls: 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300' },
  done: { label: 'Đã xong', cls: 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400' },
};

const PERIODS: { key: Period; label: string }[] = [
  { key: 'week', label: 'Tuần này' },
  { key: 'nextWeek', label: 'Tuần sau' },
  { key: 'month', label: 'Tháng này' },
  { key: 'nextMonth', label: 'Tháng sau' },
];

const WEEKDAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

/** Lower-case without accents, so "lop" finds "Lớp". */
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

/** "Chủ nhật 14:00–16:00" for the class's regular slot; several slots are joined. */
function scheduleOf(tasks: Task[], jobId: string, activityId: string): string {
  const slots = new Set<string>();
  for (const t of tasks) {
    if (t.jobId !== jobId || t.activityId !== activityId || !t.isRecurring || t.isMakeup || t.recurrenceFreq !== 'weekly') continue;
    for (const d of [...t.recurrenceWeekdays].sort((a, b) => a - b)) slots.add(`${WEEKDAYS[d]} ${t.startTime}–${t.endTime}`);
  }
  return [...slots].join(', ');
}

function periodRange(period: Period, today: Date): { from: Date; to: Date } {
  if (period === 'week' || period === 'nextWeek') {
    const monday = addDays(getMonday(today, 1), period === 'week' ? 0 : 7);
    return { from: monday, to: addDays(monday, 6) };
  }
  const offset = period === 'month' ? 0 : 1;
  return { from: new Date(today.getFullYear(), today.getMonth() + offset, 1), to: new Date(today.getFullYear(), today.getMonth() + offset + 1, 0) };
}

function Stat({ value, label, tone }: { value: number | string; label: string; tone: string }) {
  return (
    <div className="text-center min-w-0">
      <div className={`text-xl font-extrabold tabular-nums leading-tight ${tone}`}>{value}</div>
      <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">{label}</div>
    </div>
  );
}

/**
 * Every mục and lớp as one table — the way MindX lists classes, with a state on each
 * row and the numbers that matter above it. A row opens the editor for that mục or lớp.
 */
export function JobListPage() {
  const user = useAuthStore((s) => s.user);
  const tasks = useTaskStore((s) => s.tasks);
  const loadTasks = useTaskStore((s) => s.load);
  const categories = useCategoryStore((s) => s.categories);
  const loadCategories = useCategoryStore((s) => s.load);
  const jobs = useJobStore((s) => s.jobs);
  const activities = useJobStore((s) => s.activities);
  const loadJobs = useJobStore((s) => s.load);
  const saveJob = useJobStore((s) => s.saveJob);
  const removeJob = useJobStore((s) => s.removeJob);
  const saveActivity = useJobStore((s) => s.saveActivity);
  const removeActivity = useJobStore((s) => s.removeActivity);

  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [jobId, setJobId] = useState('');
  const [state, setState] = useState<StateFilter>('all');
  const [period, setPeriod] = useState<Period>('week');
  const [editor, setEditor] = useState<{ selection: JobSelection } | null>(null);

  useEffect(() => {
    if (!user) return;
    loadTasks(user.id);
    loadJobs(user.id);
    loadCategories(user.id);
  }, [user, loadTasks, loadJobs, loadCategories]);

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  // Counted once for the whole list: each call expands that class's whole series off the calendar.
  const rows = useMemo<Row[]>(() => {
    const today = formatDateYYYYMMDD(new Date());
    const result: Row[] = [];
    for (const job of jobs) {
      const own = activities.filter((a) => a.jobId === job.id);
      if (own.length === 0) {
        result.push({ key: `job-${job.id}`, job, activity: null, progress: null, state: 'running', schedule: '', students: 0 });
        continue;
      }
      for (const activity of own) {
        const progress = classProgress(tasks, { jobId: job.id, activityId: activity.id }, today);
        const rowState: RowState = progress.isComplete ? 'done' : progress.scheduled === 0 ? 'unscheduled' : 'running';
        result.push({
          key: `act-${activity.id}`,
          job,
          activity,
          progress,
          state: rowState,
          schedule: scheduleOf(tasks, job.id, activity.id),
          students: activity.homework?.students?.length ?? 0,
        });
      }
    }
    return result;
  }, [jobs, activities, tasks]);

  // "Lịch theo kỳ": what lands in the chosen week or month, off the same calendar.
  const periodStats = useMemo(() => {
    const { from, to } = periodRange(period, new Date());
    const classes = new Set<string>();
    let sessions = 0;
    let makeups = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const dateStr = formatDateYYYYMMDD(d);
      for (const t of getTasksActiveOnDate(tasks, dateStr)) {
        if (!t.activityId || t.cancelledDates.includes(dateStr)) continue;
        sessions += 1;
        if (t.isMakeup) makeups += 1;
        classes.add(t.activityId);
      }
    }
    return { from: formatDateYYYYMMDD(from), to: formatDateYYYYMMDD(to), classes: classes.size, sessions, makeups };
  }, [tasks, period]);

  const overview = useMemo(() => {
    const classRows = rows.filter((r) => r.activity);
    return {
      running: classRows.filter((r) => r.state === 'running').length,
      unscheduled: classRows.filter((r) => r.state === 'unscheduled').length,
      done: classRows.filter((r) => r.state === 'done').length,
      students: classRows.filter((r) => r.state === 'running').reduce((sum, r) => sum + r.students, 0),
    };
  }, [rows]);

  const needle = fold(search.trim());
  const visible = rows
    .filter((r) => (state === 'all' ? true : r.state === state))
    .filter((r) => !categoryId || r.job.categoryId === categoryId)
    .filter((r) => !jobId || r.job.id === jobId)
    .filter((r) => {
      if (!needle) return true;
      const hay = `${r.activity?.name ?? ''} ${r.job.name} ${categoryById.get(r.job.categoryId ?? '')?.name ?? ''}`;
      return fold(hay).includes(needle);
    })
    .sort((a, b) => {
      const byJob = a.job.name.localeCompare(b.job.name, 'vi');
      if (byJob !== 0) return byJob;
      return (a.activity?.name ?? '').localeCompare(b.activity?.name ?? '', 'vi');
    });

  const jobOptions = jobs.filter((j) => !categoryId || j.categoryId === categoryId);
  const hasFilter = search !== '' || categoryId !== '' || jobId !== '' || state !== 'all';

  function payText(job: Job, activity: JobActivity | null): string {
    if (job.payModel === 'manual' || job.payModel === 'none') return payModelLabel(job.payModel);
    const own = activity?.rateAmount ?? null;
    const rate = own ?? job.rateAmount;
    if (rate === null) return payModelLabel(job.payModel);
    return `${formatVnd(rate)}${payModelUnit(job.payModel)}${own !== null ? ' *' : ''}`;
  }

  const fieldCls =
    'w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 dark:text-slate-100 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500';
  const labelCls = 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1';
  const th = 'px-3 py-3 text-left text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap';

  return (
    <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 surface-2 px-4 py-3">
          <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100 mb-2">Tổng quan lớp học</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat value={overview.running} label="Lớp đang chạy" tone="text-indigo-600 dark:text-indigo-400" />
            <Stat value={overview.unscheduled} label="Chưa xếp lịch" tone="text-amber-600 dark:text-amber-400" />
            <Stat value={overview.done} label="Lớp đã xong" tone="text-emerald-600 dark:text-emerald-400" />
            <Stat value={overview.students} label="Học viên (lớp đang chạy)" tone="text-slate-800 dark:text-slate-100" />
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 surface-2 px-4 py-3">
          <h2 className="text-xs font-bold text-slate-800 dark:text-slate-100 mb-2">Lịch theo kỳ</h2>
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 mb-2">
            {PERIODS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriod(p.key)}
                aria-pressed={period === p.key}
                className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                  period === p.key
                    ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
            <span className="ml-auto pr-2 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {dmy(periodStats.from)} – {dmy(periodStats.to)}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Stat value={periodStats.classes} label="Lớp có buổi" tone="text-indigo-600 dark:text-indigo-400" />
            <Stat value={periodStats.sessions} label="Số buổi" tone="text-emerald-600 dark:text-emerald-400" />
            <Stat value={periodStats.makeups} label="Buổi dạy bù" tone="text-amber-600 dark:text-amber-400" />
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 surface-2 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="basis-full sm:basis-auto sm:flex-1 sm:min-w-[200px] sm:max-w-xs">
            <label htmlFor="jl-search" className={labelCls}>
              Tìm kiếm
            </label>
            <input
              id="jl-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm lớp, mục, danh mục…"
              className={fieldCls}
            />
          </div>
          <div className="flex-1 min-w-[140px] sm:flex-none sm:min-w-[160px]">
            <label htmlFor="jl-cat" className={labelCls}>
              Danh mục
            </label>
            <select
              id="jl-cat"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setJobId('');
              }}
              className={fieldCls}
            >
              <option value="">Tất cả</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-[140px] sm:flex-none sm:min-w-[160px]">
            <label htmlFor="jl-job" className={labelCls}>
              Mục
            </label>
            <select id="jl-job" value={jobId} onChange={(e) => setJobId(e.target.value)} className={fieldCls}>
              <option value="">Tất cả</option>
              {jobOptions.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1 min-w-[140px] sm:flex-none sm:min-w-[160px]">
            <label htmlFor="jl-state" className={labelCls}>
              Trạng thái
            </label>
            <select id="jl-state" value={state} onChange={(e) => setState(e.target.value as StateFilter)} className={fieldCls}>
              <option value="all">Tất cả</option>
              <option value="running">Đang chạy</option>
              <option value="unscheduled">Chưa xếp lịch</option>
              <option value="done">Đã xong</option>
            </select>
          </div>
          <button
            type="button"
            disabled={!hasFilter}
            onClick={() => {
              setSearch('');
              setCategoryId('');
              setJobId('');
              setState('all');
            }}
            className="px-3.5 py-2 rounded-lg text-sm font-semibold border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <i className="fa-solid fa-xmark mr-1.5" />
            Xoá lọc
          </button>
          <button
            type="button"
            onClick={() => setEditor({ selection: { kind: 'job', id: null } })}
            className="ml-auto shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold btn-brand"
          >
            <i className="fa-solid fa-plus text-xs" />
            Thêm mục
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 surface-2 overflow-hidden">
        {/* Phone: nine columns cannot sit side by side, so each row becomes a compact two-line entry. */}
        <ul className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {visible.length === 0 ? (
            <li className="py-12 px-4 text-center">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {jobs.length === 0 ? 'Chưa có mục nào' : 'Không có mục hay lớp nào khớp'}
              </p>
              <p className="text-xs mt-1 text-slate-500 dark:text-slate-400">
                {jobs.length === 0 ? 'Bấm “Thêm mục” để tạo mục đầu tiên.' : 'Đổi bộ lọc hoặc từ khóa tìm kiếm.'}
              </p>
            </li>
          ) : (
            visible.map(({ key, job, activity, progress, state: rowState, schedule, students }) => {
              const badge = STATE_BADGE[rowState];
              const pct = progress && progress.planned ? Math.min(100, Math.round((progress.held / progress.planned) * 100)) : null;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => setEditor({ selection: activity ? { kind: 'activity', jobId: job.id, id: activity.id } : { kind: 'job', id: job.id } })}
                    className="w-full text-left px-4 py-3 flex items-start gap-3 active:bg-indigo-50/60 dark:active:bg-indigo-500/10"
                  >
                    <span className="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: categoryDotColor(job) }} />
                    <span className="flex-1 min-w-0">
                      <span className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 break-words">{activity?.name ?? job.name}</span>
                        {activity ? (
                          <span className={`shrink-0 px-2 py-0.5 rounded text-[11px] font-bold ${badge.cls}`}>{badge.label}</span>
                        ) : (
                          <span className="shrink-0 px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">Mục</span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400 truncate">
                        {activity ? job.name : categoryById.get(job.categoryId ?? '')?.name ?? '—'}
                        {schedule ? ` · ${schedule}` : ''}
                      </span>
                      <span className="mt-1.5 flex items-center gap-3 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                        {progress && progress.scheduled > 0 && (
                          <span className="inline-flex items-center gap-1.5">
                            {progress.held}
                            {progress.planned !== null ? `/${progress.planned}` : ' buổi'}
                            {pct !== null && (
                              <span className="w-12 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                <span
                                  className={`block h-full rounded-full ${rowState === 'done' ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </span>
                            )}
                          </span>
                        )}
                        {activity && <span>{students} học viên</span>}
                        <span className="ml-auto font-semibold">{payText(job, activity)}</span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60">
              <tr>
                <th className={th}>Tên</th>
                <th className={th}>Trạng thái</th>
                <th className={th}>Mục</th>
                <th className={th}>Lịch học</th>
                <th className={th}>Kết thúc</th>
                <th className={th}>Tiến độ</th>
                <th className={`${th} text-right`}>Học viên</th>
                <th className={th}>Đơn giá</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-14 text-center text-slate-500 dark:text-slate-400">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      {jobs.length === 0 ? 'Chưa có mục nào' : 'Không có mục hay lớp nào khớp'}
                    </p>
                    <p className="text-xs mt-1">{jobs.length === 0 ? 'Bấm “Thêm mục” để tạo mục đầu tiên.' : 'Đổi bộ lọc hoặc từ khóa tìm kiếm.'}</p>
                  </td>
                </tr>
              ) : (
                visible.map(({ key, job, activity, progress, state: rowState, schedule, students }) => {
                  const category = categoryById.get(job.categoryId ?? '');
                  const badge = STATE_BADGE[rowState];
                  const pct = progress && progress.planned ? Math.min(100, Math.round((progress.held / progress.planned) * 100)) : null;
                  return (
                    <tr
                      key={key}
                      onClick={() => setEditor({ selection: activity ? { kind: 'activity', jobId: job.id, id: activity.id } : { kind: 'job', id: job.id } })}
                      className="cursor-pointer hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 transition-colors"
                    >
                      <td className="px-3 py-3.5 font-semibold text-slate-900 dark:text-slate-100">{activity?.name ?? job.name}</td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        {activity ? (
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${badge.cls}`}>{badge.label}</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">Mục</span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-slate-700 dark:text-slate-300">
                        <span className="inline-flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: categoryDotColor(job) }} />
                          <span>
                            {activity ? job.name : category?.name ?? '—'}
                            {activity && category && <span className="block text-[11px] text-slate-500 dark:text-slate-400">{category.name}</span>}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-xs text-slate-700 dark:text-slate-300">{schedule || '—'}</td>
                      <td className="px-3 py-3.5 whitespace-nowrap tabular-nums text-slate-700 dark:text-slate-300">
                        {progress?.lastDateStr ? dmy(progress.lastDateStr) : '—'}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        {progress && progress.scheduled > 0 ? (
                          <span className="inline-flex flex-col gap-1 min-w-[84px]">
                            <span className="tabular-nums text-slate-700 dark:text-slate-300">
                              {progress.held}
                              {progress.planned !== null ? `/${progress.planned}` : ' buổi'}
                            </span>
                            {pct !== null && (
                              <span className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                <span
                                  className={`block h-full rounded-full ${rowState === 'done' ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </span>
                            )}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-right tabular-nums text-slate-700 dark:text-slate-300">{activity ? students : '—'}</td>
                      <td className="px-3 py-3.5 whitespace-nowrap text-slate-700 dark:text-slate-300">{payText(job, activity)}</td>
                      <td className="pr-3 text-slate-400">
                        <i className="fa-solid fa-chevron-right text-xs" />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <p className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
          {visible.length} dòng · dấu * là lớp có đơn giá riêng
        </p>
      </section>

      <JobManagerModal
        open={editor !== null}
        onClose={() => setEditor(null)}
        initialSelection={editor?.selection ?? null}
        categories={categories}
        jobs={jobs}
        tasks={tasks}
        activities={activities}
        onSaveJob={(input: JobInput) => saveJob(user!.id, input)}
        onDeleteJob={(id) => removeJob(user!.id, id)}
        onSaveActivity={(input) => saveActivity(user!.id, input)}
        onDeleteActivity={(id) => removeActivity(user!.id, id)}
      />
    </main>
  );
}
