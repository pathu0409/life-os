import type { ClassDeleteMode } from '@life-os/core';
import { Modal } from '../ui/Modal';

interface DeleteChoiceModalProps {
  open: boolean;
  onClose: () => void;
  taskTitle: string;
  isRecurring: boolean;
  occurrenceDateLabel: string;
  siblingCount: number;
  /** Offered only for paid work: skip this date, then schedule a stand-in session. */
  canReschedule: boolean;
  /**
   * Set when the session belongs to a course planned as "đủ N buổi": its
   * number in the class and the number the class is planned to end on. A
   * planned session can leave in three ways, so it gets three buttons instead
   * of one "chỉ xoá ngày này".
   */
  course: { number: number; planned: number } | null;
  onDeleteOccurrence: () => void;
  onDeleteClassOccurrence: (mode: ClassDeleteMode) => void;
  onRescheduleOccurrence: () => void;
  onDeleteFollowing: () => void;
  onDeleteThisRow: () => void;
  onDeleteAllSameName: () => void;
}

const optionClass =
  'w-full py-2.5 px-3 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-100 font-semibold text-xs rounded-xl transition-all text-left';
const hintClass = 'block text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 ml-5 leading-snug';

/** One of the three ways a planned session can leave — title, consequence, icon. */
function ClassOption({
  icon,
  title,
  hint,
  onClick,
  tone = 'slate',
}: {
  icon: string;
  title: string;
  hint: string;
  onClick: () => void;
  tone?: 'slate' | 'rose';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        tone === 'rose'
          ? 'w-full py-2.5 px-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-100 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 font-semibold text-xs rounded-xl transition-all text-left'
          : optionClass
      }
    >
      <span className="flex items-center gap-1.5">
        <i className={`fa-solid ${icon} w-3.5 text-center`} />
        <span>{title}</span>
      </span>
      <span className={tone === 'rose' ? `${hintClass} !text-rose-600/80 dark:!text-rose-300/70` : hintClass}>{hint}</span>
    </button>
  );
}

