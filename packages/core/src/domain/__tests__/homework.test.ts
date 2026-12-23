import { describe, expect, it } from 'vitest';
import type { HomeworkBook, HomeworkStudent } from '../../types';
import {
  addStudents,
  countMarks,
  emptyHomeworkBook,
  homeworkCellCount,
  homeworkCellSummary,
  homeworkNumbers,
  homeworkOpenUpTo,
  homeworkStatus,
  MAX_HOMEWORK_COUNT,
  moveStudentTo,
  normalizeHomework,
  normalizeStudentName,
  parseStudentList,
  percentOf,
  progressLevel,
  removeStudent,
  renameStudent,
  restoreStudent,
  setHomeworkSkipped,
  setHomeworkTotal,
  setHomeworkParts,
  setHomeworkStatus,
  sortStudents,
  submittedCount,
  tallyHomework,
  tallyHomeworkNumber,
} from '../homework';

/** The student at `index`; the tests build their own rosters, so a miss is a typo. */
function student(book: HomeworkBook, index: number): HomeworkStudent {
  const found = book.students[index];
  if (!found) throw new Error('no student at ' + index);
  return found;
}

function bookOf(names: string[], count = 4): HomeworkBook {
  return { ...addStudents(emptyHomeworkBook(), names), count };
}

describe('parseStudentList', () => {
  it('trims, drops blanks and collapses repeats ignoring case', () => {
    expect(parseStudentList('  Nguyễn Trung Nghĩa \n\nlê  ngọc huyền\nNGUYỄN TRUNG NGHĨA\r\nPhạm Nhật Nam')).toEqual([
      'Nguyễn Trung Nghĩa',
      'Lê Ngọc Huyền',
      'Phạm Nhật Nam',
    ]);
  });
});

describe('roster', () => {
  it('adds only new names and never touches existing students', () => {
    let book = bookOf(['An', 'Bình']);
    book = setHomeworkStatus(book, student(book, 0).id, 1, 'graded');
    const next = addStudents(book, ['AN', 'Cúc']);

    expect(next.students.map((s) => s.name)).toEqual(['An', 'Bình', 'Cúc']);
    expect(student(next, 0).id).toBe(student(book, 0).id);
    expect(next.marks).toEqual(book.marks);
  });

  it('renames keeping the id and marks, and refuses a blank or duplicate name', () => {
    let book = bookOf(['An', 'Bình']);
    const an = student(book, 0);
    book = setHomeworkStatus(book, an.id, 2, 'redo');

    const renamed = renameStudent(book, an.id, '  An  Nguyễn ');
    expect(student(renamed, 0)).toEqual({ id: an.id, name: 'An Nguyễn' });
    expect(homeworkStatus(renamed, an.id, 2)).toBe('redo');

    expect(renameStudent(book, an.id, '   ')).toBe(book);
    expect(renameStudent(book, an.id, 'bình')).toBe(book);
    expect(renameStudent(book, an.id, 'AN').students[0]?.name).toBe('An');
  });

  it('removes a student with their marks, and restore puts both back in place', () => {
    let book = bookOf(['An', 'Bình', 'Cúc']);
    const binh = student(book, 1);
    book = setHomeworkStatus(book, binh.id, 3, 'graded');
    expect(countMarks(book, binh.id)).toBe(1);

    const { book: without, removed } = removeStudent(book, binh.id);
    expect(without.students.map((s) => s.name)).toEqual(['An', 'Cúc']);
    expect(without.marks[binh.id]).toBeUndefined();
    expect(removed).not.toBeNull();

    const back = restoreStudent(without, removed!);
    expect(back.students.map((s) => s.name)).toEqual(['An', 'Bình', 'Cúc']);
    expect(homeworkStatus(back, binh.id, 3)).toBe('graded');
  });

  it('sorts by Vietnamese given name and keeps ids and marks', () => {
    let book = bookOf(['Đào Vĩnh Phúc', 'Lê Hoàng Dũng', 'Phạm Nhật Nam', 'Nguyễn Trung Nghĩa']);
    const phuc = student(book, 0);
    book = setHomeworkStatus(book, phuc.id, 1, 'graded');
    const sorted = sortStudents(book);
    expect(sorted.students.map((s) => s.name)).toEqual([
      'Lê Hoàng Dũng',
      'Phạm Nhật Nam',
      'Nguyễn Trung Nghĩa',
      'Đào Vĩnh Phúc',
    ]);
    expect(sorted.marks).toEqual(book.marks);
  });

  it('removing an unknown id changes nothing', () => {
    const book = bookOf(['An']);
    expect(removeStudent(book, 'nope')).toEqual({ book, removed: null });
  });
});

