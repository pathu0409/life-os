import type { DateRange, Transaction } from '../types';
import { formatDateYYYYMMDD } from './dateUtils';
import type { EarningsSummary } from './earnings';

/** A settlement row is an income entry tied to a job pay period; plain income has no period. */
export function isSettlement(transaction: Transaction): boolean {
  return transaction.kind === 'income' && transaction.periodStart !== null && transaction.periodEnd !== null;
}

export function isWithinRange(dateStr: string, range: DateRange): boolean {
  return dateStr >= formatDateYYYYMMDD(range.startDate) && dateStr <= formatDateYYYYMMDD(range.endDate);
}

export interface CategoryTotal {
  category: string;
  amount: number;
  /** How many separate rows make up `amount` — "23 khoản" reads differently from one big one. */
  count: number;
}

export interface FinanceSummary {
  range: DateRange;
  /**
   * What the calendar says the period is worth. This is a projection, not
   * money in hand — it is reported alongside settled figures rather than added
   * to them, so a settled period is never counted twice.
   */
  expectedIncome: number;
  /** Total of settlement rows dated in the range, paid or not. */
  settledIncome: number;
  /** Income actually marked as received (settlements and other income alike). */
  receivedIncome: number;
  /** Settled but still awaiting payment. */
  pendingIncome: number;
  /** Income entered by hand that is not a job settlement. */
  otherIncome: number;
  expense: number;
  /** Received income minus expenses — the only figure that reflects real cash. */
  net: number;
  /**
   * Share of received income still left after spending, 0–100 (negative when
   * overspent). Null when nothing came in, because a ratio against zero says
   * nothing.
   */
  savingsRatePercent: number | null;
  expenseByCategory: CategoryTotal[];
  expenseCount: number;
}

const UNCATEGORIZED = 'Khác';

/**
 * Combines the computed value of the schedule with the hand-kept ledger.
 *
 * The two are deliberately kept as separate lines: `expectedIncome` comes from
 * expanding the calendar, while `settledIncome`/`receivedIncome` come from real
 * rows. Summing them would double-count a period that has been settled, so
 * `net` is built only from money that actually moved.
 */
export function computeFinanceSummary(
  transactions: Transaction[],
  earnings: EarningsSummary,
  range: DateRange
): FinanceSummary {
  let settledIncome = 0;
  let receivedIncome = 0;
  let pendingIncome = 0;
  let otherIncome = 0;
  let expense = 0;
  let expenseCount = 0;
  const expenseByCategory = new Map<string, CategoryTotal>();

  for (const transaction of transactions) {
    if (!isWithinRange(transaction.occurredOn, range)) continue;

    if (transaction.kind === 'expense') {
      expense += transaction.amount;
      expenseCount += 1;
      const key = transaction.category?.trim() || UNCATEGORIZED;
      const bucket = expenseByCategory.get(key);
      if (bucket) {
        bucket.amount += transaction.amount;
        bucket.count += 1;
      } else {
        expenseByCategory.set(key, { category: key, amount: transaction.amount, count: 1 });
      }
      continue;
    }

    if (isSettlement(transaction)) {
      settledIncome += transaction.amount;
      if (transaction.isReceived) receivedIncome += transaction.amount;
      else pendingIncome += transaction.amount;
    } else {
      otherIncome += transaction.amount;
      if (transaction.isReceived) receivedIncome += transaction.amount;
    }
  }

  return {
    range,
    expectedIncome: earnings.total,
    settledIncome,
    receivedIncome,
    pendingIncome,
    otherIncome,
    expense,
    net: receivedIncome - expense,
    savingsRatePercent: receivedIncome > 0 ? Math.round(((receivedIncome - expense) / receivedIncome) * 100) : null,
    expenseByCategory: Array.from(expenseByCategory.values()).sort((a, b) => b.amount - a.amount),
    expenseCount,
  };
}

