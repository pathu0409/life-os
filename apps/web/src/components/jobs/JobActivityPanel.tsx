import type { Category, ClassProgress, Job, JobActivity, JobActivityInput } from '@life-os/core';
import { useState, type FormEvent } from 'react';
import { normalizeChecklist } from '@life-os/core';
import { formatVnd, formatVndInput, parseVndInput } from '../../lib/money';
import { payModelUnit } from '../../lib/payModels';
import { useToastStore } from '../../lib/toastStore';

interface JobActivityPanelProps {
  category: Category | null;
  job: Job;
  /** The lớp being edited, or null to add a new one to `job`. */
  activity: JobActivity | null;
  /** How far the lớp has got — see `classProgress`. Null for a new one. */
  progress: ClassProgress | null;
  onSave: (input: JobActivityInput) => Promise<JobActivity>;
  onDelete: (id: string) => Promise<void>;
  /** Called after a save or delete so the manager can move the selection. */
  onSaved: (saved: JobActivity) => void;
  onDeleted: () => void;
  onClose: () => void;
}

const fieldClass =
  'w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all';
const labelClass = 'block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5';

/**
 * Edits one lớp (a class, shift, route…) inside a mục. Each may carry its own
 * rate and period count, which is what lets "Lớp 9A1 — 2 tiết" and "Lớp 8B —
 * 1 tiết" live under the same mục without repeating the numbers on every task.
 * Mount with `key={activity?.id ?? 'new'}` so switching lớp starts from a clean form.
 */
export function JobActivityPanel({ category, job, activity, progress, onSave, onDelete, onSaved, onDeleted, onClose }: JobActivityPanelProps) {
  const [name, setName] = useState(activity?.name ?? '');
  const [rateText, setRateText] = useState(formatVndInput(activity?.rateAmount ?? null));
  const [periodCount, setPeriodCount] = useState(activity?.periodCount == null ? '' : String(activity.periodCount));
  const [checklistText, setChecklistText] = useState((activity?.checklist ?? []).join('\n'));
  const [saving, setSaving] = useState(false);
  const showToast = useToastStore((s) => s.show);

  const fail = (what: string, err: unknown) =>
    showToast(`${what}: ${(err as { message?: string })?.message ?? 'lỗi không rõ'}. Đã tải lại danh sách từ cơ sở dữ liệu.`, 'rose', 'fa-solid fa-triangle-exclamation');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const parsedPeriods = parseFloat(periodCount);
    setSaving(true);
    try {
      const saved = await onSave({
        id: activity?.id ?? null,
        jobId: job.id,
        name: trimmed,
        rateAmount: parseVndInput(rateText),
        periodCount: periodCount.trim() && parsedPeriods > 0 ? parsedPeriods : null,
        checklist: normalizeChecklist(checklistText.split('\n')),
        isArchived: false,
      });
      onSaved(saved);
    } catch (err) {
      fail('Không lưu được lớp', err);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!activity) return;
    if (!window.confirm(`Xoá lớp "${activity.name}"? Các buổi đã lên lịch sẽ mất liên kết với lớp này.`)) return;
    try {
      await onDelete(activity.id);
      onDeleted();
    } catch (err) {
      fail('Không xóa được lớp', err);
    }
  }

  const defaultRate = job.rateAmount !== null ? `${formatVnd(job.rateAmount)}${payModelUnit(job.payModel)}` : null;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
          {category?.name ?? 'Chưa xếp danh mục'} <span className="mx-1">›</span> {job.name}
        </p>
        <h4 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">{activity ? 'Sửa lớp' : 'Thêm lớp mới'}</h4>
      </div>

      {activity && progress && progress.scheduled > 0 && (
        <div
          className={`rounded-xl border px-4 py-3 ${
            progress.isComplete
              ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10'
              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60'
          }`}
        >
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
            {progress.isComplete ? 'Đã hoàn thành' : `Đang ở buổi ${progress.held}`}
            {progress.planned !== null ? ` / ${progress.planned}` : ''}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            Đã xếp lịch đến buổi {progress.scheduled}
            {progress.lastDateStr ? ` · buổi cuối ${progress.lastDateStr.split('-').reverse().join('/')}` : ''}
          </p>
        </div>
      )}

      <div>
        <label htmlFor="activity-name" className={labelClass}>
          Tên lớp
        </label>
        <input
          id="activity-name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ví dụ: HL-C4K-PTA19, Lớp 9A1…"
          className={fieldClass}
          autoFocus={!activity}
        />
      </div>

      {job.payModel !== 'manual' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {job.payModel === 'per_period' && (
            <div>
              <label htmlFor="activity-periods" className={labelClass}>
                Số tiết mỗi buổi
              </label>
              <input
                id="activity-periods"
                type="number"
                min="0"
                step="0.5"
                value={periodCount}
                onChange={(e) => setPeriodCount(e.target.value)}
                placeholder="Tự tính từ thời lượng buổi"
                className={fieldClass}
              />
            </div>
          )}
          <div>
            <label htmlFor="activity-rate" className={labelClass}>
              Đơn giá riêng
            </label>
            <input
              id="activity-rate"
              type="text"
              inputMode="numeric"
              value={rateText}
              onChange={(e) => setRateText(formatVndInput(parseVndInput(e.target.value)))}
              placeholder={defaultRate ? `Để trống = ${defaultRate} của mục` : 'Để trống = dùng đơn giá của mục'}
              className={fieldClass}
            />
          </div>
        </div>
      )}

      <div>
        <label htmlFor="activity-checklist" className={labelClass}>
          Việc phải làm sau mỗi buổi
        </label>
        <textarea
          id="activity-checklist"
          rows={4}
          value={checklistText}
          onChange={(e) => setChecklistText(e.target.value)}
          placeholder={'Mỗi dòng một việc, ví dụ:\nNhận xét LMS\nNhận xét Zalo\nChấm bài tập'}
          className={`${fieldClass} resize-y leading-relaxed`}
        />
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
          Mỗi buổi của lớp sẽ có danh sách này để tick, ngay trong ô xem chi tiết buổi. Để trống nếu không cần.
        </p>
      </div>

      <div className="pt-4 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center gap-2">
        {activity && (
          <button
            type="button"
            onClick={() => void handleDelete()}
            className="px-3 py-2.5 rounded-lg text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
          >
            <i className="fa-solid fa-trash-can mr-1.5" />
            Xoá lớp
          </button>
        )}
        <span className="flex-1" />
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-sm font-semibold transition-colors"
        >
          Đóng
        </button>
        <button type="submit" disabled={saving} className="px-5 py-2.5 btn-brand disabled:opacity-60 rounded-lg text-sm font-bold">
          {activity ? 'Lưu thay đổi' : 'Thêm lớp'}
        </button>
      </div>
    </form>
  );
}
