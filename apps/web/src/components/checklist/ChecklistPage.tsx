import { useEffect, useMemo, useState } from 'react';
import type { ChecklistSession, Job, JobActivity } from '@life-os/core';
import {
  addDays,
  buildChecklistQueue,
  classProgress,
  formatDateYYYYMMDD,
  getMonday,
  getMonthRange,
  normalizeChecklist,
  parseLocalDate,
  summarizeChecklistQueue,
} from '@life-os/core';
import { useAuthStore, useJobStore, useTaskStore } from '../../lib/stores';
import { useToastStore } from '../../lib/toastStore';
import { shortDayName } from '../../lib/constants';
import { categoryDotColor } from '../../lib/categoryColor';

type ChecklistTab = 'queue' | 'setup';
type RangeKey = 'week' | 'last30' | 'last90' | 'month';

const TABS: { key: ChecklistTab; label: string; icon: string }[] = [
  { key: 'queue', label: 'Việc cần làm', icon: 'fa-list-check' },
  { key: 'setup', label: 'Thiết lập theo lớp', icon: 'fa-sliders' },
];

const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'week', label: 'Tuần này' },
  { key: 'last30', label: '30 ngày' },
  { key: 'last90', label: '90 ngày' },
  { key: 'month', label: 'Tháng này' },
];

/** "T2 20/7" — compact enough to sit beside a class name on a phone. */
function shortDate(dateStr: string): string {
  const date = parseLocalDate(dateStr);
  return `${shortDayName(date)} ${date.getDate()}/${date.getMonth() + 1}`;
}

