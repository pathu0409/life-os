import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  Category,
  ClassProgress,
  ColorPresetKey,
  Job,
  JobActivity,
  JobActivityInput,
  JobInput,
  PayModel,
  Task,
} from '@life-os/core';
import { classProgress, formatDateYYYYMMDD, isValidHex } from '@life-os/core';
import { Modal } from '../ui/Modal';
import { ColorSwatchPicker } from '../ui/ColorSwatchPicker';
import { RequiredMark } from '../ui/RequiredMark';
import { categoryDotColor } from '../../lib/categoryColor';
import { formatVnd, formatVndInput, parseVndInput } from '../../lib/money';
import { DEFAULT_CUSTOM_COLOR } from '../../lib/constants';
import { PAY_MODEL_OPTIONS, payModelLabel, payModelUnit } from '../../lib/payModels';
import { JobActivityPanel } from './JobActivityPanel';

interface JobManagerModalProps {
  open: boolean;
  onClose: () => void;
  /** Set when opened from the task form's "Mục mới…": starts a blank mục already in this danh mục. */
  seedCategoryId?: string | null;
  /** Opens with this mục or lớp already picked — used by the list page, where a row is clicked to edit it. */
  initialSelection?: JobSelection;
  categories: Category[];
  jobs: Job[];
  activities: JobActivity[];
  /** The calendar, so each lớp can report how far along it is — progress is counted, never stored. */
  tasks: Task[];
  onSaveJob: (input: JobInput) => Promise<Job>;
  onDeleteJob: (id: string) => Promise<void>;
  onSaveActivity: (input: JobActivityInput) => Promise<JobActivity>;
  onDeleteActivity: (id: string) => Promise<void>;
}

/** What the right-hand panel is showing: a mục (new when id is null) or a lớp inside one. */
export type JobSelection = { kind: 'job'; id: string | null } | { kind: 'activity'; jobId: string; id: string | null } | null;
type Selection = JobSelection;

