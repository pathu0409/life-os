import type { HomeworkBook } from '../types';
import { milestoneFor } from './classMilestones';
import {
  attendanceOf,
  feedbackCriteriaFor,
  feedbackSessionType,
  mentionsHomework,
  subjectLabelOf,
  scoringKind,
  sessionAttendance,
  studentAttendance,
  studentFeedback,
  type FeedbackBook,
  type FeedbackText,
} from './feedback';
import { FEEDBACK_KIND_LABEL } from './feedbackRubric';
import { homeworkCellSummary, homeworkNumbers, percentOf, submittedCount, tallyHomework } from './homework';

/**
 * Những gì gửi cho AI. KHÔNG có họ tên học viên: AI chạy trên cloud, mà tên và
 * nhận xét là dữ liệu của trẻ em. Nhận xét riêng từng bạn dùng chỗ giữ chỗ `{{TEN}}`
 * (xem feedbackNames.ts) mà trình duyệt điền tên thật vào sau khi nhận kết quả.
 *
 * Phần máy chủ (supabase/functions/generate-feedback) đọc đúng các hình dạng này.
 */

export interface HomeworkStats {
  /** Số bài đã tới hạn (các buổi đã học). */
  total: number;
  submitted: number;
  graded: number;
  redo: number;
  missing: number;
  /** 0–100, phần đã nộp trên tổng. */
  percent: number;
  /**
   * Mức độ nộp bài tính theo BUỔI (không theo số bài, vì buổi có 1 hay 2 bài): phụ huynh chỉ cần biết ít hay nhiều.
   * Chữ gửi cho AI không có con số, trừ khi `level` là 'veryFew'.
   */
  level: 'full' | 'most' | 'half' | 'few' | 'veryFew';
  /** Số buổi có bài tập và số buổi đã nộp (ít nhất một phần). */
  sessionsTotal: number;
  sessionsDone: number;
  /** Số thứ tự các buổi đã nộp, tăng dần — chỉ dùng để nêu rõ khi nộp quá ít. */
  doneSessions: number[];
}

export interface CriterionInput {
  label: string;
  score: number;
  /** Chữ cuối cùng của giáo viên cho tiêu chí này. */
  note: string;
  /** So với buổi gần nhất trước đó cũng chấm tiêu chí này (bỏ qua buổi vắng); không có thì bỏ trống. */
  change?: Change;
}

export type Change = 'better' | 'same' | 'worse';
const changeOf = (now: number, before: number | undefined): Change | undefined =>
  before === undefined ? undefined : now > before ? 'better' : now < before ? 'worse' : 'same';

/** Điểm gần nhất ở buổi trước buổi `sessionNumber` có chấm tiêu chí này (bỏ buổi vắng). */
function earlierScore(sessionNumber: number, scoreAt: (n: number) => number | undefined, absentAt: (n: number) => boolean): number | undefined {
  for (let n = sessionNumber - 1; n >= 1; n--) {
    if (absentAt(n)) continue;
    const score = scoreAt(n);
    if (score !== undefined) return score;
  }
  return undefined;
}

const firstSentence = (text: string) => text.trim().split(/(?<=[.!?])\s/)[0] ?? '';

/**
 * Câu đầu của từng phần (điểm mạnh, cần cải thiện, lời khuyên) trong nhận xét đã có của tối đa 8 bạn khác
 * trong buổi, để AI không mở đầu và không khuyên giống hệt. Chỉ phần đã viết mới được kèm.
 */
function siblingOpenings(book: FeedbackBook, sessionNumber: number, studentId: string): string[] {
  const out: string[] = [];
  for (const [id, fb] of Object.entries(book.sessions[String(sessionNumber)] ?? {})) {
    if (id === studentId || out.length >= 8) continue;
    const parts = [
      ['Điểm mạnh', fb.strengths],
      ['Cần cải thiện', fb.improvements],
      ['Lời khuyên', fb.advice],
    ]
      .map(([label, text]) => [label, firstSentence(text ?? '')] as const)
      .filter(([, s]) => s)
      .map(([label, s]) => `${label}: ${s}`);
    if (parts.length) out.push(parts.join(' | '));
  }
  return out;
}