export function DeleteChoiceModal({
  open,
  onClose,
  taskTitle,
  isRecurring,
  occurrenceDateLabel,
  siblingCount,
  canReschedule,
  course,
  onDeleteOccurrence,
  onDeleteClassOccurrence,
  onRescheduleOccurrence,
  onDeleteFollowing,
  onDeleteThisRow,
  onDeleteAllSameName,
}: DeleteChoiceModalProps) {
  const n = course?.number ?? 0;
  const total = course?.planned ?? 0;
  const isLast = course !== null && n >= total;

  return (
    <Modal open={open} onClose={onClose} maxWidthClass="max-w-md" zIndexClass="z-50">
      <div className="p-6 relative">
        <div className="w-12 h-12 bg-rose-50 dark:bg-rose-500/10 rounded-full flex items-center justify-center text-rose-500 text-xl mb-4">
          <i className="fa-solid fa-trash-can" />
        </div>
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-2">
          {course ? `Xoá buổi ${n}/${total}` : 'Xoá task'}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5 leading-relaxed">
          <b className="text-indigo-600 dark:text-indigo-400">&quot;{taskTitle}&quot;</b>
          {course
            ? ` — khoá đã lên kế hoạch ${total} buổi. Buổi ngày ${occurrenceDateLabel} bị xoá thì các buổi sau tính thế nào?`
            : isRecurring && ' là task lặp lại hàng tuần.'}
          {siblingCount > 0 && (
            <>
              {' '}
              Phát hiện thêm <span className="font-bold text-slate-800 dark:text-slate-200">{siblingCount}</span> lịch
              hẹn khác cùng tên (cùng mục).
            </>
          )}{' '}
          {!course && 'Bạn muốn xoá thế nào?'}
        </p>
        <div className="space-y-2">
          {course ? (
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Chỉ xoá buổi ngày {occurrenceDateLabel}
              </p>
              <ClassOption
                icon="fa-arrow-down-short-wide"
                title={`Dồn buổi — vẫn đủ ${total} buổi`}
                hint={
                  isLast
                    ? `Khoá thêm một buổi sau ngày kết thúc cũ để vẫn đủ ${total} buổi.`
                    : `Buổi kế tiếp lên thành Buổi ${n}, khoá kéo dài thêm một buổi để vẫn đủ ${total} buổi.`
                }
                onClick={() => onDeleteClassOccurrence('shift')}
              />
              <ClassOption
                icon="fa-arrow-right-to-bracket"
                title="Giữ nguyên số các buổi sau"
                hint={
                  isLast
                    ? `Khoá kết thúc sớm ở Buổi ${n - 1}, kế hoạch vẫn ghi ${total} buổi.`
                    : `Bỏ qua Buổi ${n} — buổi kế tiếp vẫn là Buổi ${n + 1}, khoá kết thúc đúng ngày cũ.`
                }
                onClick={() => onDeleteClassOccurrence('keep-numbers')}
              />
              <ClassOption
                icon="fa-eraser"
                tone="rose"
                title="Xoá hẳn khỏi kế hoạch"
                hint={`Buổi này biến mất hoàn toàn: kế hoạch còn ${total - 1} buổi, các buổi sau đánh số lại, khoá kết thúc đúng ngày cũ.`}
                onClick={() => onDeleteClassOccurrence('shrink-plan')}
              />
              <div className="h-px bg-slate-100 dark:bg-slate-800 !my-3" />
            </div>
          ) : (
            isRecurring && (
              <button type="button" onClick={onDeleteOccurrence} className={`${optionClass} text-center`}>
                Chỉ xoá lịch hẹn ngày {occurrenceDateLabel}
              </button>
            )
          )}
          {isRecurring && (
            <button type="button" onClick={onDeleteFollowing} className={optionClass}>
              <span className="flex items-center gap-1.5">
                <i className="fa-solid fa-scissors w-3.5 text-center" />
                <span>Xoá buổi này và các buổi sau</span>
              </span>
              <span className={hintClass}>
                Kết thúc chuỗi tại đây — các buổi trước ngày {occurrenceDateLabel} vẫn giữ nguyên.
              </span>
            </button>
          )}
          {canReschedule && (
            <button
              type="button"
              onClick={onRescheduleOccurrence}
              className="w-full py-2.5 px-3 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 font-semibold text-xs rounded-xl transition-all text-left"
            >
              <span className="flex items-center gap-1.5">
                <i className="fa-solid fa-calendar-plus w-3.5 text-center" />
                <span>Chuyển sang ngày khác (dạy bù)</span>
              </span>
              <span className="block text-[10px] font-medium text-indigo-600/70 dark:text-indigo-400/70 mt-0.5 ml-5">
                Xếp một buổi bù thay cho buổi ngày {occurrenceDateLabel} — buổi đó chỉ bị bỏ khi buổi bù được lưu.
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onDeleteThisRow}
            className={`w-full py-2.5 font-semibold text-xs rounded-xl transition-all flex items-center justify-center space-x-1.5 ${
              isRecurring
                ? 'bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/20 text-amber-700 dark:text-amber-400'
                : 'bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-100'
            }`}
          >
            {isRecurring && <i className="fa-solid fa-arrows-rotate" />}
            <span>{isRecurring ? 'Xoá cả chuỗi lặp lại hàng tuần' : 'Chỉ xoá lịch hẹn này'}</span>
          </button>
          {siblingCount > 0 && (
            <button
              type="button"
              onClick={onDeleteAllSameName}
              className="w-full py-2.5 btn-danger font-semibold text-xs rounded-xl transition-all flex items-center justify-center space-x-1.5"
            >
              <i className="fa-solid fa-dumpster-fire" />
              <span>Xoá TẤT CẢ task cùng tên ({siblingCount + 1})</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 bg-white dark:bg-transparent border border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-semibold text-xs rounded-xl transition-all"
          >
            Huỷ bỏ
          </button>
        </div>
      </div>
    </Modal>
  );
}
