import { useEffect, useRef, useState } from 'react';
import {
  attendanceOf,
  buildClassRequest,
  scoringKind,
  buildStudentRequest,
  CARRIED_MARK,
  carryForward,
  confirmCarried,
  recurringConcerns,
  anonymizeRequest,
  fillName,
  clearAttendance,
  clearCriterion,
  emptyClassFeedback,
  feedbackSessionType,
  hasClassText,
  hasFeedbackText,
  hashString,
  homeworkStats,
  mentionsHomework,
  setMentionsHomework,
  sessionAttendance,
  setAttendance,
  setClassFeedback,
  setCriterionNote,
  setCriterionScore,
  scoredCount,
  setStudentText,
  setTeacherTitle,
  studentFeedback,
  type FeedbackBook,
  type FeedbackRequest,
  type HomeworkBook,
  type HomeworkStudent,
} from '@life-os/core';
import { requestClassText, requestFeedback } from '../../lib/feedbackAi';
import { useToastStore } from '../../lib/toastStore';
import { FIELD_CLASS, TYPE_META } from './feedbackStyle';
import { StudentEditor } from './StudentCard';
import { StudentList, studentStatus, type StudentListRow } from './StudentList';
import { ClassTextEditor, CopyClassButton } from './ThreePartEditor';

interface SessionPanelProps {
  book: FeedbackBook;
  /** Applies a change to the newest book — safe to call after an `await`. */
  update: (fn: (book: FeedbackBook) => FeedbackBook) => void;
  getBook: () => FeedbackBook;
  className: string;
  session: number;
  dateLabel: string | null;
  /** The class has reached this session; before that nobody can be checked in. */
  held: boolean;
  demo: number;
  students: HomeworkStudent[];
  homework: HomeworkBook;
  focusStudentId: string | null;
}

const WARN_ICON = 'fa-solid fa-triangle-exclamation';
// `previous` (earlier sessions' wording, only there to vary the phrasing) must not make a comment look out of date.
// The same goes for `siblings` (other students' openings) and `change` (vs the last session): variety hints, not the data a comment rests on.
const HASH_SKIP = new Set(['previous', 'siblings', 'change']);
const hashOf = (request: FeedbackRequest) => hashString(JSON.stringify(request, (key, value) => (HASH_SKIP.has(key) ? undefined : value)));

