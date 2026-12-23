import { milestoneRuleFor } from './classMilestones';
import {
  FEEDBACK_CRITERIA,
  type FeedbackCriterion,
  type FeedbackKind,
  type FeedbackScore,
} from './feedbackRubric';

/**
 * Nhận xét học viên theo buổi. Một tài liệu jsonb trên mỗi lớp (mục con),
 * cùng kiểu với sổ bài tập về nhà:
 *
 *   { "sessions": { "3": { "<studentId>": { entries, strengths, … } } },
 *     "classNotes": { "3": { note, strengths, improvements, advice } } }
 */

/** Kiểu buổi: chấm điểm theo bộ tiêu chí nào, hay là buổi demo tổng hợp. */
export type FeedbackSessionType = FeedbackKind | 'summary';

/**
 * Mã lớp → cách chia buổi. Thêm khóa học = thêm một dòng.
 * `projectFrom`: từ buổi này (đến trước buổi demo) chấm theo tiêu chí dự án.
 */
const FEEDBACK_RULES: { code: string; kind: FeedbackKind; projectFrom: number | null }[] = [
  { code: 'C4K', kind: 'programming', projectFrom: 10 },
  { code: 'ROB', kind: 'robotics', projectFrom: null },
];

/** Bộ môn của lớp do giáo viên chọn: cùng một khóa có thể mang mã lớp khác hẳn C4K/ROB. */
export type FeedbackSubject = 'programming' | 'robotics';
export const FEEDBACK_SUBJECTS: { key: FeedbackSubject; label: string; code: string }[] = [
  { key: 'programming', label: 'Lập trình', code: 'C4K' },
  { key: 'robotics', label: 'Robotics', code: 'ROB' },
];

/** Bộ môn đoán từ mã trong tên lớp (C4K → lập trình, ROB → robotics); null nếu tên không có mã. */
export function subjectFromName(className: string | null | undefined): FeedbackSubject | null {
  const code = milestoneRuleFor(className)?.code;
  return FEEDBACK_SUBJECTS.find((s) => s.code === code)?.key ?? null;
}

/**
 * Chuỗi để đưa vào các hàm cần "tên lớp" (feedbackSessionType, buildXRequest…): bộ môn giáo viên đã chọn
 * thắng mã trong tên, nên lớp tên gì cũng chấm đúng bộ tiêu chí của môn đó. Chưa chọn thì dùng tên lớp.
 */
export function curriculumKey(className: string, subject: FeedbackSubject | undefined): string {
  const code = FEEDBACK_SUBJECTS.find((s) => s.key === subject)?.code;
  return code ?? className;
}

/** Tên môn (Lập trình / Robotics) của một lớp theo cách chia khóa, để nói rõ với AI và không lẫn môn. */
export function subjectLabelOf(className: string): string | null {
  const rule = FEEDBACK_RULES.find((r) => r.code === milestoneRuleFor(className)?.code);
  return rule ? (FEEDBACK_SUBJECTS.find((s) => s.code === rule.code)?.label ?? null) : null;
}

/** Lớp có mã không thuộc khóa nào → không có nhận xét tự động (null). */
export function feedbackSessionType(className: string | null | undefined, sessionNumber: number): FeedbackSessionType | null {
  const milestone = milestoneRuleFor(className);
  if (!milestone) return null;
  const rule = FEEDBACK_RULES.find((r) => r.code === milestone.code);
  if (!rule) return null;
  if (sessionNumber === milestone.demo) return 'summary';
  if (sessionNumber > milestone.demo || sessionNumber < 1) return null;
  if (rule.projectFrom !== null && sessionNumber >= rule.projectFrom) return 'project';
  return rule.kind;
}

/**
 * Bộ tiêu chí để chấm một buổi: như {@link feedbackSessionType}, nhưng buổi demo ('summary') có bộ tiêu chí riêng
 * theo môn (thuyết trình, trả lời câu hỏi…) thay vì để trống. Null khi lớp không có nhận xét.
 */
