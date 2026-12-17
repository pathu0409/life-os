import { describe, expect, it } from 'vitest';
import {
  carryForward,
  classTextToHtml,
  classTextToPlain,
  confirmCarried,
  addStudents,
  emptyHomeworkBook,
  homeworkStats,
  setHomeworkStatus,
  curriculumKey,
  emptyFeedbackBook,
  feedbackSessionType,
  normalizeFeedback,
  recurringConcerns,
  setAttendance,
  setCriterionScore,
  setStudentText,
  subjectLabelOf,
  type FeedbackBook,
} from '../../index';

const CLASS = 'C4K-2409';
const S = 'stu1';

function withScore(book: FeedbackBook, session: number, score: 1 | 2 | 3 | 4 | 5) {
  return setCriterionScore(book, session, S, 'programming', 'attitude', score);
}

describe('carryForward — mở buổi mới từ buổi trước', () => {
  it('chép điểm và nhận xét từ buổi gần nhất; chưa có buổi nào thì để trống', () => {
    let b = emptyFeedbackBook();
    b = setAttendance(b, 4, S, 'present');
    expect(carryForward(b, CLASS, 4, [S])).toBe(b);

    b = setAttendance(setAttendance(b, 3, S, 'present'), 2, S, 'present');
    b = withScore(b, 2, 2);
    b = setStudentText(b, 2, S, { strengths: 'cũ' });
    b = withScore(b, 3, 4);
    b = setStudentText(b, 3, S, { strengths: 'mới', improvements: 'i', advice: 'a' });
    const next = carryForward(b, CLASS, 4, [S]);
    const fb = next.sessions['4']![S]!;
    expect(fb.carriedFrom).toBe(3);
    expect(fb.entries.attitude?.score).toBe(4);
    expect(fb.strengths).toBe('mới');
  });

  it('buổi trước vắng thì lùi về buổi sớm hơn', () => {
    let b = emptyFeedbackBook();
    b = withScore(setAttendance(b, 2, S, 'present'), 2, 5);
    b = setAttendance(b, 3, S, 'absent');
    b = setAttendance(b, 4, S, 'late');
    expect(carryForward(b, CLASS, 4, [S]).sessions['4']![S]!.carriedFrom).toBe(2);
  });

  it('không chép cho bạn vắng, chưa điểm danh, hoặc đã có dòng riêng; sửa tay thì bỏ dấu chép', () => {
    let b = withScore(setAttendance(emptyFeedbackBook(), 1, S, 'present'), 1, 3);
    b = setAttendance(b, 2, S, 'absent');
    expect(carryForward(b, CLASS, 2, [S])).toBe(b);
    expect(carryForward(b, CLASS, 3, [S])).toBe(b); // chưa điểm danh buổi 3
    b = setAttendance(b, 3, S, 'present');
    const next = carryForward(b, CLASS, 3, [S]);
    expect(carryForward(next, CLASS, 3, [S])).toBe(next); // đã có dòng
    expect(confirmCarried(next, 3, S).sessions['3']![S]!.carriedFrom).toBeNull();
    expect(withScore(next, 3, 5).sessions['3']![S]!.carriedFrom).toBeNull();
  });

  it('chỉ chép tiêu chí còn thuộc bộ tiêu chí của buổi mới (không lẫn môn)', () => {
    let b = emptyFeedbackBook();
    b = setAttendance(b, 1, S, 'present');
    b = setCriterionScore(b, 1, S, 'robotics', 'attitude', 3);
    b = setCriterionScore(b, 1, S, 'robotics', 'assembly', 4);
    b = setAttendance(b, 2, S, 'present');
    const fb = carryForward(b, CLASS, 2, [S]).sessions['2']![S]!;
    expect(Object.keys(fb.entries).every((id) => id !== 'assembly')).toBe(true);
  });
});

