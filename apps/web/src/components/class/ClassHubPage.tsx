import { useEffect, useMemo, useState } from 'react';
import { classProgress, formatDateYYYYMMDD } from '@life-os/core';
import { useAuthStore, useJobStore, useTaskStore } from '../../lib/stores';
import { FeedbackBoard, FeedbackMigrationNotice } from '../feedback/FeedbackPage';
import { HomeworkBoard, MigrationNotice as HomeworkMigrationNotice } from '../homework/HomeworkPage';

type HubTab = 'attendance' | 'homework' | 'feedback' | 'roster';

const TABS: { key: HubTab; label: string; icon: string }[] = [
  { key: 'roster', label: 'Học viên & bài tập', icon: 'fa-users-gear' },
  { key: 'attendance', label: 'Điểm danh', icon: 'fa-user-check' },
  { key: 'homework', label: 'Bài tập về nhà', icon: 'fa-book-open-reader' },
  { key: 'feedback', label: 'Nhận xét', icon: 'fa-comments' },
];

/**
 * Everything about one class in one place: its students, attendance, homework
 * and the comments written for parents. The roster is the same list throughout,
 * so a student added here appears in all four tabs.
 */
export function ClassHubPage() {
  const user = useAuthStore((s) => s.user);
  const jobs = useJobStore((s) => s.jobs);
  const activities = useJobStore((s) => s.activities);
  const loadJobs = useJobStore((s) => s.load);
  const homeworkSupported = useJobStore((s) => s.homeworkSupported);
  const feedbackSupported = useJobStore((s) => s.feedbackSupported);
  const loadTasks = useTaskStore((s) => s.load);
  const tasks = useTaskStore((s) => s.tasks);
  const [activityId, setActivityId] = useState('');
  const [tab, setTab] = useState<HubTab>('attendance');
  const [showFinished, setShowFinished] = useState(false);
  const [search, setSearch] = useState('');

  // This page can be opened before the calendar ever was; the sessions it holds decide which homeworks are open.
  useEffect(() => {
    if (!user) return;
    loadJobs(user.id);
    loadTasks(user.id);
  }, [user, loadJobs, loadTasks]);

  const classes = useMemo(() => activities.filter((a) => !a.isArchived), [activities]);
  // Classes that have run every planned session go to a "Hoàn tất" group at
  // the bottom, so the ones still being taught are what the list opens on.
  const completeIds = useMemo(() => {
    const today = formatDateYYYYMMDD(new Date());
    return new Set(
      classes.filter((a) => classProgress(tasks, { jobId: a.jobId, activityId: a.id }, today).isComplete).map((a) => a.id)
    );
  }, [classes, tasks]);
  const jobNameById = new Map(jobs.map((j) => [j.id, j.name]));
  // Search ignores case and Vietnamese marks, and looks at the mục's name too, so "vas" finds every class under VAS.
  const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
  const needle = fold(search.trim());
  const matches = (a: (typeof classes)[number]) => !needle || fold(`${a.name} ${jobNameById.get(a.jobId) ?? ''}`).includes(needle);
  const groups = useMemo(
    () =>
      jobs
        .map((job) => ({ job, own: classes.filter((a) => a.jobId === job.id && !completeIds.has(a.id) && matches(a)) }))
        .filter((group) => group.own.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [jobs, classes, completeIds, needle]
  );
  const completeClasses = classes.filter((a) => completeIds.has(a.id) && matches(a));
  const allComplete = classes.filter((a) => completeIds.has(a.id));
  const selected = classes.find((a) => a.id === activityId) ?? groups[0]?.own[0] ?? completeClasses[0] ?? classes[0];
  // The list shows finished classes only on request — when searching, or when one is the class being looked at.
  const finishedShown = showFinished || needle !== '' || (selected !== undefined && completeIds.has(selected.id));
  // The class being looked at stays in the list even when the search no longer matches it.
  const selectedHidden = selected !== undefined && !matches(selected);

  // Attendance and comments follow the curriculum; a class without a C4K/ROB code picks its subject inside the Nhận xét board.
  const activeTab: HubTab = tab;
  const studentCount = selected?.homework.students.length ?? 0;

  return (
    <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        {classes.length > 0 && (
          <div className="relative basis-full sm:basis-auto min-w-0 sm:flex-none sm:w-56">
            <i className="fa-solid fa-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm lớp…"
              aria-label="Tìm lớp"
              className="w-full pl-7 pr-2 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-slate-100 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        )}
        {selected && (
          <select
            value={selected.id}
            onChange={(e) => setActivityId(e.target.value)}
            aria-label="Chọn lớp"
            className="flex-1 min-w-0 sm:flex-none sm:max-w-xs px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-slate-100 rounded-lg text-xs font-semibold outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {selectedHidden && (
              <option value={selected.id}>
                {selected.name} (đang mở)
              </option>
            )}
            {needle !== '' && groups.length === 0 && completeClasses.length === 0 && <option disabled>Không có lớp khớp “{search}”</option>}
            {groups.map(({ job, own }) => (
              <optgroup key={job.id} label={job.name}>
                {own.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </optgroup>
            ))}
            {completeClasses.length > 0 && finishedShown && (
              <optgroup label={`✓ Hoàn tất (${completeClasses.length})`}>
                {completeClasses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {jobNameById.get(a.jobId) ?? ''}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        )}
        {allComplete.length > 0 && (
          <button
            type="button"
            onClick={() => setShowFinished((v) => !v)}
            aria-pressed={showFinished}
            title={showFinished ? 'Ẩn các lớp đã dạy đủ buổi' : 'Hiện các lớp đã dạy đủ buổi'}
            className={`shrink-0 px-3 py-2 rounded-lg text-xs font-bold border ${
              showFinished
                ? 'bg-gradient-to-br from-indigo-500 to-indigo-700 border-indigo-600 text-white'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <i className={`fa-solid ${showFinished ? 'fa-eye' : 'fa-box-archive'} mr-1.5`} />
            Hoàn tất ({allComplete.length})
          </button>
        )}
      </div>

      {!selected || !user ? (
        <div className="text-center py-14 text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
          <i className="fa-solid fa-chalkboard-user text-3xl opacity-50 block mb-2" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Chưa có lớp nào</p>
          <p className="text-xs mt-1">Tạo lớp trong Quản lý mục trước, rồi quay lại đây.</p>
        </div>
      ) : (
        <div className="space-y-4" key={selected.id}>
          <div role="tablist" className="flex gap-5 sm:gap-6 border-b border-slate-300 dark:border-slate-700 overflow-x-auto [scrollbar-width:none]">
            {TABS.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.key)}
                  className={`flex items-center gap-2 px-1 pb-2.5 -mb-px rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 border-b-2 text-sm font-bold whitespace-nowrap transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                    active
                      ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <i className={`fa-solid ${item.icon} text-[11px]`} />
                  {item.label}
                  {item.key === 'roster' && (
                    <span className="px-1.5 rounded-full bg-slate-200 dark:bg-slate-700 text-[10px] tabular-nums text-slate-700 dark:text-slate-200">
                      {studentCount}
                    </span>
                  )}
                </button>
              );
            })}
            <p className="ml-auto self-center pb-2.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap hidden md:block">
              {selected.name} · {studentCount} học viên
            </p>
          </div>

          {!homeworkSupported && (activeTab === 'homework' || activeTab === 'roster') && <HomeworkMigrationNotice />}
          {!feedbackSupported && (activeTab === 'attendance' || activeTab === 'feedback') && <FeedbackMigrationNotice />}

          {/* Both boards stay mounted and are only hidden: each keeps its own unsaved edits and save queue, so a tab switch can never drop or replay one. */}
          <div hidden={activeTab !== 'homework' && activeTab !== 'roster'}>
            <HomeworkBoard
              activity={selected}
              userId={user.id}
              view={activeTab === 'roster' ? 'setup' : 'grid'}
              onOpenRoster={() => setTab('roster')}
            />
          </div>
          <div hidden={activeTab !== 'attendance' && activeTab !== 'feedback'}>
            <FeedbackBoard
              activity={selected}
              userId={user.id}
              view={activeTab === 'attendance' ? 'attendance' : 'session'}
              onViewChange={(v) => setTab(v === 'attendance' ? 'attendance' : 'feedback')}
            />
          </div>
        </div>
      )}
    </main>
  );
}
