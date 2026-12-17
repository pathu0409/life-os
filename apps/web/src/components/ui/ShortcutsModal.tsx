import { SHORTCUT_DOCS } from '../../lib/useKeyboardShortcuts';
import { Modal } from './Modal';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-sm"
      zIndexClass="z-50"
      header={
        <div className="bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-600 text-white px-5 sm:px-6 py-4 flex items-center justify-between shrink-0 shadow-[inset_0_-1px_0_0_rgb(255_255_255/0.15)]">
          <h3 className="text-lg font-bold">Phím Tắt</h3>
          <button type="button" onClick={onClose} aria-label="Đóng" className="text-indigo-200 hover:text-white transition-all text-xl">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
      }
    >
      <ul className="p-6 space-y-2.5">
        {SHORTCUT_DOCS.map((shortcut) => (
          <li key={shortcut.description} className="flex items-center justify-between gap-4">
            <span className="text-xs text-slate-600 dark:text-slate-400 min-w-0">{shortcut.description}</span>
            <span className="flex items-center gap-1 shrink-0">
              {shortcut.keys.map((key) => (
                <kbd
                  key={key}
                  className="px-2 py-1 min-w-[26px] text-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-[10px] font-bold text-slate-700 dark:text-slate-300"
                >
                  {key}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
