import { beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '../../api/supabaseClient';
import type { TaskRow } from '../../api/tasksApi';
import type { Task, TaskInput } from '../../types';
import { getTasksActiveOnDate, occurrenceStatus } from '../../domain/recurrence';
import { buildClassTimeline } from '../../domain/classSessions';
import { createTaskStore, taskToInput, type TaskStore } from '../taskStore';

const USER = 'u1';

/*
  An in-memory stand-in for the one slice of the Supabase client `tasksApi`
  touches: `from('tasks')` followed by a chain that ends in select / upsert /
  insert / delete. The chain records what was asked and runs it against a row
  map when awaited, so the store is exercised end to end — including which
  rows it writes and which it leaves alone — without a network.
*/
type Filter = { column: string; op: 'eq' | 'in'; value: unknown };
type QueryResult = { data: unknown; error: null };

class FakeQuery implements PromiseLike<QueryResult> {
  private op: 'select' | 'upsert' | 'insert' | 'delete' = 'select';
  private payload: unknown = null;
  private filters: Filter[] = [];
  private wantsOne = false;

  constructor(private readonly db: FakeDb) {}

  /** After upsert/insert this only asks for the written rows back; on its own it is the read. */
  select() {
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push({ column, op: 'eq', value });
    return this;
  }
  in(column: string, value: unknown[]) {
    this.filters.push({ column, op: 'in', value });
    return this;
  }
  order() {
    return this;
  }
  upsert(row: Partial<TaskRow>) {
    this.op = 'upsert';
    this.payload = row;
    return this;
  }
  insert(rows: Partial<TaskRow>[]) {
    this.op = 'insert';
    this.payload = rows;
    return this;
  }
  delete() {
    this.op = 'delete';
    return this;
  }
  single() {
    this.wantsOne = true;
    return this;
  }
  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve<QueryResult>({ data: this.run(), error: null }).then(onfulfilled, onrejected);
  }

  private matches(row: TaskRow): boolean {
    const record = row as unknown as Record<string, unknown>;
    return this.filters.every((f) =>
      f.op === 'eq' ? record[f.column] === f.value : (f.value as unknown[]).includes(row.id)
    );
  }

  private run(): unknown {
    switch (this.op) {
      case 'select':
        return this.db.rows.filter((r) => this.matches(r));
      case 'upsert': {
        const row = this.payload as Partial<TaskRow>;
        const stored: TaskRow = { ...(row as TaskRow), id: row.id ?? this.db.nextId() };
        const index = this.db.rows.findIndex((r) => r.id === stored.id);
        if (index >= 0) this.db.rows[index] = stored;
        else this.db.rows.push(stored);
        return this.wantsOne ? stored : [stored];
      }
      case 'insert': {
        const rows = (this.payload as Partial<TaskRow>[]).map((row) => ({ ...(row as TaskRow), id: this.db.nextId() }));
        this.db.rows.push(...rows);
        return rows;
      }
      case 'delete':
        this.db.rows = this.db.rows.filter((r) => !this.matches(r));
        return null;
    }
  }
}

class FakeDb {
  rows: TaskRow[] = [];
  private counter = 0;
  nextId() {
    this.counter += 1;
    return `new-${this.counter}`;
  }
  client(): SupabaseClient {
    return { from: () => new FakeQuery(this) } as unknown as SupabaseClient;
  }
}

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: 't1',
    userId: USER,
    title: 'Lớp 9A1',
    categoryId: 'work',
    date: '2026-07-20', // Monday
    startTime: '08:00',
    endTime: '09:00',
    isRecurring: false,
    recurrenceFreq: 'weekly',
    recurrenceWeekdays: [1],
    recurrenceInterval: 1,
    recurrenceEndDate: null,
    recurrenceCount: null,
    sessionStartNumber: null,
    excludedDates: [],
    doneDates: [],
    cancelledDates: [],
    notes: null,
    jobId: 'job-9a1',
    activityId: 'toan',
    periodCount: null,
    earningOverride: null,
    isMakeup: false,
    detachedFromId: null,
    checklistDone: {},
    ...overrides,
  };
}

function toRow(task: Task): TaskRow {
  return {
    id: task.id,
    user_id: task.userId,
    title: task.title,
    category_id: task.categoryId,
    task_date: task.date,
    start_time: task.startTime,
    end_time: task.endTime,
    is_recurring: task.isRecurring,
    recurrence_freq: task.recurrenceFreq,
    recurrence_weekdays: task.recurrenceWeekdays,
    recurrence_interval: task.recurrenceInterval,
    recurrence_end_date: task.recurrenceEndDate,
    recurrence_count: task.recurrenceCount,
    session_start_number: task.sessionStartNumber,
    excluded_dates: task.excludedDates,
    done_dates: task.doneDates,
    cancelled_dates: task.cancelledDates,
    notes: task.notes,
    job_id: task.jobId,
    activity_id: task.activityId,
    period_count: task.periodCount,
    earning_override: task.earningOverride,
    is_makeup: task.isMakeup,
    detached_from_id: task.detachedFromId,
    checklist_done: task.checklistDone,
  };
}

