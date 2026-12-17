import { useState } from 'react';
import type { HomeworkBook } from '@life-os/core';
import {
  homeworkNumbers,
  homeworkParts,
  MAX_HOMEWORK_COUNT,
  setHomeworkDisabled,
  setHomeworkParts,
  setHomeworkSkipped,
  setHomeworkTotal,
  submittedCount,
  tallyHomeworkNumber,
} from '@life-os/core';
import { ProgressBadge, ProgressBar } from './ProgressBadge';

interface AssignPanelProps {
  book: HomeworkBook;
  commit: (next: HomeworkBook) => void;
  onError: (message: string) => void;
  /** Homeworks past this number are still waiting for their session. */
  openUpTo: number;
}

/** One grid for header and rows, so every column lines up. */
const ROW = 'grid items-center gap-x-4 px-5 grid-cols-[3rem_9.5rem_1fr_4.5rem_6.5rem]';

/**
 * "Giao bài tập": say how many homeworks the class has, then drop the ones it
 * does not need. Too many is fixed either way — lower the total to cut the
 * tail, or "Bỏ" any single one and "Khôi phục" it later. A dropped homework
 * has no column in the grid, but whatever was marked on it is kept.
 */
export function AssignPanel({ book, commit, onError, openUpTo }: AssignPanelProps) {
  const assigned = homeworkNumbers(book);
  const dropped = book.skipped;
  const [draft, setDraft] = useState(String(book.count));
  const rows = Array.from({ length: book.count }, (_, i) => i + 1);

  function applyTotal() {
    const n = Number(draft);
    if (!Number.isInteger(n) || n < 1 || n > MAX_HOMEWORK_COUNT) {
      onError(`Nhập số bài từ 1 đến ${MAX_HOMEWORK_COUNT}.`);
      setDraft(String(book.count));
      return;
    }
    if (n === book.count) return;
    const next = setHomeworkTotal(book, n);
    commit(next);
    setDraft(String(next.count));
  }

  function drop(n: number, skip: boolean) {
    const next = setHomeworkSkipped(book, n, skip);
    if (next === book) {
      onError('Lớp cần có ít nhất một bài tập.');
      return;
    }
    commit(next);
  }

  const switchRow = (
    <label className="flex items-center gap-3 px-5 py-3.5 cursor-pointer border-b border-slate-200 dark:border-slate-800">
      <input
        type="checkbox"
        checked={!book.disabled}
        onChange={(e) => commit(setHomeworkDisabled(book, !e.target.checked))}
        className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-600 dark:bg-slate-900"
      />
      <span className="min-w-0">
        <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">Lớp này có bài tập về nhà</span>
        <span className="block text-xs text-slate-500 dark:text-slate-400">
          {book.disabled
            ? 'Đang tắt — lớp không có bài tập. Bật lại bất cứ lúc nào, dữ liệu đã chấm vẫn còn.'
            : 'Bỏ chọn nếu lớp này không giao bài tập.'}
        </span>
      </span>
    </label>
  );

  if (book.disabled) {
    return (
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        {switchRow}
      </section>
    );
  }

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.08),0_6px_16px_-4px_rgba(15,23,42,0.08)] overflow-hidden">
      {switchRow}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 bg-violet-50 dark:bg-violet-500/10">
        <label htmlFor="hw-total" className="text-sm font-bold text-slate-800 dark:text-slate-100">
          Tổng số bài
        </label>
        <input
          id="hw-total"
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_HOMEWORK_COUNT}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={applyTotal}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          className="w-20 px-3 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-slate-100 rounded-lg text-sm font-extrabold tabular-nums text-center outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <span className="text-xs text-slate-600 dark:text-slate-300">
          Điền số bài của lớp, bài nào không cần thì bấm “Bỏ”.
        </span>
        <span className="ml-auto text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
          {assigned.length} đang giao{dropped.length > 0 ? ` · ${dropped.length} đã bỏ` : ''}
        </span>
      </div>

      <div className={`${ROW} py-2 border-y border-slate-200 dark:border-slate-800 bg-violet-100/70 dark:bg-violet-500/15 text-[11px] font-bold uppercase tracking-wide text-violet-800 dark:text-violet-200`}>
        <span>Bài</span>
        <span>Số phần</span>
        <span>Tiến độ</span>
        <span className="text-right">Đã chấm</span>
        <span />
      </div>

      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((n) => {
          if (dropped.includes(n)) {
            return (
              <li key={n} className={`${ROW} py-2.5 bg-slate-50/60 dark:bg-slate-800/20`}>
                <span className="text-sm font-bold text-slate-400 dark:text-slate-500 line-through">{n}</span>
                <span className="col-span-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Đã bỏ · ô đã ghi vẫn được giữ
                </span>
                <button
                  type="button"
                  onClick={() => drop(n, false)}
                  className="justify-self-end inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 transition-colors"
                >
                  <i className="fa-solid fa-rotate-left text-[10px]" />
                  Khôi phục
                </button>
              </li>
            );
          }

          const parts = homeworkParts(book, n);
          const tally = tallyHomeworkNumber(book, n);
          const graded = tally.graded;
          const handedIn = submittedCount(tally);
          const cells = book.students.length * parts;
          return (
            <li key={n} className={`${ROW} py-2.5`}>
              <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{n}</span>
              {/* A radio group, not two tags: exactly one is always chosen. */}
              <div
                role="radiogroup"
                aria-label={`Số phần của bài ${n}`}
                className="flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5"
              >
                {([1, 2] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={parts === option}
                    onClick={() => commit(setHomeworkParts(book, n, option))}
                    className={`flex-1 py-1 rounded-md text-[11px] font-bold transition-colors ${
                      parts === option
                        ? 'bg-indigo-100 dark:bg-indigo-500/30 text-indigo-800 dark:text-indigo-100 ring-1 ring-indigo-300 dark:ring-indigo-400/50'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {option} bài
                  </button>
                ))}
              </div>
              {n > openUpTo ? (
                <span className="col-span-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500">
                  <i className="fa-solid fa-lock text-[10px]" />
                  Chưa tới buổi {n}
                </span>
              ) : (
                <>
                  <ProgressBar done={handedIn}total={book.students.length > 0 ? cells : 0} />
                  <span className="text-right">
                    <ProgressBadge done={graded} total={book.students.length > 0 ? cells : 0} />
                  </span>
                </>
              )}
              <button
                type="button"
                onClick={() => drop(n, true)}
                className="justify-self-end inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                title="Bỏ bài này (các ô đã ghi được giữ lại)"
              >
                <i className="fa-solid fa-ban text-[10px]" />
                Bỏ
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
