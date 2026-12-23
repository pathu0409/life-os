import {
  ATTENDANCE_STATUSES,
  feedbackCriteriaFor,
  FEEDBACK_SCORES,
  hasFeedbackText,
  rubricText,
  scoredCount,
  suggestHomeworkScore,
  type AttendanceStatus,
  type FeedbackKind,
  type FeedbackRequest,
  type FeedbackScore,
  type FeedbackText,
  type HomeworkStats,
  type StudentFeedback,
} from '@life-os/core';
import { ATTENDANCE_META, FIELD_CLASS, SCORE_ACTIVE, SCORE_IDLE } from './feedbackStyle';
import { CopyFeedbackButton, ThreePartEditor } from './ThreePartEditor';

export function AttendanceToggle({
  value,
  onChange,
}: {
  value: AttendanceStatus | null;
  /** `null` when the active segment is tapped again — a slip of the finger is undone by tapping it back. */
  onChange: (status: AttendanceStatus | null) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Điểm danh" className="inline-flex rounded-lg overflow-hidden border border-slate-300 dark:border-slate-600">
      {ATTENDANCE_STATUSES.map((status) => {
        const meta = ATTENDANCE_META[status];
        const active = value === status;
        return (
          <button
            key={status}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(active ? null : status)}
            title={active ? `${meta.label} — bấm lần nữa để bỏ` : meta.label}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold border-r last:border-r-0 border-slate-300 dark:border-slate-600 transition-colors ${
              active
                ? meta.active
                : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <i className={`fa-solid ${meta.icon} text-[10px]`} />
            <span className="hidden sm:inline">{meta.short}</span>
          </button>
        );
      })}
    </div>
  );
}

interface StudentCardProps {
  name: string;
  attendance: AttendanceStatus | null;
  onAttendance: (status: AttendanceStatus | null) => void;
  kind: FeedbackKind;
  feedback: StudentFeedback;
  stale: boolean;
  busy: boolean;
  /** The request the AI would get, or null when there is nothing to base a comment on yet. */
  request: FeedbackRequest | null;
  homework: HomeworkStats | null;
  onScore: (criterionId: string, score: FeedbackScore, replaceNote?: boolean) => void;
  onClearCriterion: (criterionId: string) => void;
  onNote: (criterionId: string, note: string) => void;
  onText: (patch: Partial<FeedbackText>) => void;
  onGenerate: () => void;
  /** Teacher looked over what was carried from an earlier session and keeps it as it is. */
  onConfirmCarried: () => void;
}

