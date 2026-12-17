import type { User } from '@supabase/supabase-js';
import type { AppView } from '../AppShell';
import { Avatar } from '../ui/Avatar';
import { ThemeToggle } from '../ui/ThemeToggle';

interface AppHeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onOpenProfile: () => void;
  user: Pick<User, 'email' | 'user_metadata'> | null | undefined;
}

const NAV_ITEMS: { view: AppView; label: string; icon: string }[] = [
  { view: 'calendar', label: 'Lịch', icon: 'fa-calendar-days' },
  { view: 'tasks', label: 'Công việc', icon: 'fa-clipboard-list' },
  { view: 'checklist', label: 'Việc buổi', icon: 'fa-list-check' },
  { view: 'class', label: 'Lớp học', icon: 'fa-chalkboard-user' },
  { view: 'finance', label: 'Thu chi', icon: 'fa-wallet' },
  { view: 'timesheet', label: 'Bảng công', icon: 'fa-file-invoice-dollar' },
];

/** Global chrome — stays identical across every view. View-specific actions live inside each view. */
export function AppHeader({ activeView, onNavigate, onOpenProfile, user }: AppHeaderProps) {
  return (
    <header className="topbar border-b border-slate-200/70 dark:border-slate-800/70 sticky top-0 z-30">
      <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="tile-brand w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
            <i className="fa-solid fa-hourglass-half text-lg" />
          </div>
          <div className="min-w-0 hidden sm:block">
            {/* The name carries the app's own gradient — the one thing on screen that is pure brand. */}
            <h1 className="text-xl font-bold tracking-tight truncate bg-gradient-to-r from-indigo-600 via-violet-600 to-sky-500 dark:from-indigo-300 dark:via-violet-300 dark:to-sky-300 bg-clip-text text-transparent">
              Life OS
            </h1>
            <p className="hidden lg:block text-xs text-slate-600 dark:text-slate-300 font-medium truncate">
              Đồng bộ &amp; Tối ưu thời gian
            </p>
          </div>
        </div>

        <nav aria-label="Điều hướng chính" className="seg-track flex items-center gap-1 p-1 bg-slate-100/80 dark:bg-slate-800/80 rounded-xl shrink-0">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => onNavigate(item.view)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={item.label}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold leading-none transition-all ${
                  isActive
                    ? 'seg-on bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-700/50'
                }`}
              >
                <i className={`fa-solid ${item.icon} text-[11px]`} />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* The calendar view portals its toolbar in here on wide screens; empty (and collapsed) on every other view. */}
        <div id="header-tools" className="flex-1 min-w-0 empty:hidden" />

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <ThemeToggle />
          <button
            type="button"
            onClick={onOpenProfile}
            className="rounded-full ring-2 ring-transparent hover:ring-indigo-300 dark:hover:ring-indigo-500/50 transition-all shrink-0"
            title={user?.email ?? 'Tài khoản'}
          >
            <Avatar user={user} sizeClass="w-9 h-9" />
          </button>
        </div>
      </div>
    </header>
  );
}