export type FeedbackRequest =
  | {
      mode: 'student';
      kindLabel: string;
      /** Môn của lớp (Lập trình hoặc Robotics) — AI chỉ được nói về môn này. */
      subject: string | null;
      sessionNumber: number;
      late: boolean;
      criteria: CriterionInput[];
      homework: HomeworkStats | null;
      /** Giáo viên chọn không nhắc bài tập về nhà trong nhận xét buổi này. */
      homeworkOff?: boolean;
      /** Câu mở đầu nhận xét đã viết cho các bạn khác ở buổi này — chỉ để viết khác đi, không phải dữ liệu. */
      siblings?: string[];
      /** Buổi demo: tổng hợp cả quá trình học, chỉ để bổ sung vào phần quá trình khi nhận xét. */
      course?: Extract<FeedbackRequest, { mode: 'course' }>;
      /** Nhận xét các buổi trước của chính học viên này — để AI viết khác đi, không lặp lại. */
      previous?: FeedbackText[];
    }
  | {
      mode: 'course';
      kindLabels: string[];
      subject: string | null;
      totalSessions: number;
      attendance: { present: number; late: number; absent: number };
      criteria: { label: string; average: number; first: number; last: number; sessions: number }[];
      highlights: { sessionNumber: number; milestone: string | null; strengths: string; improvements: string; advice: string }[];
      homework: HomeworkStats | null;
    }
  | {
      mode: 'class';
      scope: 'session' | 'course';
      subject: string | null;
      sessionNumber: number;
      teacherNote: string;
      headcount: { enrolled: number; present: number; late: number; absent: number };
      averages: { label: string; average: number; change?: Change }[];
      comments: FeedbackText[];
      /** Nhận xét chung của các buổi trước — để không viết lại y nguyên. */
      previous?: FeedbackText[];
    };

export type FeedbackResponse = FeedbackText;

/** Tỷ lệ bài tập về nhà của một học viên, tính trên các bài đã tới hạn. Null khi lớp chưa giao bài nào. */
export function homeworkStats(book: HomeworkBook, studentId: string, upTo: number): HomeworkStats | null {
  if (book.disabled) return null;
  const tally = tallyHomework(book, studentId, upTo);
  const total = tally.missing + tally.submitted + tally.graded + tally.redo;
  if (total === 0 || book.students.length === 0) return null;
  const numbers = homeworkNumbers(book, upTo);
  const doneSessions = numbers.filter((n) => {
    const status = homeworkCellSummary(book, studentId, n).status;
    return status === 'submitted' || status === 'graded';
  });
  const share = numbers.length > 0 ? doneSessions.length / numbers.length : 0;
  const level: HomeworkStats['level'] =
    share >= 1 ? 'full' : share >= 0.75 ? 'most' : share >= 0.5 ? 'half' : share >= 0.3 ? 'few' : 'veryFew';
  return {
    level,
    sessionsTotal: numbers.length,
    sessionsDone: doneSessions.length,
    doneSessions,
    total,
    submitted: tally.submitted,
    graded: tally.graded,
    redo: tally.redo,
    missing: tally.missing,
    percent: percentOf(submittedCount(tally), total),
  };
}

/** Điểm gợi ý (1–5) cho tiêu chí bài tập từ tỷ lệ nộp bài. */
export function suggestHomeworkScore(stats: HomeworkStats | null): 1 | 2 | 3 | 4 | 5 | null {
  if (!stats) return null;
  if (stats.percent >= 90) return 5;
  if (stats.percent >= 75) return 4;
  if (stats.percent >= 55) return 3;
  if (stats.percent >= 30) return 2;
  return 1;
}

/** Học viên có đủ dữ liệu để tạo nhận xét buổi chưa: có ít nhất một tiêu chí được chấm. */
export function canGenerateStudent(book: FeedbackBook, sessionNumber: number, studentId: string): boolean {
  const feedback = studentFeedback(book, sessionNumber, studentId);
  return Object.keys(feedback.entries).length > 0 && attendanceOf(book, sessionNumber, studentId) !== 'absent';
}

