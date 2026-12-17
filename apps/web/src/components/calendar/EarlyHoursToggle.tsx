import { CAPTURE_HIDE_ATTR } from '../../lib/captureImage';

interface EarlyHoursToggleProps {
  expanded: boolean;
  onToggle: () => void;
  /** Vertical placement inside the calendar card — the week grid has a header row to clear, the day grid does not. */
  className?: string;
}

/**
 * The grid renders all 24 hours but opens scrolled to 06:00, since that is
 * where nearly every task sits. This pulls the 00:00–06:00 band into view on
 * demand instead of making the user hunt for it by scrolling.
 */
export function EarlyHoursToggle({ expanded, onToggle, className = 'top-2' }: EarlyHoursToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      // A control, not content: it does not belong in an exported image.
      {...{ [CAPTURE_HIDE_ATTR]: '' }}
      className={`absolute right-3 ${className} z-20 flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-800/95 backdrop-blur px-2.5 py-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 elev-2 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-200 dark:hover:border-indigo-500/40 transition-colors`}
    >
      <i className={`fa-solid fa-chevron-${expanded ? 'down' : 'up'} text-[9px]`} />
      {expanded ? 'Thu gọn 00h-06h' : 'Xem khung 00h-06h'}
    </button>
  );
}
