import { describe, expect, it } from 'vitest';
import type { JobActivity, Task } from '../../types';
import { normalizeChecklist, sessionChecklist, setChecklistItemDone } from '../sessionChecklist';

const CLASS = { checklist: ['Nhận xét LMS', 'Nhận xét Zalo', 'Chấm bài tập'] } as Pick<JobActivity, 'checklist'>;

function taskWith(checklistDone: Record<string, string[]>): Pick<Task, 'checklistDone'> {
  return { checklistDone };
}

describe('normalizeChecklist', () => {
  it('drops blanks and case-insensitive duplicates, keeping the first spelling', () => {
    expect(normalizeChecklist(['Chấm bài tập', '  ', 'chấm bài tập', 'Nhận xét LMS'])).toEqual([
      'Chấm bài tập',
      'Nhận xét LMS',
    ]);
  });
});

describe('sessionChecklist', () => {
  it('marks exactly the items this date has ticked', () => {
    const state = sessionChecklist(taskWith({ '2026-09-18': ['Nhận xét LMS'] }), '2026-09-18', CLASS);
    expect(state.items).toEqual([
      { text: 'Nhận xét LMS', done: true },
      { text: 'Nhận xét Zalo', done: false },
      { text: 'Chấm bài tập', done: false },
    ]);
    expect(state.doneCount).toBe(1);
    expect(state.hasOutstanding).toBe(true);
  });

  it('keeps each session’s ticks to its own date', () => {
    const task = taskWith({ '2026-09-18': ['Nhận xét LMS'] });
    expect(sessionChecklist(task, '2026-09-25', CLASS).doneCount).toBe(0);
  });

  it('is settled once every item is ticked', () => {
    const task = taskWith({ '2026-09-18': ['Nhận xét LMS', 'Nhận xét Zalo', 'Chấm bài tập'] });
    const state = sessionChecklist(task, '2026-09-18', CLASS);
    expect(state.doneCount).toBe(3);
    expect(state.hasOutstanding).toBe(false);
  });

  it('owes nothing when the class asks for nothing', () => {
    const state = sessionChecklist(taskWith({}), '2026-09-18', { checklist: [] });
    expect(state.total).toBe(0);
    expect(state.hasOutstanding).toBe(false);
  });

  it('owes nothing for a session with no lớp at all', () => {
    expect(sessionChecklist(taskWith({}), '2026-09-18', null).total).toBe(0);
  });

  it('ignores a tick against an item the class no longer asks for', () => {
    const task = taskWith({ '2026-09-18': ['Gọi phụ huynh'] });
    const state = sessionChecklist(task, '2026-09-18', CLASS);
    expect(state.doneCount).toBe(0);
    expect(state.items.map((i) => i.text)).not.toContain('Gọi phụ huynh');
  });
});

describe('setChecklistItemDone', () => {
  it('ticks an item without disturbing other dates', () => {
    const next = setChecklistItemDone({ '2026-09-11': ['Chấm bài tập'] }, '2026-09-18', 'Nhận xét LMS', true);
    expect(next).toEqual({ '2026-09-11': ['Chấm bài tập'], '2026-09-18': ['Nhận xét LMS'] });
  });

  it('is idempotent — ticking twice does not record the item twice', () => {
    const once = setChecklistItemDone({}, '2026-09-18', 'Nhận xét LMS', true);
    expect(setChecklistItemDone(once, '2026-09-18', 'Nhận xét LMS', true)).toEqual(once);
  });

  it('drops the date entirely once its last tick is removed', () => {
    const next = setChecklistItemDone({ '2026-09-18': ['Nhận xét LMS'] }, '2026-09-18', 'Nhận xét LMS', false);
    expect(next).toEqual({});
  });

  it('does not mutate the map it was given', () => {
    const before = { '2026-09-18': ['Nhận xét LMS'] };
    setChecklistItemDone(before, '2026-09-18', 'Chấm bài tập', true);
    expect(before).toEqual({ '2026-09-18': ['Nhận xét LMS'] });
  });
});
