import { describe, expect, it } from 'vitest';
import {
  ATTENDANCE_STATUSES,
  attendanceOf,
  clearAllAttendance,
  clearAttendance,
  emptyFeedbackBook,
  nextAttendance,
  mentionsHomework,
  normalizeFeedback,
  setMentionsHomework,
  openAttendance,
  sessionAttendance,
  setAttendance,
  setCriterionScore,
  setStudentText,
  studentAttendance,
} from '../feedback';
import {
  buildClassRequest,
  buildCourseRequest,
  buildStudentRequest,
  canGenerateStudent,
  homeworkStats,
  type HomeworkStats,
  suggestHomeworkScore,
} from '../feedbackAi';
import { emptyHomeworkBook, addStudents, normalizeHomework, setHomeworkDisabled, setHomeworkStatus } from '../homework';

const studentFeedbackText = (book: ReturnType<typeof emptyFeedbackBook>) => book.sessions['1']?.a?.strengths;

describe('điểm danh', () => {
  it('vòng đổi trạng thái: chưa chấm → đúng giờ → trễ → vắng → chưa chấm', () => {
    expect(nextAttendance(null)).toBe('present');
    expect(nextAttendance('present')).toBe('late');
    expect(nextAttendance('late')).toBe('absent');
    expect(nextAttendance('absent')).toBeNull();
    expect(ATTENDANCE_STATUSES).toHaveLength(3);
  });

  it('mở buổi: cả lớp mặc định đúng giờ, không ghi đè bạn đã chấm', () => {
    let book = setAttendance(emptyFeedbackBook(), 3, 'b', 'late');
    book = openAttendance(book, 3, ['a', 'b', 'c']);
    expect(attendanceOf(book, 3, 'a')).toBe('present');
    expect(attendanceOf(book, 3, 'b')).toBe('late');
    expect(sessionAttendance(book, 3, ['a', 'b', 'c', 'd'])).toEqual({ present: 2, late: 1, absent: 0, marked: 3 });
  });

  it('xóa điểm danh một buổi hoặc toàn bộ, giữ nguyên điểm và nhận xét', () => {
    let book = setAttendance(emptyFeedbackBook(), 1, 'a', 'present');
    book = setAttendance(book, 2, 'a', 'late');
    book = setStudentText(book, 1, 'a', { strengths: 'Tốt.' });
    const cleared = clearAttendance(book, 1);
    expect(attendanceOf(cleared, 1, 'a')).toBeNull();
    expect(attendanceOf(cleared, 2, 'a')).toBe('late');
    expect(studentFeedbackText(cleared)).toBe('Tốt.');
    expect(clearAttendance(book, 9)).toBe(book);
    expect(clearAllAttendance(book).attendance).toEqual({});
    expect(clearAllAttendance(emptyFeedbackBook())).toEqual(emptyFeedbackBook());
  });

  it('xóa dấu cuối cùng thì buổi biến mất khỏi sổ; khứ hồi JSON giữ nguyên', () => {
    let book = setAttendance(emptyFeedbackBook(), 1, 'a', 'absent');
    expect(normalizeFeedback(JSON.parse(JSON.stringify(book)))).toEqual(book);
    book = setAttendance(book, 1, 'a', null);
    expect(book.attendance).toEqual({});
  });

  it('chuyên cần của một học viên qua nhiều buổi', () => {
    let book = emptyFeedbackBook();
    book = setAttendance(book, 1, 'a', 'present');
    book = setAttendance(book, 2, 'a', 'late');
    book = setAttendance(book, 3, 'a', 'absent');
    expect(studentAttendance(book, 'a', [1, 2, 3, 4])).toEqual({ present: 1, late: 1, absent: 1, marked: 3 });
  });
});

describe('bài tập về nhà', () => {
  it('thống kê và gợi ý điểm theo tỷ lệ nộp', () => {
    let hw = addStudents(emptyHomeworkBook(), ['An']);
    const id = hw.students[0]!.id;
    expect(homeworkStats(hw, id, 0)).toBeNull();
    hw = setHomeworkStatus(hw, id, 1, 'graded');
    hw = setHomeworkStatus(hw, id, 2, 'graded');
    const stats = homeworkStats(hw, id, 4)!;
    expect(stats.total).toBe(4);
    expect(stats.percent).toBe(50);
    expect(suggestHomeworkScore(stats)).toBe(2);
    expect(suggestHomeworkScore(null)).toBeNull();

    // A class with no homework has no stats, and switching it back on loses nothing.
    const off = setHomeworkDisabled(hw, true);
    expect(homeworkStats(off, id, 4)).toBeNull();
    expect(setHomeworkDisabled(off, false).marks).toEqual(hw.marks);
    expect(normalizeHomework(JSON.parse(JSON.stringify(off))).disabled).toBe(true);
    expect(normalizeHomework({}).disabled).toBe(false);
    expect(suggestHomeworkScore({ ...stats, percent: 100 })).toBe(5);
  });
});

