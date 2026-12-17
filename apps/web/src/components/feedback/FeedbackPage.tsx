import { useMemo, useRef, useState } from 'react';
import type { FeedbackBook, JobActivity } from '@life-os/core';
import {
  attendanceOf,
  buildClassTimeline,
  classProgress,
  clearAllAttendance,
  clearAttendance,
  curriculumKey,
  FEEDBACK_SUBJECTS,
  feedbackSessionType,
  formatDateYYYYMMDD,
  hasClassText,
  hasFeedbackText,
  milestoneRuleFor,
  moveStudent,
  openAttendance,
  parseLocalDate,
  sessionAttendance,
  setAttendance,
  setSubject,
  studentFeedback,
  subjectFromName,
} from '@life-os/core';
import { useJobStore, useTaskStore } from '../../lib/stores';
import { useToastStore } from '../../lib/toastStore';
import { AiKeysButton } from './AiKeysButton';
import { AttendanceGrid, type GridSession } from './AttendanceGrid';
import { TYPE_META } from './feedbackStyle';
import { SessionPanel } from './SessionPanel';

export function FeedbackMigrationNotice() {
  return (
    <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-4 flex gap-3">
      <i className="fa-solid fa-database text-rose-500 dark:text-rose-400 mt-0.5" />
      <div className="min-w-0 text-xs text-rose-900 dark:text-rose-200 space-y-1.5 leading-relaxed">
        <p className="font-bold">Cơ sở dữ liệu chưa có cột cho nhận xét — mọi thay đổi sẽ không được lưu.</p>
        <p>
          Mở Supabase → SQL Editor và chạy file <b>supabase/migrations/0012_class_feedback.sql</b>, rồi tải lại trang.
        </p>
        <pre className="bg-white/70 dark:bg-slate-900/60 rounded-lg p-2.5 overflow-x-auto text-[10px] font-mono">
          {"alter table public.job_activities\n  add column if not exists feedback jsonb not null default '{}'::jsonb;"}
        </pre>
      </div>
    </div>
  );
}