describe('marks', () => {
  it('defaults to missing and stores only what differs', () => {
    let book = bookOf(['An']);
    const id = student(book, 0).id;
    expect(homeworkStatus(book, id, 3)).toBe('missing');

    book = setHomeworkStatus(book, id, 3, 'graded');
    expect(book.marks).toEqual({ [id]: { '3': 'graded' } });

    book = setHomeworkStatus(book, id, 3, 'missing');
    expect(book.marks).toEqual({});
  });

  it('does not mutate the book it was given', () => {
    const book = bookOf(['An']);
    setHomeworkStatus(book, student(book, 0).id, 1, 'graded');
    expect(book.marks).toEqual({});
  });
});

describe('two-part homework', () => {
  it('marks each part on its own and counts both', () => {
    let book = bookOf(['An'], 2);
    const id = student(book, 0).id;
    book = setHomeworkParts(book, 2, 2);
    book = setHomeworkStatus(book, id, 2, 'graded', 2);

    expect(homeworkStatus(book, id, 2, 1)).toBe('missing');
    expect(homeworkStatus(book, id, 2, 2)).toBe('graded');
    expect(book.marks).toEqual({ [id]: { '2.2': 'graded' } });
    expect(tallyHomework(book)).toEqual({ graded: 1, submitted: 0, missing: 2, redo: 0 });
  });

  it('parks the second part when going back to one, without erasing it', () => {
    let book = bookOf(['An'], 1);
    const id = student(book, 0).id;
    book = setHomeworkParts(book, 1, 2);
    book = setHomeworkStatus(book, id, 1, 'redo', 2);
    book = setHomeworkParts(book, 1, 1);
    expect(tallyHomework(book).redo).toBe(0);
    book = setHomeworkParts(book, 1, 2);
    expect(tallyHomework(book).redo).toBe(1);
  });
});

describe('setHomeworkTotal', () => {
  it('clamps to 1..MAX', () => {
    const book = bookOf(['An']);
    expect(setHomeworkTotal(book, 0).count).toBe(1);
    expect(setHomeworkTotal(book, 999).count).toBe(MAX_HOMEWORK_COUNT);
  });

  it('drops the tail but keeps its marks, and keeps earlier skips', () => {
    let book = bookOf(['An'], 8);
    const id = student(book, 0).id;
    book = setHomeworkSkipped(book, 2, true);
    book = setHomeworkStatus(book, id, 7, 'graded');

    const fewer = setHomeworkTotal(book, 5);
    expect(homeworkNumbers(fewer)).toEqual([1, 3, 4, 5]);
    expect(tallyHomework(fewer).graded).toBe(0);

    const again = setHomeworkTotal(fewer, 8);
    expect(homeworkNumbers(again)).toEqual([1, 3, 4, 5, 6, 7, 8]);
    expect(tallyHomework(again).graded).toBe(1);
  });

  it('forgets skips beyond the new total instead of leaving the class empty', () => {
    let book = bookOf(['An'], 3);
    book = setHomeworkSkipped(book, 2, true);
    book = setHomeworkSkipped(book, 3, true);
    expect(homeworkNumbers(setHomeworkTotal(book, 3))).toEqual([1]);
    expect(homeworkNumbers(setHomeworkTotal({ ...book, skipped: [1, 2, 3] }, 3))).toEqual([1, 2, 3]);
  });
});

