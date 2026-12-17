import type { EarningsSummary, FinanceDelta, FinanceSummary } from '@life-os/core';
import { compareAmounts } from '@life-os/core';
import { formatVnd, formatVndCompact } from '../../lib/money';

interface FinanceSummaryCardsProps {
  summary: FinanceSummary;
  earnings: EarningsSummary;
  /** The same period one step back, for the vs-last-period chips. Null while there is nothing to compare against. */
  previous: FinanceSummary | null;
  previousEarnings: EarningsSummary | null;
  periodLabel: string;
}

interface CardProps {
  label: string;
  value: string;
  hint: string;
  icon: string;
  tone: 'indigo' | 'emerald' | 'amber' | 'rose' | 'slate';
  delta?: FinanceDelta | null;
  /** For spending, a rise is bad news — the chip colours flip. */
  higherIsBetter?: boolean;
  comparisonLabel?: string;
}

const TONE_CLASSES: Record<CardProps['tone'], { wrap: string; icon: string; value: string }> = {
  indigo: {
    wrap: 'bg-indigo-50 dark:bg-indigo-500/10 border-indigo-100 dark:border-indigo-500/30',
    icon: 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400',
    value: 'text-indigo-800 dark:text-indigo-300',
  },
  emerald: {
    wrap: 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-100 dark:border-emerald-500/30',
    icon: 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400',
    value: 'text-emerald-800 dark:text-emerald-300',
  },
  amber: {
    wrap: 'bg-amber-50 dark:bg-amber-500/10 border-amber-100 dark:border-amber-500/30',
    icon: 'bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400',
    value: 'text-amber-800 dark:text-amber-300',
  },
  rose: {
    wrap: 'bg-rose-50 dark:bg-rose-500/10 border-rose-100 dark:border-rose-500/30',
    icon: 'bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400',
    value: 'text-rose-800 dark:text-rose-300',
  },
  slate: {
    wrap: 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700',
    icon: 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300',
    value: 'text-slate-800 dark:text-slate-100',
  },
};

/** The "+12% vs kỳ trước" chip. Flat and unmeasurable changes render nothing rather than a noisy 0%. */
function DeltaChip({
  delta,
  higherIsBetter,
  comparisonLabel,
}: {
  delta: FinanceDelta;
  higherIsBetter: boolean;
  comparisonLabel: string;
}) {
  if (delta.direction === 'flat') return null;
  const isGood = higherIsBetter ? delta.direction === 'up' : delta.direction === 'down';
  const sign = delta.amount > 0 ? '+' : '−';
  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] font-bold rounded-md px-1.5 py-0.5 ${
        isGood
          ? 'bg-emerald-100/70 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
          : 'bg-rose-100/70 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400'
      }`}
      title={`${sign}${formatVnd(Math.abs(delta.amount))} so với ${comparisonLabel}`}
    >
      <i className={`fa-solid ${delta.direction === 'up' ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'} text-[8px]`} />
      {delta.percent !== null ? `${sign}${Math.abs(delta.percent)}%` : `${sign}${formatVndCompact(Math.abs(delta.amount))}`}
    </span>
  );
}

function Card({ label, value, hint, icon, tone, delta, higherIsBetter = true, comparisonLabel = 'kỳ trước' }: CardProps) {
  const classes = TONE_CLASSES[tone];
  return (
    <div className={`stat-card rounded-2xl border p-4 ${classes.wrap}`}>
      <div className="flex items-center gap-2.5">
        <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${classes.icon}`}>
          <i className={`fa-solid ${icon} text-xs`} />
        </span>
        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide leading-tight">
          {label}
        </span>
      </div>
      <p className={`mt-2.5 text-lg font-extrabold tabular-nums truncate ${classes.value}`} title={value}>
        {value}
      </p>
      <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
        {delta && (
          <DeltaChip delta={delta} higherIsBetter={higherIsBetter} comparisonLabel={comparisonLabel} />
        )}
        <p className="text-[10px] text-slate-400 dark:text-slate-500 leading-snug truncate">{hint}</p>
      </div>
    </div>
  );
}

/**
 * The six figures that answer "how did this period go".
 *
 * Three of them are different kinds of "income" and none may be added to
 * another: "Dự kiến" is what the schedule is worth, "Đã dạy" is the part of it
 * that actually happened, and "Đã nhận" is money in hand from the ledger. The
 * gap between the first two is cancelled and unmarked sessions; the gap between
 * the second and third is pay you are still owed.
 */
export function FinanceSummaryCards({
  summary,
  earnings,
  previous,
  previousEarnings,
  periodLabel,
}: FinanceSummaryCardsProps) {
  const unmarked = earnings.sessionCount - earnings.doneSessionCount;
  const delta = (current: number, before: number | undefined) =>
    before === undefined ? null : compareAmounts(current, before);

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      <Card
        label="Dự kiến từ lịch"
        value={formatVnd(summary.expectedIncome)}
        hint={
          earnings.cancelledSessionCount > 0
            ? `${earnings.sessionCount} buổi · ${earnings.cancelledSessionCount} nghỉ`
            : `${earnings.sessionCount} buổi làm việc`
        }
        icon="fa-calendar-check"
        tone="indigo"
        delta={delta(summary.expectedIncome, previous?.expectedIncome)}
        comparisonLabel={periodLabel}
      />
      <Card
        label="Đã dạy"
        value={formatVnd(earnings.actualTotal)}
        hint={
          unmarked > 0 ? `${earnings.doneSessionCount} xong · ${unmarked} chưa đánh dấu` : `${earnings.doneSessionCount} buổi đã xong`
        }
        icon="fa-circle-check"
        tone="emerald"
        delta={delta(earnings.actualTotal, previousEarnings?.actualTotal)}
        comparisonLabel={periodLabel}
      />
      <Card
        label="Đã nhận"
        value={formatVnd(summary.receivedIncome)}
        hint="Tiền thực tế đã vào túi"
        icon="fa-hand-holding-dollar"
        tone="slate"
        delta={delta(summary.receivedIncome, previous?.receivedIncome)}
        comparisonLabel={periodLabel}
      />
      <Card
        label="Chờ nhận"
        value={formatVnd(summary.pendingIncome)}
        hint="Đã chốt nhưng chưa được trả"
        icon="fa-hourglass-half"
        tone="amber"
      />
      <Card
        label="Chi tiêu"
        value={formatVnd(summary.expense)}
        hint={summary.expenseCount > 0 ? `${summary.expenseCount} khoản chi` : 'Chưa ghi khoản nào'}
        icon="fa-cart-shopping"
        tone="rose"
        delta={delta(summary.expense, previous?.expense)}
        higherIsBetter={false}
        comparisonLabel={periodLabel}
      />
      <Card
        label="Còn lại"
        value={formatVnd(summary.net)}
        hint={
          summary.savingsRatePercent !== null
            ? `Giữ lại ${summary.savingsRatePercent}% tiền đã nhận`
            : 'Đã nhận trừ chi tiêu'
        }
        icon="fa-wallet"
        tone={summary.net >= 0 ? 'slate' : 'rose'}
        delta={delta(summary.net, previous?.net)}
        comparisonLabel={periodLabel}
      />
    </div>
  );
}
