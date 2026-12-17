import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { DEFAULT_EXPENSE_CATEGORIES } from '@life-os/core';
import { Modal } from '../ui/Modal';
import { formatVnd, formatVndInput, parseVndInput } from '../../lib/money';

interface BudgetEditorModalProps {
  open: boolean;
  onClose: () => void;
  budgets: Record<string, number>;
  /** Buckets the ledger has actually seen, so a custom category can be budgeted too. */
  usedCategories: string[];
  onSave: (budgets: Record<string, number>) => Promise<void>;
}

/**
 * Monthly spending limits, one per expense bucket.
 *
 * A blank field means "no limit" rather than zero — leaving a bucket unbudgeted
 * has to stay possible, otherwise every category the user has ever typed would
 * silently become a 0đ limit that is instantly breached.
 */
export function BudgetEditorModal({ open, onClose, budgets, usedCategories, onSave }: BudgetEditorModalProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const categories = useMemo(() => {
    const seen = new Set(DEFAULT_EXPENSE_CATEGORIES);
    const extras = [...Object.keys(budgets), ...usedCategories].filter((c) => c && !seen.has(c));
    return [...DEFAULT_EXPENSE_CATEGORIES, ...Array.from(new Set(extras))];
  }, [budgets, usedCategories]);

  useEffect(() => {
    if (!open) return;
    setDrafts(
      Object.fromEntries(categories.map((category) => [category, formatVndInput(budgets[category] ?? null)]))
    );
  }, [open, categories, budgets]);

  const total = categories.reduce((sum, category) => sum + (parseVndInput(drafts[category] ?? '') ?? 0), 0);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const next: Record<string, number> = {};
      for (const category of categories) {
        const amount = parseVndInput(drafts[category] ?? '');
        // Only positive limits are stored, so clearing a field removes the
        // budget instead of leaving a 0đ one behind.
        if (amount !== null && amount > 0) next[category] = amount;
      }
      await onSave(next);
      onClose();
    } catch {
      // The caller already surfaced the failure in a toast; keeping the dialog
      // open means the numbers just typed are not thrown away with it.
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-md"
      zIndexClass="z-50"
      header={
        <div className="bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-600 text-white px-5 sm:px-6 py-4 flex items-center justify-between shrink-0 shadow-[inset_0_-1px_0_0_rgb(255_255_255/0.15)]">
          <div>
            <h3 className="text-lg font-bold">Hạn mức chi tiêu</h3>
            <p className="text-[11px] text-indigo-200 mt-0.5">Giới hạn mỗi tháng cho từng nhóm chi</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="text-indigo-200 hover:text-white transition-all text-xl">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 px-3 py-2 rounded-xl flex items-start gap-2">
          <i className="fa-solid fa-circle-info mt-0.5 text-slate-400 shrink-0" />
          Để trống nghĩa là <b>không giới hạn</b> nhóm đó. Hạn mức tính theo <b>tháng</b>.
        </p>

        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
          {categories.map((category) => (
            <label key={category} className="flex items-center gap-3">
              <span className="flex-1 min-w-0 text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
                {category}
              </span>
              <span className="relative shrink-0">
                <input
                  type="text"
                  inputMode="numeric"
                  value={drafts[category] ?? ''}
                  onChange={(e) => {
                    const parsed = parseVndInput(e.target.value);
                    setDrafts((prev) => ({ ...prev, [category]: formatVndInput(parsed) }));
                  }}
                  placeholder="Không giới hạn"
                  className="w-40 pl-3 pr-7 py-1.5 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg text-xs text-right tabular-nums outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none">
                  ₫
                </span>
              </span>
            </label>
          ))}
        </div>

        <div className="flex items-center justify-between text-xs font-bold border-t border-slate-100 dark:border-slate-800 pt-3">
          <span className="text-slate-500 dark:text-slate-400 uppercase tracking-wide">Tổng hạn mức tháng</span>
          <span className="text-slate-900 dark:text-slate-100 tabular-nums">{formatVnd(total)}</span>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl text-sm font-semibold transition-all"
          >
            Huỷ
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 py-2.5 btn-brand disabled:opacity-50 rounded-xl text-sm font-semibold transition-all"
          >
            {saving ? 'Đang lưu…' : 'Lưu hạn mức'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
