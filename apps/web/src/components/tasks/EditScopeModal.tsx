import type { EditScope } from '@life-os/core';
import { useEffect, useState } from 'react';
import { DateField } from '../ui/DateField';
import { Modal } from '../ui/Modal';

interface EditScopeModalProps {
  open: boolean;
  onClose: () => void;
  taskTitle: string;
  /** The day the user was looking at when they made the edit. */
  occurrenceDate: string;
  occurrenceDateLabel: string;
  /** A short human description of what is changing, e.g. "08:00 - 09:30 → 09:00 - 10:30". */
  changeSummary?: string;
  onConfirm: (scope: EditScope, followingUntil: string | null) => void;
}

/**
 * Asks which occurrences an edit to a recurring task should touch.
 *
 * Without this, every change hits the whole series — so nudging one week's
 * lesson silently moved every other week too. "Ngày này và các lần sau" also
 * accepts an end date, for a change that only holds for a stretch of weeks
 * before the original schedule resumes.
 */
export function EditScopeModal({
  open,
  onClose,
  taskTitle,
  occurrenceDate,
  occurrenceDateLabel,
  changeSummary,
  onConfirm,
}: EditScopeModalProps) {
  const [bounded, setBounded] = useState(false);
  const [untilDate, setUntilDate] = useState('');

  useEffect(() => {
    if (open) {
      setBounded(false);
      setUntilDate('');
    }
  }, [open]);

  const followingDisabled = bounded && !untilDate;

  return (
    <Modal open={open} onClose={onClose} maxWidthClass="max-w-sm" zIndexClass="z-50">
      <div className="p-6">
        <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-500/10 rounded-full flex items-center justify-center text-indigo-500 text-xl mb-4">
          <i className="fa-solid fa-arrows-rotate" />
        </div>
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-2">Áp dụng thay đổi cho</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5 leading-relaxed">
          <b className="text-indigo-600 dark:text-indigo-400">&quot;{taskTitle}&quot;</b> là task lặp lại. Thay đổi
          này nên áp dụng tới đâu?
        </p>
        {changeSummary && (
          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-lg px-3 py-2 mb-4">
            {changeSummary}
          </p>
        )}

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onConfirm('occurrence', null)}
            className="w-full text-left px-4 py-3 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-xl transition-all"
          >
            <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">
              Chỉ buổi ngày {occurrenceDateLabel}
            </span>
            <span className="block text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
              Tách riêng buổi này, các buổi khác giữ nguyên.
            </span>
          </button>

          <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 overflow-hidden">
            <button
              type="button"
              disabled={followingDisabled}
              onClick={() => onConfirm('following', bounded ? untilDate : null)}
              className="w-full text-left px-4 py-3 hover:bg-amber-100 dark:hover:bg-amber-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              <span className="block text-xs font-bold text-amber-800 dark:text-amber-300">
                Buổi này và các buổi sau
              </span>
              <span className="block text-[10px] text-amber-700/80 dark:text-amber-400/80 mt-0.5">
                Các buổi trước ngày {occurrenceDateLabel} giữ nguyên.
              </span>
            </button>

            <div className="px-4 pb-3 border-t border-amber-200/70 dark:border-amber-500/20 pt-2.5">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={bounded}
                  onChange={(e) => setBounded(e.target.checked)}
                  className="w-3.5 h-3.5 rounded text-amber-600 focus:ring-amber-500 border-amber-300 dark:border-amber-600 dark:bg-slate-900"
                />
                <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  Chỉ áp dụng đến một ngày nhất định
                </span>
              </label>
              {bounded && (
                <>
                  <div className="mt-2">
                    <DateField value={untilDate} min={occurrenceDate} onChange={setUntilDate} />
                  </div>
                  <p className="text-[10px] text-amber-700/80 dark:text-amber-400/80 mt-1.5 leading-snug">
                    Sau ngày này, lịch sẽ quay lại như cũ.
                  </p>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onConfirm('series', null)}
            className="w-full text-left px-4 py-3 btn-brand rounded-xl transition-all"
          >
            <span className="block text-xs font-bold text-white">Toàn bộ chuỗi lặp lại</span>
            <span className="block text-[10px] text-indigo-200 mt-0.5">Mọi buổi, kể cả các buổi đã qua.</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 bg-white dark:bg-transparent border border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-semibold text-xs rounded-xl transition-all"
          >
            Huỷ bỏ
          </button>
        </div>
      </div>
    </Modal>
  );
}