export function ChecklistPage() {
  const user = useAuthStore((s) => s.user);
  const weekStartsOn: 0 | 1 = user?.user_metadata?.week_starts_on === 0 ? 0 : 1;

  const tasks = useTaskStore((s) => s.tasks);
  const loadTasks = useTaskStore((s) => s.load);
  const setChecklistItems = useTaskStore((s) => s.setChecklistItems);

  const jobs = useJobStore((s) => s.jobs);
  const activities = useJobStore((s) => s.activities);
  const loadJobs = useJobStore((s) => s.load);
  const saveActivity = useJobStore((s) => s.saveActivity);
  const checklistSupported = useJobStore((s) => s.checklistSupported);

  const showToast = useToastStore((s) => s.show);

  const [tab, setTab] = useState<ChecklistTab>('queue');
  const [rangeKey, setRangeKey] = useState<RangeKey>('last30');
  const [activityFilter, setActivityFilter] = useState<string>('all');
  const [hideDone, setHideDone] = useState(false);
  const [showFinished, setShowFinished] = useState(false);

  // This page can be opened before the calendar ever was, so it cannot assume
  // another view already filled the stores.
  useEffect(() => {
    if (!user) return;
    loadTasks(user.id);
    loadJobs(user.id);
  }, [user, loadTasks, loadJobs]);

  const todayStr = formatDateYYYYMMDD(new Date());
  const activitiesById = useMemo(() => new Map(activities.map((a) => [a.id, a])), [activities]);
  const jobsById = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);

  const range = useMemo(() => {
    const today = new Date();
    switch (rangeKey) {
      case 'week': {
        const start = getMonday(today, weekStartsOn);
        return { startDate: start, endDate: addDays(start, 6) };
      }
      case 'last30':
        return { startDate: addDays(today, -29), endDate: today };
      case 'last90':
        return { startDate: addDays(today, -89), endDate: today };
      case 'month':
        return getMonthRange(today.getFullYear(), today.getMonth());
    }
  }, [rangeKey, weekStartsOn]);

  const queue = useMemo(
    () => buildChecklistQueue(tasks, activitiesById, range),
    [tasks, activitiesById, range]
  );
  // Classes that have run every planned session: out of the way unless asked for, but a chore still owed on one stays visible.
  const finishedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const a of activities) {
      if (a.isArchived) continue;
      if (classProgress(tasks, { jobId: a.jobId, activityId: a.id }, todayStr).isComplete) ids.add(a.id);
    }
    return ids;
  }, [activities, tasks, todayStr]);
  const hiddenFinished = useMemo(
    () => queue.filter((s) => s.activityId && finishedIds.has(s.activityId) && s.isComplete).length,
    [queue, finishedIds]
  );
  const visible = useMemo(() => {
    if (activityFilter !== 'all') return queue.filter((s) => s.activityId === activityFilter);
    if (showFinished) return queue;
    return queue.filter((s) => !(s.activityId && finishedIds.has(s.activityId) && s.isComplete));
  }, [queue, activityFilter, showFinished, finishedIds]);
  const summary = useMemo(() => summarizeChecklistQueue(visible), [visible]);

  /*
    Three buckets, each session in exactly one: what is owed now (the session
    has happened and is unfinished), what is still ahead, and what is settled.
    "Cần làm" runs newest first — the class that just finished is the one being
    written up — while "Sắp tới" runs forward, because that one is a plan.
  */
  const groups = useMemo(() => {
    const due: ChecklistSession[] = [];
    const upcoming: ChecklistSession[] = [];
    const done: ChecklistSession[] = [];
    for (const session of visible) {
      if (session.dateStr > todayStr) upcoming.push(session);
      else if (session.isComplete) done.push(session);
      else due.push(session);
    }
    due.reverse();
    done.reverse();
    return { due, upcoming, done };
  }, [visible, todayStr]);

  const classesWithChecklist = activities.filter((a) => a.checklist.length > 0).length;

  async function toggle(session: ChecklistSession, items: string[], done: boolean) {
    if (!user) return;
    try {
      await setChecklistItems(user.id, session.taskId, session.dateStr, items, done);
    } catch {
      showToast('Không lưu được, thử lại nhé.', 'rose');
    }
  }

  return (
    <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {!checklistSupported && <MigrationNotice />}

      <div className="seg-track flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start w-fit">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              tab === item.key
                ? 'seg-on bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <i className={`fa-solid ${item.icon} text-[11px]`} />
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'queue' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard
              label="Việc còn thiếu"
              value={String(summary.outstandingItems)}
              icon="fa-triangle-exclamation"
              tone={summary.outstandingItems > 0 ? 'amber' : 'emerald'}
            />
            <StatCard
              label="Buổi chưa xong"
              value={String(summary.outstandingSessions)}
              icon="fa-chalkboard-user"
              tone={summary.outstandingSessions > 0 ? 'amber' : 'emerald'}
            />
            <StatCard label="Đã làm" value={`${summary.doneItems}/${summary.totalItems}`} icon="fa-check" tone="emerald" />
            <StatCard label="Lớp có checklist" value={String(classesWithChecklist)} icon="fa-layer-group" tone="slate" />
          </div>

          <div className="surface-1 flex flex-col md:flex-row md:items-center gap-3 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
            <div className="seg-track flex bg-slate-200/60 dark:bg-slate-900 p-1 rounded-xl shrink-0 self-start">
              {RANGES.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setRangeKey(item.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    rangeKey === item.key
                      ? 'seg-on bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <select
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
              className="px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-slate-100 rounded-lg text-xs font-semibold outline-none focus:ring-2 focus:ring-indigo-500 md:ml-auto"
            >
              <option value="all">Tất cả lớp</option>
              {activities
                .filter((a) => a.checklist.length > 0)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {jobsById.get(a.jobId)?.name ?? '—'} · {a.name}
                  </option>
                ))}
            </select>

            <button
              type="button"
              onClick={() => setHideDone((v) => !v)}
              aria-pressed={hideDone}
              className={`px-3 py-2 rounded-lg text-xs font-bold border transition-all shrink-0 ${
                hideDone
                  ? 'bg-gradient-to-br from-indigo-500 to-indigo-700 border-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <i className="fa-solid fa-eye-slash mr-1.5" />
              Ẩn buổi đã xong
            </button>

            {finishedIds.size > 0 && (
              <button
                type="button"
                onClick={() => setShowFinished((v) => !v)}
                aria-pressed={showFinished}
                title="Lớp đã dạy đủ số buổi được ẩn cho gọn; việc còn thiếu của chúng vẫn hiện"
                className={`px-3 py-2 rounded-lg text-xs font-bold border transition-all shrink-0 ${
                  showFinished
                    ? 'bg-gradient-to-br from-indigo-500 to-indigo-700 border-indigo-600 text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <i className={`fa-solid ${showFinished ? 'fa-eye' : 'fa-box-archive'} mr-1.5`} />
                {showFinished ? 'Đang hiện lớp đã hoàn tất' : `Lớp đã hoàn tất${hiddenFinished > 0 ? ` · ẩn ${hiddenFinished} buổi` : ''}`}
              </button>
            )}
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon="fa-clipboard-check"
              title="Không có buổi nào cần checklist"
              hint={
                classesWithChecklist === 0
                  ? 'Chưa lớp nào được khai báo việc phải làm — mở tab "Thiết lập theo lớp".'
                  : 'Thử mở rộng khoảng thời gian hoặc bỏ lọc lớp.'
              }
            />
          ) : (
            <div className="space-y-6">
              <SessionGroup
                title="Cần làm"
                tone="amber"
                sessions={groups.due}
                jobsById={jobsById}
                onToggle={toggle}
              />
              <SessionGroup
                title="Sắp tới"
                tone="slate"
                sessions={groups.upcoming}
                jobsById={jobsById}
                onToggle={toggle}
              />
              {!hideDone && (
                <SessionGroup
                  title="Đã xong"
                  tone="emerald"
                  sessions={groups.done}
                  jobsById={jobsById}
                  onToggle={toggle}
                />
              )}
            </div>
          )}
        </>
      )}

      {tab === 'setup' && (
        <SetupTab
          jobs={jobs}
          activities={activities}
          onSave={async (activity, checklist) => {
            if (!user) return;
            await saveActivity(user.id, {
              id: activity.id,
              jobId: activity.jobId,
              name: activity.name,
              rateAmount: activity.rateAmount,
              periodCount: activity.periodCount,
              checklist,
              isArchived: activity.isArchived,
            });
          }}
          onToast={showToast}
        />
      )}
    </main>
  );
}

