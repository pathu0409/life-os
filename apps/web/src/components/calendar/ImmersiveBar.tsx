import { CAPTURE_HIDE_ATTR } from '../../lib/captureImage';
import type { CalendarViewMode } from './CalendarToolbar';

interface ImmersiveBarProps {
  label: string;
  /** Caption of the back-to-today button — see 	odayButtonLabel. */
  todayLabel: string;
  viewMode: CalendarViewMode;
  onViewModeChange: (mode: CalendarViewMode) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onCopyImage: () => void;
  onSaveImage: () => void;
  /** True while a PNG is being rendered — both buttons wait rather than queueing a second render. */
  capturing: boolean;
  onExit: () => void;
}

/**
 * The only chrome full-screen mode keeps.
 *
 * Everything else on the page is deliberately gone — that space is the whole
 * point — but navigation is not optional: a calendar you cannot page forward
 * from is a screenshot. One slim row, sized so the grid still clears 24
 * readable hour bands beneath it.
 */
export function ImmersiveBar({
  label,
  todayLabel,
  viewMode,
  onViewModeChange,
  onPrev,
  onNext,
  onToday,
  onCopyImage,
  onSaveImage,
  capturing,
  onExit,
}: ImmersiveBarProps) {
  const isMonth = viewMode === 'month';

  return (
    <div className="shrink-0 flex items-center gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      {/*
        The controls are stripped from an exported image, but the label below is
        kept: a screenshot of a calendar that does not say which week it is has
        to be explained in the message that carries it.
      */}
      <div className="flex items-center gap-1 shrink-0" {...{ [CAPTURE_HIDE_ATTR]: '' }}>
        <button
          type="button"
          onClick={onPrev}
          title={isMonth ? 'Tháng trước (←)' : 'Tuần trước (←)'}
          className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <i className="fa-solid fa-chevron-left text-xs" />
        </button>
        <button
          type="button"
          onClick={onToday}
          title="Về hôm nay (T)"
          className="px-3 h-8 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {todayLabel}
        </button>
        <button
          type="button"
          onClick={onNext}
          title={isMonth ? 'Tháng sau (→)' : 'Tuần sau (→)'}
          className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <i className="fa-solid fa-chevron-right text-xs" />
        </button>
      </div>

      <span className="flex-1 min-w-0 text-center text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
        {label}
      </span>

      <div className="flex items-center gap-2 shrink-0" {...{ [CAPTURE_HIDE_ATTR]: '' }}>
        <button
          type="button"
          onClick={onCopyImage}
          disabled={capturing}
          title="Chép ảnh lịch vào clipboard"
          className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
        >
          <i className={`fa-solid ${capturing ? 'fa-circle-notch fa-spin' : 'fa-clone'} text-xs`} />
        </button>
        <button
          type="button"
          onClick={onSaveImage}
          disabled={capturing}
          title="Lưu ảnh lịch (PNG)"
          className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
        >
          <i className="fa-solid fa-download text-xs" />
        </button>

        <div className="hidden sm:flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
          {(['week', 'month'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onViewModeChange(mode)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                viewMode === mode
                  ? 'seg-on bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              {mode === 'week' ? 'Tuần' : 'Tháng'}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onExit}
          title="Thoát toàn màn hình (Esc)"
          className="flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <i className="fa-solid fa-compress text-[11px]" />
          <span className="hidden sm:inline">Thoát</span>
        </button>
      </div>
    </div>
  );
}