/** A 6-session Monday course from 20/7 with two sessions taught and the 10/8 one called off. */
const course = makeTask({
  id: 'course',
  isRecurring: true,
  recurrenceCount: 6,
  sessionStartNumber: 1,
  doneDates: ['2026-07-20', '2026-07-27'],
  cancelledDates: ['2026-08-10'],
});

let db: FakeDb;
let store: TaskStore;

async function seed(...tasks: Task[]) {
  db.rows = tasks.map(toRow);
  await store.getState().load(USER);
}

function stored(id: string): Task {
  const task = store.getState().tasks.find((t) => t.id === id);
  if (!task) throw new Error(`no task ${id}`);
  return task;
}

function input(task: Task, overrides: Partial<TaskInput> = {}): TaskInput {
  return { ...taskToInput(task), ...overrides };
}

function datesOf(task: Task, from: string, days: number): string[] {
  const dates: string[] = [];
  const start = new Date(`${from}T00:00:00`);
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (getTasksActiveOnDate([task], dateStr).length > 0) dates.push(dateStr);
  }
  return dates;
}

beforeEach(() => {
  db = new FakeDb();
  store = createTaskStore(db.client());
});

describe('saveWithScope — the edited session is the reference, not the anchor', () => {
  it('"cả chuỗi" from a mid-series session with nothing moved keeps every earlier session', async () => {
    await seed(course);
    // Opened on the 3rd session (3/8), the form shows that date; only the time changes.
    const result = await store.getState().saveWithScope(
      USER,
      input(course, { date: '2026-08-03', startTime: '09:00', endTime: '10:00' }),
      'series',
      '2026-08-03'
    );
    expect(result.ok).toBe(true);
    const saved = stored('course');
    expect(saved.date).toBe('2026-07-20');
    expect(saved.startTime).toBe('09:00');
    expect(saved.doneDates).toEqual(['2026-07-20', '2026-07-27']);
    expect(datesOf(saved, '2026-07-13', 60)).toEqual([
      '2026-07-20',
      '2026-07-27',
      '2026-08-03',
      '2026-08-10',
      '2026-08-17',
      '2026-08-24',
      '2026-08-31', // the called-off 10/8 takes no slot, so the 6th session is 31/8
    ]);
  });

  it('"cả chuỗi" moved two days later shifts the anchor, the weekday and every stored date together', async () => {
    await seed(course);
    // Session of Monday 3/8 moved to Wednesday 5/8 — the whole course moves to Wednesdays.
    const result = await store.getState().saveWithScope(
      USER,
      input(course, { date: '2026-08-05' }),
      'series',
      '2026-08-03'
    );
    expect(result.ok).toBe(true);
    const saved = stored('course');
    expect(saved.date).toBe('2026-07-22');
    expect(saved.recurrenceWeekdays).toEqual([3]);
    // The two taught sessions are still taught, on the Wednesdays they became.
    expect(saved.doneDates).toEqual(['2026-07-22', '2026-07-29']);
    expect(saved.cancelledDates).toEqual(['2026-08-12']);
    expect(occurrenceStatus(saved, '2026-07-22')).toBe('done');
  });

  it('keeps weekdays the caller chose deliberately, and still shifts the anchor', async () => {
    await seed(course);
    // Moved to Wednesday, but the person also ticked Mon + Wed themselves.
    const result = await store.getState().saveWithScope(
      USER,
      input(course, { date: '2026-08-05', recurrenceWeekdays: [1, 3] }),
      'series',
      '2026-08-03'
    );
    expect(result.ok).toBe(true);
    expect(stored('course').recurrenceWeekdays).toEqual([1, 3]);
    expect(stored('course').date).toBe('2026-07-22');
  });

  it('"chỉ buổi này" hands the detached session its own outcome and takes it off the series', async () => {
    await seed(course);
    // The taught 27/7 session is moved to Tuesday 28/7.
    const result = await store.getState().saveWithScope(
      USER,
      input(course, { date: '2026-07-28' }),
      'occurrence',
      '2026-07-27'
    );
    expect(result.ok).toBe(true);
    const series = stored('course');
    expect(series.excludedDates).toEqual(['2026-07-27']);
    expect(series.doneDates).toEqual(['2026-07-20']);

    const detached = store.getState().tasks.find((t) => t.detachedFromId === 'course');
    expect(detached).toBeDefined();
    expect(detached!.isRecurring).toBe(false);
    expect(detached!.date).toBe('2026-07-28');
    expect(detached!.doneDates).toEqual(['2026-07-28']);
    expect(detached!.cancelledDates).toEqual([]);
    expect(detached!.sessionStartNumber).toBe(2);
  });

  it('"buổi này và các buổi sau" starts the continuation on the edited date and splits outcomes at the cut', async () => {
    await seed(course);
    // From the 3/8 session on, the class meets Wednesdays: 3/8 → 5/8.
    const result = await store.getState().saveWithScope(
      USER,
      input(course, { date: '2026-08-05' }),
      'following',
      '2026-08-03'
    );
    expect(result.ok).toBe(true);
    const head = stored('course');
    expect(head.recurrenceEndDate).toBe('2026-08-02');
    expect(head.doneDates).toEqual(['2026-07-20', '2026-07-27']);
    expect(head.cancelledDates).toEqual([]);

    const tail = store.getState().tasks.find((t) => t.detachedFromId === 'course' && t.isRecurring);
    expect(tail).toBeDefined();
    expect(tail!.date).toBe('2026-08-05');
    expect(tail!.recurrenceWeekdays).toEqual([3]);
    // The holiday marked on Monday 10/8 moves with its session to Wednesday 12/8.
    expect(tail!.cancelledDates).toEqual(['2026-08-12']);
    expect(tail!.doneDates).toEqual([]);
    // Numbering continues at 3 and the class still ends on session 6.
    expect(tail!.sessionStartNumber).toBe(3);
    expect(tail!.recurrenceCount).toBe(4);
  });

  it('"buổi này và các buổi sau" on the very first session is just a series edit', async () => {
    await seed(course);
    const result = await store.getState().saveWithScope(
      USER,
      input(course, { date: '2026-07-22' }),
      'following',
      '2026-07-20'
    );
    expect(result.ok).toBe(true);
    expect(store.getState().tasks).toHaveLength(1);
    expect(stored('course').date).toBe('2026-07-22');
    expect(stored('course').doneDates).toEqual(['2026-07-22', '2026-07-29']);
  });
});

