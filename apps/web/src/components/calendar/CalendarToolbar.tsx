import { calendarRangeLabel, monthLabel, todayButtonLabel } from './calendarLabels';

/** Which grid the calendar is showing. Week falls back to a single day below `md`; month stays a month at every width. */
export type CalendarViewMode = 'week' | 'month';

interface CalendarToolbarProps {
  /** Rendered inside the app header: no card chrome and no bottom margin. */
  inHeader?: boolean;
  viewMode: CalendarViewMode;
  onViewModeChange: (mode: CalendarViewMode) => void;
  monday: Date;
  sunday: Date;
  focusDate: Date;
  /** Steps by whatever the desktop grid shows — a week or a month. */
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  /** The mobile week view is a single day, so it steps one day at a time. */
  onPrevDay: () => void;
  onNextDay: () => void;
}

const VIEW_LABELS: Record<CalendarViewMode, string> = { week: 'Tuần', month: 'Tháng' };

/**
 * Desktop navigates by whatever the grid shows (a week, or a month); below the
 * `md` breakpoint the week view collapses to a single day, so its controls step
 * ±1 day instead. Both control rows are always in the DOM — Tailwind's
 * `hidden md:flex` / `flex md:hidden` toggles which one is visible — so nothing
 * needs to react to viewport resizes in JS.
 */
export function CalendarToolbar({
  inHeader = false,
  viewMode,
  onViewModeChange,
  monday,
  sunday,
  focusDate,
  onPrev,
  onNext,
  onToday,
  onPrevDay,
  onNextDay,
}: CalendarToolbarProps) {
  const isMonth = viewMode === 'month';
  const rangeText = calendarRangeLabel(viewMode, monday, sunday, focusDate);
  // A month grid always shows the whole month, so the phone row navigates by
  // month there rather than nudging a focus date nothing on screen reflects.
  const mobilePrev = isMonth ? onPrev : onPrevDay;
  const mobileNext = isMonth ? onNext : onNextDay;

  const renderSwitcher = (compact: boolean) => (
    <div className="flex items-center seg-track bg-slate-100 dark:bg-slate-800 p-1 rounded-xl shrink-0">
      {(['week', 'month'] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          onClick={() => onViewModeChange(mode)}
          className={`${compact ? 'px-2.5 py-1' : 'px-3 py-1.5'} rounded-lg text-xs font-bold transition-all ${
            viewMode === mode
              ? 'seg-on bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
          }`}
          title={mode === 'week' ? 'Xem theo tuần' : 'Xem cả tháng (M)'}
        >
          {VIEW_LABELS[mode]}
        </button>
      ))}
    </div>
  );

  const weekdayShort = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][focusDate.getDay()];
  const phoneDateLabel = isMonth
    ? monthLabel(focusDate)
    : `${weekdayShort}, ${focusDate.getDate()}/${focusDate.getMonth() + 1}/${focusDate.getFullYear()}`;
  return (
    <div>
      <div
        className={`hidden md:flex items-center justify-between gap-3 ${
          inHeader ? '' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-2.5'
        }`}
      >
        <div className="flex items-center space-x-2 seg-track bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={onPrev}
            className="p-2 hover:bg-white dark:hover:bg-slate-700 hover:shadow-sm rounded-lg text-slate-600 dark:text-slate-300 transition-all"
            title={isMonth ? 'Tháng trước' : 'Tuần trước'}
          >
            <i className="fa-solid fa-chevron-left" />
          </button>
          <button
            type="button"
            onClick={onToday}
            title="Về hôm nay (T)"
            className="px-4 py-1.5 hover:bg-white dark:hover:bg-slate-700 hover:shadow-sm rounded-lg text-sm font-semibold text-slate-700 dark:text-slate-200 transition-all"
          >
            {todayButtonLabel(viewMode, monday, sunday, focusDate)}
          </button>
          <button
            type="button"
            onClick={onNext}
            className="p-2 hover:bg-white dark:hover:bg-slate-700 hover:shadow-sm rounded-lg text-slate-600 dark:text-slate-300 transition-all"
            title={isMonth ? 'Tháng sau' : 'Tuần sau'}
          >
            <i className="fa-solid fa-chevron-right" />
          </button>
        </div>
        <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 truncate flex-1 min-w-0">{rangeText}</span>
        {renderSwitcher(false)}
      </div>

      {/* One slim row on a phone: the calendar is the point, not its controls. */}
      <div className="flex md:hidden items-center gap-1.5">
        <button
          type="button"
          onClick={mobilePrev}
          className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 btn-soft"
          title={isMonth ? 'Tháng trước' : 'Ngày trước'}
        >
          <i className="fa-solid fa-chevron-left text-xs" />
        </button>
        <button
          type="button"
          onClick={onToday}
          title="Về hôm nay (T)"
          className="flex-1 min-w-0 text-center px-1 py-1 rounded-lg"
        >
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate block">{phoneDateLabel}</span>
        </button>
        <button
          type="button"
          onClick={mobileNext}
          className="w-8 h-8 shrink-0 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 btn-soft"
          title={isMonth ? 'Tháng sau' : 'Ngày sau'}
        >
          <i className="fa-solid fa-chevron-right text-xs" />
        </button>
        {renderSwitcher(true)}
      </div>    </div>
  );
}