/** Says plainly that the feature is typed but not stored, and exactly what fixes it. */
function MigrationNotice() {
  return (
    <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-4 flex gap-3">
      <i className="fa-solid fa-database text-rose-500 dark:text-rose-400 mt-0.5" />
      <div className="min-w-0 text-xs text-rose-900 dark:text-rose-200 space-y-1.5 leading-relaxed">
        <p className="font-bold">Cơ sở dữ liệu chưa có cột cho checklist — mọi tick sẽ không được lưu.</p>
        <p>
          Mở Supabase → SQL Editor và chạy file <b>supabase/migrations/0010_class_checklist.sql</b>, rồi tải lại trang.
          Lịch vẫn dùng bình thường trong lúc chờ.
        </p>
        <pre className="bg-white/70 dark:bg-slate-900/60 rounded-lg p-2.5 overflow-x-auto text-[10px] font-mono">
{`alter table public.job_activities
  add column if not exists checklist text[] not null default '{}';
alter table public.tasks
  add column if not exists checklist_done jsonb not null default '{}'::jsonb;`}
        </pre>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string;
  icon: string;
  tone: 'amber' | 'emerald' | 'slate';
}) {
  const tones = {
    amber: 'bg-amber-50 dark:bg-amber-500/10 border-amber-100 dark:border-amber-500/30 text-amber-700 dark:text-amber-300',
    emerald:
      'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-100 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
    slate:
      'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200',
  };
  return (
    <div className={`rounded-2xl border p-4 ${tones[tone]}`}>
      <div className="flex items-center gap-2">
        <i className={`fa-solid ${icon} text-[11px]`} />
        <span className="text-[10px] font-bold uppercase tracking-wide opacity-80 leading-tight">{label}</span>
      </div>
      <p className="mt-2 text-xl font-extrabold tabular-nums">{value}</p>
    </div>
  );
}

