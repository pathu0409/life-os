import { Modal } from '../ui/Modal';
import type { CalendarDragKind } from '../calendar/useCalendarDrag';

interface DragConfirmModalProps {
  open: boolean;
  onClose: () => void;
  taskTitle: string;
  kind: CalendarDragKind;
  /** Where the task sits now, e.g. "Thứ Hai 20/7 · 08:00 - 09:30". */
  fromLabel: string;
  /** Where the drag would put it. */
  toLabel: string;
  onConfirm: () => void;
}

/**
 * Confirms a drag on a one-off task.
 *
 * A recurring task gets `EditScopeModal` instead, because there the question is
 * *which occurrences* rather than *whether*. For a single task there is no
 * scope to choose, but the change is still immediate and had no way back — so
 * it is put in front of the user before it lands.
 */
export function DragConfirmModal({
  open,
  onClose,
  taskTitle,
  kind,
  fromLabel,
  toLabel,
  onConfirm,
}: DragConfirmModalProps) {
  const isResize = kind === 'resize';

  return (
    <Modal open={open} onClose={onClose} maxWidthClass="max-w-sm" zIndexClass="z-50">
      <div className="p-6">
        <div className="w-12 h-12 bg-indigo-50 dark:bg-indigo-500/10 rounded-full flex items-center justify-center text-indigo-500 text-xl mb-4">
          <i className={`fa-solid ${isResize ? 'fa-up-down' : 'fa-arrows-up-down-left-right'}`} />
        </div>
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-2">
          {isResize ? 'Đổi thời lượng task?' : 'Dời task?'}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
          <b className="text-indigo-600 dark:text-indigo-400">&quot;{taskTitle}&quot;</b> sẽ được cập nhật.
        </p>

        <div className="space-y-1.5 mb-5">
          <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-lg">
            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase w-10 shrink-0">Từ</span>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 line-through truncate">
              {fromLabel}
            </span>
          </div>
          <div className="flex items-center gap-2 px-3 py-2 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/30 rounded-lg">
            <span className="text-[10px] font-bold text-indigo-400 dark:text-indigo-500 uppercase w-10 shrink-0">
              Thành
            </span>
            <span className="text-[11px] font-bold text-indigo-800 dark:text-indigo-300 truncate">{toLabel}</span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-xs font-bold transition-all"
          >
            Huỷ
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 btn-brand rounded-xl text-xs font-bold transition-all"
          >
            Đồng ý
          </button>
        </div>
      </div>
    </Modal>
  );
}