describe('save — replacing a session ("dời buổi")', () => {
  it('lets the stand-in take the replaced session\'s day and only then takes that session out', async () => {
    await seed(course);
    const makeup = makeTask({ id: 'x', isRecurring: false, date: '2026-08-03', startTime: '14:00', endTime: '15:00', isMakeup: true });
    // Same class, same day, another hour — refused as same-class unless the 3/8 session is the one being replaced.
    const refused = await store.getState().save(USER, input(makeup, { id: null }));
    expect(refused.ok).toBe(false);
    expect(!refused.ok && refused.reason).toBe('same-class');

    const result = await store.getState().save(USER, input(makeup, { id: null }), {
      replaces: { taskId: 'course', dateStr: '2026-08-03' },
    });
    expect(result.ok).toBe(true);
    expect(stored('course').excludedDates).toEqual(['2026-08-03']);
    expect(store.getState().tasks.some((t) => t.isMakeup && t.date === '2026-08-03')).toBe(true);
  });

  it('a make-up for one session cuts the series where the plan ends, so it does not run a week longer', async () => {
    await seed(course);
    const planned = buildClassTimeline(store.getState().tasks, { jobId: course.jobId!, activityId: course.activityId }).plannedFinalNumber;
    const makeup = makeTask({ id: 'mk', isRecurring: false, recurrenceCount: null, sessionStartNumber: null, date: '2026-08-04', startTime: '14:00', endTime: '15:00', isMakeup: true });
    const result = await store.getState().save(USER, input(makeup, { id: null }), {
      replaces: { taskId: 'course', dateStr: '2026-08-03' },
    });
    expect(result.ok).toBe(true);
    const after = buildClassTimeline(store.getState().tasks, { jobId: course.jobId!, activityId: course.activityId });
    expect(after.surplus).toEqual([]);
    expect(after.plannedFinalNumber).toBe(planned);
    expect(after.sessions.filter((x) => x.number !== null)).toHaveLength(planned!);
  });

  it('leaves the calendar untouched when the stand-in itself is refused', async () => {
    const other = makeTask({ id: 'other', jobId: 'job-grab', activityId: null, date: '2026-08-05', startTime: '14:00', endTime: '16:00' });
    await seed(course, other);
    const makeup = makeTask({ id: 'x', isRecurring: false, date: '2026-08-05', startTime: '15:00', endTime: '16:00' });
    const result = await store.getState().save(USER, input(makeup, { id: null }), {
      replaces: { taskId: 'course', dateStr: '2026-08-03' },
    });
    expect(result.ok).toBe(false);
    expect(stored('course').excludedDates).toEqual([]);
  });

  it('deletes a replaced one-off outright', async () => {
    const shift = makeTask({ id: 'shift', jobId: 'job-grab', activityId: null, date: '2026-08-05' });
    await seed(shift);
    const moved = makeTask({ id: 'x', jobId: 'job-grab', activityId: null, date: '2026-08-06' });
    const result = await store.getState().save(USER, input(moved, { id: null }), {
      replaces: { taskId: 'shift', dateStr: '2026-08-05' },
    });
    expect(result.ok).toBe(true);
    expect(store.getState().tasks.map((t) => t.date)).toEqual(['2026-08-06']);
  });
});