const shortDate = (dateStr: string) => {
  const d = parseLocalDate(dateStr);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/**
 * One class's feedback. Like the homework board it edits a local copy and
 * saves behind it: saves are serialised, and one that lands while another is
 * in flight folds into a single follow-up write of the newest state.
 */
export function FeedbackBoard({
  activity,
  userId,
  view,
  onViewChange,
}: {
  activity: JobActivity;
  userId: string;
  view: 'attendance' | 'session';
  onViewChange: (view: 'attendance' | 'session') => void;
}) {
  const saveActivity = useJobStore((s) => s.saveActivity);
  const showToast = useToastStore((s) => s.show);
  const tasks = useTaskStore((s) => s.tasks);

  const [book, setBook] = useState<FeedbackBook>(activity.feedback);
  const latest = useRef(book);
  const activityRef = useRef(activity);
  activityRef.current = activity;
  const saving = useRef(false);
  const dirty = useRef(false);

  async function flush() {
    if (saving.current) {
      dirty.current = true;
      return;
    }
    saving.current = true;
    try {
      do {
        dirty.current = false;
        const a = activityRef.current;
        await saveActivity(userId, {
          id: a.id,
          jobId: a.jobId,
          name: a.name,
          rateAmount: a.rateAmount,
          periodCount: a.periodCount,
          checklist: a.checklist,
          isArchived: a.isArchived,
          feedback: latest.current,
        });
      } while (dirty.current);
    } catch {
      showToast('Không lưu được, thử lại nhé.', 'rose', 'fa-solid fa-triangle-exclamation');
    } finally {
      saving.current = false;
    }
  }

  /** Reorders the roster (shared with attendance and homework) and saves it with the class. */
  async function moveStudentBy(studentId: string, delta: -1 | 1) {
    const a = activityRef.current;
    const homework = moveStudent(a.homework, studentId, delta);
    if (homework === a.homework) return;
    try {
      await saveActivity(userId, {
        id: a.id,
        jobId: a.jobId,
        name: a.name,
        rateAmount: a.rateAmount,
        periodCount: a.periodCount,
        checklist: a.checklist,
        isArchived: a.isArchived,
        homework,
      });
    } catch {
      showToast('Không lưu được thứ tự, thử lại nhé.', 'rose', 'fa-solid fa-triangle-exclamation');
    }
  }

  /** Applies a change to the newest book, so a slow AI answer never overwrites edits made while it was thinking. */
  function update(fn: (book: FeedbackBook) => FeedbackBook) {
    const next = fn(latest.current);
    if (next === latest.current) return;
    latest.current = next;
    setBook(next);
    void flush();
  }

  // The subject the teacher picked wins over the code in the class name, so a class called anything still gets the
  // right criteria; with none picked it follows the code (C4K → Lập trình, ROB → Robotics).
  const subject = book.subject ?? subjectFromName(activity.name);
  const courseKey = curriculumKey(activity.name, book.subject);
  const rule = milestoneRuleFor(courseKey);
  const demo = rule?.demo ?? 14;
  const students = activity.homework.students;
  const studentIds = students.map((s) => s.id);

  const today = formatDateYYYYMMDD(new Date());
  const progress = useMemo(
    () => classProgress(tasks, { jobId: activity.jobId, activityId: activity.id }, today),
    [tasks, activity.jobId, activity.id, today]
  );
  const dateByNumber = useMemo(() => {
    const map = new Map<number, string>();
    for (const s of buildClassTimeline(tasks, { jobId: activity.jobId, activityId: activity.id }).sessions) {
      if (s.number !== null && !map.has(s.number)) map.set(s.number, s.dateStr);
    }
    return map;
  }, [tasks, activity.jobId, activity.id]);

  const sessions: GridSession[] = useMemo(
    () =>
      Array.from({ length: demo }, (_, i) => i + 1).map((n) => ({
        number: n,
        dateLabel: dateByNumber.has(n) ? shortDate(dateByNumber.get(n)!) : null,
        type: feedbackSessionType(courseKey, n) ?? 'programming',
        held: n <= progress.held,
      })),
    [demo, dateByNumber, courseKey, progress.held]
  );

  const [session, setSession] = useState(() => Math.min(demo, Math.max(1, progress.held)));
  const [focusStudentId, setFocusStudentId] = useState<string | null>(null);

  function openSession(n: number, studentId?: string) {
    setSession(n);
    setFocusStudentId(studentId ?? null);
    onViewChange('session');
  }

  const subjectPicker = (
    <div
      role="radiogroup"
      aria-label="Bộ môn của lớp"
      title="Chọn môn để chấm đúng bộ tiêu chí, kể cả khi mã lớp không phải C4K hay ROB"
      className={`inline-flex items-center rounded-lg border overflow-hidden ${subject ? 'border-slate-300 dark:border-slate-600' : 'border-amber-400 ring-2 ring-amber-200 dark:ring-amber-500/30'}`}
    >
      <span className="px-2 text-[11px] font-bold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 self-stretch flex items-center">Bộ môn</span>
      {FEEDBACK_SUBJECTS.map((sub) => (
        <button
          key={sub.key}
          type="button"
          role="radio"
          aria-checked={subject === sub.key}
          onClick={() => update((b) => setSubject(b, sub.key))}
          className={`px-3 py-1.5 text-xs font-bold ${subject === sub.key ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
        >
          {sub.label}
        </button>
      ))}
    </div>
  );

  if (!rule) {
    return (
      <div className="rounded-2xl border border-dashed border-amber-300 dark:border-amber-500/40 bg-white dark:bg-slate-900 px-4 py-12 text-center space-y-3">
        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Lớp này thuộc bộ môn nào?</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
          Tên lớp không có mã C4K hay ROB nên cần chọn môn để biết chia buổi và chấm theo tiêu chí nào. Chọn một lần, lớp nhớ mãi.
        </p>
        <div className="flex justify-center">{subjectPicker}</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {subjectPicker}
        {!book.subject && <span className="text-[11px] text-slate-500 dark:text-slate-400">Tự nhận từ mã lớp — bấm để đổi.</span>}
        <span className="ml-auto">
          <AiKeysButton />
        </span>
      </div>
      {students.length === 0 ? (
        <div className="text-center py-14 text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl">
          <i className="fa-solid fa-users text-3xl opacity-50 block mb-2" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Lớp chưa có học viên</p>
          <p className="text-xs mt-1">
            Thêm danh sách học viên ở trang <b>Bài tập</b> → “Bài tập &amp; học viên”, danh sách này dùng chung cho nhận xét.
          </p>
        </div>
      ) : view === 'attendance' ? (
        <div className="space-y-3">
          <p className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              <i className="fa-solid fa-check text-emerald-500 mr-1" />
              Đúng giờ
            </span>
            <span>
              <i className="fa-solid fa-clock text-amber-500 mr-1" />
              Đi trễ
            </span>
            <span>
              <i className="fa-solid fa-xmark text-rose-500 mr-1" />
              Vắng
            </span>
            <span>
              <i className="fa-solid fa-comment-dots text-orange-500 mr-1" />
              Đã có nhận xét
            </span>
            <span className="text-slate-400">Bấm vào ô để đổi trạng thái (bấm tiếp để gỡ); bấm tên buổi để mở nhận xét.</span>
            <button
              type="button"
              disabled={Object.keys(book.attendance).length === 0}
              onClick={() => {
                if (window.confirm('Xóa toàn bộ điểm danh của lớp này? Điểm và nhận xét vẫn được giữ.')) update(clearAllAttendance);
              }}
              className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 dark:hover:bg-rose-500/10 dark:hover:text-rose-300 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <i className="fa-solid fa-rotate-left text-[10px]" />
              Đặt lại toàn bộ điểm danh
            </button>
          </p>
          <AttendanceGrid
            book={book}
            students={students}
            sessions={sessions}
            onSet={(n, id, status) => update((b) => setAttendance(b, n, id, status))}
            onFillColumn={(n) => update((b) => openAttendance(b, n, studentIds))}
            onClearColumn={(n) => update((b) => clearAttendance(b, n))}
            onOpenSession={openSession}
          />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Chọn buổi">
            {sessions.map((s) => {
              const active = s.number === session;
              const meta = TYPE_META[s.type];
              const count = sessionAttendance(book, s.number, studentIds);
              const commented = studentIds.some((id) => hasFeedbackText(studentFeedback(book, s.number, id)));
              const classDone = hasClassText(book.classNotes[String(s.number)] ?? { text: '' });
              const absent = studentIds.filter((id) => attendanceOf(book, s.number, id) === 'absent').length;
              return (
                <button
                  key={s.number}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => openSession(s.number)}
                  className={`relative shrink-0 min-w-[76px] rounded-xl border px-2.5 py-2 text-center transition-all ${
                    active
                      ? 'border-indigo-500 bg-indigo-600 text-white shadow-md'
                      : s.held
                        ? 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-indigo-300 dark:hover:border-indigo-500/60'
                        : 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 text-slate-400 hover:border-indigo-300'
                  }`}
                >
                  <span className="block text-sm font-bold"># {s.number}</span>
                  <span className={`block text-[10px] font-semibold tabular-nums ${active ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'}`}>
                    {s.dateLabel ?? '—'}
                  </span>
                  <span
                    className={`mt-1 inline-block px-1.5 rounded border text-[9px] font-bold ${active ? 'bg-white/20 border-white/30 text-white' : meta.chip}`}
                  >
                    {s.type === 'summary' ? 'Demo' : meta.label}
                  </span>
                  <span className="mt-1 flex items-center justify-center gap-1 text-[10px] h-3">
                    {count.marked > 0 && <i className={`fa-solid fa-user-check ${active ? 'text-indigo-100' : 'text-slate-400'}`} title="Đã điểm danh" />}
                    {absent > 0 && <span className={active ? 'text-rose-200' : 'text-rose-500'}>{absent}✕</span>}
                    {commented && <i className={`fa-solid fa-comment-dots ${active ? 'text-white' : 'text-orange-500'}`} title="Đã có nhận xét" />}
                    {classDone && <i className={`fa-solid fa-people-group ${active ? 'text-white' : 'text-indigo-500'}`} title="Đã có nhận xét chung" />}
                  </span>
                </button>
              );
            })}
          </div>

          <SessionPanel
            key={`${session}:${focusStudentId ?? ''}`}
            book={book}
            update={update}
            getBook={() => latest.current}
            className={courseKey}
            session={session}
            dateLabel={dateByNumber.has(session) ? parseLocalDate(dateByNumber.get(session)!).toLocaleDateString('vi-VN') : null}
            held={session <= progress.held}
            demo={demo}
            students={students}
            homework={activity.homework}
            focusStudentId={focusStudentId}
            onMoveStudent={moveStudentBy}
          />
        </div>
      )}
    </div>
  );
}
