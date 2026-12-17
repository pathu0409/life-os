import {
  attendanceOf,
  hasFeedbackText,
  nextAttendance,
  studentAttendance,
  studentFeedback,
  type FeedbackBook,
  type FeedbackSessionType,
  type HomeworkStudent,
} from '@life-os/core';
import { ATTENDANCE_META, TYPE_META } from './feedbackStyle';

export interface GridSession {
  number: number;
  /** "04/10", or null when the class has no date for it yet. */
  dateLabel: string | null;
  type: FeedbackSessionType;
  /** The class has already held it. */
  held: boolean;
}

interface AttendanceGridProps {
  book: FeedbackBook;
  students: HomeworkStudent[];
  sessions: GridSession[];
  onSet: (sessionNumber: number, studentId: string, status: ReturnType<typeof nextAttendance>) => void;
  onFillColumn: (sessionNumber: number) => void;
  onClearColumn: (sessionNumber: number) => void;
  onOpenSession: (sessionNumber: number, studentId?: string) => void;
}

/**
 * Attendance for the whole course at a glance: a column per session, a row per
 * student. A tap cycles đúng giờ → trễ → vắng; the orange bubble marks a
 * comment already written and opens it.
 */
export function AttendanceGrid({ book, students, sessions, onSet, onFillColumn, onClearColumn, onOpenSession }: AttendanceGridProps) {
  const heldNumbers = sessions.filter((s) => s.held).map((s) => s.number);

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 shadow-[0_1px_3px_rgba(15,23,42,0.08),0_6px_16px_-4px_rgba(15,23,42,0.08)] overflow-x-auto">
      <table className="border-separate border-spacing-x-1.5 border-spacing-y-1 min-w-full">
        <thead>
          <tr>
            <th className="sticky left-0 z-[1] bg-white dark:bg-slate-900 min-w-[150px] text-left text-[10px] font-bold uppercase tracking-wide text-slate-400 px-3 pt-3 align-bottom">
              Học viên
            </th>
            {sessions.map((s) => {
              const marked = students.some((st) => attendanceOf(book, s.number, st.id));
              const meta = TYPE_META[s.type];
              return (
                <th key={s.number} className="min-w-[64px] px-0 pt-3 align-bottom">
                  <button
                    type="button"
                    onClick={() => onOpenSession(s.number)}
                    title={`Mở buổi ${s.number} — ${meta.label}`}
                    className={`w-full rounded-lg px-1.5 py-1.5 text-center transition-colors ${
                      s.held
                        ? 'bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-500/15'
                        : 'bg-slate-50 dark:bg-slate-800/40 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="block text-xs font-bold text-slate-800 dark:text-slate-100"># {s.number}</span>
                    <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {s.dateLabel ?? '—'}
                    </span>
                    {s.type !== 'programming' && s.type !== 'robotics' && (
                      <span className={`mt-0.5 inline-block px-1 rounded border text-[9px] font-bold ${meta.chip}`}>
                        {s.type === 'summary' ? 'Demo' : 'Dự án'}
                      </span>
                    )}
                  </button>
                  {students.length > 0 &&
                    (marked ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Xóa điểm danh buổi ${s.number}? Điểm và nhận xét vẫn được giữ.`)) onClearColumn(s.number);
                        }}
                        title={`Xóa điểm danh buổi ${s.number}`}
                        className="mt-1 w-full text-[10px] font-semibold text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:underline"
                      >
                        <i className="fa-solid fa-eraser mr-1 text-[9px]" />
                        Xóa
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!s.held}
                        onClick={() => onFillColumn(s.number)}
                        title={s.held ? `Đặt cả lớp đúng giờ ở buổi ${s.number}` : `Buổi ${s.number} chưa diễn ra nên chưa điểm danh được`}
                        className="mt-1 w-full text-[10px] font-semibold text-indigo-600 dark:text-indigo-300 hover:underline disabled:text-slate-300 dark:disabled:text-slate-600 disabled:no-underline disabled:cursor-not-allowed"
                      >
                        <i className="fa-solid fa-check-double mr-1 text-[9px]" />
                        Cả lớp
                      </button>
                    ))}
                </th>
              );
            })}
            <th className="min-w-[78px] text-[10px] font-bold uppercase tracking-wide text-slate-400 pt-3 align-bottom px-2">
              Chuyên cần
            </th>
          </tr>
        </thead>
        <tbody>
          {students.map((student) => {
            const total = studentAttendance(book, student.id, heldNumbers);
            const came = total.present + total.late;
            return (
              <tr key={student.id}>
                <td className="sticky left-0 z-[1] bg-white dark:bg-slate-900 px-3 py-1 text-sm font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                  {student.name}
                </td>
                {sessions.map((s) => {
                  const status = attendanceOf(book, s.number, student.id);
                  const hasText = hasFeedbackText(studentFeedback(book, s.number, student.id));
                  const meta = status ? ATTENDANCE_META[status] : null;
                  return (
                    <td key={s.number} className="text-center">
                      <div className="flex items-center justify-center gap-0.5">
                        <button
                          type="button"
                          disabled={!s.held && !status}
                          onClick={() => onSet(s.number, student.id, nextAttendance(status))}
                          title={!s.held && !status ? `Buổi ${s.number} chưa diễn ra nên chưa điểm danh được` : `${student.name} · buổi ${s.number}: ${meta ? meta.label : 'chưa điểm danh'} — bấm để đổi`}
                          className={`w-9 h-9 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent ${
                            meta ? meta.text : 'text-slate-300 dark:text-slate-600'
                          }`}
                        >
                          <i className={`fa-solid ${meta ? meta.icon : 'fa-minus'} ${meta ? 'text-base' : 'text-xs'}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenSession(s.number, student.id)}
                          title={hasText ? 'Đã có nhận xét — bấm để mở' : 'Mở nhận xét của học viên'}
                          className={`w-5 h-5 rounded flex items-center justify-center text-[11px] ${
                            hasText
                              ? 'text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-500/10'
                              : 'text-transparent hover:text-slate-300 dark:hover:text-slate-600'
                          }`}
                        >
                          <i className="fa-solid fa-comment-dots" />
                        </button>
                      </div>
                    </td>
                  );
                })}
                <td className="text-center px-2">
                  {total.marked === 0 ? (
                    <span className="text-xs text-slate-300 dark:text-slate-600">—</span>
                  ) : (
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        total.absent > 0 ? 'text-rose-600 dark:text-rose-400' : total.late > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                      title={`Đúng giờ ${total.present} · trễ ${total.late} · vắng ${total.absent}`}
                    >
                      {came}/{total.marked}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
