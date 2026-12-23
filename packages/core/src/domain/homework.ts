import type { HomeworkBook, HomeworkStatus, HomeworkStudent } from '../types';

export const MAX_HOMEWORK_COUNT = 60;
const DEFAULT_HOMEWORK_COUNT = 10;

export const HOMEWORK_STATUS_LABEL: Record<HomeworkStatus, string> = {
  missing: 'Chưa nộp',
  submitted: 'Đã nộp',
  graded: 'Đã chấm',
  redo: 'Chưa nộp lại',
};

/** The order the picker lists them in: along the way a homework travels. */
export const HOMEWORK_STATUSES: HomeworkStatus[] = ['missing', 'submitted', 'graded', 'redo'];

export function emptyHomeworkBook(): HomeworkBook {
  return { students: [], disabled: false, count: DEFAULT_HOMEWORK_COUNT, skipped: [], doubles: [], marks: {} };
}

function clampCount(value: unknown): number {
  const n = typeof value === 'number' ? Math.round(value) : Number.NaN;
  if (!Number.isFinite(n)) return DEFAULT_HOMEWORK_COUNT;
  return Math.min(MAX_HOMEWORK_COUNT, Math.max(1, n));
}

function makeStudentId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Key of one part's mark: "3" for the first part of homework 3, "3.2" for the second. */
function markKey(number: number, part: 1 | 2): string {
  return part === 1 ? String(number) : `${number}.2`;
}

/** "phạm  anh thư" → "Phạm Anh Thư": single spaces, each word (and each part after a hyphen) starting with a capital. */
export function normalizeStudentName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) =>
      word
        .split('-')
        .map((part) => (part ? part.charAt(0).toLocaleUpperCase('vi') + part.slice(1).toLocaleLowerCase('vi') : part))
        .join('-')
    )
    .join(' ');
}

/** Reads whatever the database returned (null, `{}`, an older shape) into a usable book. Never throws. */
export function normalizeHomework(raw: unknown): HomeworkBook {
  if (!raw || typeof raw !== 'object') return emptyHomeworkBook();
  const source = raw as Partial<Record<keyof HomeworkBook, unknown>>;

  const students: HomeworkStudent[] = [];
  const seen = new Set<string>();
  if (Array.isArray(source.students)) {
    for (const item of source.students) {
      if (!item || typeof item !== 'object') continue;
      const { id, name } = item as Partial<HomeworkStudent>;
      if (typeof id !== 'string' || typeof name !== 'string' || !name.trim() || seen.has(id)) continue;
      seen.add(id);
      students.push({ id, name: normalizeStudentName(name) });
    }
  }

  const marks: HomeworkBook['marks'] = {};
  if (source.marks && typeof source.marks === 'object') {
    for (const [studentId, byNumber] of Object.entries(source.marks as Record<string, unknown>)) {
      if (!seen.has(studentId) || !byNumber || typeof byNumber !== 'object') continue;
      const kept: Record<string, HomeworkStatus> = {};
      for (const [key, status] of Object.entries(byNumber as Record<string, unknown>)) {
        if (status === 'submitted' || status === 'graded' || status === 'redo') kept[key] = status;
      }
      if (Object.keys(kept).length > 0) marks[studentId] = kept;
    }
  }

  const doubles = Array.isArray(source.doubles)
    ? [...new Set(source.doubles.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= MAX_HOMEWORK_COUNT))].sort(
        (a, b) => a - b
      )
    : [];

  const count = clampCount(source.count);
  const skipped = Array.isArray(source.skipped)
    ? [...new Set(source.skipped.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= count))].sort((a, b) => a - b)
    : [];

  return { students, disabled: source.disabled === true, count, skipped, doubles, marks };
}

