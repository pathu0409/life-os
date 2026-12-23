import { useState } from 'react';
import type { HomeworkBook, JobActivity, RemovedStudent } from '@life-os/core';
import {
  addStudents,
  countMarks,
  homeworkCellCount,
  moveStudent,
  moveStudentTo,
  parseStudentList,
  removeStudent,
  renameStudent,
  restoreStudent,
  sortStudents,
  submittedCount,
  tallyHomework,
} from '@life-os/core';
import { ProgressBadge, ProgressBar } from './ProgressBadge';

type Tone = 'emerald' | 'rose' | 'indigo';

interface RosterPanelProps {
  book: HomeworkBook;
  commit: (next: HomeworkBook) => void;
  onToast: (message: string, tone: Tone) => void;
  /** Every class, so a roster can be copied from a sibling; the one being edited is filtered out here. */
  classes: JobActivity[];
  activityId: string;
  /** Progress counts only the homeworks the class has reached (see `homeworkOpenUpTo`). */
  openUpTo: number;
}

const AVATAR_TONES = [
  'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/25 dark:text-indigo-200',
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/25 dark:text-emerald-200',
  'bg-amber-100 text-amber-800 dark:bg-amber-500/25 dark:text-amber-200',
  'bg-sky-100 text-sky-800 dark:bg-sky-500/25 dark:text-sky-200',
  'bg-rose-100 text-rose-800 dark:bg-rose-500/25 dark:text-rose-200',
  'bg-violet-100 text-violet-800 dark:bg-violet-500/25 dark:text-violet-200',
];

/** The initial of the given name (the last word) — the part a class calls someone by. */
function initialOf(name: string): string {
  const given = name.trim().split(' ').pop() ?? '';
  return (given.charAt(0) || '?').toUpperCase();
}

/** Same name, same colour, every time — derived from the text, so it needs no stored field. */
function avatarTone(name: string): string {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length] ?? AVATAR_TONES[0]!;
}

/** One grid for header and rows, so every column lines up. */
const ROW = 'grid items-center gap-x-2 sm:gap-x-4 px-3 sm:px-5 grid-cols-[2.75rem_minmax(0,1fr)_auto] sm:grid-cols-[3.25rem_1fr_8rem_4.5rem_auto]';
const BTN = 'inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors';
const BTN_NEUTRAL = `${BTN} border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800`;
const FIELD =
  'px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-slate-100 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500';

/**
 * "Danh sách học viên": one card laid out as a table — a toolbar, a header row,
 * then one row per person. Nothing here changes a name or removes a person
 * without an explicit button: adding only ever appends, renaming needs
 * "Cập nhật", and deleting asks first, says how many marks go with it, and can
 * be undone once.
 */
