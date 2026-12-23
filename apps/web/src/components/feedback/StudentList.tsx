import type { AttendanceStatus } from '@life-os/core';

export type StudentStatus = 'unmarked' | 'absent' | 'done' | 'scored' | 'carried' | 'stale' | 'todo';

export const STATUS_META: Record<StudentStatus, { label: string; row: string; dot: string; icon: string }> = {
  unmarked: {
    label: 'Chưa điểm danh',
    row: 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 text-slate-500 dark:text-slate-400',
    dot: 'bg-slate-300 dark:bg-slate-600',
    icon: 'fa-user-clock text-slate-400',
  },
  absent: {
    label: 'Vắng',
    row: 'border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-800 dark:text-rose-200',
    dot: 'bg-rose-500',
    icon: 'fa-user-slash text-rose-500',
  },
  scored: {
    label: 'Đã chấm điểm',
    row: 'border-sky-200 dark:border-sky-500/30 bg-sky-50 dark:bg-sky-500/10 text-sky-900 dark:text-sky-100',
    dot: 'bg-sky-500',
    icon: 'fa-list-check text-sky-500',
  },
  carried: {
    label: 'Chép từ buổi trước',
    row: 'border-violet-200 dark:border-violet-500/30 bg-violet-50 dark:bg-violet-500/10 text-violet-900 dark:text-violet-100',
    dot: 'bg-violet-500',
    icon: 'fa-clone text-violet-500',
  },
  done: {
    label: 'Đã nhận xét bằng AI',
    row: 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-900 dark:text-emerald-100',
    dot: 'bg-emerald-500',
    icon: 'fa-circle-check text-emerald-500',
  },
  stale: {
    label: 'Cần tạo lại',
    row: 'border-orange-200 dark:border-orange-500/30 bg-orange-50 dark:bg-orange-500/10 text-orange-900 dark:text-orange-100',
    dot: 'bg-orange-500',
    icon: 'fa-triangle-exclamation text-orange-500',
  },
  todo: {
    label: 'Chưa nhận xét',
    row: 'border-amber-200 dark:border-amber-500/30 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100',
    dot: 'bg-amber-400',
    icon: 'fa-pen text-amber-500',
  },
};

export function studentStatus(
  attendance: AttendanceStatus | null,
  hasText: boolean,
  stale: boolean,
  scored = false,
  carried = false
): StudentStatus {
  if (attendance === null) return 'unmarked';
  if (attendance === 'absent') return 'absent';
  if (carried) return 'carried';
  if (!hasText) return scored ? 'scored' : 'todo';
  return stale ? 'stale' : 'done';
}

export interface StudentListRow {
  id: string;
  name: string;
  attendance: AttendanceStatus | null;
  status: StudentStatus;
  /** Short line under the name, e.g. "3/7 tiêu chí". */
  sub: string;
}

/**
 * The left column: one coloured tile per student — commented, waiting, absent or not yet checked in.
 * The order is the roster's; it is changed only in the class's "Học viên & bài tập" tab.
 */
export function StudentList({
  rows,
  selectedId,
  onSelect,
}: {
  rows: StudentListRow[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="space-y-2.5">
      <ul className="space-y-1.5 max-h-[calc(100vh-13rem)] overflow-y-auto pr-0.5">
        {rows.map((r) => {
          const meta = STATUS_META[r.status];
          const active = r.id === selectedId;
          return (
            <li key={r.id} className="flex items-stretch gap-1.5">
              <button
                type="button"
                onClick={() => onSelect(r.id)}
                aria-current={active}
                className={`min-w-0 flex-1 flex items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left transition-all ${meta.row} ${
                  active ? 'ring-2 ring-indigo-500 shadow-md' : 'hover:shadow-sm'
                }`}
              >
                <span className="w-8 h-8 shrink-0 rounded-full bg-white/70 dark:bg-slate-800 flex items-center justify-center text-sm font-bold">
                  {r.name.trim().slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold leading-snug break-words">{r.name}</span>
                  <span className="block text-[11px] opacity-80 leading-snug break-words">{r.sub}</span>
                </span>
                <i className={`fa-solid ${meta.icon} text-sm shrink-0`} title={meta.label} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