describe('dựng yêu cầu AI', () => {
  const cls = 'C4K-2409';

  it('yêu cầu học viên: chỉ chữ cuối của tiêu chí đã chấm, không có tên', () => {
    let book = setCriterionScore(emptyFeedbackBook(), 2, 's1', 'programming', 'attitude', 5);
    book = setAttendance(book, 2, 's1', 'late');
    const req = buildStudentRequest(book, cls, 2, 's1', null)!;
    expect(req.mode).toBe('student');
    if (req.mode !== 'student') return;
    expect(req.late).toBe(true);
    expect(req.criteria).toHaveLength(1);
    expect(req.criteria[0]!.label).toBe('Thái độ học tập');
    expect(JSON.stringify(req)).not.toMatch(/s1/);
  });

  it('không tạo được khi chưa chấm gì, buổi demo, hoặc học viên vắng', () => {
    const book = emptyFeedbackBook();
    expect(buildStudentRequest(book, cls, 2, 's1', null)).toBeNull();
    expect(buildStudentRequest(setCriterionScore(book, 14, 's1', 'programming', 'attitude', 5), cls, 14, 's1', null)).toBeNull();
    const scored = setAttendance(setCriterionScore(book, 2, 's1', 'programming', 'attitude', 5), 2, 's1', 'absent');
    expect(canGenerateStudent(scored, 2, 's1')).toBe(false);
  });

  it('nhận xét chung: bỏ học viên vắng, tính điểm trung bình và sĩ số', () => {
    let book = emptyFeedbackBook();
    book = openAttendance(book, 3, ['a', 'b', 'c']);
    book = setAttendance(book, 3, 'c', 'absent');
    book = setCriterionScore(book, 3, 'a', 'programming', 'attitude', 4);
    book = setCriterionScore(book, 3, 'b', 'programming', 'attitude', 2);
    book = setCriterionScore(book, 3, 'c', 'programming', 'attitude', 5);
    book = setStudentText(book, 3, 'a', { strengths: 'Tốt.' });
    book = setStudentText(book, 3, 'c', { strengths: 'Vắng nhưng có chữ.' });
    const req = buildClassRequest(book, cls, 3, ['a', 'b', 'c'])!;
    if (req.mode !== 'class') throw new Error('mode');
    expect(req.scope).toBe('session');
    expect(req.headcount).toEqual({ enrolled: 3, present: 2, late: 0, absent: 1 });
    expect(req.comments).toHaveLength(1);
    expect(req.averages[0]).toEqual({ label: 'Thái độ học tập', average: 3 });
    expect(buildClassRequest(emptyFeedbackBook(), cls, 3, ['a'])).toBeNull();
  });

  it('tổng kết khóa: trung bình, xu hướng đầu–cuối và chuyên cần', () => {
    let book = emptyFeedbackBook();
    book = setCriterionScore(book, 1, 's1', 'programming', 'attitude', 2);
    book = setCriterionScore(book, 5, 's1', 'programming', 'attitude', 4);
    book = setCriterionScore(book, 12, 's1', 'project', 'function', 5);
    book = setStudentText(book, 5, 's1', { strengths: 'Tiến bộ.' });
    book = setAttendance(book, 1, 's1', 'present');
    book = setAttendance(book, 2, 's1', 'late');
    const req = buildCourseRequest(book, cls, 14, 's1', null)!;
    if (req.mode !== 'course') throw new Error('mode');
    const attitude = req.criteria.find((c) => c.label === 'Thái độ học tập')!;
    expect(attitude).toMatchObject({ average: 3, first: 2, last: 4, sessions: 2 });
    expect(req.kindLabels).toEqual(expect.arrayContaining(['Lập trình', 'Dự án cuối khóa']));
    expect(req.attendance).toEqual({ present: 1, late: 1, absent: 0 });
    expect(req.highlights.map((h) => h.sessionNumber)).toEqual([5]);
    expect(buildCourseRequest(emptyFeedbackBook(), cls, 14, 's1', null)).toBeNull();
  });
});