describe('setHomeworkSkipped', () => {
  it('drops a homework from the middle and restores it', () => {
    let book = bookOf(['An'], 4);
    book = setHomeworkSkipped(book, 2, true);
    expect(homeworkNumbers(book)).toEqual([1, 3, 4]);
    expect(tallyHomework(book).missing).toBe(3);
    book = setHomeworkSkipped(book, 2, false);
    expect(homeworkNumbers(book)).toEqual([1, 2, 3, 4]);
  });

  it('keeps the marks of a dropped homework', () => {
    let book = bookOf(['An'], 3);
    const id = student(book, 0).id;
    book = setHomeworkStatus(book, id, 2, 'graded');
    book = setHomeworkSkipped(book, 2, true);
    expect(tallyHomework(book).graded).toBe(0);
    book = setHomeworkSkipped(book, 2, false);
    expect(tallyHomework(book).graded).toBe(1);
  });

  it('refuses to drop the last remaining homework or a number outside the total', () => {
    let book = bookOf(['An'], 2);
    book = setHomeworkSkipped(book, 1, true);
    expect(setHomeworkSkipped(book, 2, true)).toBe(book);
    expect(setHomeworkSkipped(book, 9, true)).toBe(book);
  });
});
describe('tallyHomework', () => {
  it('counts every cell of the grid, per student or overall', () => {
    let book = bookOf(['An', 'Bình'], 3);
    const an = student(book, 0);
    const binh = student(book, 1);
    book = setHomeworkStatus(book, an.id, 1, 'graded');
    book = setHomeworkStatus(book, an.id, 2, 'redo');
    book = setHomeworkStatus(book, binh.id, 1, 'graded');

    expect(tallyHomework(book, an.id)).toEqual({ graded: 1, submitted: 0, redo: 1, missing: 1 });
    expect(tallyHomework(book)).toEqual({ graded: 2, submitted: 0, redo: 1, missing: 3 });
  });
});

describe('sessions held (homework N waits for session N)', () => {
  it('limits the numbers, the cell count and the tally to the homeworks that are open', () => {
    let book = setHomeworkParts(bookOf(['An'], 8), 2, 2);
    book = setHomeworkSkipped(book, 3, true);
    const an = student(book, 0);
    book = setHomeworkStatus(book, an.id, 1, 'graded');

    expect(homeworkNumbers(book, 4)).toEqual([1, 2, 4]);
    expect(homeworkNumbers(book, 0)).toEqual([]);
    expect(homeworkNumbers(book)).toEqual([1, 2, 4, 5, 6, 7, 8]);
    expect(homeworkCellCount(book, 4)).toBe(4);
    expect(tallyHomework(book, an.id, 4)).toEqual({ graded: 1, submitted: 0, redo: 0, missing: 3 });
  });

  it('opens everything for a class with no scheduled sessions, and nothing before the first', () => {
    expect(homeworkOpenUpTo(null)).toBe(Number.POSITIVE_INFINITY);
    expect(homeworkOpenUpTo(0)).toBe(0);
    expect(homeworkOpenUpTo(3)).toBe(3);
  });
});

describe('hand-in rate', () => {
  it('counts submitted and graded as handed in, and not redo or missing', () => {
    expect(submittedCount({ missing: 2, submitted: 1, graded: 3, redo: 1 })).toBe(4);
    expect(percentOf(4, 7)).toBe(57);
    expect(percentOf(0, 0)).toBe(0);
    expect(percentOf(9, 8)).toBe(100);
  });

  it('grades the rate good, fair or poor', () => {
    expect(progressLevel(100)).toBe('good');
    expect(progressLevel(80)).toBe('good');
    expect(progressLevel(79)).toBe('fair');
    expect(progressLevel(50)).toBe('fair');
    expect(progressLevel(49)).toBe('poor');
    expect(progressLevel(0)).toBe('poor');
  });
});

describe('tallyHomeworkNumber', () => {
  it('counts one homework across the class and both of its parts', () => {
    let book = setHomeworkParts(bookOf(['An', 'Bình'], 3), 2, 2);
    book = setHomeworkStatus(book, student(book, 0).id, 2, 'graded');
    book = setHomeworkStatus(book, student(book, 1).id, 2, 'redo', 2);
    expect(tallyHomeworkNumber(book, 2)).toEqual({ graded: 1, submitted: 0, redo: 1, missing: 2 });
    expect(tallyHomeworkNumber(book, 1)).toEqual({ graded: 0, submitted: 0, redo: 0, missing: 2 });
  });
});