describe('bộ môn chọn tay', () => {
  it('thắng mã trong tên lớp, và lớp tên lạ vẫn có bộ tiêu chí', () => {
    expect(feedbackSessionType('Lớp Sáng T7', 3)).toBeNull();
    const key = curriculumKey('Lớp Sáng T7', 'robotics');
    expect(feedbackSessionType(key, 3)).toBe('robotics');
    expect(subjectLabelOf(key)).toBe('Robotics');
    expect(feedbackSessionType(curriculumKey('ROB-01', 'programming'), 3)).toBe('programming');
    expect(curriculumKey('C4K-1', undefined)).toBe('C4K-1');
  });

  it('được lưu và đọc lại', () => {
    expect(normalizeFeedback({ subject: 'robotics' }).subject).toBe('robotics');
    expect(normalizeFeedback({ subject: 'x' }).subject).toBeUndefined();
  });
});

describe('recurringConcerns — nhắc tên khi điểm thấp lặp lại', () => {
  it('điểm ≤ 2 cùng tiêu chí ở 2 trong 3 buổi có mặt gần nhất', () => {
    let b = emptyFeedbackBook();
    for (const n of [1, 2, 3]) b = setAttendance(b, n, S, 'present');
    b = withScore(b, 1, 2);
    b = withScore(b, 2, 4);
    b = withScore(b, 3, 1);
    const c = recurringConcerns(b, CLASS, 3, [S]);
    expect(c).toHaveLength(1);
    expect(c[0]!.sessions).toEqual([1, 3]);
    expect(recurringConcerns(withScore(b, 3, 4), CLASS, 3, [S])).toHaveLength(0);
  });

  it('đi trễ lặp lại cũng được nhắc; buổi vắng không tính', () => {
    let b = emptyFeedbackBook();
    b = setAttendance(b, 1, S, 'late');
    b = setAttendance(b, 2, S, 'absent');
    b = setAttendance(b, 3, S, 'late');
    expect(recurringConcerns(b, CLASS, 3, [S])[0]!.topics).toEqual(['đi học trễ']);
  });
});

describe('nhận xét chung không gạch đầu dòng', () => {
  it('mỗi dòng một đoạn, bỏ dấu "- " còn sót khi sao chép', () => {
    expect(classTextToHtml('Mở đầu\n- ý một\n- ý <hai>')).toBe('<p>Mở đầu</p><p>ý một</p><p>ý &lt;hai&gt;</p>');
    expect(classTextToPlain('Mở đầu\n- ý một\n\n• ý hai')).toBe('Mở đầu\ný một\ný hai');
  });
});

describe('homeworkStats — ít hay nhiều theo buổi', () => {
  const book = (n: number, doneNumbers: number[], doubles: number[] = []) => {
    let b = { ...addStudents(emptyHomeworkBook(), ['An']), count: n, doubles };
    for (const k of doneNumbers) b = setHomeworkStatus(b, b.students[0]!.id, k, 'submitted');
    return b;
  };
  it('chia mức theo số buổi đã nộp, không theo số bài (buổi 2 bài vẫn tính một buổi)', () => {
    const id = (b: ReturnType<typeof book>) => b.students[0]!.id;
    const all = book(4, [1, 2, 3, 4], [2]);
    expect(homeworkStats(all, id(all), 4)!.level).toBe('full');
    const most = book(4, [1, 2, 3]);
    expect(homeworkStats(most, id(most), 4)!.level).toBe('most');
    const half = book(4, [1, 3]);
    expect(homeworkStats(half, id(half), 4)!.level).toBe('half');
    const few = book(10, [1, 2, 3]);
    expect(homeworkStats(few, id(few), 10)!.level).toBe('few');
    const tiny = book(8, [2]);
    const s = homeworkStats(tiny, id(tiny), 8)!;
    expect([s.level, s.sessionsDone, s.sessionsTotal, s.doneSessions]).toEqual(['veryFew', 1, 8, [2]]);
  });
});