/** The selected student: attendance in the header, then the scoring and the comment. Locked until attendance is taken. */
export function StudentEditor(props: StudentCardProps) {
  const { kind, feedback, attendance, request, busy, stale } = props;
  const absent = attendance === 'absent';
  const criteria = feedbackCriteriaFor(kind);
  const progress = scoredCount(feedback, kind);
  // The demo session also carries the whole course so far, shown above the criteria as background.
  const course = request?.mode === 'student' ? (request.course ?? null) : null;
  const done = hasFeedbackText(feedback);

  const unmarked = attendance === null;

  return (
    <div className="rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
      <div className="flex flex-wrap items-center gap-3 px-3 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-700">
        <span className="w-10 h-10 shrink-0 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-base font-bold">
          {props.name.trim().slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 mr-auto">
          <p className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug break-words">{props.name}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {`${progress.scored}/${progress.total} tiêu chí${done ? ' · đã có nhận xét' : ''}`}
          </p>
        </div>
        <AttendanceToggle value={attendance} onChange={props.onAttendance} />
      </div>

      {unmarked && (
        <div className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
          <i className="fa-solid fa-user-clock text-3xl opacity-50 block mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Chưa điểm danh học viên này</p>
          <p className="text-xs mt-1">Chọn Đúng giờ / Đi trễ / Vắng ở góc trên để bắt đầu nhận xét.</p>
        </div>
      )}
      {absent && (
        <div className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
          <i className="fa-solid fa-user-slash text-3xl text-rose-400 block mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Vắng buổi này</p>
          <p className="text-xs mt-1">Không chấm điểm và không tạo nhận xét cho học viên vắng.</p>
        </div>
      )}

      {!unmarked && !absent && (
        <div className="border-t border-slate-200 dark:border-slate-700 px-3 sm:px-4 py-3 space-y-3">
          {feedback.carriedFrom !== null && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-violet-200 dark:border-violet-500/30 bg-violet-50 dark:bg-violet-500/10 px-3 py-2 text-xs text-violet-900 dark:text-violet-100">
              <i className="fa-solid fa-clone text-violet-500" />
              <span className="mr-auto">
                Đã chép điểm và nhận xét từ <b>buổi {feedback.carriedFrom}</b>. Chỉ sửa chỗ nào có thay đổi.
              </span>
              <button
                type="button"
                onClick={props.onConfirmCarried}
                className="px-2.5 py-1 rounded-md bg-violet-600 text-white font-bold hover:bg-violet-700"
              >
                Giữ nguyên
              </button>
            </div>
          )}
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-start">
          <div className="space-y-3 min-w-0">
          {course && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Quá trình cả khóa <span className="font-medium normal-case">(bổ sung vào nhận xét)</span>
              </p>
              <CourseOverview course={course} />
            </div>
          )}
            <div className="divide-y divide-slate-200 dark:divide-slate-700">
              {criteria.map((criterion) => {
                const entry = feedback.entries[criterion.id];
                const suggested = criterion.fromHomework ? suggestHomeworkScore(props.homework) : null;
                return (
                  <div key={criterion.id} className="grid gap-1.5 sm:grid-cols-[140px_1fr] py-2 first:pt-0 last:pb-0">
                    <div className="min-w-0" title={criterion.hint}>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-snug">{criterion.label}</p>
                    </div>
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {FEEDBACK_SCORES.map((score) => {
                          const on = entry?.score === score;
                          return (
                            <button
                              key={score}
                              type="button"
                              aria-pressed={on}
                              title={on ? 'Bấm lần nữa để bỏ điểm' : rubricText(kind as FeedbackKind, criterion.id, score)}
                              onClick={() => {
                                if (on) return props.onClearCriterion(criterion.id);
                                // A note the teacher rewrote is theirs: ask before swapping it for the new level's wording.
                                const replace = entry?.edited
                                  ? window.confirm('Ghi chú này bạn đã sửa tay. Thay bằng mô tả mẫu của mức mới?')
                                  : undefined;
                                props.onScore(criterion.id, score, replace);
                              }}
                              className={`w-8 h-8 rounded-full border text-sm font-bold transition-all ${
                                on ? SCORE_ACTIVE[score] : SCORE_IDLE
                              }`}
                            >
                              {score}
                            </button>
                          );
                        })}
                        {suggested !== null && props.homework && (
                          <button
                            type="button"
                            onClick={() => props.onScore(criterion.id, suggested, entry?.edited ? undefined : true)}
                            title={`Nộp ${props.homework.submitted + props.homework.graded}/${props.homework.total} bài (${props.homework.percent}%)`}
                            className="ml-1 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-dashed border-indigo-300 dark:border-indigo-500/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/10"
                          >
                            <i className="fa-solid fa-wand-magic-sparkles text-[10px]" />
                            Gợi ý {suggested} · nộp {props.homework.percent}%
                          </button>
                        )}
                        {entry?.edited && (
                          <button
                            type="button"
                            onClick={() => props.onNote(criterion.id, '')}
                            className="ml-auto text-[11px] font-semibold text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-300"
                          >
                            <i className="fa-solid fa-rotate-left text-[10px] mr-1" />
                            Dùng mô tả mẫu
                          </button>
                        )}
                      </div>
                      {entry ? (
                        <textarea
                          value={entry.note}
                          onChange={(e) => props.onNote(criterion.id, e.target.value)}
                          rows={Math.min(4, Math.max(2, Math.ceil(entry.note.length / 60)))}
                          aria-label={`Mô tả ${criterion.label}`}
                          className={FIELD_CLASS}
                        />
                      ) : (
                        <p className="text-xs text-slate-400 dark:text-slate-500 italic">Chọn mức điểm để điền sẵn mô tả.</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-300 dark:border-slate-600/60 p-3 space-y-3 xl:sticky xl:top-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100 mr-auto">
                Nhận xét cho phụ huynh
              </p>
              {stale && (
                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                  <i className="fa-solid fa-triangle-exclamation text-[10px]" />
                  Dữ liệu đã đổi — nên tạo lại
                </span>
              )}
              <button
                type="button"
                disabled={!request || busy}
                onClick={props.onGenerate}
                title={request ? 'AI viết nhận xét từ các mô tả ở trên' : 'Chấm ít nhất một tiêu chí trước'}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold btn-brand disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : 'fa-wand-magic-sparkles'} text-[11px]`} />
                {busy ? 'Đang viết…' : done ? 'Tạo lại' : 'Tạo nhận xét'}
              </button>
              <CopyFeedbackButton value={feedback} />
            </div>
            <ThreePartEditor value={feedback} onChange={props.onText} disabled={busy} />
          </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** What the final summary is built from, so the teacher sees the evidence before asking for it. */
function CourseOverview({ course }: { course: Extract<FeedbackRequest, { mode: 'course' }> }) {
  const { attendance, criteria } = course;
  const request = course;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
        <span className="px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
          Đúng giờ {attendance.present}
        </span>
        <span className="px-2 py-1 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
          Trễ {attendance.late}
        </span>
        <span className="px-2 py-1 rounded-md bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">
          Vắng {attendance.absent}
        </span>
        <span className="px-2 py-1 text-slate-500 dark:text-slate-400">trên {request.totalSessions} buổi</span>
      </div>
      <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {criteria.map((c) => (
          <li key={c.label} className="min-w-0">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">{c.label}</span>
              <span className="tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                {c.average}/5
                {c.last !== c.first && (
                  <i
                    className={`fa-solid ${c.last > c.first ? 'fa-arrow-trend-up text-emerald-500' : 'fa-arrow-trend-down text-rose-500'} ml-1.5 text-[10px]`}
                  />
                )}
              </span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(c.average / 5) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
