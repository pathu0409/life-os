import type { Job, Transaction } from '@life-os/core';
import { isSettlement, parseLocalDate } from '@life-os/core';
import { formatVnd } from '../../lib/money';

interface TransactionListProps {
  transactions: Transaction[];
  jobsById: Map<string, Job>;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
  onToggleReceived: (transaction: Transaction) => void;
}

function shortDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

/** The ledger itself: every hand-entered row plus the settlement rows, newest first. */
export function TransactionList({
  transactions,
  jobsById,
  onEdit,
  onDelete,
  onToggleReceived,
}: TransactionListProps) {
  if (transactions.length === 0) {
    return (
      <div className="border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-12 text-center">
        <i className="fa-regular fa-rectangle-list text-3xl text-slate-300 dark:text-slate-600" />
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-3">Chưa có giao dịch nào trong kỳ này.</p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-white dark:bg-slate-900">
      {transactions.map((transaction) => {
        const income = transaction.kind === 'income';
        const settlement = isSettlement(transaction);
        const job = transaction.jobId ? jobsById.get(transaction.jobId) : undefined;

        return (
          <li key={transaction.id} className="flex items-center gap-3 px-4 py-3 group">
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                income
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400'
              }`}
            >
              <i className={`fa-solid ${income ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'} text-xs`} />
            </span>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                {settlement && job ? `Lương ${job.name}` : transaction.category || (income ? 'Thu nhập khác' : 'Chi tiêu')}
                {settlement && !transaction.isReceived && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400">
                    Chờ nhận
                  </span>
                )}
              </p>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                {shortDate(transaction.occurredOn)}
                {settlement &&
                  transaction.periodStart &&
                  transaction.periodEnd &&
                  ` · kỳ ${shortDate(transaction.periodStart)}–${shortDate(transaction.periodEnd)}`}
                {transaction.note && ` · ${transaction.note}`}
              </p>
            </div>

            <span
              className={`text-sm font-extrabold tabular-nums shrink-0 ${
                income ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {income ? '+' : '−'}
              {formatVnd(transaction.amount)}
            </span>

            <span className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              {settlement && (
                <button
                  type="button"
                  onClick={() => onToggleReceived(transaction)}
                  title={transaction.isReceived ? 'Đánh dấu chưa nhận' : 'Đánh dấu đã nhận'}
                  className={`w-7 h-7 flex items-center justify-center rounded-lg transition-colors ${
                    transaction.isReceived
                      ? 'text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-500/10'
                      : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <i className={`fa-solid ${transaction.isReceived ? 'fa-circle-check' : 'fa-circle'} text-xs`} />
                </button>
              )}
              <button
                type="button"
                onClick={() => onEdit(transaction)}
                title="Sửa"
                className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <i className="fa-solid fa-pen-to-square text-xs" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(transaction)}
                title="Xoá"
                className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
              >
                <i className="fa-regular fa-trash-can text-xs" />
              </button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
