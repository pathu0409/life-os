import { describe, expect, it } from 'vitest';
import {
  emptyFeedbackBook,
  feedbackInputHash,
  feedbackSessionType,
  feedbackToPlainText,
  isFeedbackStale,
  normalizeFeedback,
  rubricText,
  scoredCount,
  setCriterionNote,
  setCriterionScore,
  setStudentText,
  studentFeedback,
} from '../feedback';
import { FEEDBACK_CRITERIA, FEEDBACK_SCORES } from '../feedbackRubric';

describe('feedbackSessionType', () => {
  it('chia buổi lớp C4K: lập trình 1–9, dự án 10–13, demo 14', () => {
    expect(feedbackSessionType('C4K-2409', 1)).toBe('programming');
    expect(feedbackSessionType('C4K-2409', 9)).toBe('programming');
    expect(feedbackSessionType('C4K-2409', 10)).toBe('project');
    expect(feedbackSessionType('C4K-2409', 13)).toBe('project');
    expect(feedbackSessionType('C4K-2409', 14)).toBe('summary');
  });

  it('lớp ROB luôn chấm robotics, demo ở buổi 14', () => {
    expect(feedbackSessionType('ROB01', 4)).toBe('robotics');
    expect(feedbackSessionType('ROB01', 13)).toBe('robotics');
    expect(feedbackSessionType('ROB01', 14)).toBe('summary');
  });

  it('lớp không có mã hoặc buổi ngoài khóa thì không có nhận xét', () => {
    expect(feedbackSessionType('Toán 6', 3)).toBeNull();
    expect(feedbackSessionType(null, 3)).toBeNull();
    expect(feedbackSessionType('C4K-1', 15)).toBeNull();
    expect(feedbackSessionType('C4K-1', 0)).toBeNull();
  });
});

describe('rubric', () => {
  it('đủ 5 mức cho mọi tiêu chí, số tiêu chí đúng 7/4/6', () => {
    expect(FEEDBACK_CRITERIA.programming).toHaveLength(7);
    expect(FEEDBACK_CRITERIA.robotics).toHaveLength(4);
    expect(FEEDBACK_CRITERIA.project).toHaveLength(6);
    for (const list of Object.values(FEEDBACK_CRITERIA)) {
      for (const c of list) {
        expect(c.levels).toHaveLength(5);
        for (const text of c.levels) expect(text.trim().length).toBeGreaterThan(10);
        expect(new Set(c.levels).size).toBe(5);
      }
    }
  });
});

describe('setCriterionScore / setCriterionNote', () => {
  const kind = 'programming';

  it('tích điểm thì ghi chú tự điền mô tả của mức đó', () => {
    const book = setCriterionScore(emptyFeedbackBook(), 3, 's1', kind, 'attitude', 4);
    const entry = studentFeedback(book, 3, 's1').entries.attitude!;
    expect(entry).toEqual({ score: 4, note: rubricText(kind, 'attitude', 4), edited: false });
  });

  it('đổi điểm khi chưa sửa tay thì mô tả đổi theo', () => {
    let book = setCriterionScore(emptyFeedbackBook(), 3, 's1', kind, 'attitude', 4);
    book = setCriterionScore(book, 3, 's1', kind, 'attitude', 2);
    expect(studentFeedback(book, 3, 's1').entries.attitude!.note).toBe(rubricText(kind, 'attitude', 2));
  });

  it('đã sửa tay thì đổi điểm không ghi đè, trừ khi đồng ý thay', () => {
    let book = setCriterionScore(emptyFeedbackBook(), 3, 's1', kind, 'attitude', 4);
    book = setCriterionNote(book, 3, 's1', kind, 'attitude', 'Em rất hào hứng với phần game.');
    expect(studentFeedback(book, 3, 's1').entries.attitude!.edited).toBe(true);

    const kept = setCriterionScore(book, 3, 's1', kind, 'attitude', 5);
    expect(studentFeedback(kept, 3, 's1').entries.attitude).toEqual({
      score: 5,
      note: 'Em rất hào hứng với phần game.',
      edited: true,
    });

    const replaced = setCriterionScore(book, 3, 's1', kind, 'attitude', 5, { replaceNote: true });
    expect(studentFeedback(replaced, 3, 's1').entries.attitude).toEqual({
      score: 5,
      note: rubricText(kind, 'attitude', 5),
      edited: false,
    });
  });

  it('xóa trống ghi chú hoặc gõ lại đúng mẫu thì quay về chưa sửa', () => {
    let book = setCriterionScore(emptyFeedbackBook(), 1, 's1', kind, 'homework', 3);
    book = setCriterionNote(book, 1, 's1', kind, 'homework', 'Khác.');
    book = setCriterionNote(book, 1, 's1', kind, 'homework', '   ');
    expect(studentFeedback(book, 1, 's1').entries.homework).toEqual({
      score: 3,
      note: rubricText(kind, 'homework', 3),
      edited: false,
    });
  });

  it('không làm hỏng sổ cũ (bất biến)', () => {
    const before = emptyFeedbackBook();
    setCriterionScore(before, 1, 's1', kind, 'attitude', 5);
    expect(before).toEqual(emptyFeedbackBook());
  });
});

