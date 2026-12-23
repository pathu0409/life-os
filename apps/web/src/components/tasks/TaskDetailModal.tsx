import { useEffect, useState } from 'react';
import type { Task } from '@life-os/core';
import { describeRecurrence, formatVietnameseDate, MILESTONE_LABEL, milestoneTitle } from '@life-os/core';
import { Modal } from '../ui/Modal';
import { categoryCardAppearance } from '../../lib/categoryColor';
import { formatVnd } from '../../lib/money';
import { presentTask, type CalendarLookups } from '../../lib/taskPresentation';

interface TaskDetailModalProps {
  open: boolean;
  onClose: () => void;
  task: Task | null;
  dateStr: string | null;
  lookups: CalendarLookups;
  /** Masks the "Thu nhập" line — for a screen someone else can see. */
  hideEarnings: boolean;
  onEdit: () => void;
  onDuplicate: () => void;
  /** Ticks one of the class's chores for this session. Absent while nobody is signed in. */
  onToggleChecklistItem: (taskId: string, dateStr: string, item: string, done: boolean) => void;
  /** Opens the course roster — for a recurring task, or any session of a class (a make-up belongs to its class's list too). */
  onOpenCourse: () => void;
}

interface DisplayState {
  task: Task;
  dateStr: string;
  presentation: ReturnType<typeof presentTask>;
}

