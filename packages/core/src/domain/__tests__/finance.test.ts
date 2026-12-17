import { describe, expect, it } from 'vitest';
import type { Transaction } from '../../types';
import type { EarningsSummary } from '../earnings';
import {
  compareAmounts,
  computeBudgetStatus,
  computeDailyFlow,
  computeFinanceSummary,
  isSettlement,
  totalBudget,
} from '../finance';

const range = { startDate: new Date(2026, 6, 1), endDate: new Date(2026, 6, 31) };

function makeTransaction(overrides: Partial<Transaction>): Transaction {
  return {
    id: 'tx1',
    userId: 'u1',
    kind: 'expense',
    amount: 100_000,
    occurredOn: '2026-07-15',
    category: null,
    note: null,
    jobId: null,
    periodStart: null,
    periodEnd: null,
    isReceived: true,
    ...overrides,
  };
}

function makeEarnings(total: number): EarningsSummary {
  return {
    range,
    total,
    actualTotal: total,
    sessionCount: 0,
    doneSessionCount: 0,
    cancelledSessionCount: 0,
    minutes: 0,
    byJob: [],
    byDay: [],
    unpricedSessionCount: 0,
  };
}

describe('isSettlement', () => {
  it('is true for income tied to a pay period', () => {
    const tx = makeTransaction({ kind: 'income', periodStart: '2026-07-01', periodEnd: '2026-07-31' });
    expect(isSettlement(tx)).toBe(true);
  });

  it('is false for plain income', () => {
    expect(isSettlement(makeTransaction({ kind: 'income' }))).toBe(false);
  });
});

describe('computeFinanceSummary', () => {
  it('reports schedule value separately from settled rows, never summing them', () => {
    const settlement = makeTransaction({
      kind: 'income',
      amount: 8_000_000,
      periodStart: '2026-07-01',
      periodEnd: '2026-07-31',
      isReceived: true,
    });
    const summary = computeFinanceSummary([settlement], makeEarnings(8_000_000), range);

    expect(summary.expectedIncome).toBe(8_000_000);
    expect(summary.settledIncome).toBe(8_000_000);
    expect(summary.receivedIncome).toBe(8_000_000);
    // The projection is not added on top of the real row.
    expect(summary.net).toBe(8_000_000);
  });

  it('keeps a settled but unpaid period out of received income', () => {
    const settlement = makeTransaction({
      kind: 'income',
      amount: 5_000_000,
      periodStart: '2026-07-01',
      periodEnd: '2026-07-31',
      isReceived: false,
    });
    const summary = computeFinanceSummary([settlement], makeEarnings(0), range);

    expect(summary.settledIncome).toBe(5_000_000);
    expect(summary.pendingIncome).toBe(5_000_000);
    expect(summary.receivedIncome).toBe(0);
    expect(summary.net).toBe(0);
  });

  it('subtracts expenses from received income', () => {
    const income = makeTransaction({ kind: 'income', amount: 3_000_000, isReceived: true });
    const expense = makeTransaction({ kind: 'expense', amount: 1_200_000 });
    const summary = computeFinanceSummary([income, expense], makeEarnings(0), range);

    expect(summary.otherIncome).toBe(3_000_000);
    expect(summary.expense).toBe(1_200_000);
    expect(summary.net).toBe(1_800_000);
  });

  it('ignores rows dated outside the range', () => {
    const outside = makeTransaction({ amount: 999_000, occurredOn: '2026-08-02' });
    expect(computeFinanceSummary([outside], makeEarnings(0), range).expense).toBe(0);
  });

  it('groups expenses by category, largest first, defaulting blanks', () => {
    const summary = computeFinanceSummary(
      [
        makeTransaction({ id: 'a', amount: 200_000, category: 'Ăn uống' }),
        makeTransaction({ id: 'b', amount: 500_000, category: 'Xăng xe' }),
        makeTransaction({ id: 'c', amount: 100_000, category: '  ' }),
        makeTransaction({ id: 'd', amount: 300_000, category: 'Ăn uống' }),
      ],
      makeEarnings(0),
      range
    );

    expect(summary.expenseByCategory).toEqual([
      { category: 'Ăn uống', amount: 500_000, count: 2 },
      { category: 'Xăng xe', amount: 500_000, count: 1 },
      { category: 'Khác', amount: 100_000, count: 1 },
    ]);
    expect(summary.expenseCount).toBe(4);
  });

  it('reports the share of received income left over', () => {
    const income = makeTransaction({ kind: 'income', amount: 10_000_000, isReceived: true });
    const expense = makeTransaction({ id: 'e', kind: 'expense', amount: 4_000_000 });
    expect(computeFinanceSummary([income, expense], makeEarnings(0), range).savingsRatePercent).toBe(60);
  });

  it('goes negative on the savings rate when spending exceeds income', () => {
    const income = makeTransaction({ kind: 'income', amount: 1_000_000, isReceived: true });
    const expense = makeTransaction({ id: 'e', kind: 'expense', amount: 1_500_000 });
    expect(computeFinanceSummary([income, expense], makeEarnings(0), range).savingsRatePercent).toBe(-50);
  });

  it('has no savings rate when no money came in', () => {
    const expense = makeTransaction({ kind: 'expense', amount: 500_000 });
    expect(computeFinanceSummary([expense], makeEarnings(0), range).savingsRatePercent).toBeNull();
  });
});

