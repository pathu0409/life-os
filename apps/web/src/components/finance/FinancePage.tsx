import type { AnalyticsPeriodType, Transaction, TransactionInput } from '@life-os/core';
import {
  computeBudgetStatus,
  computeDailyFlow,
  computeEarningsSummary,
  computeFinanceSummary,
  formatDateYYYYMMDD,
  getPeriodRange,
  getPreviousPeriodRange,
  isWithinRange,
  totalBudget,
} from '@life-os/core';
import { useEffect, useMemo, useState } from 'react';
import { useAuthStore, useJobStore, useTaskStore, useTransactionStore } from '../../lib/stores';
import { useToastStore } from '../../lib/toastStore';
import { useMinuteTick } from '../../lib/useMinuteTick';
import { categoryDotColor } from '../../lib/categoryColor';
import { formatVnd } from '../../lib/money';
import { BudgetEditorModal } from './BudgetEditorModal';
import { BudgetPanel } from './BudgetPanel';
import { CashFlowChart } from './CashFlowChart';
import { FinanceSummaryCards } from './FinanceSummaryCards';
import { SettleModal } from './SettleModal';
import { TransactionFormModal } from './TransactionFormModal';
import { TransactionList } from './TransactionList';

const PERIOD_TABS: { key: AnalyticsPeriodType; label: string }[] = [
  { key: 'week', label: 'Tuần' },
  { key: 'month', label: 'Tháng' },
  { key: 'quarter', label: 'Quý' },
  { key: 'year', label: 'Năm' },
];

function formatPeriodLabel(periodType: AnalyticsPeriodType, reference: Date, range: { startDate: Date; endDate: Date }) {
  if (periodType === 'week') {
    return `${range.startDate.getDate()}/${range.startDate.getMonth() + 1} - ${range.endDate.getDate()}/${range.endDate.getMonth() + 1}/${range.endDate.getFullYear()}`;
  }
  if (periodType === 'month') return `Tháng ${reference.getMonth() + 1}/${reference.getFullYear()}`;
  if (periodType === 'quarter') return `Quý ${Math.floor(reference.getMonth() / 3) + 1} - ${reference.getFullYear()}`;
  return `Năm ${reference.getFullYear()}`;
}

/** Short name for the period one step back — what a "vs" chip is measured against. */
const PREVIOUS_LABEL: Record<AnalyticsPeriodType, string> = {
  week: 'tuần trước',
  month: 'tháng trước',
  quarter: 'quý trước',
  year: 'năm trước',
};

function shiftReference(periodType: AnalyticsPeriodType, reference: Date, direction: 1 | -1): Date {
  const d = new Date(reference);
  if (periodType === 'week') {
    d.setDate(d.getDate() + direction * 7);
    return d;
  }
  if (periodType === 'month') return new Date(d.getFullYear(), d.getMonth() + direction, 1);
  if (periodType === 'quarter') return new Date(d.getFullYear(), d.getMonth() + direction * 3, 1);
  return new Date(d.getFullYear() + direction, 0, 1);
}

/**
 * The money view: what the calendar earned, what was actually received, and
 * what was spent. Work income is derived from the schedule rather than typed
 * twice; only settlements and spending are stored rows.
 */