export function scoringKind(className: string | null | undefined, sessionNumber: number): FeedbackKind | null {
  const type = feedbackSessionType(className, sessionNumber);
  if (type !== 'summary') return type;
  return milestoneRuleFor(className)?.code === 'ROB' ? 'demoRobotics' : 'demoProgramming';
}

export function feedbackCriteriaFor(kind: FeedbackKind): FeedbackCriterion[] {
  return FEEDBACK_CRITERIA[kind];
}

/** Câu mô tả mẫu của một tiêu chí ở một mức điểm. */
export function rubricText(kind: FeedbackKind, criterionId: string, score: FeedbackScore): string {
  const criterion = FEEDBACK_CRITERIA[kind].find((c) => c.id === criterionId);
  return criterion ? (criterion.levels[score - 1] ?? '') : '';
}

export interface CriterionEntry {
  score: FeedbackScore;
  /** Chữ cuối cùng của tiêu chí này — là thứ AI nhận. */
  note: string;
  /** Giáo viên đã sửa tay `note`, nên đổi điểm không được ghi đè lên nó. */
  edited: boolean;
}

/** Ba phần của một nhận xét viết cho phụ huynh. */
export interface FeedbackText {
  strengths: string;
  improvements: string;
  advice: string;
}

export interface StudentFeedback extends FeedbackText {
  entries: Record<string, CriterionEntry>;
  /** Điểm và nhận xét được chép sang từ buổi này (chưa được giáo viên xem lại); null = tự nhập. */
  carriedFrom: number | null;
  /** Băm của dữ liệu đầu vào lúc tạo nhận xét; lệch với hiện tại = nhận xét đã cũ. */
  generatedFrom: string | null;
}

export interface ClassFeedback extends FeedbackText {
  /** Nhận xét chung gộp một đoạn để gửi phụ huynh (ba trường trên chỉ còn để đọc dữ liệu cũ). */
  text: string;
  /** Thông tin quan trọng giáo viên bổ sung, đưa vào ngữ cảnh khi tổng hợp. */
  note: string;
  generatedFrom: string | null;
}

/** Đi học đúng giờ, đi trễ, hoặc vắng. Ô chưa chấm thì không có khóa. */
export type AttendanceStatus = 'present' | 'late' | 'absent';
export const ATTENDANCE_STATUSES: AttendanceStatus[] = ['present', 'late', 'absent'];
export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  present: 'Đúng giờ',
  late: 'Đi trễ',
  absent: 'Vắng',
};

/** Cách giáo viên của lớp tự xưng trong nhận xét. */
export type TeacherTitle = 'thầy' | 'cô';

export interface FeedbackBook {
  /** Chưa chọn thì chưa tạo được nhận xét bằng AI. */
  teacher?: TeacherTitle;
  /** Bộ môn chọn tay cho lớp; chưa chọn thì suy từ mã lớp. */
  subject?: FeedbackSubject;
  /** Các buổi giáo viên chọn KHÔNG nhắc bài tập về nhà trong nhận xét (mặc định là có nhắc). */
  skipHomework?: number[];
  /** Theo số buổi (chuỗi), rồi theo mã học viên. */
  sessions: Record<string, Record<string, StudentFeedback>>;
  classNotes: Record<string, ClassFeedback>;
  /** Điểm danh: theo số buổi (chuỗi), rồi theo mã học viên. */
  attendance: Record<string, Record<string, AttendanceStatus>>;
}