describe('compareAmounts', () => {
  it('reports the rise and its percentage', () => {
    expect(compareAmounts(12_000_000, 10_000_000)).toEqual({ amount: 2_000_000, percent: 20, direction: 'up' });
  });

  it('reports a fall as a negative change', () => {
    expect(compareAmounts(8_000_000, 10_000_000)).toEqual({ amount: -2_000_000, percent: -20, direction: 'down' });
  });

  it('gives no percentage when the previous period was zero', () => {
    expect(compareAmounts(5_000_000, 0)).toEqual({ amount: 5_000_000, percent: null, direction: 'up' });
  });

  it('calls an unchanged figure flat', () => {
    expect(compareAmounts(1_000, 1_000).direction).toBe('flat');
  });
});

describe('computeDailyFlow', () => {
  const earnings = { ...makeEarnings(0), byDay: [
    { dateStr: '2026-07-01', amount: 500_000 },
    { dateStr: '2026-07-02', amount: 0 },
  ] };

  it('carries the calendar value through as that day income', () => {
    const flow = computeDailyFlow([], earnings, range);
    expect(flow.map((d) => d.income)).toEqual([500_000, 0]);
  });

  it('adds hand-entered income that the calendar does not know about', () => {
    const bonus = makeTransaction({ kind: 'income', amount: 200_000, occurredOn: '2026-07-02' });
    expect(computeDailyFlow([bonus], earnings, range)[1]!.income).toBe(200_000);
  });

  it('leaves a settlement out, since the calendar already counted that money', () => {
    const settlement = makeTransaction({
      kind: 'income',
      amount: 9_000_000,
      occurredOn: '2026-07-01',
      periodStart: '2026-07-01',
      periodEnd: '2026-07-31',
    });
    expect(computeDailyFlow([settlement], earnings, range)[0]!.income).toBe(500_000);
  });

  it('sums the day expenses', () => {
    const rows = [
      makeTransaction({ id: 'a', amount: 100_000, occurredOn: '2026-07-01' }),
      makeTransaction({ id: 'b', amount: 250_000, occurredOn: '2026-07-01' }),
    ];
    expect(computeDailyFlow(rows, earnings, range)[0]!.expense).toBe(350_000);
  });

  it('drops a transaction dated on a day the range does not cover', () => {
    const outside = makeTransaction({ amount: 999_000, occurredOn: '2026-07-20' });
    const flow = computeDailyFlow([outside], earnings, range);
    expect(flow.reduce((sum, d) => sum + d.expense, 0)).toBe(0);
  });
});

describe('computeBudgetStatus', () => {
  const spending = [
    { category: 'Ăn uống', amount: 3_500_000, count: 20 },
    { category: 'Xăng xe', amount: 400_000, count: 4 },
  ];

  it('flags a bucket spent past its limit', () => {
    const [first] = computeBudgetStatus(spending, { 'Ăn uống': 3_000_000, 'Xăng xe': 1_000_000 });
    expect(first).toEqual({
      category: 'Ăn uống',
      limit: 3_000_000,
      spent: 3_500_000,
      percent: 117,
      remaining: -500_000,
      isOver: true,
    });
  });

  it('keeps a budgeted bucket with no spending in the list', () => {
    const rows = computeBudgetStatus([], { 'Giải trí': 500_000 });
    expect(rows).toEqual([
      { category: 'Giải trí', limit: 500_000, spent: 0, percent: 0, remaining: 500_000, isOver: false },
    ]);
  });

  it('still lists spending that has no limit set', () => {
    const rows = computeBudgetStatus(spending, {});
    expect(rows.map((r) => r.category)).toEqual(['Ăn uống', 'Xăng xe']);
    expect(rows.every((r) => r.limit === 0 && !r.isOver)).toBe(true);
  });

  it('puts overspent buckets first, then budgeted ones, then the rest', () => {
    const rows = computeBudgetStatus(
      [
        { category: 'Ăn uống', amount: 3_500_000, count: 1 },
        { category: 'Xăng xe', amount: 100_000, count: 1 },
        { category: 'Mua sắm', amount: 900_000, count: 1 },
      ],
      { 'Ăn uống': 3_000_000, 'Xăng xe': 1_000_000 }
    );
    expect(rows.map((r) => r.category)).toEqual(['Ăn uống', 'Xăng xe', 'Mua sắm']);
  });

  it('ignores a bucket with neither a limit nor spending', () => {
    expect(computeBudgetStatus([], { 'Giải trí': 0 })).toEqual([]);
  });
});

describe('totalBudget', () => {
  it('sums the positive limits only', () => {
    expect(totalBudget({ a: 1_000_000, b: 2_000_000, c: 0 })).toBe(3_000_000);
  });
});
