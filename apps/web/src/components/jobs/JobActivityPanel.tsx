import type { ClassProgress, Job, JobActivity, JobActivityInput } from '@life-os/core';
import { useState, type FormEvent } from 'react';
import { normalizeChecklist } from '@life-os/core';
import { formatVnd, formatVndInput, parseVndInput } from '../../lib/money';
import { useToastStore } from '../../lib/toastStore';

interface JobActivityPanelProps {
  job: Job;
  activities: JobActivity[];
  /** How far each mục con has got, keyed by its id — see `classProgress`. */
  progressById: Map<string, ClassProgress>;
  /** Hides the classes that have already run their full course. */
  hideComplete: boolean;
  onToggleHideComplete: () => void;
  onSave: (input: JobActivityInput) => Promise<JobActivity>;
  onDelete: (id: string) => Promise<void>;
}

/** The checklist box takes one chore per line; that is also how it is shown back. */
function checklistToText(items: string[]): string {
  return items.join('\n');
}

/**
 * The mục con inside one mục — a class, a shift, a route, a workout split. Each
 * may carry its own rate and period count, which is what lets "Lớp 9A1 — 2
 * tiết" and "Lớp 8B — 1 tiết" live under the same mục without repeating the
 * numbers on every task.
 */
export function JobActivityPanel({
  job,
  activities,
  progressById,
  hideComplete,
  onToggleHideComplete,
  onSave,
  onDelete,
}: JobActivityPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [rateText, setRateText] = useState('');
  const [periodCount, setPeriodCount] = useState('');
  const [checklistText, setChecklistText] = useState('');
  const [saving, setSaving] = useState(false);
  const showToast = useToastStore((s) => s.show);

  const fail = (what: string, err: unknown) =>
    showToast(`${what}: ${(err as { message?: string })?.message ?? 'lỗi không rõ'}. Đã tải lại danh sách từ cơ sở dữ liệu.`, 'rose', 'fa-solid fa-triangle-exclamation');

  async function handleDelete(id: string) {
    try {
      await onDelete(id);
      if (editingId === id) resetForm();
    } catch (err) {
      fail('Không xóa được lớp', err);
    }
  }

  function resetForm() {
    setEditingId(null);
    setName('');
    setRateText('');
    setPeriodCount('');
    setChecklistText('');
  }

  function startEdit(activity: JobActivity) {
    setEditingId(activity.id);
    setName(activity.name);
    setRateText(formatVndInput(activity.rateAmount));
    setPeriodCount(activity.periodCount === null ? '' : String(activity.periodCount));
    setChecklistText(checklistToText(activity.checklist));
  }

  const completeCount = activities.filter((a) => progressById.get(a.id)?.isComplete).length;
  const shownActivities = hideComplete
    ? activities.filter((a) => !progressById.get(a.id)?.isComplete)
    : activities;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    const parsedPeriods = parseFloat(periodCount);
    setSaving(true);
    try {
      await onSave({
        id: editingId,
        jobId: job.id,
        name: trimmed,
        rateAmount: parseVndInput(rateText),
        periodCount: periodCount.trim() && parsedPeriods > 0 ? parsedPeriods : null,
        checklist: normalizeChecklist(checklistText.split('\n')),
        isArchived: false,
      });
      resetForm();
    } catch (err) {
      fail('Không lưu được lớp', err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider truncate">
          Mục con của &quot;{job.name}&quot;
        </h4>
        {/*
          A teacher accumulates finished classes faster than anything else in
          this list, and they are the ones with nothing left to manage. Folding
          them away is a toggle rather than a delete: a finished class still
          owns its history, its sessions and its pay.
        */}
        {completeCount > 0 && (
          <button
            type="button"
            onClick={onToggleHideComplete}
            className={`shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border transition-all ${
              hideComplete
                ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10 hover:-translate-y-px'
            }`}
            title={hideComplete ? 'Hiển thị các lớp đã hoàn tất' : 'Ẩn các lớp đã hoàn tất'}
          >
            <i className={`fa-solid ${hideComplete ? 'fa-eye' : 'fa-eye-slash'}`} />
            {hideComplete ? `Hoàn tất (${completeCount}) · Hiển thị` : `Ẩn ${completeCount} lớp hoàn tất`}
          </button>
        )}
      </div>

      {shownActivities.length > 0 && (
        <ul className="space-y-1.5 max-h-[200px] overflow-y-auto pr-1">
          {shownActivities.map((activity) => {
            const progress = progressById.get(activity.id);
            const isComplete = progress?.isComplete ?? false;
            return (
            <li
              key={activity.id}
              className={`flex items-center justify-between gap-2 px-2.5 py-2 border rounded-lg transition-colors ${
                isComplete
                  ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800'
              }`}
            >
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`block text-[11px] font-semibold truncate ${
                      isComplete ? 'text-emerald-800 dark:text-emerald-300' : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {activity.name}
                  </span>
                  {isComplete && (
                    <span className="shrink-0 text-[8px] font-black uppercase px-1 py-px rounded bg-emerald-500 text-white leading-none">
                      Xong
                    </span>
                  )}
                  {activity.checklist.length > 0 && (
                    <i
                      className="fa-solid fa-list-check text-[9px] text-slate-400 dark:text-slate-500 shrink-0"
                      title={`Việc mỗi buổi: ${activity.checklist.join(', ')}`}
                    />
                  )}
                </span>
                {/*
                  Progress before money: "đã tới buổi mấy trên tổng bao nhiêu"
                  is the question this list is opened to answer, and it can only
                  be counted off the calendar, never stored on the class.
                */}
                {progress && progress.scheduled > 0 && (
                  <span
                    className={`block text-[10px] font-bold tabular-nums ${
                      isComplete ? 'text-emerald-600 dark:text-emerald-400' : 'text-indigo-600 dark:text-indigo-400'
                    }`}
                  >
                    Buổi {progress.held}
                    {progress.planned !== null ? `/${progress.planned}` : ` · đã xếp ${progress.scheduled}`}
                  </span>
                )}
                <span className="block text-[9px] text-slate-400 dark:text-slate-500 truncate">
                  {activity.periodCount !== null && `${activity.periodCount} tiết`}
                  {activity.periodCount !== null && activity.rateAmount !== null && ' · '}
                  {activity.rateAmount !== null && `${formatVnd(activity.rateAmount)} (riêng)`}
                  {activity.periodCount === null && activity.rateAmount === null && 'Theo mặc định của mục'}
                </span>
              </span>
              <span className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(activity)}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors text-[11px]"
                  title="Sửa"
                >
                  <i className="fa-solid fa-pen-to-square" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(activity.id)}
                  className="p-1 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded text-rose-400 hover:text-rose-600 transition-colors text-[11px]"
                  title="Xoá"
                >
                  <i className="fa-solid fa-trash-can" />
                </button>
              </span>
            </li>
            );
          })}
        </ul>
      )}

      {activities.length > 0 && shownActivities.length === 0 && (
        <p className="text-[10px] text-slate-400 dark:text-slate-500 px-0.5">
          Mọi lớp của mục này đã hoàn thành và đang được ẩn.
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-2">
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Tên mục con, ví dụ: Lớp 9A1, Ngực + tay sau"
          className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-xs outline-none"
        />
        <div className="grid grid-cols-2 gap-2">
          {job.payModel === 'per_period' && (
            <input
              type="number"
              min="0"
              step="0.5"
              value={periodCount}
              onChange={(e) => setPeriodCount(e.target.value)}
              placeholder="Số tiết"
              title="Để trống để tự tính từ thời lượng buổi"
              className="px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-xs outline-none"
            />
          )}
          {job.payModel !== 'manual' && (
            <input
              type="text"
              inputMode="numeric"
              value={rateText}
              onChange={(e) => setRateText(formatVndInput(parseVndInput(e.target.value)))}
              placeholder="Đơn giá riêng"
              title="Để trống để dùng đơn giá của mục"
              className="px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-xs outline-none"
            />
          )}
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1">
            Việc phải làm sau mỗi buổi
          </label>
          <textarea
            rows={3}
            value={checklistText}
            onChange={(e) => setChecklistText(e.target.value)}
            placeholder={'Mỗi dòng một việc, ví dụ:\nNhận xét LMS\nNhận xét Zalo\nChấm bài tập'}
            className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-xs outline-none resize-y leading-relaxed"
          />
          <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 leading-relaxed">
            Mỗi buổi của lớp này sẽ có checklist riêng để tick, ngay trong ô xem chi tiết buổi. Để trống nếu lớp không
            cần.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 py-2 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 border border-indigo-100 dark:border-indigo-500/30 disabled:opacity-60 text-indigo-700 dark:text-indigo-400 rounded-lg text-[11px] font-bold transition-all"
          >
            <i className="fa-solid fa-plus mr-1" />
            {editingId ? 'Cập nhật mục con' : 'Thêm mục con'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-2 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 rounded-lg text-[11px] font-bold transition-all"
            >
              Huỷ
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