/** One name per line; blanks dropped, repeats (ignoring case) collapsed to the first. */
export function parseStudentList(text: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const name = normalizeStudentName(line);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

function hasName(book: HomeworkBook, name: string, exceptId?: string): boolean {
  const key = name.toLowerCase();
  return book.students.some((s) => s.id !== exceptId && s.name.toLowerCase() === key);
}

/** Appends students; a name already on the roster (ignoring case) is skipped. Nothing is ever removed. */
export function addStudents(book: HomeworkBook, names: string[]): HomeworkBook {
  const added: HomeworkStudent[] = [];
  for (const raw of names) {
    const name = normalizeStudentName(raw);
    if (!name) continue;
    if (hasName({ ...book, students: [...book.students, ...added] }, name)) continue;
    added.push({ id: makeStudentId(), name });
  }
  return { ...book, students: [...book.students, ...added] };
}

/** Keeps the id, so every mark follows the student. A blank name or one already taken changes nothing. */
/** Turns a class's homework off (it has none) or back on. Marks and the roster are kept either way. */
export function setHomeworkDisabled(book: HomeworkBook, disabled: boolean): HomeworkBook {
  return book.disabled === disabled ? book : { ...book, disabled };
}

export function renameStudent(book: HomeworkBook, studentId: string, name: string): HomeworkBook {
  const clean = normalizeStudentName(name);
  if (!clean || hasName(book, clean, studentId)) return book;
  return { ...book, students: book.students.map((s) => (s.id === studentId ? { ...s, name: clean } : s)) };
}

/**
 * Orders the roster by Vietnamese given name (the last word), then the rest —
 * how a class list is read out. Ids and marks are untouched.
 */
export function sortStudents(book: HomeworkBook): HomeworkBook {
  const given = (name: string) => name.split(' ').pop() ?? name;
  const collator = new Intl.Collator('vi');
  const students = [...book.students].sort(
    (a, b) => collator.compare(given(a.name), given(b.name)) || collator.compare(a.name, b.name)
  );
  return { ...book, students };
}

/** Moves a student one place up (-1) or down (+1) in the roster, so the list can follow the order of the center's own system. */
export function moveStudent(book: HomeworkBook, studentId: string, delta: -1 | 1): HomeworkBook {
  const from = book.students.findIndex((s) => s.id === studentId);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= book.students.length) return book;
  const students = [...book.students];
  [students[from], students[to]] = [students[to]!, students[from]!];
  return { ...book, students };
}

/** Drops a student into position `toIndex` (0-based, counted before the move) — what drag-and-drop does. */
export function moveStudentTo(book: HomeworkBook, studentId: string, toIndex: number): HomeworkBook {
  const from = book.students.findIndex((s) => s.id === studentId);
  if (from < 0) return book;
  const target = Math.min(Math.max(0, toIndex), book.students.length - 1);
  if (target === from) return book;
  const students = [...book.students];
  const [moved] = students.splice(from, 1);
  students.splice(target, 0, moved!);
  return { ...book, students };
}

/** How many cells this student has marked — what removing them would throw away. */
export function countMarks(book: HomeworkBook, studentId: string): number {
  return Object.keys(book.marks[studentId] ?? {}).length;
}

export interface RemovedStudent {
  student: HomeworkStudent;
  index: number;
  marks: Record<string, HomeworkStatus>;
}

export function removeStudent(book: HomeworkBook, studentId: string): { book: HomeworkBook; removed: RemovedStudent | null } {
  const index = book.students.findIndex((s) => s.id === studentId);
  const student = book.students[index];
  if (!student) return { book, removed: null };
  const marks = { ...book.marks };
  const own = marks[studentId] ?? {};
  delete marks[studentId];
  return {
    book: { ...book, students: book.students.filter((s) => s.id !== studentId), marks },
    removed: { student, index, marks: own },
  };
}

/** Puts a removed student back in their old place with every mark they had. */
export function restoreStudent(book: HomeworkBook, removed: RemovedStudent): HomeworkBook {
  if (book.students.some((s) => s.id === removed.student.id)) return book;
  const students = [...book.students];
  students.splice(Math.min(removed.index, students.length), 0, removed.student);
  const marks = Object.keys(removed.marks).length > 0 ? { ...book.marks, [removed.student.id]: removed.marks } : book.marks;
  return { ...book, students, marks };
}

/** The homework numbers this class actually has, ascending — `count` minus the ones skipped. */
export function homeworkNumbers(book: HomeworkBook, upTo: number = Number.POSITIVE_INFINITY): number[] {
  const out: number[] = [];
  for (let n = 1; n <= Math.min(book.count, upTo); n++) if (!book.skipped.includes(n)) out.push(n);
  return out;
}

/**
 * Homework N goes with session N of the class: it can be marked once that
 * session has been held. `held` is how many sessions have run (null for a class
 * with no scheduled sessions, which has no clock to wait on — nothing is locked).
 */
export function homeworkOpenUpTo(held: number | null): number {
  return held === null ? Number.POSITIVE_INFINITY : Math.max(0, held);
}

/**
 * Sets how many homeworks the class has. The ones past the new total are gone
 * (their marks stay, so raising the total again brings them back); a number
 * already skipped stays skipped. Never leaves the class with none.
 */
export function setHomeworkTotal(book: HomeworkBook, total: number): HomeworkBook {
  const count = clampCount(total);
  const skipped = book.skipped.filter((n) => n <= count);
  const next = { ...book, count, skipped };
  return homeworkNumbers(next).length > 0 ? next : { ...next, skipped: [] };
}

/**
 * Drops one homework out of the set, or puts it back. The last remaining one
 * cannot be dropped — a class with no homework has nothing to mark.
 */
export function setHomeworkSkipped(book: HomeworkBook, number: number, skip: boolean): HomeworkBook {
  if (number < 1 || number > book.count) return book;
  const skipped = skip ? [...new Set([...book.skipped, number])].sort((a, b) => a - b) : book.skipped.filter((n) => n !== number);
  const next = { ...book, skipped };
  return homeworkNumbers(next).length > 0 ? next : book;
}
/** A homework is one piece of work, or two (each marked on its own). */
export function homeworkParts(book: HomeworkBook, number: number): 1 | 2 {
  return book.doubles.includes(number) ? 2 : 1;
}