function EmptyState({ icon, title, hint }: { icon: string; title: string; hint: string }) {
  return (
    <div className="text-center py-14 text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
      <i className={`fa-solid ${icon} text-3xl opacity-50 block mb-2`} />
      <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{title}</p>
      <p className="text-xs mt-1">{hint}</p>
    </div>
  );
}

function SessionGroup({
  title,
  tone,
  sessions,
  jobsById,
  onToggle,
}: {
  title: string;
  tone: 'amber' | 'emerald' | 'slate';
  sessions: ChecklistSession[];
  jobsById: Map<string, Job>;
  onToggle: (session: ChecklistSession, items: string[], done: boolean) => void;
}) {
  if (sessions.length === 0) return null;

  const dot = { amber: 'bg-amber-400', emerald: 'bg-emerald-500', slate: 'bg-slate-300 dark:bg-slate-600' }[tone];

  return (
    <section className="space-y-2.5">
      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        <span className={`w-2 h-2 rounded-full ${dot}`} />
        {title}
        <span className="text-slate-400 dark:text-slate-500 font-semibold normal-case tracking-normal">
          {sessions.length} buổi
        </span>
      </h3>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {sessions.map((session) => (
          <SessionCard
            key={`${session.taskId}-${session.dateStr}`}
            session={session}
            job={session.jobId ? jobsById.get(session.jobId) : undefined}
            onToggle={onToggle}
          />
        ))}
      </div>
    </section>
  );
}

