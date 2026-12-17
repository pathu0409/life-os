import type { EarningsSummary, Job, TransactionInput } from '@life-os/core';
import { formatDateYYYYMMDD } from '@life-os/core';
import { useEffect, useMemo, useState } from 'react';
import { Modal } from '../ui/Modal';
import { RequiredMark } from '../ui/RequiredMark';
import { categoryDotColor } from '../../lib/categoryColor';
import { formatVnd, formatVndInput, parseVndInput } from '../../lib/money';

interface SettleModalProps {
  open: boolean;
  onClose: () => void;
  jobs: Job[];
  earnings: EarningsSummary;
  periodLabel: string;
  onSettle: (input: TransactionInput) => Promise<void>;
}

/**
 * Turns a period's computed earnings into a real ledger row.
 *
 * Until this happens, income is only a projection off the calendar. Settling
 * writes the agreed figure down once — adjustable, because what actually gets
 * paid rarely matches the schedule to the dong — and tracks whether it arrived.
 */
export function SettleModal({ open, onClose, jobs, earnings, periodLabel, onSettle }: SettleModalProps) {
  const [jobId, setJobId] = useState<string | null>(null);
  const [amountText, setAmountText] = useState('');
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  // Settle what was actually taught, not what was merely scheduled — a period
  // with a cancelled session should not suggest paying for it.
  const suggested = useMemo(() => {
    if (!jobId) return earnings.actualTotal;
    return earnings.byJob.find((entry) => entry.jobId === jobId)?.actualAmount ?? 0;
  }, [jobId, earnings]);

  useEffect(() => {
    if (open) {
      setJobId(null);
      setTouched(false);
      setSaving(false);
    }
  }, [open]);

  // Follow the computed figure until the user overrides it by hand.
  useEffect(() => {
    if (!touched) setAmountText(formatVndInput(Math.round(suggested)));
  }, [suggested, touched]);

  const amount = parseVndInput(amountText);
  const periodStart = formatDateYYYYMMDD(earnings.range.startDate);
  const periodEnd = formatDateYYYYMMDD(earnings.range.endDate);

  async function handleSettle() {
    if (amount === null || amount <= 0) return;
    setSaving(true);
    try {
      await onSettle({
        id: null,
        kind: 'income',
        amount,
        occurredOn: periodEnd,
        category: null,
        note: null,
        jobId,
        periodStart,
        periodEnd,
        // Recorded as owed; flip it once the money actually arrives.
        isReceived: false,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-sm"
      zIndexClass="z-50"
      header={
        <div className="bg-gradient-to-r from-emerald-500 via-emerald-600 to-teal-600 text-white px-5 sm:px-6 py-4 flex items-center justify-between shrink-0 shadow-[inset_0_-1px_0_0_rgb(255_255_255/0.15)]">
          <div>
            <h3 className="text-lg font-bold">Chốt lương</h3>
            <p className="text-[11px] text-emerald-100 mt-0.5">{periodLabel}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="text-emerald-200 hover:text-white transition-all text-xl">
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
            type="button"
            disabled={saving || amount === null || amount <= 0}
            onClick={handleSettle}
            className="px-4 py-2 btn-success disabled:opacity-60 rounded-xl text-sm font-semibold transition-all"
          >
            Ghi vào sổ
          </button>
        </div>
      }
    >
      <div className="p-6 space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
            Chốt cho mục
          </label>
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setJobId(null);
                setTouched(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-all ${
                jobId === null
                  ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-500/10 ring-2 ring-indigo-600/10'
                  : 'border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10 hover:-translate-y-px'
              }`}
            >
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Tất cả các mục
                {earnings.doneSessionCount < earnings.sessionCount && (
                  <span className="block text-[10px] font-medium text-amber-600 dark:text-amber-400">
                    {earnings.sessionCount - earnings.doneSessionCount} buổi chưa đánh dấu xong
                  </span>
                )}
              </span>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                {formatVnd(earnings.actualTotal)}
              </span>
            </button>

            {jobs.map((job) => {
              const stat = earnings.byJob.find((entry) => entry.jobId === job.id);
              return (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => {
                    setJobId(job.id);
                    setTouched(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-all ${
                    jobId === job.id
                      ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-500/10 ring-2 ring-indigo-600/10'
                      : 'border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10 hover:-translate-y-px'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: categoryDotColor(job) }}
                    />
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                      {job.name}
                    </span>
                    {/* A salaried job earns without sessions, so "0 buổi" would only mislead. */}
                    {stat && stat.sessionCount > 0 && (
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                        {stat.sessionCount} buổi
                      </span>
                    )}
                    {job.payModel === 'monthly' && (
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">lương tháng</span>
                    )}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {formatVnd(stat?.actualAmount ?? 0)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            Số tiền chốt <RequiredMark />
          </label>
          <div className="relative">
            <input
              type="text"
              inputMode="numeric"
              value={amountText}
              onChange={(e) => {
                setTouched(true);
                setAmountText(formatVndInput(parseVndInput(e.target.value)));
              }}
              className="w-full px-3 py-2 pr-7 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-emerald-500 text-sm outline-none"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 dark:text-slate-500 font-semibold">
              ₫
            </span>
          </div>
          {touched && amount !== null && Math.abs(amount - Math.round(suggested)) > 0 && (
            <button
              type="button"
              onClick={() => setTouched(false)}
              className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline mt-1.5"
            >
              Quay lại số tự tính ({formatVnd(suggested)})
            </button>
          )}
        </div>

        <p className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 px-3 py-2 rounded-xl leading-relaxed">
          <i className="fa-solid fa-circle-info mt-0.5 text-slate-400 shrink-0" />
          Ghi vào sổ dưới dạng <b>chờ nhận</b>. Khi nhận được tiền, bấm dấu tích ở danh sách giao dịch để đánh dấu đã
          nhận.
        </p>
      </div>
    </Modal>
  );
}