export function TaskDetailModal({
  open,
  onClose,
  task,
  dateStr,
  lookups,
  hideEarnings,
  onEdit,
  onDuplicate,
  onToggleChecklistItem,
  onOpenCourse,
}: TaskDetailModalProps) {
  // Keep the last non-null task around so the modal has content to render
  // while it plays its closing transition (the parent clears `task` on close).
  const [cached, setCached] = useState<DisplayState | null>(null);

  useEffect(() => {
    if (task && dateStr) setCached({ task, dateStr, presentation: presentTask(task, lookups, dateStr) });
  }, [task, dateStr, lookups]);

  if (!cached) return null;

  const { task: displayTask, dateStr: displayDateStr, presentation } = cached;
  const appearance = categoryCardAppearance(presentation.colorSource);

  return (
    <Modal open={open} onClose={onClose} maxWidthClass="max-w-sm" zIndexClass="z-30">
      <div className="p-6 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="absolute right-4 top-4 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-all"
        >
          <i className="fa-solid fa-xmark text-lg" />
        </button>

        <div className="space-y-4">
          <div>
            <span
              className={`inline-block px-2 py-0.5 text-[9px] uppercase font-black tracking-widest rounded ${appearance.className}`}
              style={appearance.style}
            >
              {presentation.path || 'Chưa xếp danh mục'}
            </span>
            {presentation.session && (
              <span className="ml-1.5 inline-block px-2 py-0.5 text-[9px] uppercase font-black tracking-widest rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                {presentation.session}
              </span>
            )}
            {displayTask.isJudge && (
              <span className="ml-1.5 inline-block px-2 py-0.5 text-[9px] uppercase font-black tracking-widest rounded bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300">
                Judge
              </span>
            )}
            {displayTask.isMakeup && (
              <span className="ml-1.5 inline-block px-2 py-0.5 text-[9px] uppercase font-black tracking-widest rounded bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400">
                Dạy bù
              </span>
            )}
            {presentation.milestone && (
              <span
                className={`ml-1.5 inline-block px-2 py-0.5 text-[9px] uppercase font-black tracking-widest rounded ${
                  presentation.milestone === 'demo'
                    ? 'bg-rose-500 text-white'
                    : 'bg-amber-400 text-amber-950'
                }`}
                title={milestoneTitle(presentation.milestone, presentation.sessionNumber)}
              >
                {MILESTONE_LABEL[presentation.milestone]}
              </span>
            )}
            <h4 className="text-base font-extrabold text-slate-900 dark:text-slate-100 mt-2 tracking-tight">
              {displayTask.title}
            </h4>
            {displayTask.isRecurring && (
              <div className="flex items-center space-x-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/30 px-2 py-0.5 rounded-md mt-1 w-fit">
                <i className="fa-solid fa-arrows-rotate" style={{ animationDuration: '4s' }} />
                <span>{describeRecurrence(displayTask)}</span>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
            <p className="flex items-center space-x-2">
              <i className="fa-regular fa-calendar text-slate-400 dark:text-slate-500" />
              <span>
                <b>Ngày:</b> {formatVietnameseDate(new Date(displayDateStr))}
              </span>
            </p>
            <p className="flex items-center space-x-2">
              <i className="fa-regular fa-clock text-slate-400 dark:text-slate-500" />
              <span>
                <b>Khung giờ:</b> {displayTask.startTime} - {displayTask.endTime}
              </span>
            </p>
            {presentation.earning !== null && !hideEarnings && (
              <p className="flex items-center space-x-2">
                <i className="fa-solid fa-coins text-slate-400 dark:text-slate-500" />
                <span>
                  <b>Thu nhập:</b>{' '}
                  {presentation.earning > 0 ? (
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {formatVnd(presentation.earning)}
                    </span>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400">Chưa nhập số tiền</span>
                  )}
                </span>
              </p>
            )}
          </div>

          {presentation.checklist.total > 0 && (
            <div
              className={`p-3 rounded-xl border text-xs ${
                presentation.checklist.hasOutstanding
                  ? 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30'
                  : 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
              }`}
            >
              <span className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  Việc của buổi này
                </span>
                <span
                  className={`text-[10px] font-black tabular-nums ${
                    presentation.checklist.hasOutstanding
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {presentation.checklist.doneCount}/{presentation.checklist.total}
                </span>
              </span>
              {/*
                Ticked right here rather than behind "Sửa": these are chores
                done *after* the session, one at a time, and a form that has to
                be opened and saved is a form that gets skipped — which is the
                whole thing this is meant to prevent.
              */}
              <ul className="space-y-1">
                {presentation.checklist.items.map((item) => (
                  <li key={item.text}>
                    <label className="flex items-center gap-2 cursor-pointer select-none group/item">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={(e) =>
                          onToggleChecklistItem(displayTask.id, displayDateStr, item.text, e.target.checked)
                        }
                        className="w-4 h-4 shrink-0 rounded border-slate-300 dark:border-slate-600 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                      />
                      <span
                        className={`text-xs font-semibold transition-colors ${
                          item.done
                            ? 'text-slate-400 dark:text-slate-500 line-through'
                            : 'text-slate-700 dark:text-slate-200 group-hover/item:text-emerald-700 dark:group-hover/item:text-emerald-400'
                        }`}
                      >
                        {item.text}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-xs">
            <span className="block text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1">
              Ghi chú & mô tả
            </span>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {displayTask.notes || 'Không có ghi chú thêm.'}
            </p>
          </div>

          {(displayTask.isRecurring || displayTask.jobId !== null) && (
            <button
              type="button"
              onClick={onOpenCourse}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10 transition-all text-left"
            >
              <span className="flex items-center gap-2 min-w-0">
                <i className="fa-solid fa-list-check text-indigo-500 text-xs shrink-0" />
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">
                  Xem danh sách buổi
                </span>
              </span>
              <i className="fa-solid fa-chevron-right text-[9px] text-slate-400 shrink-0" />
            </button>
          )}

          <div className="flex items-center justify-end space-x-2 pt-2">
            <button
              type="button"
              onClick={onDuplicate}
              className="px-3 py-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-semibold text-xs rounded-lg transition-all"
              title="Tạo một task mới sao chép từ task này"
            >
              <i className="fa-regular fa-copy mr-1" />
              Nhân bản
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="px-4 py-1.5 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 font-bold text-xs rounded-lg transition-all"
            >
              Sửa đổi
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-xs rounded-lg transition-all"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