/** One session: attendance and a card per student, and beside them the class-wide comment that gathers them up. */
export function SessionPanel(props: SessionPanelProps) {
  const { book, update, getBook, className, session, students, homework } = props;
  const showToast = useToastStore((s) => s.show);
  const type = feedbackSessionType(className, session);
  // The demo session is scored like any other (presentation, questions…); the course so far is only background for the AI.
  const isSummary = type === 'summary';
  const kind = scoringKind(className, session);
  const ids = students.map((s) => s.id);
  const [selectedId, setSelectedId] = useState<string | null>(props.focusStudentId ?? students[0]?.id ?? null);
  const teacher = book.teacher;
  // The class-wide comment is out of the way until asked for: the student cards are what most of the time goes on.
  const [classOpen, setClassOpen] = useState(false);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  // Set when a comment was asked for before choosing Thầy/Cô, so the reminder stays on screen until it is chosen.
  const [teacherMissing, setTeacherMissing] = useState(false);
  const bulkRunning = useRef(false);
  // Project sessions and the demo are about the final product: the system's homework record is never used there.
  // Whether the student worked on the product at home this week comes only from the form's own criterion.
  const productSession = type === 'project' || isSummary;
  // Whether this session's comments mention homework: ticked by default, the teacher can leave it out for a session.
  const mentionHomework = mentionsHomework(book, session);

  // Everyone present with nothing yet for this session starts from their last attended session's marks and
  // wording, so the teacher only edits what changed. Keyed on attendance so it also runs as people are checked in.
  const attendanceKey = ids.map((id) => attendanceOf(book, session, id) ?? '-').join('');
  useEffect(() => {
    if (type) update((b) => carryForward(b, className, session, ids));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attendanceKey, session, className]);

  // Comments written before changes were tracked (or typed by hand) have no baseline, so edits to the scores or to the
  // student comments they were built from were never flagged. Take the data as it is on opening the session as that baseline.
  const sessionRecords = Object.keys(book.sessions[String(session)] ?? {}).length;
  const hasClassNote = Boolean(book.classNotes[String(session)]?.text);
  useEffect(() => {
    if (!type) return;
    update((b) => {
      let next = b;
      for (const id of ids) {
        const fb = studentFeedback(next, session, id);
        const att = attendanceOf(next, session, id);
        if (!hasFeedbackText(fb) || fb.generatedFrom !== null || fb.carriedFrom !== null || att === null || att === 'absent') continue;
        const hw = productSession ? null : homeworkStats(homework, id, session);
        const r = buildStudentRequest(next, className, session, id, hw);
        if (r) next = setStudentText(next, session, id, {}, hashOf(r));
      }
      const cf = next.classNotes[String(session)];
      if (cf && hasClassText(cf) && cf.generatedFrom === null) {
        const cr = buildClassRequest(next, className, session, ids);
        if (cr) next = setClassFeedback(next, session, { generatedFrom: hashOf(cr) });
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, className, sessionRecords, hasClassNote]);

  if (!type) return null;

  const hwFor = (id: string) => (productSession ? null : homeworkStats(homework, id, session));

  function studentRequest(b: FeedbackBook, id: string): FeedbackRequest | null {
    return buildStudentRequest(b, className, session, id, hwFor(id));
  }

  function setBusyFor(key: string, on: boolean) {
    setBusy((current) => {
      const next = new Set(current);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  /** False (and a visible reminder) when Thầy/Cô has not been chosen: the comments address the teacher by it. */
  function requireTeacher(): boolean {
    if (getBook().teacher) return true;
    setTeacherMissing(true);
    showToast('Chưa chọn Thầy hay Cô — hãy chọn ở góc trên rồi tạo lại nhận xét.', 'rose', WARN_ICON);
    return false;
  }

  async function generateStudent(id: string): Promise<boolean> {
    if (!requireTeacher()) return false;
    const request = studentRequest(getBook(), id);
    if (!request) {
      showToast('Hãy chấm ít nhất một tiêu chí trước.', 'indigo');
      return false;
    }
    setBusyFor(id, true);
    try {
      const out = await requestFeedback(anonymizeRequest(request, students, id), teacher!);
      const name = students.find((s) => s.id === id)?.name ?? '';
      update((b) => setStudentText(b, session, id, fillName({ ...out }, name), hashOf(request)));
      return true;
    } catch (err) {
      showToast((err as Error).message, 'rose', WARN_ICON);
      return false;
    } finally {
      setBusyFor(id, false);
    }
  }

  async function generateClass() {
    if (!requireTeacher()) return;
    const request = buildClassRequest(getBook(), className, session, ids);
    if (!request) {
      showToast('Chưa có nhận xét của học viên nào để tổng hợp.', 'indigo');
      return;
    }
    setBusyFor('class', true);
    try {
      const text = await requestClassText(anonymizeRequest(request, students, null), teacher!);
      update((b) => setClassFeedback(b, session, { text, generatedFrom: hashOf(request) }));
    } catch (err) {
      showToast((err as Error).message, 'rose', WARN_ICON);
    } finally {
      setBusyFor('class', false);
    }
  }

  const isStale = (generatedFrom: string | null, request: FeedbackRequest | null) =>
    generatedFrom !== null && (!request || generatedFrom !== hashOf(request));

  // Everyone who has something to base a comment on and no comment, an out-of-date one, or one only copied from an earlier session.
  const pending = students.filter((s) => {
    const att = attendanceOf(book, session, s.id);
    if (att === null || att === 'absent') return false;
    const request = studentRequest(book, s.id);
    if (!request) return false;
    const fb = studentFeedback(book, session, s.id);
    return !hasFeedbackText(fb) || fb.carriedFrom !== null || isStale(fb.generatedFrom, request);
  });

  // Everyone present with enough data, whether or not they already have a comment — for rewriting the lot.
  const regenerable = students.filter((s) => {
    const att = attendanceOf(book, session, s.id);
    return att !== null && att !== 'absent' && studentRequest(book, s.id) !== null;
  });

  async function generateAll(all = false) {
    if (bulkRunning.current || !requireTeacher()) return;
    if (all && !window.confirm(`Tạo lại nhận xét của ${regenerable.length} học viên? Nhận xét hiện có (kể cả phần bạn đã sửa) sẽ bị thay thế.`)) return;
    bulkRunning.current = true;
    const queue = all ? [...regenerable] : [...pending];
    const total = queue.length;
    let ok = 0;
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        if (await generateStudent(next.id)) ok += 1;
      }
    };
    await Promise.all([worker(), worker()]);
    bulkRunning.current = false;
    showToast(`Đã tạo ${ok}/${total} nhận xét.`, ok === total ? 'emerald' : 'indigo');
  }

  const count = sessionAttendance(book, session, ids);
  const withText = ids.filter(
    (id) => attendanceOf(book, session, id) !== 'absent' && hasFeedbackText(studentFeedback(book, session, id))
  ).length;
  const classFb = book.classNotes[String(session)] ?? emptyClassFeedback();
  const classRequest = buildClassRequest(book, className, session, ids);
  // The class comment is built from the student comments: out of date when they changed, or while some are still only copied/old.
  const classStale = isStale(classFb.generatedFrom, classRequest) || (hasClassText(classFb) && pending.length > 0);
  const presentCount = count.present + count.late;
  const meta = TYPE_META[type];

  const rows: StudentListRow[] = students.map((s) => {
    const att = attendanceOf(book, session, s.id);
    const fb = studentFeedback(book, session, s.id);
    const request = studentRequest(book, s.id);
    const status = studentStatus(
      att,
      hasFeedbackText(fb),
      isStale(fb.generatedFrom, request),
      Object.keys(fb.entries).length > 0,
      fb.carriedFrom !== null
    );
    const sc = scoredCount(fb, kind!);
    let sub: string;
    if (status === 'unmarked') sub = 'Chưa điểm danh';
    else if (status === 'carried') sub = `Chép từ buổi ${fb.carriedFrom} · sửa nếu có đổi`;
    else if (status === 'absent') sub = 'Vắng buổi này';
    else sub = `${sc.scored}/${sc.total} tiêu chí${att === 'late' ? ' · trễ' : ''}`;
    return { id: s.id, name: s.name, attendance: att, status, sub };
  });
  const selected = students.find((s) => s.id === selectedId) ?? students[0] ?? null;
  const concerns = isSummary ? [] : recurringConcerns(book, className, session, ids);
  const givenOf = (id: string) => students.find((s) => s.id === id)?.name ?? '';
  const concernLine = (c: (typeof concerns)[number]) => `${givenOf(c.studentId)}: ${c.topics.join(', ')} (buổi ${c.sessions.join(', ')})`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3">
        <span className={`px-2 py-1 rounded-md border text-[11px] font-bold ${meta.chip}`}>{meta.label}</span>
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Buổi {session}
          {props.dateLabel && <span className="ml-2 text-sm font-semibold text-slate-500 dark:text-slate-400">{props.dateLabel}</span>}
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          {count.marked === 0 ? (
            <span className="text-slate-500 dark:text-slate-400">Chưa điểm danh</span>
          ) : (
            <>
              Có mặt <b>{presentCount}</b>/{students.length}
            </>
          )}
          {count.late > 0 && <span className="text-amber-600 dark:text-amber-400"> · {count.late} trễ</span>}
          {count.absent > 0 && <span className="text-rose-600 dark:text-rose-400"> · {count.absent} vắng</span>}
        </p>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <div
            role="radiogroup"
            aria-label="Xưng hô của giáo viên"
            title="Nhận xét sẽ xưng theo lựa chọn này"
            className={`inline-flex items-center rounded-lg border overflow-hidden ${teacher ? 'border-slate-300 dark:border-slate-600' : 'border-amber-400 ring-2 ring-amber-200 dark:ring-amber-500/30'}`}
          >
            <span className="px-2 text-[11px] font-bold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 self-stretch flex items-center">Giáo viên</span>
            {(['thầy', 'cô'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={teacher === t}
                onClick={() => update((b) => setTeacherTitle(b, t))}
                className={`px-3 py-1.5 text-xs font-bold capitalize ${teacher === t ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
              >
                {t === 'thầy' ? 'Thầy' : 'Cô'}
              </button>
            ))}
          </div>
          {!productSession && (
            <label
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Bỏ tích nếu buổi này không muốn nhắc bài tập về nhà trong nhận xét. Sau khi đổi, các nhận xét đã viết sẽ báo “nên tạo lại”."
            >
              <input
                type="checkbox"
                checked={mentionHomework}
                onChange={(e) => update((b) => setMentionsHomework(b, session, e.target.checked))}
                className="accent-indigo-600"
              />
              Nhắc bài tập về nhà
            </label>
          )}
          <button
            type="button"
            onClick={() => setClassOpen((v) => !v)}
            aria-expanded={classOpen}
            title="Hiện hoặc ẩn nhận xét chung của buổi"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border ${
              classOpen
                ? 'bg-gradient-to-br from-indigo-500 to-indigo-700 border-indigo-600 text-white'
                : 'border-indigo-200 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100'
            }`}
          >
            <i className="fa-solid fa-people-group text-[11px]" />
            Nhận xét chung
            {hasClassText(classFb) && !classStale && <i className="fa-solid fa-circle-check text-[10px]" title="Đã có" />}
            {classStale && <i className="fa-solid fa-triangle-exclamation text-[10px] text-amber-500" title="Nhận xét học viên đã đổi — nên tạo lại" />}
            {concerns.length > 0 && <span className="px-1.5 rounded bg-amber-500 text-white tabular-nums">{concerns.length}</span>}
          </button>
          <button
            type="button"
            disabled={!props.held}
            onClick={() => update((b) => ids.reduce((acc, id) => setAttendance(acc, session, id, 'present'), b))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
            title={props.held ? 'Đặt cả lớp là đúng giờ, rồi chỉ chạm vào bạn trễ hoặc vắng' : `Buổi ${session} chưa diễn ra nên chưa điểm danh được`}
          >
            <i className="fa-solid fa-check-double text-[11px]" />
            Cả lớp đúng giờ
          </button>
          <button
            type="button"
            disabled={count.marked === 0}
            onClick={() => {
              if (window.confirm(`Xóa điểm danh buổi ${session}? Điểm và nhận xét của học viên vẫn được giữ.`)) {
                update((b) => clearAttendance(b, session));
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 dark:hover:bg-rose-500/10 dark:hover:text-rose-300 disabled:opacity-50 disabled:cursor-not-allowed"
            title="Xóa điểm danh của buổi này (điểm và nhận xét vẫn giữ)"
          >
            <i className="fa-solid fa-eraser text-[11px]" />
            Xóa điểm danh
          </button>
          <button
            type="button"
            disabled={pending.length === 0 || bulkRunning.current}
            onClick={() => void generateAll()}
            title={
              pending.length === 0
                ? 'Chấm điểm học viên trước, hoặc mọi nhận xét đã được tạo'
                : 'Tạo nhận xét cho các học viên đã chấm điểm mà chưa có nhận xét'
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold btn-brand disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <i className="fa-solid fa-wand-magic-sparkles text-[11px]" />
            Tạo nhận xét cả lớp
            {pending.length > 0 && <span className="px-1.5 rounded bg-white/25 tabular-nums">{pending.length}</span>}
          </button>
          <button
            type="button"
            disabled={regenerable.length === 0 || bulkRunning.current}
            onClick={() => void generateAll(true)}
            title="Viết lại nhận xét của tất cả học viên có mặt, kể cả những bạn đã có nhận xét"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-indigo-300 dark:border-indigo-500/50 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <i className="fa-solid fa-rotate text-[11px]" />
            Tạo lại tất cả
            {regenerable.length > 0 && <span className="px-1.5 rounded bg-indigo-100 dark:bg-indigo-500/20 tabular-nums">{regenerable.length}</span>}
          </button>
        </div>
      </div>

      {teacherMissing && !teacher && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
          <i className="fa-solid fa-triangle-exclamation text-amber-500" />
          <span className="mr-auto font-semibold">Bạn chưa chọn xưng hô của giáo viên. Chọn Thầy hoặc Cô rồi bấm tạo nhận xét lại.</span>
          {(['thầy', 'cô'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                update((b) => setTeacherTitle(b, t));
                setTeacherMissing(false);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-bold hover:bg-amber-600"
            >
              {t === 'thầy' ? 'Thầy' : 'Cô'}
            </button>
          ))}
        </div>
      )}

      {count.marked === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-14 text-center">
          <i className="fa-solid fa-lock text-3xl text-slate-300 dark:text-slate-600 block mb-3" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {props.held ? `Buổi ${session} chưa điểm danh` : `Buổi ${session} chưa diễn ra`}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
            {props.held
              ? 'Cần điểm danh trước khi nhận xét. Bấm “Cả lớp đúng giờ” rồi chỉ chạm vào bạn trễ hoặc vắng, hoặc điểm danh từng bạn ở tab Điểm danh.'
              : `Lớp chưa học tới buổi này${props.dateLabel ? ` (dự kiến ${props.dateLabel})` : ''} nên chưa điểm danh và chưa nhận xét được. Đến buổi học thì quay lại.`}
          </p>
        </div>
      ) : (
        <>
          {classOpen && (
          <section className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/5">
            <div className="flex flex-wrap items-center gap-2.5 px-4 py-3">
              <span className="w-9 h-9 shrink-0 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                <i className="fa-solid fa-people-group text-sm" />
              </span>
              <div className="min-w-0 text-left mr-auto">
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isSummary ? 'Tổng kết chung của lớp' : `Nhận xét chung · Buổi ${session}`}
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                  Gom nhận xét của {withText}/{presentCount} học viên có mặt, chia thành các đoạn ngắn.
                </p>
              </div>
              {classStale && (
                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                  <i className="fa-solid fa-triangle-exclamation text-[10px]" />
                  {pending.length > 0 ? `Còn ${pending.length} học viên chưa tạo/cập nhật nhận xét` : 'Nhận xét học viên đã đổi — nên tạo lại'}
                </span>
              )}
              <button
                type="button"
                disabled={!classRequest || busy.has('class')}
                onClick={() => void generateClass()}
                title={classRequest ? 'AI gom các nhận xét học viên thành nhận xét chung' : 'Cần ít nhất một nhận xét học viên'}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold btn-brand disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <i className={`fa-solid ${busy.has('class') ? 'fa-spinner fa-spin' : 'fa-wand-magic-sparkles'} text-[11px]`} />
                {busy.has('class') ? 'Đang viết…' : hasClassText(classFb) ? 'Tạo lại nhận xét chung' : 'Nhận xét chung'}
              </button>
              <CopyClassButton value={classFb.text} />
            </div>
            {(
              <div className="grid gap-3 lg:grid-cols-[280px_minmax(0,1fr)] px-4 pb-4 border-t border-indigo-100 dark:border-indigo-500/20 pt-3">
                <div className="space-y-3">
                {concerns.length > 0 && (
                  <div className="rounded-lg border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-100">
                    <p className="font-bold mb-1">
                      <i className="fa-solid fa-triangle-exclamation mr-1.5" />
                      Nên nhắc riêng (lặp lại nhiều buổi)
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {concerns.map((c) => (
                        <li key={c.studentId}>{concernLine(c)}</li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() =>
                        update((b) => {
                          const cur = (b.classNotes[String(session)]?.text ?? '').trimEnd();
                          const add = concerns.map((c) => `Cân nhắc nhắc nhở ${concernLine(c)}`).join('\n');
                          return setClassFeedback(b, session, { text: cur ? `${cur}\n${add}` : add });
                        })
                      }
                      className="mt-2 px-2.5 py-1 rounded-md bg-amber-500 text-white font-bold hover:bg-amber-600"
                    >
                      Thêm vào nhận xét chung
                    </button>
                  </div>
                )}
                <label className="block">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300 mb-1 block">
                    Thông tin quan trọng của buổi
                  </span>
                  <textarea
                    value={classFb.note}
                    onChange={(e) => update((b) => setClassFeedback(b, session, { note: e.target.value }))}
                    rows={4}
                    placeholder="Ví dụ: cả lớp học lệch tiến độ vì nghỉ lễ, hôm nay làm bài kiểm tra…"
                    className={FIELD_CLASS}
                  />
                </label>
                </div>
                <ClassTextEditor
                  value={classFb.text}
                  onChange={(text) => update((b) => setClassFeedback(b, session, { text }))}
                  disabled={busy.has('class')}
                />
              </div>
            )}
          </section>
          )}

          <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)] items-start">
            <StudentList rows={rows} selectedId={selected?.id ?? null} onSelect={setSelectedId} />
            {selected && (
              <StudentEditor
                key={selected.id}
                name={selected.name}
                attendance={attendanceOf(book, session, selected.id)}
                onAttendance={(status) => update((b) => setAttendance(b, session, selected.id, status))}
                kind={kind!}
                feedback={studentFeedback(book, session, selected.id)}
                stale={isStale(studentFeedback(book, session, selected.id).generatedFrom, studentRequest(book, selected.id))}
                busy={busy.has(selected.id)}
                request={studentRequest(book, selected.id)}
                homework={hwFor(selected.id)}
                onScore={(criterionId, score, replaceNote) =>
                  update((b) => setCriterionScore(b, session, selected.id, kind!, criterionId, score, { replaceNote }))
                }
                onClearCriterion={(criterionId) => update((b) => clearCriterion(b, session, selected.id, criterionId))}
                onNote={(criterionId, note) =>
                  update((b) => setCriterionNote(b, session, selected.id, kind!, criterionId, note))
                }
                onText={(patch) =>
                  update((b) => {
                    // Editing copied wording by hand counts as reviewing it.
                    const copied = studentFeedback(b, session, selected.id).generatedFrom === CARRIED_MARK;
                    const r = copied ? studentRequest(b, selected.id) : null;
                    return setStudentText(b, session, selected.id, patch, r ? hashOf(r) : undefined);
                  })
                }
                onGenerate={() => void generateStudent(selected.id)}
                onConfirmCarried={() => {
                  const r = studentRequest(getBook(), selected.id);
                  update((b) => confirmCarried(b, session, selected.id, r ? hashOf(r) : undefined));
                }}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