export function buildStudentRequest(
  book: FeedbackBook,
  className: string,
  sessionNumber: number,
  studentId: string,
  homework: HomeworkStats | null
): FeedbackRequest | null {
  const type = scoringKind(className, sessionNumber);
  if (!type) return null;
  const feedback = studentFeedback(book, sessionNumber, studentId);
  // The teacher can leave homework out of a session's comments; in project sessions the "at home" criterion is the product itself and stays.
  const homeworkOff = !mentionsHomework(book, sessionNumber) && type !== 'project';
  const criteria: CriterionInput[] = feedbackCriteriaFor(type)
    .filter((c) => feedback.entries[c.id] && !(homeworkOff && c.id === 'homework'))
    .map((c) => {
      const e = feedback.entries[c.id]!;
      const change = changeOf(
        e.score,
        earlierScore(sessionNumber, (n) => studentFeedback(book, n, studentId).entries[c.id]?.score, (n) => attendanceOf(book, n, studentId) === 'absent')
      );
      return { label: c.label, score: e.score, note: e.note.trim(), ...(change ? { change } : {}) };
    });
  if (criteria.length === 0) return null;
  const siblings = siblingOpenings(book, sessionNumber, studentId);
  const previous = previousTexts(sessionNumber, (n) => studentFeedback(book, n, studentId));
  // At the demo the whole course so far is added as background; with nothing recorded before, the scored criteria stand alone.
  const course = feedbackSessionType(className, sessionNumber) === 'summary' ? buildCourseRequest(book, className, sessionNumber, studentId, null) : null;
  return {
    mode: 'student',
    kindLabel: FEEDBACK_KIND_LABEL[type],
    subject: subjectLabelOf(className),
    sessionNumber,
    late: attendanceOf(book, sessionNumber, studentId) === 'late',
    criteria,
    homework: homeworkOff ? null : homework,
    ...(homeworkOff ? { homeworkOff: true } : {}),
    ...(course && course.mode === 'course' ? { course } : {}),
    ...(siblings.length ? { siblings } : {}),
    ...(previous.length ? { previous } : {}),
  };
}

/** Tối đa 5 nhận xét gần nhất (mới nhất trước) đã viết ở các buổi trước buổi `sessionNumber` (bỏ buổi trống). */
function previousTexts(sessionNumber: number, textOf: (n: number) => FeedbackText): FeedbackText[] {
  const out: FeedbackText[] = [];
  for (let n = sessionNumber - 1; n >= 1 && out.length < 5; n--) {
    const t = textOf(n);
    if (t.strengths.trim() || t.improvements.trim() || t.advice.trim()) {
      out.push({ strengths: t.strengths.trim(), improvements: t.improvements.trim(), advice: t.advice.trim() });
    }
  }
  return out;
}

/** Các buổi chấm điểm của một khóa (trước buổi demo). */
export function courseSessionNumbers(className: string, demoSession: number): number[] {
  const out: number[] = [];
  for (let n = 1; n < demoSession; n++) if (feedbackSessionType(className, n) !== null) out.push(n);
  return out;
}

const avg = (xs: number[]) => (xs.length === 0 ? 0 : Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10);

/**
 * Tổng kết khóa cho một học viên: điểm trung bình và xu hướng từng tiêu chí,
 * chuyên cần, nhận xét của các buổi quan trọng (checkpoint và hai buổi cuối) và bài tập.
 */