describe('save — a called-off session holds no hour', () => {
  it('lets another task take the slot of a session marked Nghỉ', async () => {
    await seed(course);
    const trip = makeTask({ id: 'x', jobId: null, activityId: null, title: 'Du lịch', date: '2026-08-10', startTime: '07:00', endTime: '12:00' });
    const result = await store.getState().save(USER, input(trip, { id: null }));
    expect(result.ok).toBe(true);
  });

  it('still refuses the slot of a session that runs', async () => {
    await seed(course);
    const trip = makeTask({ id: 'x', jobId: null, activityId: null, title: 'Du lịch', date: '2026-08-03', startTime: '07:00', endTime: '12:00' });
    const result = await store.getState().save(USER, input(trip, { id: null }));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.reason).toBe('collision');
  });
});

describe('mergeAsMakeup', () => {
  it('rewrites an existing task in place instead of leaving a duplicate beside its make-up copy', async () => {
    const oneOff = makeTask({ id: 'one', isRecurring: false, date: '2026-07-22', startTime: '14:00', endTime: '15:00', doneDates: ['2026-07-22'] });
    await seed(course, oneOff);
    // The one-off is edited onto Monday 3/8 at the course's own hour.
    const result = await store.getState().mergeAsMakeup(USER, input(oneOff, { date: '2026-08-03' }), 'course');
    expect(result.ok).toBe(true);
    expect(store.getState().tasks).toHaveLength(2);
    const merged = stored('one');
    expect(merged.isMakeup).toBe(true);
    expect(merged.detachedFromId).toBe('course');
    expect(merged.date).toBe('2026-08-03');
    // It had been taught already; it still has.
    expect(merged.doneDates).toEqual(['2026-08-03']);
    expect(stored('course').excludedDates).toEqual(['2026-08-03']);
  });
});

describe('deleting sessions drops the outcome they held', () => {
  it('deleteOccurrence forgets the status of the excluded date', async () => {
    await seed(course);
    await store.getState().deleteOccurrence(USER, 'course', '2026-07-27');
    expect(stored('course').excludedDates).toEqual(['2026-07-27']);
    expect(stored('course').doneDates).toEqual(['2026-07-20']);
  });

  it('deleteFollowing keeps only the outcomes before the cut', async () => {
    await seed(course);
    await store.getState().deleteFollowing(USER, 'course', '2026-08-03');
    const saved = stored('course');
    expect(saved.recurrenceEndDate).toBe('2026-08-02');
    expect(saved.doneDates).toEqual(['2026-07-20', '2026-07-27']);
    expect(saved.cancelledDates).toEqual([]);
    expect(saved.recurrenceCount).toBe(6);
  });
});