/** Reads the make-up percentage box; blank or nonsense means "make-up pays the full rate". */
function parsePercent(text: string): number | null {
  const parsed = Number(text.replace(',', '.'));
  if (!text.trim() || !Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

/** Lower-case without accents, so "lop" finds "Lớp" and "dang" finds "Đăng". */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

const fieldClass =
  'w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all';
const labelClass = 'block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5';

/**
 * Sets up paid work. The list on the left is the hierarchy itself — danh mục →
 * mục → lớp — with search on top; whatever is picked opens on the right for
 * editing. A task attached to a mục or lớp is priced from here, so "Lớp 9A1 =
 * 100k/tiết" is declared once instead of being retyped every week.
 */
export function JobManagerModal({
  open,
  onClose,
  seedCategoryId,
  initialSelection = null,
  categories,
  jobs,
  activities,
  tasks,
  onSaveJob,
  onDeleteJob,
  onSaveActivity,
  onDeleteActivity,
}: JobManagerModalProps) {
  const [selected, setSelected] = useState<Selection>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  // Finished classes pile up fastest and have nothing left to manage: hidden unless asked for, or while searching.
  const [showDone, setShowDone] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [colorMode, setColorMode] = useState<'preset' | 'custom'>('preset');
  const [colorPreset, setColorPreset] = useState<ColorPresetKey>('emerald');
  const [customColor, setCustomColor] = useState(DEFAULT_CUSTOM_COLOR);
  const [payModel, setPayModel] = useState<PayModel>('none');
  const [rateText, setRateText] = useState('');
  const [periodMinutes, setPeriodMinutes] = useState('45');
  const [makeupPercent, setMakeupPercent] = useState('');
  const [salaryStartMonth, setSalaryStartMonth] = useState('');
  const [salaryEndMonth, setSalaryEndMonth] = useState('');
  const [saving, setSaving] = useState(false);

  // Depends on `categories` for its default danh mục, so it has to be a stable
  // callback rather than a plain function the effect closes over.
  const resetForm = useCallback(() => {
    setEditingId(null);
    setCategoryId(seedCategoryId ?? categories[0]?.id ?? null);
    setName('');
    setColorMode('preset');
    setColorPreset('emerald');
    setCustomColor(DEFAULT_CUSTOM_COLOR);
    setPayModel('none');
    setRateText('');
    setPeriodMinutes('45');
    setMakeupPercent('');
    setSalaryStartMonth('');
    setSalaryEndMonth('');
  }, [categories, seedCategoryId]);

  // On open: a jump from the task form lands on a blank mục for the danh mục it asked for; otherwise nothing is picked yet.
  useEffect(() => {
    resetForm();
    if (!open) return;
    setQuery('');
    if (initialSelection) {
      setSelected(initialSelection);
      const jobId = initialSelection.kind === 'job' ? initialSelection.id : initialSelection.jobId;
      const job = jobId ? jobs.find((j) => j.id === jobId) : undefined;
      if (job) {
        startEdit(job);
        setExpanded(new Set([job.id]));
      }
    } else {
      setSelected(seedCategoryId ? { kind: 'job', id: null } : null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function startEdit(job: Job) {
    setEditingId(job.id);
    setCategoryId(job.categoryId ?? categories[0]?.id ?? null);
    setName(job.name);
    if (job.customColor) {
      setColorMode('custom');
      setCustomColor(job.customColor);
    } else {
      setColorMode('preset');
      setColorPreset(job.colorPreset ?? 'emerald');
    }
    setPayModel(job.payModel);
    setRateText(formatVndInput(job.rateAmount));
    setPeriodMinutes(job.periodMinutes ? String(job.periodMinutes) : '45');
    setMakeupPercent(job.makeupRatePercent !== null ? String(job.makeupRatePercent) : '');
    setSalaryStartMonth(job.salaryStartMonth ?? '');
    setSalaryEndMonth(job.salaryEndMonth ?? '');
  }

  function pickJob(job: Job) {
    startEdit(job);
    setSelected({ kind: 'job', id: job.id });
    setExpanded((cur) => new Set(cur).add(job.id));
  }

  function newJob() {
    resetForm();
    setSelected({ kind: 'job', id: null });
  }

  function toggleExpanded(jobId: string) {
    setExpanded((cur) => {
      const next = new Set(cur);
      if (next.has(jobId)) next.delete(jobId);
      else next.add(jobId);
      return next;
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || !categoryId) return;
    if (colorMode === 'custom' && !isValidHex(customColor)) return;

    setSaving(true);
    try {
      const saved = await onSaveJob({
        id: editingId,
        categoryId,
        name: trimmed,
        colorPreset: colorMode === 'preset' ? colorPreset : null,
        customColor: colorMode === 'custom' ? customColor : null,
        payModel,
        // A manual job is priced per session, so a standing rate is meaningless.
        rateAmount: payModel === 'manual' || payModel === 'none' ? null : parseVndInput(rateText),
        periodMinutes: payModel === 'per_period' ? Number(periodMinutes) || 45 : null,
        makeupRatePercent: supportsMakeupRate ? parsePercent(makeupPercent) : null,
        salaryStartMonth: payModel === 'monthly' ? salaryStartMonth || null : null,
        salaryEndMonth: payModel === 'monthly' ? salaryEndMonth || null : null,
        isArchived: false,
      });
      setEditingId(saved.id);
      setSelected({ kind: 'job', id: saved.id });
      setExpanded((cur) => new Set(cur).add(saved.id));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteJob(job: Job) {
    const count = activities.filter((a) => a.jobId === job.id).length;
    const extra = count > 0 ? ` và ${count} lớp bên trong` : '';
    if (!window.confirm(`Xoá mục "${job.name}"${extra}? Các buổi đã lên lịch sẽ mất liên kết lương.`)) return;
    await onDeleteJob(job.id);
    resetForm();
    setSelected(null);
  }

  /*
    Every lớp's progress, counted once for the whole modal rather than per row:
    each `classProgress` call expands that class's whole series, so doing it
    inside the list would re-walk the calendar on every keystroke in the search box.
  */
  const progressByActivityId = useMemo(() => {
    const todayStr = formatDateYYYYMMDD(new Date());
    const result = new Map<string, ClassProgress>();
    for (const activity of activities) {
      result.set(activity.id, classProgress(tasks, { jobId: activity.jobId, activityId: activity.id }, todayStr));
    }
    return result;
  }, [activities, tasks]);

  const doneTotal = useMemo(() => activities.filter((a) => progressByActivityId.get(a.id)?.isComplete).length, [activities, progressByActivityId]);

  // The list as the hierarchy it is, narrowed by the search box. Mục whose danh mục was deleted
  // land in a trailing "chưa xếp" group instead of vanishing.
  const q = fold(query.trim());
  const tree = useMemo(() => {
    const groups = [
      ...categories.map((category) => ({ category: category as Category | null, own: jobs.filter((j) => j.categoryId === category.id) })),
      { category: null as Category | null, own: jobs.filter((j) => !j.categoryId || !categories.some((c) => c.id === j.categoryId)) },
    ];
    return groups
      .map(({ category, own }) => {
        const categoryHit = q !== '' && category !== null && fold(category.name).includes(q);
        const rows = own
          .map((job) => {
            const jobHit = categoryHit || (q !== '' && fold(job.name).includes(q));
            const acts = activities
              .filter((a) => a.jobId === job.id)
              .filter((a) => {
                if (q) return jobHit || fold(a.name).includes(q);
                return showDone || !progressByActivityId.get(a.id)?.isComplete;
              });
            const total = activities.filter((a) => a.jobId === job.id).length;
            const visible = q === '' || jobHit || acts.length > 0;
            return { job, acts, total, visible };
          })
          .filter((r) => r.visible);
        return { category, rows };
      })
      .filter((g) => g.rows.length > 0);
  }, [categories, jobs, activities, q, showDone, progressByActivityId]);

  // Locked only while creating the mục the task form asked for. Editing an
  // existing mục always allows moving it, since that is the only repair path
  // for one whose danh mục was deleted.
  const categoryLocked = Boolean(seedCategoryId) && editingId === null;
  const lockedCategory = categoryLocked ? categories.find((c) => c.id === categoryId) : undefined;

  const rateUnit = payModelUnit(payModel);
  // A make-up discount only means something where a standing rate is multiplied
  // by something — not for hand-entered amounts or a flat monthly salary.
  const supportsMakeupRate = payModel === 'hourly' || payModel === 'per_period' || payModel === 'per_session';
  const makeupPreviewRate = parsePercent(makeupPercent);
  const baseRate = parseVndInput(rateText);

  const selectedJob = selected ? jobs.find((j) => j.id === (selected.kind === 'job' ? selected.id : selected.jobId)) : undefined;
  const selectedActivity = selected?.kind === 'activity' && selected.id ? activities.find((a) => a.id === selected.id) ?? null : null;
  const noResults = tree.length === 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-6xl"
      zIndexClass="z-40"
      fillHeight
      bodyClassName="md:overflow-hidden"
      header={
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-900 text-white px-5 sm:px-6 py-4 flex items-center justify-between shrink-0 shadow-[inset_0_-1px_0_0_rgb(255_255_255/0.12)]">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <i className="fa-solid fa-briefcase text-indigo-400" />
            <span>Mục &amp; Đơn Giá</span>
          </h3>
          <button type="button" onClick={onClose} aria-label="Đóng" className="text-slate-400 hover:text-white transition-all text-xl">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
      }
    >
      <div className="md:h-full grid grid-cols-1 md:grid-cols-[minmax(300px,380px)_1fr] divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-800">
        {/* ── Left: search + the hierarchy ─────────────────────────────── */}
        <div className="flex flex-col min-h-0 md:h-full">
          <div className="p-4 space-y-3 shrink-0">
            <div className="relative">
              <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm mục hoặc lớp…"
                aria-label="Tìm mục hoặc lớp"
                className={`${fieldClass} pl-10`}
              />
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={newJob} className="flex-1 px-3 py-2.5 btn-brand rounded-lg text-sm font-bold">
                <i className="fa-solid fa-plus mr-1.5" />
                Thêm mục
              </button>
              {doneTotal > 0 && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={showDone}
                  onClick={() => setShowDone((v) => !v)}
                  title={showDone ? 'Đang hiện cả lớp đã xong' : 'Đang ẩn lớp đã xong'}
                  className={`shrink-0 px-3 py-2.5 rounded-lg border text-sm font-semibold transition-colors ${
                    showDone
                      ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  Lớp đã xong ({doneTotal})
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-4">
            {jobs.length === 0 ? (
              <p className="px-3 py-8 text-sm text-slate-500 dark:text-slate-400 text-center leading-relaxed">
                Chưa có mục nào. Bấm “Thêm mục” để tạo cái đầu tiên, ví dụ Công việc → “VAS” tính theo tiết, Cá nhân → “Gym” không lương.
              </p>
            ) : noResults ? (
              <p className="px-3 py-8 text-sm text-slate-500 dark:text-slate-400 text-center">
                Không có mục hay lớp nào khớp “{query}”.
              </p>
            ) : (
              tree.map(({ category, rows }) => (
                <section key={category?.id ?? 'unassigned'} className="mt-3 first:mt-0">
                  <h4 className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {category && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: categoryDotColor(category) }} />}
                    <span className="truncate">{category?.name ?? 'Chưa xếp danh mục'}</span>
                  </h4>
                  {rows.map(({ job, acts, total }) => {
                    const isOpen = q !== '' || expanded.has(job.id);
                    const isJobSelected = selected?.kind === 'job' && selected.id === job.id;
                    return (
                      <div key={job.id}>
                        <div
                          className={`flex items-center rounded-lg ${
                            isJobSelected ? 'bg-indigo-50 dark:bg-indigo-500/15' : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleExpanded(job.id)}
                            aria-label={isOpen ? 'Thu gọn' : 'Mở các lớp'}
                            aria-expanded={isOpen}
                            disabled={total === 0}
                            className="w-8 h-10 shrink-0 flex items-center justify-center text-slate-400 disabled:opacity-30"
                          >
                            <i className={`fa-solid fa-chevron-right text-[11px] transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                          </button>
                          <button type="button" onClick={() => pickJob(job)} className="flex-1 min-w-0 flex items-center gap-2.5 py-2 pr-3 text-left">
                            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: categoryDotColor(job) }} />
                            <span className="min-w-0">
                              <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{job.name}</span>
                              <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                                {payModelLabel(job.payModel)}
                                {job.rateAmount !== null && ` · ${formatVnd(job.rateAmount)}${payModelUnit(job.payModel)}`}
                                {total > 0 && ` · ${total} lớp`}
                              </span>
                            </span>
                          </button>
                        </div>

                        {isOpen && acts.length > 0 && (
                          <ul className="ml-8 mb-1 border-l border-slate-200 dark:border-slate-700">
                            {acts.map((activity) => {
                              const progress = progressByActivityId.get(activity.id);
                              const isDone = progress?.isComplete ?? false;
                              const isActSelected = selected?.kind === 'activity' && selected.id === activity.id;
                              const pct =
                                progress && progress.planned ? Math.min(100, Math.round((progress.held / progress.planned) * 100)) : null;
                              return (
                                <li key={activity.id}>
                                  <button
                                    type="button"
                                    onClick={() => setSelected({ kind: 'activity', jobId: job.id, id: activity.id })}
                                    className={`w-full text-left pl-3 pr-3 py-2 rounded-r-lg ${
                                      isActSelected ? 'bg-indigo-50 dark:bg-indigo-500/15' : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                                    }`}
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">{activity.name}</span>
                                      {isDone && (
                                        <span className="shrink-0 text-[11px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400">
                                          Xong
                                        </span>
                                      )}
                                    </span>
                                    {progress && progress.scheduled > 0 && (
                                      <span className="mt-1 flex items-center gap-2">
                                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                          Buổi {progress.held}
                                          {progress.planned !== null ? `/${progress.planned}` : ` · xếp ${progress.scheduled}`}
                                        </span>
                                        {pct !== null && (
                                          <span className="h-1 flex-1 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                            <span
                                              className={`block h-full rounded-full ${isDone ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                                              style={{ width: `${pct}%` }}
                                            />
                                          </span>
                                        )}
                                      </span>
                                    )}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        {isOpen && acts.length === 0 && total > 0 && q === '' && (
                          <p className="ml-8 pl-3 py-1.5 text-xs text-slate-500 dark:text-slate-400 border-l border-slate-200 dark:border-slate-700">
                            Các lớp của mục này đã xong. Bật “Lớp đã xong” để xem.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </section>
              ))
            )}
          </div>
        </div>

        {/* ── Right: edit whatever is picked ────────────────────────────── */}
        <div className="min-h-0 md:h-full overflow-y-auto p-5 sm:p-6">
          {selected === null && (
            <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400 gap-2">
              <i className="fa-solid fa-hand-pointer text-2xl text-slate-300 dark:text-slate-600" />
              <p className="text-sm max-w-xs leading-relaxed">Chọn một mục hoặc lớp ở bên trái để xem và sửa, hoặc bấm “Thêm mục”.</p>
            </div>
          )}

          {selected?.kind === 'activity' && selectedJob && (
            <JobActivityPanel
              key={selectedActivity?.id ?? `new-${selectedJob.id}`}
              category={categories.find((c) => c.id === selectedJob.categoryId) ?? null}
              job={selectedJob}
              activity={selectedActivity}
              progress={selectedActivity ? progressByActivityId.get(selectedActivity.id) ?? null : null}
              onSave={onSaveActivity}
              onDelete={onDeleteActivity}
              onSaved={(saved) => setSelected({ kind: 'activity', jobId: selectedJob.id, id: saved.id })}
              onDeleted={() => pickJob(selectedJob)}
              onClose={() => pickJob(selectedJob)}
            />
          )}

          {selected?.kind === 'job' && (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <h4 className="text-lg font-bold text-slate-900 dark:text-slate-100">{editingId ? 'Sửa mục' : 'Thêm mục mới'}</h4>
                {editingId && selectedJob && (
                  <button
                    type="button"
                    onClick={() => setSelected({ kind: 'activity', jobId: selectedJob.id, id: null })}
                    className="shrink-0 px-3.5 py-2 rounded-lg border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 text-sm font-semibold transition-colors"
                  >
                    <i className="fa-solid fa-plus mr-1.5" />
                    Thêm lớp vào mục này
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="job-name" className={labelClass}>
                    Tên mục <RequiredMark />
                  </label>
                  <input
                    id="job-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ví dụ: MindX, VAS, Gym…"
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="job-category" className={labelClass}>
                    Thuộc danh mục <RequiredMark />
                  </label>
                  {categoryLocked ? (
                    // The task form already settled this at step 1; offering it again
                    // only invites picking a danh mục the form is not showing.
                    <div className="flex items-center gap-2 px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg">
                      {lockedCategory && (
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: categoryDotColor(lockedCategory) }} />
                      )}
                      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">{lockedCategory?.name}</span>
                      <i className="fa-solid fa-lock text-[10px] text-slate-400 dark:text-slate-500 ml-auto shrink-0" />
                    </div>
                  ) : (
                    <select
                      id="job-category"
                      required
                      value={categoryId ?? ''}
                      onChange={(e) => setCategoryId(e.target.value || null)}
                      className={fieldClass}
                    >
                      <option value="" disabled>
                        — Chọn danh mục —
                      </option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div>
                <span className={labelClass}>
                  Cách tính tiền <RequiredMark />
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {PAY_MODEL_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setPayModel(option.value)}
                      aria-pressed={payModel === option.value}
                      className={`px-3 py-2.5 rounded-lg border text-left transition-colors ${
                        payModel === option.value
                          ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-500/10 ring-2 ring-indigo-600/10'
                          : 'border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <span
                        className={`block text-sm font-semibold ${
                          payModel === option.value ? 'text-indigo-800 dark:text-indigo-300' : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {option.label}
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400 leading-snug mt-0.5">{option.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              {payModel !== 'manual' && payModel !== 'none' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="job-rate" className={labelClass}>
                      Đơn giá
                    </label>
                    <div className="relative">
                      <input
                        id="job-rate"
                        type="text"
                        inputMode="numeric"
                        value={rateText}
                        onChange={(e) => setRateText(formatVndInput(parseVndInput(e.target.value)))}
                        placeholder="Ví dụ: 100.000"
                        className={`${fieldClass} pr-20`}
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-500 dark:text-slate-400 font-medium">
                        ₫{rateUnit}
                      </span>
                    </div>
                  </div>

                  {payModel === 'per_period' && (
                    <div>
                      <span className={labelClass}>Một tiết dài</span>
                      <div className="flex gap-2">
                        {['35', '45', '60'].map((minutes) => (
                          <button
                            key={minutes}
                            type="button"
                            onClick={() => setPeriodMinutes(minutes)}
                            aria-pressed={periodMinutes === minutes}
                            className={`flex-1 py-2.5 rounded-lg border text-sm font-semibold transition-colors ${
                              periodMinutes === minutes
                                ? 'bg-indigo-600 border-indigo-600 text-white'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {minutes} phút
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {supportsMakeupRate && (
                    <div className={payModel === 'per_period' ? 'sm:col-span-2' : ''}>
                      <label htmlFor="job-makeup" className={labelClass}>
                        Buổi dạy bù ăn
                      </label>
                      <div className="relative">
                        <input
                          id="job-makeup"
                          type="number"
                          min="0"
                          max="200"
                          step="5"
                          value={makeupPercent}
                          onChange={(e) => setMakeupPercent(e.target.value)}
                          placeholder="Trống = 100% như buổi thường"
                          className={`${fieldClass} pr-10`}
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-500 dark:text-slate-400 font-medium">%</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                        Áp dụng cho buổi được đánh dấu “dạy bù”.
                        {makeupPreviewRate !== null && baseRate !== null && baseRate > 0 && (
                          <>
                            {' '}
                            Buổi bù ={' '}
                            <b className="text-slate-700 dark:text-slate-200">
                              {formatVnd((baseRate * makeupPreviewRate) / 100)}
                              {rateUnit}
                            </b>
                            .
                          </>
                        )}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {payModel === 'monthly' && (
                <div>
                  <span className={labelClass}>Hưởng lương từ tháng — đến tháng</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="month"
                      aria-label="Từ tháng"
                      value={salaryStartMonth}
                      onChange={(e) => setSalaryStartMonth(e.target.value)}
                      className={`${fieldClass} flex-1 min-w-0`}
                    />
                    <span className="text-slate-400 text-sm shrink-0">→</span>
                    <input
                      type="month"
                      aria-label="Đến tháng"
                      value={salaryEndMonth}
                      onChange={(e) => setSalaryEndMonth(e.target.value)}
                      className={`${fieldClass} flex-1 min-w-0`}
                    />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                    Để trống là không giới hạn. Lương được chia đều cho các ngày trong tháng, nên xem theo tuần sẽ thấy phần của tuần đó; xem cả tháng thì đúng
                    bằng số lương. Các buổi trên lịch chỉ là lịch làm việc, không cộng thêm tiền.
                  </p>
                </div>
              )}

              {payModel === 'manual' && (
                <p className="text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 leading-relaxed">
                  <i className="fa-solid fa-circle-info text-slate-400 mr-1.5" />
                  Mỗi buổi bạn tự nhập số tiền thực tế khi thêm task — phù hợp với thu nhập thay đổi từng ngày.
                </p>
              )}

              <div>
                <span className={labelClass}>
                  Màu sắc <RequiredMark />
                </span>
                <ColorSwatchPicker
                  presetKey={colorMode === 'preset' ? colorPreset : null}
                  customColor={colorMode === 'custom' ? customColor : null}
                  onSelectPreset={(key) => {
                    setColorMode('preset');
                    setColorPreset(key);
                  }}
                  onSelectCustom={(hex) => {
                    setColorMode('custom');
                    setCustomColor(hex);
                  }}
                />
              </div>

              <div className="pt-4 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center gap-2">
                {editingId && selectedJob && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteJob(selectedJob)}
                    className="px-3 py-2.5 rounded-lg text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                  >
                    <i className="fa-solid fa-trash-can mr-1.5" />
                    Xoá mục
                  </button>
                )}
                <span className="flex-1" />
                <button
                  type="submit"
                  disabled={saving || (colorMode === 'custom' && !isValidHex(customColor))}
                  className="px-5 py-2.5 btn-brand disabled:opacity-60 rounded-lg text-sm font-bold"
                >
                  {editingId ? 'Lưu thay đổi' : 'Thêm mục'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </Modal>
  );
}