describe('buổi demo', () => {
  const cls = 'C4K-2409';
  it('chấm tiêu chí riêng của môn; có dữ liệu trước đó thì kèm tổng hợp quá trình', () => {
    let book = emptyFeedbackBook();
    book = setCriterionScore(book, 14, 's1', 'demoProgramming', 'demoSlide', 4);
    const alone = buildStudentRequest(book, cls, 14, 's1', null)!;
    if (alone.mode !== 'student') throw new Error('mode');
    expect(alone.criteria.map((c) => c.label)).toEqual(['Slide thuyết trình']);
    expect(alone.course).toBeUndefined();

    book = setCriterionScore(book, 3, 's1', 'programming', 'attitude', 4);
    const withCourse = buildStudentRequest(book, cls, 14, 's1', null)!;
    if (withCourse.mode !== 'student') throw new Error('mode');
    expect(withCourse.course?.criteria[0]?.label).toBe('Thái độ học tập');
  });

  it('lớp robotics có thêm thuyết trình và câu hỏi giám khảo', () => {
    let book = emptyFeedbackBook();
    book = setCriterionScore(book, 14, 's1', 'demoRobotics', 'demoJudge', 5);
    const req = buildStudentRequest(book, 'ROB01', 14, 's1', null)!;
    if (req.mode !== 'student') throw new Error('mode');
    expect(req.criteria[0]?.label).toBe('Trả lời câu hỏi của giám khảo');
  });
});

describe('nhận xét khác nhau giữa các buổi và các bạn', () => {
  const cls = 'C4K-2409';
  it('ghi lại tiêu chí tốt hơn/kém đi so với buổi trước, bỏ buổi vắng', () => {
    let book = emptyFeedbackBook();
    book = setCriterionScore(book, 2, 's1', 'programming', 'attitude', 2);
    book = setCriterionScore(book, 3, 's1', 'programming', 'attitude', 5);
    const req = buildStudentRequest(book, cls, 3, 's1', null)!;
    if (req.mode !== 'student') throw new Error('mode');
    expect(req.criteria[0]?.change).toBe('better');
    const first = buildStudentRequest(book, cls, 2, 's1', null)!;
    if (first.mode !== 'student') throw new Error('mode');
    expect(first.criteria[0]?.change).toBeUndefined();
  });

  it('kèm câu mở đầu của bạn khác để tránh trùng; nhận xét chung bỏ phần chép chưa xem lại', () => {
    let book = emptyFeedbackBook();
    book = setCriterionScore(book, 3, 's1', 'programming', 'attitude', 3);
    book = setCriterionScore(book, 3, 's2', 'programming', 'attitude', 3);
    book = setStudentText(book, 3, 's2', { strengths: 'Bạn mở đầu thế này. Câu hai.', improvements: 'a', advice: 'b' });
    const req = buildStudentRequest(book, cls, 3, 's1', null)!;
    if (req.mode !== 'student') throw new Error('mode');
    expect(req.siblings).toEqual(['Điểm mạnh: Bạn mở đầu thế này. | Cần cải thiện: a | Lời khuyên: b']);
    const carried = { ...book.sessions['3']!.s2!, carriedFrom: 2 };
    book = { ...book, sessions: { ...book.sessions, '3': { ...book.sessions['3'], s2: carried } } };
    expect(buildClassRequest(book, cls, 3, ['s1', 's2'])).toBeNull();
  });
});

describe('bỏ nhắc bài tập về nhà ở một buổi', () => {
  const cls = 'C4K-2409';
  it('mặc định có nhắc; bỏ tích thì không gửi bài tập và tiêu chí bài tập', () => {
    let book = emptyFeedbackBook();
    book = setCriterionScore(book, 3, 's1', 'programming', 'attitude', 3);
    book = setCriterionScore(book, 3, 's1', 'programming', 'homework', 4);
    const hw = { level: 'full', sessionsTotal: 2, sessionsDone: 2, doneSessions: [1, 2], total: 2, submitted: 2, graded: 0, redo: 0, missing: 0, percent: 100 } as HomeworkStats;
    const on = buildStudentRequest(book, cls, 3, 's1', hw)!;
    if (on.mode !== 'student') throw new Error('mode');
    expect(mentionsHomework(book, 3)).toBe(true);
    expect(on.homework).not.toBeNull();
    expect(on.criteria.some((c) => c.label === 'Bài tập về nhà')).toBe(true);

    const off = setMentionsHomework(book, 3, false);
    expect(mentionsHomework(off, 3)).toBe(false);
    expect(mentionsHomework(off, 4)).toBe(true);
    const req = buildStudentRequest(off, cls, 3, 's1', hw)!;
    if (req.mode !== 'student') throw new Error('mode');
    expect(req.homework).toBeNull();
    expect(req.homeworkOff).toBe(true);
    expect(req.criteria.some((c) => c.label === 'Bài tập về nhà')).toBe(false);
    expect(setMentionsHomework(off, 3, true).skipHomework).toBeUndefined();
    expect(normalizeFeedback(JSON.parse(JSON.stringify(off))).skipHomework).toEqual([3]);
  });
});
