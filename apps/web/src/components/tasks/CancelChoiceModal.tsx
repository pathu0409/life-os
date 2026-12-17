import { Modal } from '../ui/Modal';

interface CancelChoiceModalProps {
  open: boolean;
  onClose: () => void;
  taskTitle: string;
  dateLabel: string;
  /** This session's number in the class, and the number the class is planned to end on (null when unplanned). */
  number: number | null;
  planned: number | null;
  /** Nghỉ vì bận: another teacher takes the session, which keeps its number. */
  onCovered: () => void;
  /** Nghỉ vì dời lịch (lễ, Tết…): the session gives up its number and the later ones move up. */
  onRescheduled: () => void;
}

const optionBase =
  'w-full py-3 px-3.5 rounded-xl border text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400';

/**
 * Cancelling a session of a counted course means one of two things, and the
 * numbers that follow differ — so ask, and spell out this session's real
 * numbers instead of an abstract description.
 */
export function CancelChoiceModal({
  open,
  onClose,
  taskTitle,
  dateLabel,
  number,
  planned,
  onCovered,
  onRescheduled,
}: CancelChoiceModalProps) {
  const next = number !== null ? number + 1 : null;
  return (
    <Modal open={open} onClose={onClose} maxWidthClass="max-w-md" zIndexClass="z-50">
      <div className="p-6">
        <div className="w-12 h-12 bg-rose-50 dark:bg-rose-500/10 rounded-full flex items-center justify-center text-rose-500 text-xl mb-4">
          <i className="fa-solid fa-calendar-xmark" />
        </div>
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1.5">
          Nghỉ {number !== null ? `buổi ${number}${planned !== null ? `/${planned}` : ''}` : 'buổi này'}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5 leading-relaxed">
          <b className="text-indigo-600 dark:text-indigo-400">&quot;{taskTitle}&quot;</b> ngày {dateLabel}. Buổi này nghỉ vì lý do gì? Hai
          trường hợp đánh số các buổi sau khác nhau.
        </p>
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onCovered}
            className={`${optionBase} bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/20`}
          >
            <span className="flex items-center gap-2 text-xs font-bold text-indigo-800 dark:text-indigo-200">
              <i className="fa-solid fa-people-arrows w-4 text-center" />
              Mình bận — giáo viên khác dạy thay
            </span>
            <span className="block text-[11px] font-medium text-indigo-700/80 dark:text-indigo-200/70 mt-1 ml-6 leading-snug">
              Giữ nguyên số buổi: buổi này vẫn là {number !== null ? `buổi ${number}` : 'một buổi của lớp'} (do người khác dạy), các buổi sau
              không đổi số. Không tính tiền cho mình.
            </span>
          </button>
          <button
            type="button"
            onClick={onRescheduled}
            className={`${optionBase} bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700`}
          >
            <span className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
              <i className="fa-solid fa-calendar-arrow-down w-4 text-center" />
              Dời lịch (lễ, Tết…) — dồn số buổi lên
            </span>
            <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mt-1 ml-6 leading-snug">
              Buổi này không đánh số.{' '}
              {number !== null && next !== null
                ? `Buổi sau nó dồn lên (buổi ${next} thành buổi ${number}…)${planned !== null ? ` và lớp kéo dài thêm một buổi để đủ ${planned} buổi` : ''}.`
                : 'Các buổi sau dồn lên và lớp kéo dài thêm một buổi.'}
            </span>
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full py-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
        >
          Không nghỉ nữa
        </button>
      </div>
    </Modal>
  );
}
