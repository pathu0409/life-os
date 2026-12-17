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

/** Reads the make-up percentage box; blank or nonsense means "make-up pays the full rate". */
function parsePercent(text: string): number | null {
  const parsed = Number(text.replace(',', '.'));
  if (!text.trim() || !Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

/**
 * Sets up paid work: the jobs themselves (how each one converts time into
 * money) and the classes/shifts inside them. A task attached to a job is
 * priced from here, so this is where "Lớp 9A1 = 100k/tiết" is declared once as
 * a mục con
 * instead of being retyped every week.
 */
export function JobManagerModal({
  open,
  onClose,
  seedCategoryId,
  categories,
  jobs,
  activities,
  tasks,
  onSaveJob,
  onDeleteJob,
  onSaveActivity,
  onDeleteActivity,
}: JobManagerModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  // Finished classes fold away by default — they pile up fastest and have
  // nothing left to manage; one tap brings them back.
  const [hideCompleteClasses, setHideCompleteClasses] = useState(true);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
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

  useEffect(() => {
    if (!open) {
      setSelectedJobId(null);
    }
    // Reset on both edges: on close so nothing lingers, and on open so a jump
    // from the task form lands on a blank form for the danh mục it asked for.
    resetForm();
  }, [open, resetForm]);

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
      resetForm();
      setSelectedJobId(saved.id);
    } finally {
      setSaving(false);
    }
  }

  /*
    Every lớp's progress, counted once for the whole modal rather than per row:
    each `classProgress` call expands that class's whole series, so doing it
    inside the list would re-walk the calendar on every keystroke in the form
    beside it.
  */
  const progressByActivityId = useMemo(() => {
    const todayStr = formatDateYYYYMMDD(new Date());
    const result = new Map<string, ClassProgress>();
    for (const activity of activities) {
      result.set(activity.id, classProgress(tasks, { jobId: activity.jobId, activityId: activity.id }, todayStr));
    }
    return result;
  }, [activities, tasks]);

  /** How many lớp of one mục have run their full course — shown on the mục's own row. */
  function completeCountOf(jobId: string): number {
    return activities.filter((a) => a.jobId === jobId && progressByActivityId.get(a.id)?.isComplete).length;
  }

  // Grouped so the list reads as the hierarchy it is. Mục whose danh mục was
  // deleted land in a trailing "chưa xếp" group instead of vanishing.
  const groupedJobs = [
    ...categories.map((category) => ({
      category: category as Category | null,
      jobsInCategory: jobs.filter((j) => j.categoryId === category.id),
    })),
    {
      category: null as Category | null,
      jobsInCategory: jobs.filter((j) => !j.categoryId || !categories.some((c) => c.id === j.categoryId)),
    },
  ].filter((group) => group.jobsInCategory.length > 0);

  // Locked only while creating the mục the task form asked for. Editing an
  // existing mục always allows moving it, since that is the only repair path
  // for one whose danh mục was deleted.
  const categoryLocked = Boolean(seedCategoryId) && editingId === null;
  const lockedCategory = categoryLocked ? categories.find((c) => c.id === categoryId) : undefined;

  const selectedJob = selectedJobId ? jobs.find((j) => j.id === selectedJobId) : undefined;
  const rateUnit = payModelUnit(payModel);
  // A make-up discount only means something where a standing rate is multiplied
  // by something — not for hand-entered amounts or a flat monthly salary.
  const supportsMakeupRate = payModel === 'hourly' || payModel === 'per_period' || payModel === 'per_session';
  const makeupPreviewRate = parsePercent(makeupPercent);
  const baseRate = parseVndInput(rateText);

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-5xl"
      zIndexClass="z-40"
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
      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-800">
        <div className="p-6 space-y-4">
          <h4 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
            Mục theo danh mục
          </h4>

          {jobs.length === 0 ? (
            <div className="border border-dashed border-slate-200 dark:border-slate-700 rounded-xl px-4 py-8 text-center">
              <i className="fa-solid fa-briefcase text-2xl text-slate-300 dark:text-slate-600" />
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-2 leading-relaxed">
                Chưa có mục nào. Tạo cái đầu tiên ở bên cạnh — Công việc → &quot;VAS&quot; tính theo tiết, Cá nhân →
                &quot;Gym&quot; không lương, Giải trí → &quot;Xem phim&quot;.
              </p>
            </div>
          ) : (
            <div className="space-y-3 md:max-h-[calc(90vh-9rem)] md:overflow-y-auto pr-1">
              {groupedJobs.map(({ category, jobsInCategory }) => (
                <div key={category?.id ?? 'unassigned'} className="space-y-2">
                  <div className="flex items-center gap-1.5 px-0.5">
                    {category && (
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: categoryDotColor(category) }}
                      />
                    )}
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
                      {category?.name ?? 'Chưa xếp danh mục'}
                    </span>
                  </div>
                  {jobsInCategory.map((job) => {
                const isSelected = selectedJobId === job.id;
                const activityCount = activities.filter((a) => a.jobId === job.id).length;
                const doneCount = completeCountOf(job.id);
                return (
                  <div
                    key={job.id}
                    className={`rounded-xl border transition-colors ${
                      isSelected
                        ? 'border-indigo-300 dark:border-indigo-500/50 bg-indigo-50/50 dark:bg-indigo-500/10'
                        : 'border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100/60 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between p-2.5 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedJobId(isSelected ? null : job.id)}
                        className="flex items-center space-x-2.5 min-w-0 flex-1 text-left"
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: categoryDotColor(job) }}
                        />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {job.name}
                            </span>
                            {/* "2/5 lớp xong" at the mục level, so the finished
                                work is countable without opening each one. */}
                            {doneCount > 0 && (
                              <span className="shrink-0 text-[9px] font-black px-1 py-px rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 leading-none tabular-nums">
                                {doneCount}/{activityCount} xong
                              </span>
                            )}
                          </span>
                          <span className="block text-[10px] text-slate-400 dark:text-slate-500 truncate">
                            {payModelLabel(job.payModel)}
                            {job.rateAmount !== null && ` · ${formatVnd(job.rateAmount)}${payModelUnit(job.payModel)}`}
                            {activityCount > 0 && ` · ${activityCount} mục con`}
                          </span>
                        </span>
                      </button>
                      <div className="flex items-center space-x-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(job)}
                          className="p-1 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors text-xs"
                          title="Sửa mục"
                        >
                          <i className="fa-solid fa-pen-to-square" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteJob(job.id)}
                          className="p-1 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded text-rose-500 hover:text-rose-700 dark:hover:text-rose-400 transition-colors text-xs"
                          title="Xoá mục (các buổi đã lên lịch sẽ mất liên kết lương)"
                        >
                          <i className="fa-solid fa-trash-can" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
                  })}
                </div>
              ))}
            </div>
          )}

          {selectedJob && (
            <JobActivityPanel
              job={selectedJob}
              activities={activities.filter((a) => a.jobId === selectedJob.id)}
              progressById={progressByActivityId}
              hideComplete={hideCompleteClasses}
              onToggleHideComplete={() => setHideCompleteClasses((v) => !v)}
              onSave={onSaveActivity}
              onDelete={onDeleteActivity}
            />
          )}
        </div>

        <div className="p-6 bg-slate-50/55 dark:bg-slate-800/30 space-y-4">
          <h4 className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
            {editingId ? 'Chỉnh sửa mục' : 'Thêm mục mới'}
          </h4>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Tên mục <RequiredMark />
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ví dụ: MindX, VAS, Gym, Xem phim…"
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Thuộc danh mục <RequiredMark />
              </label>
              {categoryLocked ? (
                // The task form already settled this at step 1; offering it again
                // only invites picking a danh mục the form is not showing.
                <div className="flex items-center gap-2 px-3 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg">
                  {lockedCategory && (
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: categoryDotColor(lockedCategory) }}
                    />
                  )}
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {lockedCategory?.name}
                  </span>
                  <i className="fa-solid fa-lock text-[10px] text-slate-400 dark:text-slate-500 ml-auto shrink-0" />
                </div>
              ) : (
                <select
                  required
                  value={categoryId ?? ''}
                  onChange={(e) => setCategoryId(e.target.value || null)}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all"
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

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                Cách tính tiền <RequiredMark />
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {PAY_MODEL_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setPayModel(option.value)}
                    title={option.hint}
                    className={`px-2.5 py-2 rounded-lg border text-left transition-all ${
                      payModel === option.value
                        ? 'border-indigo-600 bg-indigo-50/60 dark:bg-indigo-500/10 ring-2 ring-indigo-600/10'
                        : 'border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10 hover:-translate-y-px'
                    }`}
                  >
                    <span
                      className={`block text-[11px] font-bold ${
                        payModel === option.value
                          ? 'text-indigo-800 dark:text-indigo-300'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {option.label}
                    </span>
                    <span className="block text-[9px] text-slate-400 dark:text-slate-500 leading-tight mt-0.5">
                      {option.hint}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {payModel !== 'manual' && payModel !== 'none' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Đơn giá
                </label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={rateText}
                    onChange={(e) => setRateText(formatVndInput(parseVndInput(e.target.value)))}
                    placeholder="Ví dụ: 100.000"
                    className="w-full px-3 py-2 pr-16 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 dark:text-slate-500 font-semibold">
                    ₫{rateUnit}
                  </span>
                </div>
              </div>
            )}

            {payModel === 'per_period' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                  Một tiết dài
                </label>
                <div className="flex gap-1.5">
                  {['35', '45', '60'].map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      onClick={() => setPeriodMinutes(minutes)}
                      className={`flex-1 py-1.5 rounded-lg border text-xs font-bold transition-all ${
                        periodMinutes === minutes
                          ? 'bg-gradient-to-br from-indigo-500 to-indigo-700 border-indigo-600 text-white shadow-sm'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10 hover:-translate-y-px'
                      }`}
                    >
                      {minutes} phút
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                  Dùng để gợi ý số tiết từ thời lượng buổi học — vẫn sửa được cho từng mục con và từng task.
                </p>
              </div>
            )}

            {supportsMakeupRate && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Buổi dạy bù ăn
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    max="200"
                    step="5"
                    value={makeupPercent}
                    onChange={(e) => setMakeupPercent(e.target.value)}
                    placeholder="Trống = 100% như buổi thường"
                    className="w-full px-3 py-2 pr-8 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 dark:text-slate-500 font-semibold">
                    %
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 leading-relaxed">
                  Áp dụng cho buổi được đánh dấu &quot;dạy bù&quot;.
                  {makeupPreviewRate !== null && baseRate !== null && baseRate > 0 && (
                    <>
                      {' '}
                      Buổi bù ={' '}
                      <b className="text-slate-600 dark:text-slate-300">
                        {formatVnd((baseRate * makeupPreviewRate) / 100)}
                        {rateUnit}
                      </b>
                      .
                    </>
                  )}
                </p>
              </div>
            )}

            {payModel === 'monthly' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                  Hưởng lương từ tháng — đến tháng
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="month"
                    value={salaryStartMonth}
                    onChange={(e) => setSalaryStartMonth(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all"
                  />
                  <span className="text-slate-400 text-xs shrink-0">→</span>
                  <input
                    type="month"
                    value={salaryEndMonth}
                    onChange={(e) => setSalaryEndMonth(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all"
                  />
                </div>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 leading-relaxed">
                  Để trống là không giới hạn. Lương được chia đều cho các ngày trong tháng, nên xem theo tuần sẽ thấy
                  phần của tuần đó; xem cả tháng thì đúng bằng số lương. Các buổi trên lịch chỉ là lịch làm việc, không
                  cộng thêm tiền.
                </p>
              </div>
            )}

            {payModel === 'manual' && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 leading-relaxed">
                <i className="fa-solid fa-circle-info text-slate-400 mr-1" />
                Mỗi buổi bạn tự nhập số tiền thực tế khi thêm task — phù hợp với thu nhập thay đổi từng ngày.
              </p>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                Màu sắc đặc trưng <RequiredMark />
              </label>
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

            <div className="pt-3 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-end space-x-2">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-xs font-bold transition-all"
                >
                  Hủy sửa
                </button>
              )}
              <button
                type="submit"
                disabled={saving || (colorMode === 'custom' && !isValidHex(customColor))}
                className="px-4 py-2 btn-brand disabled:opacity-60 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5"
              >
                <i className="fa-solid fa-floppy-disk" />
                <span>{editingId ? 'Cập nhật' : 'Thêm mục'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </Modal>
  );
}
