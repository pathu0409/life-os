import { useEffect, useRef, useState } from 'react';
import type { HomeworkBook, HomeworkStatus } from '@life-os/core';
import { HOMEWORK_STATUS_LABEL, HOMEWORK_STATUSES, homeworkCellSummary, homeworkParts, homeworkStatus } from '@life-os/core';
import { cellLabel, cellStyle, STATUS_DOT } from './statusStyle';

interface CellPickerProps {
  book: HomeworkBook;
  studentId: string;
  studentName: string;
  number: number;
  /** The class has not reached this homework's session yet: shown, but not clickable. */
  locked?: boolean;
  onSet: (part: 1 | 2, status: HomeworkStatus) => void;
}

const POPOVER_WIDTH = 232;

/**
 * One cell of the grid. It shows the homework's state in one chip and, on a
 * click, opens a list of the four states to choose from — one list for each
 * piece of work when the homework has two. The list is positioned against the
 * viewport rather than the cell, because the grid scrolls sideways and would
 * clip anything drawn inside it.
 */
export function CellPicker({ book, studentId, studentName, number, locked = false, onSet }: CellPickerProps) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const parts = homeworkParts(book, number);
  const summary = homeworkCellSummary(book, studentId, number);
  const open = pos !== null && !locked;

  useEffect(() => {
    if (!open) return;
    const close = () => setPos(null);
    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (popoverRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      close();
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') close();
    }
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open]);

  function toggle() {
    const button = buttonRef.current;
    if (open || !button) {
      setPos(null);
      return;
    }
    const rect = button.getBoundingClientRect();
    const height = parts === 2 ? 330 : 190;
    // Opens downward unless that would run off the screen.
    const top = rect.bottom + 6 + height > window.innerHeight ? Math.max(8, rect.top - 6 - height) : rect.bottom + 6;
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - POPOVER_WIDTH / 2), window.innerWidth - POPOVER_WIDTH - 8);
    setPos({ top, left });
  }

  function choose(part: 1 | 2, status: HomeworkStatus) {
    onSet(part, status);
    if (parts === 1) setPos(null);
  }

  // Nothing was marked before the session: a plain placeholder. A mark made earlier stays visible, faded.
  if (locked) {
    const marked = summary.status !== 'missing';
    return (
      <div
        title={`Chưa tới buổi ${number} — mở khi lớp học xong buổi này`}
        className={`w-full px-2 py-1 rounded-md border text-[11px] font-bold whitespace-nowrap cursor-not-allowed select-none ${
          marked
            ? `opacity-50 ${cellStyle(summary)}`
            : 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500'
        }`}
      >
        {marked ? (
          cellLabel(summary.status, summary.count, summary.parts)
        ) : (
          <>
            <i className="fa-solid fa-lock text-[9px] mr-1" />
            Chưa tới buổi
          </>
        )}
      </div>
    );
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-haspopup="true"
        aria-expanded={open}
        title={`${studentName} · Bài ${number} — bấm để chọn`}
        className={`w-full px-2 py-1 rounded-md border text-[11px] font-bold whitespace-nowrap transition-colors ${cellStyle(summary)}`}
      >
        {cellLabel(summary.status, summary.count, summary.parts)}
      </button>

      {pos && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={`Bài ${number} của ${studentName}`}
          style={{ top: pos.top, left: pos.left, width: POPOVER_WIDTH }}
          className="fixed z-50 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-[0_8px_30px_rgba(15,23,42,0.18)] p-2 text-left"
        >
          <p className="px-2 pt-1 pb-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
            {studentName} · Bài {number}
          </p>
          {([1, 2] as const).slice(0, parts).map((part) => {
            const current = homeworkStatus(book, studentId, number, part);
            return (
              <div key={part} role="radiogroup" aria-label={parts === 2 ? `Bài tập ${part}` : 'Trạng thái'} className="pb-1">
                {parts === 2 && (
                  <p className="px-2 pt-1.5 pb-1 text-xs font-extrabold text-slate-800 dark:text-slate-100 border-t border-slate-100 dark:border-slate-800 first:border-t-0">
                    Bài tập {part}
                  </p>
                )}
                {HOMEWORK_STATUSES.map((status) => {
                  const selected = current === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => choose(part, status)}
                      className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        selected
                          ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-800 dark:text-indigo-200'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${STATUS_DOT[status]}`} />
                      <span className="flex-1 text-left">{HOMEWORK_STATUS_LABEL[status]}</span>
                      {selected && <i className="fa-solid fa-check text-[10px]" />}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