describe('hash và độ cũ của nhận xét', () => {
  const kind = 'robotics';

  it('nhận xét cũ khi điểm hoặc chữ đổi sau khi tạo', () => {
    let book = setCriterionScore(emptyFeedbackBook(), 2, 's1', kind, 'assembly', 4);
    const hash = feedbackInputHash(studentFeedback(book, 2, 's1'), kind);
    book = setStudentText(book, 2, 's1', { strengths: 'Lắp nhanh.' }, hash);
    expect(isFeedbackStale(studentFeedback(book, 2, 's1'), kind)).toBe(false);

    book = setCriterionNote(book, 2, 's1', kind, 'assembly', 'Lắp rất chính xác.');
    expect(isFeedbackStale(studentFeedback(book, 2, 's1'), kind)).toBe(true);
  });

  it('nhận xét viết tay (chưa tạo bằng AI) không bao giờ bị coi là cũ', () => {
    const book = setStudentText(emptyFeedbackBook(), 2, 's1', { strengths: 'Tốt.' });
    expect(isFeedbackStale(studentFeedback(book, 2, 's1'), kind)).toBe(false);
  });

  it('đếm số tiêu chí đã chấm', () => {
    let book = setCriterionScore(emptyFeedbackBook(), 1, 's1', kind, 'attitude', 5);
    book = setCriterionScore(book, 1, 's1', kind, 'coding', 3);
    expect(scoredCount(studentFeedback(book, 1, 's1'), kind)).toEqual({ scored: 2, total: 4 });
  });
});

describe('normalizeFeedback', () => {
  it('chịu được dữ liệu rỗng hoặc hỏng', () => {
    expect(normalizeFeedback(null)).toEqual(emptyFeedbackBook());
    expect(normalizeFeedback({})).toEqual(emptyFeedbackBook());
    expect(normalizeFeedback('x')).toEqual(emptyFeedbackBook());
    expect(normalizeFeedback({ sessions: { '1': { s1: { entries: { a: { score: 9 } } } } } }).sessions['1']!.s1!.entries).toEqual({});
  });

  it('khứ hồi qua JSON giữ nguyên dữ liệu', () => {
    let book = setCriterionScore(emptyFeedbackBook(), 5, 's1', 'project', 'function', 2);
    book = setStudentText(book, 5, 's1', { strengths: 'a', improvements: 'b', advice: 'c' }, 'abc');
    expect(normalizeFeedback(JSON.parse(JSON.stringify(book)))).toEqual(book);
  });

  it('mọi mức điểm đều nhận được mô tả', () => {
    for (const s of FEEDBACK_SCORES) expect(rubricText('programming', 'attitude', s)).not.toBe('');
  });
});

describe('feedbackToPlainText', () => {
  it('ghép ba phần có tiêu đề, bỏ phần trống', () => {
    expect(feedbackToPlainText({ strengths: ' Chủ động. ', improvements: '', advice: 'Làm thêm bài.' })).toBe(
      'Điểm mạnh: Chủ động.\n\nLời khuyên: Làm thêm bài.'
    );
  });
});