/** Going back to one part parks the second part's marks rather than erasing them. */
export function setHomeworkParts(book: HomeworkBook, number: number, parts: 1 | 2): HomeworkBook {
  const rest = book.doubles.filter((n) => n !== number);
  return { ...book, doubles: parts === 2 ? [...rest, number].sort((a, b) => a - b) : rest };
}

export function homeworkStatus(book: HomeworkBook, studentId: string, number: number, part: 1 | 2 = 1): HomeworkStatus {
  return book.marks[studentId]?.[markKey(number, part)] ?? 'missing';
}

/** `missing` is the default, so it is stored as the absence of a mark. */
export function setHomeworkStatus(
  book: HomeworkBook,
  studentId: string,
  number: number,
  status: HomeworkStatus,
  part: 1 | 2 = 1
): HomeworkBook {
  const key = markKey(number, part);
  const own = { ...(book.marks[studentId] ?? {}) };
  if (status === 'missing') delete own[key];
  else own[key] = status;

  const marks = { ...book.marks };
  if (Object.keys(own).length === 0) delete marks[studentId];
  else marks[studentId] = own;
  return { ...book, marks };
}

export type HomeworkTally = Record<HomeworkStatus, number>;

function emptyTally(): HomeworkTally {
  return { missing: 0, submitted: 0, graded: 0, redo: 0 };
}

/** Pieces of work handed in so far: waiting to be marked, or already marked. */
export function submittedCount(tally: HomeworkTally): number {
  return tally.submitted + tally.graded;
}

/** Whole percent, 0 when there is nothing to measure against. */
export function percentOf(done: number, total: number): number {
  return total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
}

export type ProgressLevel = 'good' | 'fair' | 'poor';

/** How a handed-in rate reads at a glance: 80% and up is good, 50% and up is middling, less is poor. */
export function progressLevel(percent: number): ProgressLevel {
  if (percent >= 80) return 'good';
  if (percent >= 50) return 'fair';
  return 'poor';
}

/** What one cell of the grid says: a status and how many of its parts are in it. */
export interface HomeworkCellSummary {
  status: HomeworkStatus;
  /** Parts counted toward `status` — handed in for `submitted`, marked for `graded`, sent back for `redo`. */
  count: number;
  parts: 1 | 2;
}

/**
 * Folds a homework's one or two parts into the single label its cell shows.
 * All parts marked is `graded` (2/2). A part still waiting to be marked keeps
 * the cell at `submitted` — counting every part handed in, marked or not — so
 * it is never hidden behind a green label. With nothing handed in, a part sent
 * back reads `redo`; otherwise `missing`. Some parts marked and none waiting
 * is `graded` with that many (1/2).
 */
export function homeworkCellSummary(book: HomeworkBook, studentId: string, number: number): HomeworkCellSummary {
  const parts = homeworkParts(book, number);
  const tally = emptyTally();
  for (let part = 1; part <= parts; part++) tally[homeworkStatus(book, studentId, number, part as 1 | 2)]++;
  if (tally.graded === parts) return { status: 'graded', count: parts, parts };
  if (tally.submitted === 0 && tally.graded > 0) return { status: 'graded', count: tally.graded, parts };
  if (tally.submitted + tally.graded > 0) return { status: 'submitted', count: tally.submitted + tally.graded, parts };
  if (tally.redo > 0) return { status: 'redo', count: tally.redo, parts };
  return { status: 'missing', count: 0, parts };
}

/** Total cells a student has: every homework, doubled where it has two parts. */
export function homeworkCellCount(book: HomeworkBook, upTo: number = Number.POSITIVE_INFINITY): number {
  let cells = 0;
  for (const n of homeworkNumbers(book, upTo)) cells += homeworkParts(book, n);
  return cells;
}

/** The whole class's cells for one homework, across both parts when it has two. */
export function tallyHomeworkNumber(book: HomeworkBook, number: number): HomeworkTally {
  const tally = emptyTally();
  for (const student of book.students) {
    for (let part = 1; part <= homeworkParts(book, number); part++) {
      tally[homeworkStatus(book, student.id, number, part as 1 | 2)]++;
    }
  }
  return tally;
}

/** Counts within the book's current homework numbers and parts only — a mark beyond them is parked, not counted. */
export function tallyHomework(book: HomeworkBook, studentId?: string, upTo: number = Number.POSITIVE_INFINITY): HomeworkTally {
  const tally = emptyTally();
  const students = studentId ? book.students.filter((s) => s.id === studentId) : book.students;
  for (const student of students) {
    for (const n of homeworkNumbers(book, upTo)) {
      for (let part = 1; part <= homeworkParts(book, n); part++) tally[homeworkStatus(book, student.id, n, part as 1 | 2)]++;
    }
  }
  return tally;
}
