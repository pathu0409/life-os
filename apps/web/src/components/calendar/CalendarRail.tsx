import { useEffect, useRef, useState, type ReactNode } from 'react';

type PanelId = 'stats' | 'checklist' | 'filters' | 'more';

interface CalendarRailProps {
  /** Whether earning amounts are masked out — for a screen someone else can see. */
  hideEarnings: boolean;
  onToggleHideEarnings: () => void;
  searchOpen: boolean;
  onToggleSearch: () => void;
  onOpenScheduleTools: () => void;
  onToggleImmersive: () => void;
  onOpenShortcuts: () => void;
  onOpenAnalytics: () => void;
  onAddTask: () => void;
  /** Content of the pop-out panels the rail's two buttons open. */
  statsPanel: ReactNode;
  checklistPanel: ReactNode;
  filtersPanel: ReactNode;
}

const BASE = 'shrink-0 w-10 h-10 lg:w-9 lg:h-9 rounded-xl flex items-center justify-center text-sm transition-all';
const IDLE = `${BASE} btn-soft`;

interface ToggleProps {
  on: boolean;
  onClick: () => void;
  icon: string;
  title: string;
  /** Colour of the icon while the toggle is off. */
  iconClass: string;
  onClass: string;
}

function ToggleButton({ on, onClick, icon, title, iconClass, onClass }: ToggleProps) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} title={title} className={on ? `${BASE} ${onClass}` : `${IDLE} ${iconClass}`}>
      <i className={`fa-solid ${icon}`} />
    </button>
  );
}

interface TabProps {
  icon: string;
  label: string;
  active: boolean;
  iconClass: string;
  onClick: () => void;
}