export function buildCourseRequest(
  book: FeedbackBook,
  className: string,
  demoSession: number,
  studentId: string,
  homework: HomeworkStats | null
): FeedbackRequest | null {
  const sessions = courseSessionNumbers(className, demoSession);
  const byCriterion = new Map<string, { label: string; scores: number[] }>();
  const kinds = new Set<string>();
  for (const n of sessions) {
    const type = feedbackSessionType(className, n);
    if (!type || type === 'summary') continue;
    if (attendanceOf(book, n, studentId) === 'absent') continue;
    const feedback = studentFeedback(book, n, studentId);
    for (const c of feedbackCriteriaFor(type)) {
      const e = feedback.entries[c.id];
      if (!e) continue;
      kinds.add(FEEDBACK_KIND_LABEL[type]);
      const key = `${type}:${c.id}`;
      const slot = byCriterion.get(key) ?? { label: c.label, scores: [] };
      slot.scores.push(e.score);
      byCriterion.set(key, slot);
    }
  }
  if (byCriterion.size === 0) return null;

  const noted = sessions.filter((n) => {
    const f = studentFeedback(book, n, studentId);
    return attendanceOf(book, n, studentId) !== 'absent' && (f.strengths.trim() || f.improvements.trim() || f.advice.trim());
  });
  const lastTwo = noted.slice(-2);
  const pick = noted.filter((n) => milestoneFor(className, n) === 'checkpoint' || lastTwo.includes(n));

  const attendance = studentAttendance(book, studentId, sessions);
  return {
    mode: 'course',
    kindLabels: [...kinds],
    subject: subjectLabelOf(className),
    totalSessions: sessions.length,
    attendance: { present: attendance.present, late: attendance.late, absent: attendance.absent },
    criteria: [...byCriterion.values()].map((c) => ({
      label: c.label,
      average: avg(c.scores),
      first: c.scores[0]!,
      last: c.scores[c.scores.length - 1]!,
      sessions: c.scores.length,
    })),
    highlights: pick.map((n) => {
      const f = studentFeedback(book, n, studentId);
      return {
        sessionNumber: n,
        milestone: milestoneFor(className, n),
        strengths: f.strengths.trim(),
        improvements: f.improvements.trim(),
        advice: f.advice.trim(),
      };
    }),
    homework,
  };
}

/**
 * Nhận xét chung của một buổi (hoặc của cả khóa ở buổi demo): gom nhận xét đã
 * có của từng học viên có mặt, kèm sĩ số, điểm trung bình lớp và ghi chú giáo viên.
 */
export function buildClassRequest(
  book: FeedbackBook,
  className: string,
  sessionNumber: number,
  studentIds: string[]
): FeedbackRequest | null {
  const type = feedbackSessionType(className, sessionNumber);
  if (!type) return null;
  const present = studentIds.filter((id) => attendanceOf(book, sessionNumber, id) !== 'absent');
  const comments = present
    .map((id) => studentFeedback(book, sessionNumber, id))
    // Wording only copied from an earlier session and never reviewed is not today's comment: it must not feed the class comment.
    .filter((f) => f.carriedFrom === null && (f.strengths.trim() || f.improvements.trim() || f.advice.trim()))
    .map((f) => ({ strengths: f.strengths.trim(), improvements: f.improvements.trim(), advice: f.advice.trim() }));
  if (comments.length === 0) return null;

  const averages: { label: string; average: number }[] = [];
  const kind = scoringKind(className, sessionNumber);
  if (kind) {
    for (const c of feedbackCriteriaFor(kind)) {
      const scores = present
        .map((id) => studentFeedback(book, sessionNumber, id).entries[c.id]?.score)
        .filter((s): s is NonNullable<typeof s> => s !== undefined);
      if (scores.length > 0) {
        const now = avg(scores);
        const before = earlierScore(
          sessionNumber,
          (n) => {
            const xs = studentIds
              .filter((id) => attendanceOf(book, n, id) !== 'absent')
              .map((id) => studentFeedback(book, n, id).entries[c.id]?.score)
              .filter((s): s is NonNullable<typeof s> => s !== undefined);
            return xs.length ? avg(xs) : undefined;
          },
          () => false
        );
        // Class averages drift a little for no reason: only a real shift counts as better or worse.
        const change = before === undefined ? undefined : Math.abs(now - before) < 0.3 ? 'same' : changeOf(now, before);
        averages.push({ label: c.label, average: now, ...(change ? { change } : {}) });
      }
    }
  }
  const count = sessionAttendance(book, sessionNumber, studentIds);
  const previous = previousTexts(sessionNumber, (n) => ({ strengths: book.classNotes[String(n)]?.text ?? '', improvements: '', advice: '' }));
  return {
    mode: 'class',
    scope: type === 'summary' ? 'course' : 'session',
    subject: subjectLabelOf(className),
    sessionNumber,
    teacherNote: (book.classNotes[String(sessionNumber)]?.note ?? '').trim(),
    headcount: { enrolled: studentIds.length, present: count.present, late: count.late, absent: count.absent },
    averages,
    comments,
    ...(previous.length ? { previous } : {}),
  };
}