export function RosterPanel({ book, commit, onToast, classes, activityId, openUpTo }: RosterPanelProps) {
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [addText, setAddText] = useState('');
  const [copyFromId, setCopyFromId] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [armedId, setArmedId] = useState<string | null>(null);
  const [undo, setUndo] = useState<RemovedStudent | null>(null);
  // Drag-and-drop ordering: which student is being dragged and which row it is over.
  const [dragId, setDragId] = useState<string | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const cells = homeworkCellCount(book, openUpTo);
  const needle = query.trim().toLowerCase();
  const rows = book.students
    .map((student, index) => ({ student, index }))
    .filter(({ student }) => !needle || student.name.toLowerCase().includes(needle));
  const copySources = classes.filter((a) => a.id !== activityId && a.homework.students.length > 0);
  const pending = parseStudentList(addText).length;
  // The order can only be changed on the full list: a filtered view has no meaningful "between".
  const canReorder = !needle;

  function endDrag() {
    setDragId(null);
    setOverIndex(null);
  }

  function dropAt(index: number) {
    if (dragId) {
      const next = moveStudentTo(book, dragId, index);
      if (next !== book) commit(next);
    }
    endDrag();
  }

  function add() {
    const names = parseStudentList(addText);
    if (names.length === 0) return;
    const next = addStudents(book, names);
    const added = next.students.length - book.students.length;
    commit(next);
    setAddText('');
    setAdding(false);
    onToast(
      added === names.length ? `Đã thêm ${added} học viên.` : `Đã thêm ${added}, bỏ qua ${names.length - added} tên đã có.`,
      'emerald'
    );
  }

  function copyRoster() {
    const source = classes.find((a) => a.id === copyFromId);
    if (!source) return;
    const next = addStudents(book, source.homework.students.map((s) => s.name));
    const added = next.students.length - book.students.length;
    commit(next);
    setCopyFromId('');
    onToast(added > 0 ? `Đã thêm ${added} học viên từ ${source.name}.` : 'Các bạn này đã có trong danh sách.', 'indigo');
  }

  function startEdit(id: string, name: string) {
    setArmedId(null);
    setEditingId(id);
    setEditText(name);
  }

  function saveEdit(id: string) {
    const current = book.students.find((s) => s.id === id)?.name;
    if (editText.trim().replace(/\s+/g, ' ') === current) {
      setEditingId(null);
      return;
    }
    const next = renameStudent(book, id, editText);
    if (next === book) {
      onToast('Tên trống hoặc đã có trong danh sách.', 'rose');
      return;
    }
    commit(next);
    setEditingId(null);
  }

  function remove(id: string) {
    const { book: next, removed } = removeStudent(book, id);
    setArmedId(null);
    if (!removed) return;
    commit(next);
    setUndo(removed);
  }

  function undoRemove() {
    if (!undo) return;
    commit(restoreStudent(book, undo));
    setUndo(null);
  }

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.08),0_6px_16px_-4px_rgba(15,23,42,0.08)] overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-5 py-4 bg-sky-50 dark:bg-sky-500/10">
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mr-auto">
          {book.students.length} học viên
        </h3>
        {book.students.length > 6 && (
          <div className="relative">
            <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm học viên…"
              className={`${FIELD} pl-8 py-1.5 w-44`}
            />
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            commit(sortStudents(book));
            onToast('Đã sắp xếp theo tên.', 'indigo');
          }}
          disabled={book.students.length < 2}
          className={`${BTN_NEUTRAL} py-2 disabled:opacity-40`}
          title="Sắp xếp theo tên gọi (từ cuối của họ tên)"
        >
          <i className="fa-solid fa-arrow-down-a-z" />
          Sắp xếp A→Z
        </button>
        <button type="button" onClick={() => setAdding((v) => !v)} className="btn-brand px-3.5 py-2 rounded-lg text-xs font-bold">
          <i className={`fa-solid ${adding ? 'fa-xmark' : 'fa-plus'} mr-1.5`} />
          {adding ? 'Đóng' : 'Thêm học viên'}
        </button>
      </div>

      {adding && (
        <div className="px-5 py-4 space-y-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/30">
          <textarea
            autoFocus
            rows={5}
            value={addText}
            onChange={(e) => setAddText(e.target.value)}
            placeholder={'Mỗi dòng một học viên:\nNguyễn Trung Nghĩa\nĐào Vĩnh Phúc'}
            className={`${FIELD} w-full resize-y leading-relaxed`}
          />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" onClick={add} disabled={pending === 0} className="btn-brand px-4 py-2 rounded-lg text-xs font-bold disabled:opacity-50">
              {pending > 0 ? `Thêm ${pending} học viên` : 'Thêm vào danh sách'}
            </button>
            <span className="text-[11px] text-slate-600 dark:text-slate-300">Chỉ thêm tên mới, tên trùng được bỏ qua.</span>
            {copySources.length > 0 && (
              <span className="ml-auto flex items-center gap-2">
                <select value={copyFromId} onChange={(e) => setCopyFromId(e.target.value)} className={`${FIELD} py-1.5 text-xs font-semibold`} aria-label="Chép từ lớp khác">
                  <option value="">Chép từ lớp khác…</option>
                  {copySources.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.homework.students.length})
                    </option>
                  ))}
                </select>
                <button type="button" onClick={copyRoster} disabled={!copyFromId} className={`${BTN_NEUTRAL} py-2 disabled:opacity-40`}>
                  Thêm
                </button>
              </span>
            )}
          </div>
        </div>
      )}

      {undo && (
        <div className="flex flex-wrap items-center gap-2 px-5 py-2.5 border-t border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-xs text-amber-900 dark:text-amber-200">
          <span className="flex-1 min-w-0">
            Đã xoá <b>{undo.student.name}</b>
            {Object.keys(undo.marks).length > 0 ? ` cùng ${Object.keys(undo.marks).length} ô đã ghi` : ''}.
          </span>
          <button type="button" onClick={undoRemove} className="px-3 py-1 rounded-md bg-amber-400 text-amber-950 font-bold">
            Hoàn tác
          </button>
          <button type="button" onClick={() => setUndo(null)} className="px-2 py-1 rounded-md font-bold" aria-label="Ẩn thông báo">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
      )}

      {book.students.length === 0 ? (
        <div className="text-center py-14 text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800">
          <i className="fa-solid fa-users text-3xl opacity-50 block mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Lớp chưa có học viên</p>
          <p className="text-xs mt-1">Bấm “Thêm học viên” để nhập tên, mỗi dòng một bạn.</p>
        </div>
      ) : (
        <>
          <div className={`${ROW} py-2 border-y border-slate-200 dark:border-slate-800 bg-sky-100/70 dark:bg-sky-500/15 text-[11px] font-bold uppercase tracking-wide text-sky-800 dark:text-sky-200`}>
            <span>#</span>
            <span>Học viên</span>
            <span className="hidden sm:block">Tiến độ</span>
            <span className="hidden sm:block text-right">Đã chấm</span>
            <span className="hidden sm:block sm:w-[8.5rem]" />
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map(({ student, index }) => {
              const marked = countMarks(book, student.id);
              const tally = tallyHomework(book, student.id, openUpTo);
              const graded = tally.graded;
              const handedIn = submittedCount(tally);
              const editing = editingId === student.id;
              const armed = armedId === student.id;
              return (
                <li
                  key={student.id}
                  onDragOver={(e) => {
                    if (!dragId) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (overIndex !== index) setOverIndex(index);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    dropAt(index);
                  }}
                  className={`${ROW} py-2.5 transition-colors ${armed ? 'bg-rose-50/60 dark:bg-rose-500/5' : ''} ${
                    dragId === student.id ? 'opacity-40' : ''
                  } ${
                    dragId && dragId !== student.id && overIndex === index
                      ? 'bg-indigo-50 dark:bg-indigo-500/10 shadow-[inset_0_2px_0_0_rgb(79_70_229)]'
                      : ''
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-400 dark:text-slate-500 tabular-nums">
                    {canReorder ? (
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', student.id);
                          const row = (e.currentTarget as HTMLElement).closest('li');
                          if (row) e.dataTransfer.setDragImage(row, 24, 20);
                          setDragId(student.id);
                        }}
                        onDragEnd={endDrag}
                        onKeyDown={(e) => {
                          // Keyboard fallback for the same thing: arrows move the focused handle's student.
                          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                          e.preventDefault();
                          const next = moveStudent(book, student.id, e.key === 'ArrowUp' ? -1 : 1);
                          if (next !== book) commit(next);
                        }}
                        title="Kéo để đổi thứ tự (hoặc dùng phím mũi tên lên/xuống)"
                        aria-label={`Đổi thứ tự ${student.name}`}
                        className="hidden sm:flex w-5 h-6 -ml-1 items-center justify-center rounded text-slate-300 dark:text-slate-600 hover:text-indigo-600 dark:hover:text-indigo-300 cursor-grab active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-indigo-400 outline-none"
                      >
                        <i className="fa-solid fa-grip-vertical text-[11px]" />
                      </button>
                    ) : (
                      <span className="hidden sm:block w-5" />
                    )}
                    {index + 1}
                  </span>

                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-xs font-extrabold ${avatarTone(student.name)}`}
                      aria-hidden="true"
                    >
                      {initialOf(student.name)}
                    </span>
                    {editing ? (
                      <input
                        autoFocus
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveEdit(student.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className={`${FIELD} flex-1 min-w-0 py-1.5 border-indigo-300 dark:border-indigo-500/50`}
                      />
                    ) : armed ? (
                      <span className="truncate text-xs font-semibold text-rose-700 dark:text-rose-300">
                        {marked > 0 ? `Xoá “${student.name}” sẽ mất ${marked} ô đã ghi.` : `Xoá “${student.name}” khỏi lớp?`}
                      </span>
                    ) : (
                      <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{student.name}</span>
                    )}
                  </div>

                  <span className="hidden sm:block">
                    <ProgressBar done={handedIn} total={cells} />
                  </span>
                  <span className="hidden sm:block text-right">
                    <ProgressBadge done={graded} total={cells} />
                  </span>

                  <div className="flex sm:w-[8.5rem] justify-end items-center gap-1 sm:gap-1.5">
                    {editing ? (
                      <>
                        <button type="button" onClick={() => saveEdit(student.id)} className={`${BTN} btn-brand`}>
                          Cập nhật
                        </button>
                        <button type="button" onClick={() => setEditingId(null)} className={BTN_NEUTRAL}>
                          Huỷ
                        </button>
                      </>
                    ) : armed ? (
                      <>
                        <button type="button" onClick={() => remove(student.id)} className={`${BTN} bg-rose-600 border-rose-600 text-white hover:bg-rose-700`}>
                          <i className="fa-solid fa-trash-can" />
                          Xoá
                        </button>
                        <button type="button" onClick={() => setArmedId(null)} className={BTN_NEUTRAL}>
                          Huỷ
                        </button>
                      </>
                    ) : (
                      <>
                        {canReorder && (
                          // Phones cannot drag a row, so the same move is two taps.
                          <span className="sm:hidden flex flex-col">
                            <button
                              type="button"
                              onClick={() => {
                                const next = moveStudent(book, student.id, -1);
                                if (next !== book) commit(next);
                              }}
                              disabled={index === 0}
                              className="w-7 h-4 flex items-center justify-center text-slate-400 dark:text-slate-500 active:text-indigo-600 disabled:opacity-25"
                              aria-label={`Đưa ${student.name} lên`}
                            >
                              <i className="fa-solid fa-chevron-up text-[10px]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = moveStudent(book, student.id, 1);
                                if (next !== book) commit(next);
                              }}
                              disabled={index === book.students.length - 1}
                              className="w-7 h-4 flex items-center justify-center text-slate-400 dark:text-slate-500 active:text-indigo-600 disabled:opacity-25"
                              aria-label={`Đưa ${student.name} xuống`}
                            >
                              <i className="fa-solid fa-chevron-down text-[10px]" />
                            </button>
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => startEdit(student.id, student.name)}
                          className="w-8 h-8 rounded-lg text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 transition-colors"
                          title="Sửa tên"
                          aria-label={`Sửa ${student.name}`}
                        >
                          <i className="fa-solid fa-pen text-xs" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setArmedId(student.id);
                          }}
                          className="w-8 h-8 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                          title="Xoá học viên"
                          aria-label={`Xoá ${student.name}`}
                        >
                          <i className="fa-solid fa-trash-can text-xs" />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
            {rows.length === 0 && (
              <li className="px-5 py-6 text-center text-xs text-slate-500 dark:text-slate-400">Không có ai khớp “{query}”.</li>
            )}
          </ul>
        </>
      )}
    </section>
  );
}