describe('homeworkCellSummary', () => {
  function cellOf(parts: 1 | 2, ...statuses: Array<'submitted' | 'graded' | 'redo' | 'missing'>) {
    let book = setHomeworkParts(bookOf(['An'], 1), 1, parts);
    const id = student(book, 0).id;
    statuses.forEach((status, i) => {
      book = setHomeworkStatus(book, id, 1, status, (i + 1) as 1 | 2);
    });
    return homeworkCellSummary(book, id, 1);
  }

  it('reads a single part as its own status', () => {
    expect(cellOf(1)).toEqual({ status: 'missing', count: 0, parts: 1 });
    expect(cellOf(1, 'submitted')).toEqual({ status: 'submitted', count: 1, parts: 1 });
    expect(cellOf(1, 'graded')).toEqual({ status: 'graded', count: 1, parts: 1 });
    expect(cellOf(1, 'redo')).toEqual({ status: 'redo', count: 1, parts: 1 });
  });

  it('counts handed-in parts of a two-part homework as "Đã nộp (k/2)"', () => {
    expect(cellOf(2, 'submitted')).toEqual({ status: 'submitted', count: 1, parts: 2 });
    expect(cellOf(2, 'submitted', 'submitted')).toEqual({ status: 'submitted', count: 2, parts: 2 });
  });

  it('is "Đã chấm" only when every part is marked, or when some are and none wait', () => {
    expect(cellOf(2, 'graded', 'graded')).toEqual({ status: 'graded', count: 2, parts: 2 });
    expect(cellOf(2, 'graded')).toEqual({ status: 'graded', count: 1, parts: 2 });
  });

  it('does not hide a part still waiting to be marked behind a green label', () => {
    expect(cellOf(2, 'graded', 'submitted')).toEqual({ status: 'submitted', count: 2, parts: 2 });
  });

  it('shows a part sent back only when nothing is handed in', () => {
    expect(cellOf(2, 'redo')).toEqual({ status: 'redo', count: 1, parts: 2 });
    expect(cellOf(2, 'redo', 'submitted').status).toBe('submitted');
  });
});
describe('normalizeHomework', () => {
  it('turns null and the column default into an empty book', () => {
    expect(normalizeHomework(null).students).toEqual([]);
    expect(normalizeHomework({}).students).toEqual([]);
    expect(normalizeHomework({}).doubles).toEqual([]);
  });

  it('discards malformed students, orphan marks, unknown statuses and bad doubles', () => {
    const book = normalizeHomework({
      students: [{ id: 'a', name: ' An ' }, { id: 'a', name: 'Dup' }, { id: 'b' }, 'x'],
      count: 5.4,
      doubles: [3, 3, 1, 0, 'x', 999],
      marks: { a: { '1': 'graded', '2': 'bogus', '3': 'missing', '2.2': 'redo' }, ghost: { '1': 'graded' } },
    });
    expect(book.students).toEqual([{ id: 'a', name: 'An' }]);
    expect(book.count).toBe(5);
    expect(book.doubles).toEqual([1, 3]);
    expect(book.marks).toEqual({ a: { '1': 'graded', '2.2': 'redo' } });
  });
});

describe('tên học viên và thứ tự kéo thả', () => {
  it('chuẩn hóa chữ hoa đầu mỗi từ, gọn khoảng trắng', () => {
    expect(normalizeStudentName('  phạm   anh THƯ ')).toBe('Phạm Anh Thư');
    expect(normalizeStudentName('đào vĩnh phúc')).toBe('Đào Vĩnh Phúc');
    expect(normalizeStudentName('nguyễn thị-lan')).toBe('Nguyễn Thị-Lan');
  });

  it('áp dụng khi thêm, đổi tên và đọc dữ liệu cũ', () => {
    expect(parseStudentList('phạm anh thư\nPHẠM ANH THƯ')).toEqual(['Phạm Anh Thư']);
    const book = addStudents(emptyHomeworkBook(), ['trần bình']);
    expect(book.students[0]!.name).toBe('Trần Bình');
    expect(renameStudent(book, book.students[0]!.id, 'lê an').students[0]!.name).toBe('Lê An');
    expect(normalizeHomework({ students: [{ id: 'a', name: 'lê  hoa' }] }).students[0]!.name).toBe('Lê Hoa');
  });

  it('moveStudentTo thả học viên vào vị trí mới, giữ mã', () => {
    const book = addStudents(emptyHomeworkBook(), ['An', 'Bình', 'Chi', 'Dũng']);
    const [a, , , d] = book.students;
    expect(moveStudentTo(book, a!.id, 2).students.map((s) => s.name)).toEqual(['Bình', 'Chi', 'An', 'Dũng']);
    expect(moveStudentTo(book, d!.id, 0).students.map((s) => s.name)).toEqual(['Dũng', 'An', 'Bình', 'Chi']);
    expect(moveStudentTo(book, a!.id, 0)).toBe(book);
    expect(moveStudentTo(book, 'nope', 1)).toBe(book);
    expect(moveStudentTo(book, a!.id, 99).students.at(-1)!.id).toBe(a!.id);
  });
});