describe('deleteOccurrenceInClass — three ways to take a session out of a planned course', () => {
  /** Six Mondays from 20/7 to 24/8, numbered 1–6. */
  const plan = makeTask({ id: 'plan', isRecurring: true, recurrenceCount: 6, sessionStartNumber: 1 });

  function classDates(): string[] {
    return store
      .getState()
      .tasks.flatMap((t) => datesOf(t, '2026-07-20', 60))
      .sort();
  }
  function numbers(): Record<string, number | null> {
    const timeline = buildClassTimeline(store.getState().tasks, { jobId: 'job-9a1', activityId: 'toan' });
    return Object.fromEntries(timeline.sessions.map((s) => [s.dateStr, s.number]));
  }
  function plannedFinal(): number | null {
    return buildClassTimeline(store.getState().tasks, { jobId: 'job-9a1', activityId: 'toan' }).plannedFinalNumber;
  }

  it('shift: the next session takes the number and the course runs a week longer', async () => {
    await seed(plan);
    await store.getState().deleteOccurrenceInClass(USER, 'plan', '2026-08-03', 'shift');
    expect(classDates()).toEqual(['2026-07-20', '2026-07-27', '2026-08-10', '2026-08-17', '2026-08-24', '2026-08-31']);
    expect(numbers()['2026-08-10']).toBe(3);
    expect(plannedFinal()).toBe(6);
  });

  it('keep-numbers: later sessions keep their numbers and the course ends on its old date', async () => {
    await seed(plan);
    const outcome = await store.getState().deleteOccurrenceInClass(USER, 'plan', '2026-08-03', 'keep-numbers');
    expect(classDates()).toEqual(['2026-07-20', '2026-07-27', '2026-08-10', '2026-08-17', '2026-08-24']);
    expect(numbers()).toEqual({
      '2026-07-20': 1,
      '2026-07-27': 2,
      '2026-08-10': 4,
      '2026-08-17': 5,
      '2026-08-24': 6,
    });
    expect(plannedFinal()).toBe(6);
    expect(outcome.createdIds).toHaveLength(1);

    // Undo removes the continuation and puts the original row back whole.
    await store.getState().restoreTasks(USER, outcome.snapshots, outcome.createdIds);
    expect(store.getState().tasks.map((t) => t.id)).toEqual(['plan']);
    expect(classDates()).toEqual(['2026-07-20', '2026-07-27', '2026-08-03', '2026-08-10', '2026-08-17', '2026-08-24']);
  });

  it('keep-numbers on the first session moves the row itself on', async () => {
    await seed(plan);
    const outcome = await store.getState().deleteOccurrenceInClass(USER, 'plan', '2026-07-20', 'keep-numbers');
    expect(outcome.createdIds).toEqual([]);
    expect(numbers()).toEqual({
      '2026-07-27': 2,
      '2026-08-03': 3,
      '2026-08-10': 4,
      '2026-08-17': 5,
      '2026-08-24': 6,
    });
  });

  it('shrink-plan: the plan loses a session, the rest renumber, the end date stays', async () => {
    await seed(plan);
    await store.getState().deleteOccurrenceInClass(USER, 'plan', '2026-08-03', 'shrink-plan');
    expect(classDates()).toEqual(['2026-07-20', '2026-07-27', '2026-08-10', '2026-08-17', '2026-08-24']);
    expect(numbers()['2026-08-10']).toBe(3);
    expect(numbers()['2026-08-24']).toBe(5);
    expect(plannedFinal()).toBe(5);
  });

  it('shrink-plan slides a later anchored continuation down with it', async () => {
    const head = { ...plan, recurrenceEndDate: '2026-08-09' };
    const tail = makeTask({
      id: 'tail',
      date: '2026-08-12', // Wednesday
      recurrenceWeekdays: [3],
      isRecurring: true,
      recurrenceCount: 3,
      sessionStartNumber: 4,
      detachedFromId: 'plan',
    });
    await seed(head, tail);
    await store.getState().deleteOccurrenceInClass(USER, 'plan', '2026-07-27', 'shrink-plan');
    expect(stored('tail').sessionStartNumber).toBe(3);
    expect(numbers()['2026-08-12']).toBe(3);
    expect(plannedFinal()).toBe(5);
  });
});

describe('same-name tasks are only siblings within one class', () => {
  it('does not sync a category edit onto a same-named class under another mục', async () => {
    const mindx = makeTask({ id: 'a', title: 'Lớp 9A1', jobId: 'job-mindx', activityId: 'x', categoryId: 'work' });
    const vas = makeTask({ id: 'b', title: 'Lớp 9A1', jobId: 'job-vas', activityId: 'y', categoryId: 'work', date: '2026-07-21' });
    await seed(mindx, vas);
    const result = await store.getState().save(USER, input(mindx, { categoryId: 'teaching' }));
    expect(result.ok && result.synced).toBe(false);
    expect(stored('b').categoryId).toBe('work');
    expect(store.getState().findSiblingIds('a')).toEqual([]);
  });

  it('still syncs across instances of the same class', async () => {
    const a = makeTask({ id: 'a', categoryId: 'work' });
    const b = makeTask({ id: 'b', categoryId: 'work', date: '2026-07-21' });
    await seed(a, b);
    const result = await store.getState().save(USER, input(a, { notes: 'Mang máy chiếu' }));
    expect(result.ok && result.synced).toBe(true);
    expect(stored('b').notes).toBe('Mang máy chiếu');
    expect(store.getState().findSiblingIds('a')).toEqual(['b']);
  });
});