/** A figure against the same figure one period earlier. */
export interface FinanceDelta {
  amount: number;
  /**
   * Percent change. Null when the previous period was zero — "up from nothing"
   * has no ratio, and rendering ∞% or 100% would both be lies.
   */
  percent: number | null;
  direction: 'up' | 'down' | 'flat';
}

/** Compares one period's figure with the previous period's. */
export function compareAmounts(current: number, previous: number): FinanceDelta {
  const amount = current - previous;
  return {
    amount,
    percent: previous !== 0 ? Math.round((amount / Math.abs(previous)) * 100) : null,
    direction: amount > 0 ? 'up' : amount < 0 ? 'down' : 'flat',
  };
}

/** Money in and money out for a single day, for the cash-flow chart. */
export interface DailyFlow {
  dateStr: string;
  income: number;
  expense: number;
}

/**
 * Day-by-day income against spending across the period.
 *
 * Income is what the calendar is worth that day plus any hand-entered income
 * that is not a settlement — a settlement only converts money the calendar has
 * already counted, so including it would draw the same earnings twice.
 */
export function computeDailyFlow(
  transactions: Transaction[],
  earnings: EarningsSummary,
  range: DateRange
): DailyFlow[] {
  const byDate = new Map<string, DailyFlow>(
    earnings.byDay.map((entry) => [entry.dateStr, { dateStr: entry.dateStr, income: entry.amount, expense: 0 }])
  );

  for (const transaction of transactions) {
    if (!isWithinRange(transaction.occurredOn, range)) continue;
    const day = byDate.get(transaction.occurredOn);
    if (!day) continue;
    if (transaction.kind === 'expense') day.expense += transaction.amount;
    else if (!isSettlement(transaction)) day.income += transaction.amount;
  }

  return Array.from(byDate.values());
}

/** One spending bucket measured against its monthly limit. */
export interface BudgetStatus {
  category: string;
  limit: number;
  spent: number;
  /** Share of the limit used. Not clamped, so 130% reads as overspent rather than "full". */
  percent: number;
  /** Negative once the limit is passed — that is the overspend. */
  remaining: number;
  isOver: boolean;
}

/**
 * Spending against the limits the user set, for every bucket that has a limit
 * or saw spending.
 *
 * A bucket with a limit and no spending still appears (that is the whole point
 * of a budget), and one spent against with no limit appears with `limit: 0` so
 * it cannot quietly escape the list.
 */
export function computeBudgetStatus(
  expenseByCategory: CategoryTotal[],
  budgets: Record<string, number>
): BudgetStatus[] {
  const spentByCategory = new Map(expenseByCategory.map((entry) => [entry.category, entry.amount]));
  const categories = new Set([...Object.keys(budgets), ...spentByCategory.keys()]);

  return Array.from(categories)
    .map((category) => {
      const limit = budgets[category] ?? 0;
      const spent = spentByCategory.get(category) ?? 0;
      return {
        category,
        limit,
        spent,
        percent: limit > 0 ? Math.round((spent / limit) * 100) : 0,
        remaining: limit - spent,
        isOver: limit > 0 && spent > limit,
      };
    })
    .filter((entry) => entry.limit > 0 || entry.spent > 0)
    .sort((a, b) => {
      // Anything over its limit needs to be seen first, then the fullest buckets.
      if (a.isOver !== b.isOver) return a.isOver ? -1 : 1;
      if (a.limit > 0 !== b.limit > 0) return a.limit > 0 ? -1 : 1;
      return b.percent - a.percent || b.spent - a.spent;
    });
}

/** Totals across every bucket that has a limit — the headline of the budget panel. */
export function totalBudget(budgets: Record<string, number>): number {
  return Object.values(budgets).reduce((sum, limit) => sum + (limit > 0 ? limit : 0), 0);
}

/** Default expense buckets offered in the ledger form; free text is still allowed. */
export const DEFAULT_EXPENSE_CATEGORIES = [
  'Ăn uống',
  'Xăng xe',
  'Nhà cửa',
  'Hoá đơn',
  'Mua sắm',
  'Sức khoẻ',
  'Giáo dục',
  'Giải trí',
  'Khác',
];