function SessionCard({
  session,
  job,
  onToggle,
}: {
  session: ChecklistSession;
  job: Job | undefined;
  onToggle: (session: ChecklistSession, items: string[], done: boolean) => void;
}) {
  const remaining = session.items.filter((i) => !i.done).map((i) => i.text);

  return (
    <div
      className={`rounded-2xl border p-4 ${
        session.isComplete
          ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
          : 'border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-500/[0.06]'
      }`}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0 flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: job ? categoryDotColor(job) : '#94a3b8' }}
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{session.name}</p>
            <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
              {job?.name ?? 'Không thuộc mục nào'} · {shortDate(session.dateStr)}
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 text-[10px] font-black px-2 py-1 rounded-lg tabular-nums ${
            session.isComplete
              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-400 text-amber-950'
          }`}
        >
          {session.doneCount}/{session.total}
        </span>
      </div>

      <div className="space-y-1.5">
        {session.items.map((item) => (
          <label key={item.text} className="flex items-center gap-2 text-xs cursor-pointer select-none group">
            <input
              type="checkbox"
              checked={item.done}
              onChange={(e) => onToggle(session, [item.text], e.target.checked)}
              className="w-4 h-4 rounded accent-emerald-500 shrink-0"
            />
            <span
              className={
                item.done
                  ? 'line-through text-slate-400 dark:text-slate-500'
                  : 'text-slate-700 dark:text-slate-200 group-hover:text-slate-900 dark:group-hover:text-white'
              }
            >
              {item.text}
            </span>
          </label>
        ))}
      </div>

      {remaining.length > 0 && (
        <button
          type="button"
          onClick={() => onToggle(session, remaining, true)}
          className="mt-3 w-full py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
        >
          <i className="fa-solid fa-check-double mr-1.5" />
          Xong hết {remaining.length} việc
        </button>
      )}
    </div>
  );
}

function SetupTab({
  jobs,
  activities,
  onSave,
  onToast,
}: {
  jobs: Job[];
  activities: JobActivity[];
  onSave: (activity: JobActivity, checklist: string[]) => Promise<void>;
  onToast: (message: string, tone: 'emerald' | 'rose' | 'indigo') => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  // Overwriting every class of a mục is not undoable, so the button asks twice.
  const [bulkArmedJobId, setBulkArmedJobId] = useState<string | null>(null);

  function startEdit(activity: JobActivity) {
    setEditingId(activity.id);
    setText(activity.checklist.join('\n'));
  }

  async function save(activity: JobActivity) {
    setSaving(true);
    try {
      await onSave(activity, normalizeChecklist(text.split('\n')));
      setEditingId(null);
      onToast(`Đã lưu việc cần làm cho ${activity.name}.`, 'emerald');
    } catch (err) {
      onToast(`Lưu thất bại: ${(err as Error).message}`, 'rose');
    } finally {
      setSaving(false);
    }
  }

  /** Copies one class's list onto every other class of the same mục — ten classes with the same three chores is the normal case. */
  async function applyToJob(job: Job, source: JobActivity) {
    const targets = activities.filter((a) => a.jobId === job.id && a.id !== source.id);
    setSaving(true);
    try {
      for (const target of targets) await onSave(target, source.checklist);
      onToast(`Đã áp dụng cho ${targets.length} lớp khác của ${job.name}.`, 'emerald');
    } catch (err) {
      onToast(`Áp dụng thất bại: ${(err as Error).message}`, 'rose');
    } finally {
      setSaving(false);
      setBulkArmedJobId(null);
    }
  }

  const jobsWithActivities = jobs.filter((job) => activities.some((a) => a.jobId === job.id));

  if (jobsWithActivities.length === 0) {
    return (
      <EmptyState
        icon="fa-layer-group"
        title="Chưa có mục con nào"
        hint="Tạo lớp trong Quản lý mục trước, rồi quay lại đây khai báo việc phải làm sau mỗi buổi."
      />
    );
  }

  return (
    <div className="space-y-5">
      {jobsWithActivities.map((job) => {
        const own = activities.filter((a) => a.jobId === job.id);
        const withChecklist = own.filter((a) => a.checklist.length > 0);
        return (
          <section
            key={job.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden surface-2"
          >
            <header className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2.5 bg-slate-50/70 dark:bg-slate-800/40">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: categoryDotColor(job) }}
              />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate flex-1">{job.name}</h3>
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                {withChecklist.length}/{own.length} lớp có checklist
              </span>
            </header>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {own.map((activity) => {
                const isEditing = editingId === activity.id;
                return (
                  <div key={activity.id} className="px-5 py-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {activity.name}
                        </p>
                        {!isEditing && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {activity.checklist.length === 0 ? (
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 italic">
                                Chưa khai báo việc nào
                              </span>
                            ) : (
                              activity.checklist.map((item) => (
                                <span
                                  key={item}
                                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                                >
                                  {item}
                                </span>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                      {!isEditing && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {activity.checklist.length > 0 && own.length > 1 && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() =>
                                bulkArmedJobId === activity.id
                                  ? void applyToJob(job, activity)
                                  : setBulkArmedJobId(activity.id)
                              }
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors disabled:opacity-50 ${
                                bulkArmedJobId === activity.id
                                  ? 'bg-amber-400 border-amber-500 text-amber-950'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                              title={`Chép danh sách này sang các lớp khác của ${job.name}`}
                            >
                              {bulkArmedJobId === activity.id ? 'Ghi đè, chắc chứ?' : 'Áp cho cả mục'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startEdit(activity)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-500/30"
                          >
                            Sửa
                          </button>
                        </div>
                      )}
                    </div>

                    {isEditing && (
                      <div className="mt-2.5 space-y-2">
                        <textarea
                          autoFocus
                          rows={4}
                          value={text}
                          onChange={(e) => setText(e.target.value)}
                          placeholder={'Mỗi dòng một việc, ví dụ:\nNhận xét LMS\nNhận xét Zalo\nChấm bài tập'}
                          className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-xs outline-none resize-y leading-relaxed"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void save(activity)}
                            className="btn-brand px-3.5 py-1.5 rounded-lg text-[11px] font-bold disabled:opacity-50"
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-500 dark:text-slate-400"
                          >
                            Huỷ
                          </button>
                          <span className="text-[10px] text-slate-400 dark:text-slate-500">
                            Mỗi buổi của lớp này sẽ có checklist riêng để tick.
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