export function emptyFeedbackBook(): FeedbackBook {
  return { sessions: {}, classNotes: {}, attendance: {} };
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const isScore = (v: unknown): v is FeedbackScore => v === 1 || v === 2 || v === 3 || v === 4 || v === 5;
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function emptyText(): FeedbackText {
  return { strengths: '', improvements: '', advice: '' };
}

export function emptyStudentFeedback(): StudentFeedback {
  return { ...emptyText(), entries: {}, generatedFrom: null, carriedFrom: null };
}

/** Đọc những gì database trả về (null, `{}`, dạng cũ) thành sổ dùng được. Không bao giờ ném lỗi. */
export function normalizeFeedback(raw: unknown): FeedbackBook {
  const book = emptyFeedbackBook();
  if (!isRecord(raw)) return book;
  if (raw.teacher === 'thầy' || raw.teacher === 'cô') book.teacher = raw.teacher;
  if (raw.subject === 'programming' || raw.subject === 'robotics') book.subject = raw.subject;
  if (Array.isArray(raw.skipHomework)) {
    const skipped = [...new Set(raw.skipHomework.filter((n): n is number => Number.isInteger(n) && n >= 1))].sort((a, b) => a - b);
    if (skipped.length > 0) book.skipHomework = skipped;
  }

  if (isRecord(raw.sessions)) {
    for (const [session, byStudent] of Object.entries(raw.sessions)) {
      if (!isRecord(byStudent)) continue;
      const students: Record<string, StudentFeedback> = {};
      for (const [studentId, item] of Object.entries(byStudent)) {
        if (!isRecord(item)) continue;
        const entries: Record<string, CriterionEntry> = {};
        if (isRecord(item.entries)) {
          for (const [criterionId, e] of Object.entries(item.entries)) {
            if (!isRecord(e) || !isScore(e.score)) continue;
            entries[criterionId] = { score: e.score, note: str(e.note), edited: e.edited === true };
          }
        }
        students[studentId] = {
          strengths: str(item.strengths),
          improvements: str(item.improvements),
          advice: str(item.advice),
          entries,
          generatedFrom: typeof item.generatedFrom === 'string' ? item.generatedFrom : null,
          carriedFrom: typeof item.carriedFrom === 'number' ? item.carriedFrom : null,
        };
      }
      if (Object.keys(students).length > 0) book.sessions[session] = students;
    }
  }

  if (isRecord(raw.attendance)) {
    for (const [session, byStudent] of Object.entries(raw.attendance)) {
      if (!isRecord(byStudent)) continue;
      const marks: Record<string, AttendanceStatus> = {};
      for (const [studentId, status] of Object.entries(byStudent)) {
        if (status === 'present' || status === 'late' || status === 'absent') marks[studentId] = status;
      }
      if (Object.keys(marks).length > 0) book.attendance[session] = marks;
    }
  }

  if (isRecord(raw.classNotes)) {
    for (const [session, item] of Object.entries(raw.classNotes)) {
      if (!isRecord(item)) continue;
      const legacy = [str(item.strengths), str(item.improvements), str(item.advice)].map((p) => p.trim()).filter(Boolean).join(' ');
      book.classNotes[session] = {
        text: str(item.text) || legacy,
        note: str(item.note),
        strengths: str(item.strengths),
        improvements: str(item.improvements),
        advice: str(item.advice),
        generatedFrom: typeof item.generatedFrom === 'string' ? item.generatedFrom : null,
      };
    }
  }
  return book;
}

export function setTeacherTitle(book: FeedbackBook, teacher: TeacherTitle): FeedbackBook {
  return book.teacher === teacher ? book : { ...book, teacher };
}

export function setSubject(book: FeedbackBook, subject: FeedbackSubject): FeedbackBook {
  return book.subject === subject ? book : { ...book, subject };
}

/** Whether this session's comments mention homework (the default). */
export function mentionsHomework(book: FeedbackBook, sessionNumber: number): boolean {
  return !(book.skipHomework ?? []).includes(sessionNumber);
}

export function setMentionsHomework(book: FeedbackBook, sessionNumber: number, mention: boolean): FeedbackBook {
  if (mentionsHomework(book, sessionNumber) === mention) return book;
  const rest = (book.skipHomework ?? []).filter((n) => n !== sessionNumber);
  const skipHomework = mention ? rest : [...rest, sessionNumber].sort((a, b) => a - b);
  const { skipHomework: _old, ...others } = book;
  void _old;
  return skipHomework.length > 0 ? { ...others, skipHomework } : others;
}

export function studentFeedback(book: FeedbackBook, sessionNumber: number, studentId: string): StudentFeedback {
  return book.sessions[String(sessionNumber)]?.[studentId] ?? emptyStudentFeedback();
}

function withStudent(
  book: FeedbackBook,
  sessionNumber: number,
  studentId: string,
  update: (current: StudentFeedback) => StudentFeedback
): FeedbackBook {
  const key = String(sessionNumber);
  const current = studentFeedback(book, sessionNumber, studentId);
  return {
    ...book,
    sessions: { ...book.sessions, [key]: { ...book.sessions[key], [studentId]: update(current) } },
  };
}

/**
 * Tích điểm cho một tiêu chí.
 *
 * Câu mô tả mẫu tự điền vào ghi chú — trừ khi giáo viên đã sửa tay ghi chú đó:
 * khi ấy giữ nguyên chữ của họ, trừ khi `replaceNote` là true (sau khi họ đồng ý
 * thay bằng mô tả của mức mới).
 */
export function setCriterionScore(
  book: FeedbackBook,
  sessionNumber: number,
  studentId: string,
  kind: FeedbackKind,
  criterionId: string,
  score: FeedbackScore,
  options: { replaceNote?: boolean } = {}
): FeedbackBook {
  return withStudent(book, sessionNumber, studentId, (current) => {
    const previous = current.entries[criterionId];
    const replace = options.replaceNote ?? !previous?.edited;
    const entry: CriterionEntry =
      !previous || replace
        ? { score, note: rubricText(kind, criterionId, score), edited: false }
        : { ...previous, score };
    return { ...current, entries: { ...current.entries, [criterionId]: entry }, carriedFrom: null };
  });
}

/** Giáo viên sửa tay ghi chú; ghi chú trống quay về mô tả mẫu của mức hiện tại. */
export function setCriterionNote(
  book: FeedbackBook,
  sessionNumber: number,
  studentId: string,
  kind: FeedbackKind,
  criterionId: string,
  note: string
): FeedbackBook {
  return withStudent(book, sessionNumber, studentId, (current) => {
    const previous = current.entries[criterionId];
    if (!previous) return current;
    const trimmed = note.trim();
    const entry: CriterionEntry = trimmed
      ? { ...previous, note, edited: trimmed !== rubricText(kind, criterionId, previous.score) }
      : { ...previous, note: rubricText(kind, criterionId, previous.score), edited: false };
    return { ...current, entries: { ...current.entries, [criterionId]: entry }, carriedFrom: null };
  });
}

/** Bỏ điểm của một tiêu chí. */
export function clearCriterion(book: FeedbackBook, sessionNumber: number, studentId: string, criterionId: string): FeedbackBook {
  return withStudent(book, sessionNumber, studentId, (current) => {
    const entries = { ...current.entries };
    delete entries[criterionId];
    return { ...current, entries, carriedFrom: null };
  });
}

export function emptyClassFeedback(): ClassFeedback {
  return { ...emptyText(), text: '', note: '', generatedFrom: null };
}

/** Nhận xét chung (hoặc ghi chú của giáo viên) của một buổi. */
export function setClassFeedback(
  book: FeedbackBook,
  sessionNumber: number,
  patch: Partial<ClassFeedback>
): FeedbackBook {
  const key = String(sessionNumber);
  const current = book.classNotes[key] ?? emptyClassFeedback();
  return { ...book, classNotes: { ...book.classNotes, [key]: { ...current, ...patch } } };
}

export function attendanceOf(book: FeedbackBook, sessionNumber: number, studentId: string): AttendanceStatus | null {
  return book.attendance[String(sessionNumber)]?.[studentId] ?? null;
}

export function setAttendance(
  book: FeedbackBook,
  sessionNumber: number,
  studentId: string,
  status: AttendanceStatus | null
): FeedbackBook {
  const key = String(sessionNumber);
  const marks = { ...book.attendance[key] };
  if (status === null) delete marks[studentId];
  else marks[studentId] = status;
  const attendance = { ...book.attendance };
  if (Object.keys(marks).length === 0) delete attendance[key];
  else attendance[key] = marks;
  return { ...book, attendance };
}

/** Chưa chấm → đúng giờ → đi trễ → vắng → (bỏ dấu) chưa chấm. Vòng cuối cho phép gỡ một lần bấm nhầm. */
export function nextAttendance(status: AttendanceStatus | null): AttendanceStatus | null {
  if (status === null) return 'present';
  if (status === 'present') return 'late';
  return status === 'late' ? 'absent' : null;
}

/** Xóa điểm danh của một buổi (chỉ điểm danh — điểm và nhận xét vẫn giữ). */
export function clearAttendance(book: FeedbackBook, sessionNumber: number): FeedbackBook {
  const key = String(sessionNumber);
  if (!book.attendance[key]) return book;
  const attendance = { ...book.attendance };
  delete attendance[key];
  return { ...book, attendance };
}

/** Xóa điểm danh của mọi buổi (chỉ điểm danh — điểm và nhận xét vẫn giữ). */
export function clearAllAttendance(book: FeedbackBook): FeedbackBook {
  return Object.keys(book.attendance).length === 0 ? book : { ...book, attendance: {} };
}

/**
 * Mở điểm danh một buổi: học viên nào chưa có dấu thì mặc định đúng giờ, để
 * giáo viên chỉ phải chạm vào bạn trễ hoặc vắng.
 */
export function openAttendance(book: FeedbackBook, sessionNumber: number, studentIds: string[]): FeedbackBook {
  const key = String(sessionNumber);
  const marks = { ...book.attendance[key] };
  for (const id of studentIds) if (!marks[id]) marks[id] = 'present';
  return { ...book, attendance: { ...book.attendance, [key]: marks } };
}

export interface AttendanceCount {
  present: number;
  late: number;
  absent: number;
  /** Số học viên đã có dấu. */
  marked: number;
}

/** Sĩ số một buổi: bao nhiêu bạn đúng giờ, trễ, vắng. */
export function sessionAttendance(book: FeedbackBook, sessionNumber: number, studentIds: string[]): AttendanceCount {
  const count: AttendanceCount = { present: 0, late: 0, absent: 0, marked: 0 };
  for (const id of studentIds) {
    const status = attendanceOf(book, sessionNumber, id);
    if (!status) continue;
    count[status] += 1;
    count.marked += 1;
  }
  return count;
}

/** Chuyên cần của một học viên qua các buổi đã chọn. */
export function studentAttendance(book: FeedbackBook, studentId: string, sessionNumbers: number[]): AttendanceCount {
  const count: AttendanceCount = { present: 0, late: 0, absent: 0, marked: 0 };
  for (const n of sessionNumbers) {
    const status = attendanceOf(book, n, studentId);
    if (!status) continue;
    count[status] += 1;
    count.marked += 1;
  }
  return count;
}

export function setStudentText(
  book: FeedbackBook,
  sessionNumber: number,
  studentId: string,
  text: Partial<FeedbackText>,
  generatedFrom?: string | null
): FeedbackBook {
  return withStudent(book, sessionNumber, studentId, (current) => ({
    ...current,
    ...text,
    ...(generatedFrom !== undefined ? { generatedFrom } : {}),
    carriedFrom: null,
  }));
}

/** Giáo viên xem lại phần chép từ buổi trước và giữ nguyên: bỏ dấu "chép sang". */
export function confirmCarried(book: FeedbackBook, sessionNumber: number, studentId: string, generatedFrom?: string): FeedbackBook {
  if (studentFeedback(book, sessionNumber, studentId).carriedFrom === null) return book;
  return withStudent(book, sessionNumber, studentId, (current) => ({
    ...current,
    carriedFrom: null,
    ...(generatedFrom !== undefined ? { generatedFrom } : {}),
  }));
}

/**
 * Đánh dấu `generatedFrom` của phần nhận xét chép từ buổi trước: không bao giờ khớp dữ liệu hiện tại,
 * nên nhận xét luôn bị coi là "cũ" cho tới khi tạo lại hoặc giáo viên xác nhận giữ nguyên.
 */
export const CARRIED_MARK = 'carried';

/**
 * Mở một buổi: học viên có mặt mà buổi này chưa có dòng nào thì chép điểm, mô tả và nhận xét từ buổi
 * gần nhất trước đó (bỏ qua buổi vắng hoặc buổi trống), để giáo viên chỉ sửa chỗ nào có thay đổi.
 * Chỉ chép tiêu chí còn tồn tại ở bộ tiêu chí của buổi hiện tại. Chưa có buổi nào → để trống.
 * `className` là chuỗi đã qua {@link curriculumKey}.
 */
export function carryForward(book: FeedbackBook, className: string, sessionNumber: number, studentIds: string[]): FeedbackBook {
  const type = feedbackSessionType(className, sessionNumber);
  if (!type || type === 'summary') return book;
  const allowed = new Set(FEEDBACK_CRITERIA[type].map((c) => c.id));
  const key = String(sessionNumber);
  let next = book;
  for (const id of studentIds) {
    const status = attendanceOf(book, sessionNumber, id);
    if (!status || status === 'absent' || book.sessions[key]?.[id]) continue;
    for (let n = sessionNumber - 1; n >= 1; n--) {
      if (attendanceOf(book, n, id) === 'absent') continue;
      const old = book.sessions[String(n)]?.[id];
      if (!old) continue;
      const entries: Record<string, CriterionEntry> = {};
      for (const [cid, e] of Object.entries(old.entries)) if (allowed.has(cid)) entries[cid] = { ...e };
      if (Object.keys(entries).length === 0 && !hasFeedbackText(old)) continue;
      next = {
        ...next,
        sessions: {
          ...next.sessions,
          [key]: {
            ...next.sessions[key],
            [id]: {
              entries,
              strengths: old.strengths,
              improvements: old.improvements,
              advice: old.advice,
              generatedFrom: hasFeedbackText(old) ? CARRIED_MARK : null,
              carriedFrom: n,
            },
          },
        },
      };
      break;
    }
  }
  return next;
}

/** Học viên có điểm thấp (≤ 2) ở cùng một tiêu chí, hoặc đi trễ, ở ít nhất 2 trong 3 buổi có mặt gần nhất. */
export interface RecurringConcern {
  studentId: string;
  /** Nhãn tiêu chí lặp lại, cộng thêm "đi học trễ" nếu có. */
  topics: string[];
  /** Các buổi có vấn đề, tăng dần. */
  sessions: number[];
}

export function recurringConcerns(book: FeedbackBook, className: string, sessionNumber: number, studentIds: string[]): RecurringConcern[] {
  const out: RecurringConcern[] = [];
  for (const id of studentIds) {
    const now = attendanceOf(book, sessionNumber, id);
    if (now === 'absent' || now === null) continue;
    const recent: number[] = [];
    for (let n = sessionNumber; n >= 1 && recent.length < 3; n--) {
      const status = attendanceOf(book, n, id);
      if (status === 'absent' || status === null) continue;
      recent.push(n);
    }
    const hits = new Map<string, { label: string; sessions: number[] }>();
    for (const n of recent) {
      const type = feedbackSessionType(className, n);
      if (!type || type === 'summary') continue;
      const fb = studentFeedback(book, n, id);
      for (const c of FEEDBACK_CRITERIA[type]) {
        const e = fb.entries[c.id];
        if (!e || e.score > 2) continue;
        const slot = hits.get(c.id) ?? { label: c.label, sessions: [] };
        slot.sessions.push(n);
        hits.set(c.id, slot);
      }
    }
    const late = recent.filter((n) => attendanceOf(book, n, id) === 'late');
    const topics = [...hits.values()].filter((h) => h.sessions.length >= 2);
    if (late.length >= 2) topics.push({ label: 'đi học trễ', sessions: late });
    if (topics.length === 0) continue;
    const sessions = [...new Set(topics.flatMap((t) => t.sessions))].sort((a, b) => a - b);
    out.push({ studentId: id, topics: topics.map((t) => t.label), sessions });
  }
  return out;
}

/** Số tiêu chí đã chấm / tổng của buổi — dùng cho chấm tiến độ và để chặn tạo nhận xét khi chưa chấm gì. */
export function scoredCount(feedback: StudentFeedback, kind: FeedbackKind): { scored: number; total: number } {
  const criteria = FEEDBACK_CRITERIA[kind];
  return { scored: criteria.filter((c) => feedback.entries[c.id]).length, total: criteria.length };
}

/**
 * Dấu vân tay của đầu vào AI: các ghi chú cuối của từng tiêu chí (theo thứ tự
 * tiêu chí) cùng điểm. Đổi chữ hay điểm thì dấu đổi → nhận xét đã tạo bị coi là cũ.
 */
export function feedbackInputHash(feedback: StudentFeedback, kind: FeedbackKind): string {
  const parts = FEEDBACK_CRITERIA[kind].map((c) => {
    const e = feedback.entries[c.id];
    return e ? `${c.id}:${e.score}:${e.note.trim()}` : '';
  });
  return hashString(parts.join('|'));
}

/** Nhận xét đã tạo mà đầu vào đã đổi kể từ đó. */
export function isFeedbackStale(feedback: StudentFeedback, kind: FeedbackKind): boolean {
  if (feedback.generatedFrom === null) return false;
  return feedback.generatedFrom !== feedbackInputHash(feedback, kind);
}

/** Băm đơn giản (FNV-1a 32 bit) — chỉ để so sánh, không phải bảo mật. */
export function hashString(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

export function hasClassText(c: { text: string }): boolean {
  return c.text.trim().length > 0;
}

export function hasFeedbackText(text: FeedbackText): boolean {
  return Boolean(text.strengths.trim() || text.improvements.trim() || text.advice.trim());
}

const PART_TITLES: [keyof FeedbackText, string][] = [
  ['strengths', 'Điểm mạnh'],
  ['improvements', 'Điểm cần cải thiện'],
  ['advice', 'Lời khuyên'],
];

/** Màu tiêu đề từng phần khi sao chép (inline style: dán sang Word, Gmail… vẫn giữ màu). */
const TITLE_COLORS: Record<keyof FeedbackText, string> = {
  strengths: '#15803d',
  improvements: '#c2410c',
  advice: '#4338ca',
};

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Cùng nội dung với `feedbackToPlainText` nhưng tiêu đề in đậm (HTML) — dán vào Word, Zalo web, trình soạn thảo… giữ được chữ đậm. */
export function feedbackToHtml(text: FeedbackText): string {
  return PART_TITLES.filter(([key]) => text[key].trim())
    .map(([key, title]) => `<p><b><span style="color:${TITLE_COLORS[key]}">${title}:</span></b> ${escapeHtml(text[key].trim()).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** Các dòng của nhận xét chung, bỏ dấu gạch đầu dòng nếu còn sót (nhận xét cũ) để dán đi nơi khác là văn bản sạch. */
function classLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-–—•*]\s+/, '').trim())
    .filter(Boolean);
}

/** Nhận xét chung: một khối duy nhất (không tách ba phần), mỗi dòng một đoạn, không gạch đầu dòng. */
export function classTextToHtml(text: string): string {
  return classLines(text)
    .map((l) => `<p>${escapeHtml(l)}</p>`)
    .join('');
}

/** Bản văn bản thuần của nhận xét chung: mỗi đoạn một dòng. */
export function classTextToPlain(text: string): string {
  return classLines(text).join('\n');
}

/** Ghép ba phần thành văn bản có tiêu đề để sao chép sang hệ thống của trung tâm. */
export function feedbackToPlainText(text: FeedbackText): string {
  const blocks: string[] = [];
  if (text.strengths.trim()) blocks.push(`Điểm mạnh: ${text.strengths.trim()}`);
  if (text.improvements.trim()) blocks.push(`Điểm cần cải thiện: ${text.improvements.trim()}`);
  if (text.advice.trim()) blocks.push(`Lời khuyên: ${text.advice.trim()}`);
  return blocks.join('\n\n');
}