export function FinancePage() {
  const user = useAuthStore((s) => s.user);
  const updatePreferences = useAuthStore((s) => s.updatePreferences);
  const weekStartsOn: 0 | 1 = user?.user_metadata?.week_starts_on === 0 ? 0 : 1;
  // Budgets ride in user metadata rather than a table of their own: it is a
  // handful of numbers per account, and it needs no migration.
  const budgets = useMemo<Record<string, number>>(() => {
    const raw = user?.user_metadata?.expense_budgets;
    if (!raw || typeof raw !== 'object') return {};
    const parsed: Record<string, number> = {};
    for (const [category, limit] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof limit === 'number' && Number.isFinite(limit) && limit > 0) parsed[category] = limit;
    }
    return parsed;
  }, [user]);

  const tasks = useTaskStore((s) => s.tasks);
  const jobs = useJobStore((s) => s.jobs);
  const activities = useJobStore((s) => s.activities);
  const loadJobs = useJobStore((s) => s.load);

  const transactions = useTransactionStore((s) => s.transactions);
  const loadTransactions = useTransactionStore((s) => s.load);
  const saveTransaction = useTransactionStore((s) => s.save);
  const removeTransaction = useTransactionStore((s) => s.remove);
  const setReceived = useTransactionStore((s) => s.setReceived);

  const showToast = useToastStore((s) => s.show);
  const tick = useMinuteTick();

  const [periodType, setPeriodType] = useState<AnalyticsPeriodType>('month');
  const [reference, setReference] = useState(() => new Date());
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [settleOpen, setSettleOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    loadTransactions(user.id);
    loadJobs(user.id);
  }, [user, loadTransactions, loadJobs]);

  const range = useMemo(
    () => getPeriodRange(periodType, reference, weekStartsOn),
    [periodType, reference, weekStartsOn]
  );
  const earnings = useMemo(
    () => {
      // Reading `tick` re-derives who is done as the clock moves.
      void tick;
      return computeEarningsSummary(tasks, jobs, activities, range);
    },
    [tasks, jobs, activities, range, tick]
  );
  const summary = useMemo(
    () => computeFinanceSummary(transactions, earnings, range),
    [transactions, earnings, range]
  );
  const periodTransactions = useMemo(
    () => transactions.filter((t) => isWithinRange(t.occurredOn, range)),
    [transactions, range]
  );
  const jobsById = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);

  // The same period one step back, so every headline figure can say whether it
  // moved. Computed from the same pure functions, so the two are comparable.
  const previousRange = useMemo(
    () => getPreviousPeriodRange(periodType, reference, weekStartsOn),
    [periodType, reference, weekStartsOn]
  );
  const previousEarnings = useMemo(
    () => computeEarningsSummary(tasks, jobs, activities, previousRange),
    [tasks, jobs, activities, previousRange]
  );
  const previousSummary = useMemo(
    () => computeFinanceSummary(transactions, previousEarnings, previousRange),
    [transactions, previousEarnings, previousRange]
  );

  const dailyFlow = useMemo(
    () => computeDailyFlow(transactions, earnings, range),
    [transactions, earnings, range]
  );

  const budgetRows = useMemo(
    () => computeBudgetStatus(summary.expenseByCategory, budgets),
    [summary.expenseByCategory, budgets]
  );
  const budgetLimit = useMemo(() => totalBudget(budgets), [budgets]);
  // Only spending in a budgeted bucket counts against the total limit, or an
  // unbudgeted category would push the headline bar past 100% on its own.
  const budgetSpent = budgetRows.reduce((sum, row) => sum + (row.limit > 0 ? row.spent : 0), 0);
  const usedExpenseCategories = useMemo(
    () => Array.from(new Set(transactions.filter((t) => t.kind === 'expense' && t.category).map((t) => t.category!))),
    [transactions]
  );

  const periodLabel = formatPeriodLabel(periodType, reference, range);

  async function handleSave(input: TransactionInput) {
    if (!user) return;
    try {
      await saveTransaction(user.id, input);
      showToast(input.id ? 'Đã cập nhật giao dịch.' : 'Đã thêm giao dịch.', 'emerald');
    } catch (err) {
      showToast(`Lưu thất bại: ${(err as Error).message}`, 'rose');
    }
  }

  async function handleDelete(transaction: Transaction) {
    if (!user) return;
    try {
      await removeTransaction(user.id, transaction.id);
      showToast('Đã xoá giao dịch.', 'rose');
    } catch (err) {
      showToast(`Xoá thất bại: ${(err as Error).message}`, 'rose');
    }
  }

  async function handleToggleReceived(transaction: Transaction) {
    if (!user) return;
    try {
      await setReceived(user.id, transaction.id, !transaction.isReceived);
      showToast(transaction.isReceived ? 'Đã chuyển về chờ nhận.' : 'Đã đánh dấu nhận được tiền.', 'emerald');
    } catch (err) {
      showToast(`Cập nhật thất bại: ${(err as Error).message}`, 'rose');
    }
  }

  async function handleSaveBudgets(next: Record<string, number>) {
    if (!user) return;
    try {
      await updatePreferences({ expense_budgets: next });
      showToast('Đã lưu hạn mức chi tiêu.', 'emerald');
    } catch (err) {
      showToast(`Lưu hạn mức thất bại: ${(err as Error).message}`, 'rose');
      // Rethrown so the dialog stays open on failure instead of closing as if it saved.
      throw err;
    }
  }

  async function handleSettle(input: TransactionInput) {
    if (!user) return;
    try {
      await saveTransaction(user.id, input);
      showToast(`Đã chốt ${formatVnd(input.amount)} vào sổ — đang chờ nhận.`, 'emerald');
    } catch (err) {
      showToast(`Chốt lương thất bại: ${(err as Error).message}`, 'rose');
    }
  }

  return (
    <>
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className="surface-1 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
          <div className="seg-track flex bg-slate-200/60 dark:bg-slate-900 p-1 rounded-xl shrink-0 self-start">
            {PERIOD_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPeriodType(tab.key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  periodType === tab.key
                    ? 'seg-on bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 justify-between md:justify-end w-full">
            <button
              type="button"
              onClick={() => setReference((d) => shiftReference(periodType, d, -1))}
              className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-300 btn-soft"
              title="Kỳ trước"
            >
              <i className="fa-solid fa-chevron-left text-xs" />
            </button>
            <span className="text-sm font-bold text-slate-800 dark:text-slate-100 tracking-tight text-center min-w-[150px]">
              {periodLabel}
            </span>
            <button
              type="button"
              onClick={() => setReference((d) => shiftReference(periodType, d, 1))}
              className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-300 btn-soft"
              title="Kỳ sau"
            >
              <i className="fa-solid fa-chevron-right text-xs" />
            </button>
          </div>
        </div>

        <FinanceSummaryCards
          summary={summary}
          earnings={earnings}
          previous={previousSummary}
          previousEarnings={previousEarnings}
          periodLabel={PREVIOUS_LABEL[periodType]}
        />

        {earnings.unpricedSessionCount > 0 && (
          <p className="flex items-start gap-2 text-[11px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-3 py-2.5 rounded-xl">
            <i className="fa-solid fa-circle-exclamation mt-0.5 shrink-0" />
            Có {earnings.unpricedSessionCount} buổi chưa nhập số tiền — mở buổi đó trên lịch và điền &quot;Thu nhập buổi
            này&quot; để tính đúng.
          </p>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <CashFlowChart flow={dailyFlow} />

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider">
                  Sổ giao dịch
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSettleOpen(true)}
                    disabled={jobs.length === 0}
                    className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 border border-emerald-100 dark:border-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed text-emerald-700 dark:text-emerald-400 rounded-lg text-[11px] font-bold transition-all"
                    title={jobs.length === 0 ? 'Cần khai báo mục có lương trước' : 'Chốt lương kỳ này'}
                  >
                    <i className="fa-solid fa-file-invoice-dollar mr-1.5" />
                    Chốt lương
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(null);
                      setFormOpen(true);
                    }}
                    className="px-3 py-1.5 btn-brand rounded-lg text-[11px] font-bold transition-all"
                  >
                    <i className="fa-solid fa-plus mr-1.5" />
                    Thêm giao dịch
                  </button>
                </div>
              </div>
              <TransactionList
                transactions={periodTransactions}
                jobsById={jobsById}
                onEdit={(transaction) => {
                  setEditing(transaction);
                  setFormOpen(true);
                }}
                onDelete={handleDelete}
                onToggleReceived={handleToggleReceived}
              />
            </section>
          </div>

          <div className="space-y-6">
            <BudgetPanel
              rows={budgetRows.filter((row) => row.limit > 0)}
              totalLimit={budgetLimit}
              totalSpent={budgetSpent}
              isMonthPeriod={periodType === 'month'}
              onEdit={() => setBudgetOpen(true)}
            />

            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 surface-2">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider pb-2 border-b border-slate-100 dark:border-slate-800">
                Thu nhập theo mục
              </h3>
              {earnings.byJob.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-500 py-6 text-center">
                  Kỳ này chưa có buổi làm việc có lương nào.
                </p>
              ) : (
                <ul className="space-y-3 mt-3">
                  {earnings.byJob.map((stat) => {
                    const job = jobsById.get(stat.jobId);
                    const percent = earnings.total > 0 ? Math.round((stat.amount / earnings.total) * 100) : 0;
                    return (
                      <li key={stat.jobId}>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: categoryDotColor(job) }}
                            />
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
                              {job?.name ?? 'Không rõ'}
                            </span>
                          </span>
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                            {formatVnd(stat.amount)}
                          </span>
                        </div>
                        <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="meter-fill h-full rounded-full"
                            style={{ width: `${percent}%`, backgroundColor: categoryDotColor(job) }}
                          />
                        </div>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                          {stat.sessionCount} buổi · {(stat.minutes / 60).toFixed(1)} giờ · {percent}%
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 surface-2">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider pb-2 border-b border-slate-100 dark:border-slate-800">
                Chi tiêu theo hạng mục
              </h3>
              {summary.expenseByCategory.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-500 py-6 text-center">
                  Kỳ này chưa ghi khoản chi nào.
                </p>
              ) : (
                <ul className="space-y-2.5 mt-3">
                  {summary.expenseByCategory.map((entry) => {
                    const percent = summary.expense > 0 ? Math.round((entry.amount / summary.expense) * 100) : 0;
                    return (
                      <li key={entry.category} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-slate-600 dark:text-slate-400 truncate">
                            {entry.category}
                            <span className="text-[10px] text-slate-400 dark:text-slate-500"> · {entry.count} khoản</span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                              {percent}%
                            </span>
                            <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                              {formatVnd(entry.amount)}
                            </span>
                          </span>
                        </div>
                        <div className="h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div className="meter-fill h-full rounded-full bg-rose-400" style={{ width: `${percent}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      </main>

      <TransactionFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        editing={editing}
        jobs={jobs}
        onSave={handleSave}
      />

      <BudgetEditorModal
        open={budgetOpen}
        onClose={() => setBudgetOpen(false)}
        budgets={budgets}
        usedCategories={usedExpenseCategories}
        onSave={handleSaveBudgets}
      />

      <SettleModal
        open={settleOpen}
        onClose={() => setSettleOpen(false)}
        jobs={jobs}
        earnings={earnings}
        periodLabel={`${periodLabel} · ${formatDateYYYYMMDD(range.startDate)} → ${formatDateYYYYMMDD(range.endDate)}`}
        onSettle={handleSettle}
      />
    </>
  );
}
