import type { Job, Transaction, TransactionInput, TransactionKind } from '@life-os/core';
import { DEFAULT_EXPENSE_CATEGORIES, formatDateYYYYMMDD } from '@life-os/core';
import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { RequiredMark } from '../ui/RequiredMark';
import { formatVndInput, parseVndInput } from '../../lib/money';

interface TransactionFormModalProps {
  open: boolean;
  onClose: () => void;
  /** Null when adding; the row being edited otherwise. */
  editing: Transaction | null;
  jobs: Job[];
  onSave: (input: TransactionInput) => Promise<void>;
}

/** Add or edit one ledger row — spending, or income that did not come from the calendar. */
export function TransactionFormModal({ open, onClose, editing, jobs, onSave }: TransactionFormModalProps) {
  const [kind, setKind] = useState<TransactionKind>('expense');
  const [amountText, setAmountText] = useState('');
  const [occurredOn, setOccurredOn] = useState(() => formatDateYYYYMMDD(new Date()));
  const [category, setCategory] = useState('');
  const [note, setNote] = useState('');
  const [jobId, setJobId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setKind(editing.kind);
      setAmountText(formatVndInput(editing.amount));
      setOccurredOn(editing.occurredOn);
      setCategory(editing.category ?? '');
      setNote(editing.note ?? '');
      setJobId(editing.jobId);
    } else {
      setKind('expense');
      setAmountText('');
      setOccurredOn(formatDateYYYYMMDD(new Date()));
      setCategory('');
      setNote('');
      setJobId(null);
    }
  }, [open, editing]);

  const amount = parseVndInput(amountText);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (amount === null || amount <= 0) return;

    setSaving(true);
    try {
      await onSave({
        id: editing?.id ?? null,
        kind,
        amount,
        occurredOn,
        category: kind === 'expense' ? category.trim() || null : null,
        note: note.trim() || null,
        jobId: kind === 'income' ? jobId : null,
        // Editing a settled period keeps its window; a hand-entered row has none.
        periodStart: editing?.periodStart ?? null,
        periodEnd: editing?.periodEnd ?? null,
        isReceived: editing?.isReceived ?? true,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const formId = 'transaction-form';

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-sm"
      zIndexClass="z-50"
      header={
        <div className="bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-600 text-white px-5 sm:px-6 py-4 flex items-center justify-between shrink-0 shadow-[inset_0_-1px_0_0_rgb(255_255_255/0.15)]">
          <h3 className="text-lg font-bold">{editing ? 'Sửa giao dịch' : 'Thêm giao dịch'}</h3>
          <button type="button" onClick={onClose} aria-label="Đóng" className="text-indigo-200 hover:text-white transition-all text-xl">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-100 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-sm font-semibold transition-all"
          >
            Hủy
          </button>
          <button
            type="submit"
            form={formId}
            disabled={saving || amount === null || amount <= 0}
            className="px-4 py-2 btn-brand disabled:opacity-60 rounded-xl text-sm font-semibold transition-all"
          >
            Lưu
          </button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="p-6 space-y-4">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
          {(
            [
              { value: 'expense', label: 'Chi tiêu', icon: 'fa-arrow-trend-down' },
              { value: 'income', label: 'Thu nhập', icon: 'fa-arrow-trend-up' },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setKind(option.value)}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                kind === option.value
                  ? option.value === 'expense'
                    ? 'seg-on bg-white dark:bg-slate-700 text-rose-700 dark:text-rose-300'
                    : 'seg-on bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              <i className={`fa-solid ${option.icon} text-[11px]`} />
              {option.label}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            Số tiền <RequiredMark />
          </label>
          <div className="relative">
            <input
              type="text"
              inputMode="numeric"
              required
              autoFocus
              value={amountText}
              onChange={(e) => setAmountText(formatVndInput(parseVndInput(e.target.value)))}
              placeholder="Ví dụ: 250.000"
              className="w-full px-3 py-2 pr-7 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 dark:text-slate-500 font-semibold">
              ₫
            </span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            Ngày <RequiredMark />
          </label>
          <input
            type="date"
            required
            value={occurredOn}
            onChange={(e) => setOccurredOn(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
          />
        </div>

        {kind === 'expense' ? (
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
              Hạng mục
            </label>
            <div className="flex flex-wrap gap-1.5">
              {DEFAULT_EXPENSE_CATEGORIES.map((entry) => (
                <button
                  key={entry}
                  type="button"
                  onClick={() => setCategory(category === entry ? '' : entry)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all ${
                    category === entry
                      ? 'bg-gradient-to-br from-indigo-500 to-indigo-700 border-indigo-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10 hover:-translate-y-px'
                  }`}
                >
                  {entry}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Hoặc tự nhập hạng mục…"
              className="mt-2 w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
            />
          </div>
        ) : (
          jobs.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Thuộc mục <span className="normal-case font-medium text-slate-400">(tuỳ chọn)</span>
              </label>
              <select
                value={jobId ?? ''}
                onChange={(e) => setJobId(e.target.value || null)}
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
              >
                <option value="">— Không thuộc nơi nào —</option>
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.name}
                  </option>
                ))}
              </select>
            </div>
          )
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">Ghi chú</label>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Chi tiết thêm…"
            className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none resize-none"
          />
        </div>
      </form>
    </Modal>
  );
}