/** One slot of the phone's bottom bar: icon over a short label. */
function Tab({ icon, label, active, iconClass, onClick }: TabProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-bold transition-colors ${
        active ? 'text-indigo-700 dark:text-indigo-300 bg-indigo-500/10' : 'text-slate-500 dark:text-slate-400'
      }`}
    >
      <i className={`fa-solid ${icon} text-base ${active ? '' : iconClass}`} />
      <span>{label}</span>
    </button>
  );
}

interface MoreRowProps {
  icon: string;
  label: string;
  iconClass: string;
  trailing?: ReactNode;
  onClick: () => void;
}

function MoreRow({ icon, label, iconClass, trailing, onClick }: MoreRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-500/10 transition-colors text-left"
    >
      <i className={`fa-solid ${icon} w-5 text-center ${iconClass}`} />
      <span className="flex-1">{label}</span>
      {trailing}
    </button>
  );
}
/**
 * The calendar's tool column: display toggles and every action.
 * Horizontal and wrapping on a phone; a vertical strip beside the grid from
 * `lg`. The three sidebar widgets that used to sit permanently on the left live
 * behind its first three buttons and only take space while open.
 */
export function CalendarRail({
  hideEarnings,
  onToggleHideEarnings,
  searchOpen,
  onToggleSearch,
  onOpenScheduleTools,
  onToggleImmersive,
  onOpenShortcuts,
  onOpenAnalytics,
  onAddTask,
  statsPanel,
  checklistPanel,
  filtersPanel,
}: CalendarRailProps) {
  const [panel, setPanel] = useState<PanelId | null>(null);
  const railRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!panel) return;
    function onPointerDown(e: MouseEvent) {
      if (railRef.current && !railRef.current.contains(e.target as Node)) setPanel(null);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setPanel(null);
    }
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [panel]);

  const togglePanel = (id: PanelId) => setPanel((p) => (p === id ? null : id));
  const panelButton = (id: PanelId, icon: string, title: string, iconClass: string) => (
    <ToggleButton
      on={panel === id}
      onClick={() => togglePanel(id)}
      icon={icon}
      title={title}
      iconClass={iconClass}
      onClass="btn-brand"
    />
  );

  const closeThen = (action: () => void) => () => {
    setPanel(null);
    action();
  };
  const morePanel = (
    <div className="surface-2 rail-surface rounded-2xl p-1.5">
      <MoreRow icon="fa-list-check" label="Việc sau mỗi buổi" iconClass="text-teal-600 dark:text-teal-400" onClick={() => setPanel('checklist')} />
      <MoreRow
        icon="fa-sack-dollar"
        label={hideEarnings ? 'Hiện số tiền thu nhập' : 'Ẩn số tiền thu nhập'}
        iconClass="text-amber-600 dark:text-amber-400"
        trailing={
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${hideEarnings ? 'bg-indigo-500 text-white' : 'bg-slate-500/15 text-slate-500 dark:text-slate-400'}`}>
            {hideEarnings ? 'Đang ẩn' : 'Đang hiện'}
          </span>
        }
        onClick={onToggleHideEarnings}
      />
      <MoreRow icon="fa-chart-line" label="Báo cáo phân tích" iconClass="text-blue-600 dark:text-blue-400" onClick={closeThen(onOpenAnalytics)} />
      <MoreRow icon="fa-wand-magic-sparkles" label="Công cụ lịch" iconClass="text-fuchsia-600 dark:text-fuchsia-400" onClick={closeThen(onOpenScheduleTools)} />
    </div>
  );
  const GROUP = 'flex shrink-0 flex-row items-center gap-1.5 lg:flex-col';

  return (
    <div ref={railRef} className="relative z-30 shrink-0 lg:sticky lg:top-20 lg:self-start">
      <div className="surface-1 rail-surface hidden lg:flex flex-row flex-nowrap items-center justify-between gap-3 overflow-x-auto p-1.5 rounded-2xl lg:flex-col lg:justify-between lg:gap-3 lg:w-14 lg:h-[calc(100vh-6rem)] lg:overflow-x-hidden lg:overflow-y-auto">
        {/* Create, expand and find: what is reached for most often. */}
        <div className={GROUP}>
          <button type="button" onClick={onAddTask} className={`${BASE} btn-brand`} title="Thêm task (N)">
            <i className="fa-solid fa-plus" />
          </button>
          <button
            type="button"
            onClick={onToggleImmersive}
            className={`${IDLE} hidden md:flex text-indigo-600 dark:text-indigo-400`}
            title="Toàn màn hình — xem trọn 00h đến 23h (Z)"
          >
            <i className="fa-solid fa-expand" />
          </button>
          <ToggleButton
            on={searchOpen}
            onClick={onToggleSearch}
            icon="fa-magnifying-glass"
            title="Tìm task (/)"
            iconClass="text-sky-600 dark:text-sky-400"
            onClass="btn-brand"
          />
        </div>

        {/* What is shown on the calendar. */}
        <div className={GROUP}>
          {panelButton('filters', 'fa-filter', 'Bộ lọc danh mục', 'text-violet-600 dark:text-violet-400')}
          {panelButton('stats', 'fa-chart-pie', 'Phân bổ thời gian tuần', 'text-emerald-600 dark:text-emerald-400')}
          {panelButton('checklist', 'fa-list-check', 'Việc sau mỗi buổi', 'text-teal-600 dark:text-teal-400')}
          <ToggleButton
            on={hideEarnings}
            onClick={onToggleHideEarnings}
            icon="fa-sack-dollar"
            title={hideEarnings ? 'Đang ẩn số tiền — bấm để hiện' : 'Ẩn số tiền thu nhập'}
            iconClass="text-amber-600 dark:text-amber-400"
            onClass="btn-brand"
          />
        </div>

        {/* Reports and utilities. */}
        <div className={GROUP}>
          <button
            type="button"
            onClick={onOpenAnalytics}
            className={`${IDLE} text-blue-600 dark:text-blue-400`}
            title="Xem phân tích báo cáo thời gian (A)"
          >
            <i className="fa-solid fa-chart-line" />
          </button>
          <button
            type="button"
            onClick={onOpenScheduleTools}
            className={`${IDLE} text-fuchsia-600 dark:text-fuchsia-400`}
            title="Công cụ lịch: sao chép ngày/tuần, mẫu lịch trình, nghỉ lễ hàng loạt (C)"
          >
            <i className="fa-solid fa-wand-magic-sparkles" />
          </button>
          <button type="button" onClick={onOpenShortcuts} className={`${IDLE} hidden lg:flex text-slate-500 dark:text-slate-400`} title="Phím tắt (?)">
            <i className="fa-solid fa-keyboard" />
          </button>
        </div>
      </div>
      {/* Phone: a flat bottom bar with labelled tabs — the rest lives under "Khác". */}
      <nav className="lg:hidden fixed inset-x-0 bottom-0 z-30 rail-surface border-t border-slate-300 dark:border-slate-600 shadow-[0_-8px_18px_-10px_var(--nm-dark)] pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 items-end gap-1 px-2 pt-1.5 pb-1.5 max-w-md mx-auto">
          <Tab icon="fa-filter" label="Bộ lọc" active={panel === 'filters'} iconClass="text-violet-600 dark:text-violet-400" onClick={() => togglePanel('filters')} />
          <Tab icon="fa-chart-pie" label="Phân bổ" active={panel === 'stats'} iconClass="text-emerald-600 dark:text-emerald-400" onClick={() => togglePanel('stats')} />
          <button
            type="button"
            onClick={onAddTask}
            className="btn-brand mx-auto -mt-5 w-12 h-12 rounded-full flex items-center justify-center text-lg"
            title="Thêm task"
            aria-label="Thêm task"
          >
            <i className="fa-solid fa-plus" />
          </button>
          <Tab icon="fa-magnifying-glass" label="Tìm" active={searchOpen} iconClass="text-sky-600 dark:text-sky-400" onClick={onToggleSearch} />
          <Tab icon="fa-ellipsis" label="Khác" active={panel === 'more'} iconClass="text-slate-600 dark:text-slate-300" onClick={() => togglePanel('more')} />
        </div>
      </nav>
      {panel && (
        <div className="fixed z-40 left-2 right-2 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] max-h-[65vh] overflow-y-auto lg:absolute lg:left-full lg:right-auto lg:bottom-auto lg:top-0 lg:ml-3 lg:w-72 lg:max-h-[calc(100vh-6rem)]">
          {panel === 'stats' ? statsPanel : panel === 'checklist' ? checklistPanel : panel === 'more' ? morePanel : filtersPanel}
        </div>
      )}
    </div>
  );
}
