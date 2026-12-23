import type { FeedbackBook } from '../domain/feedback';

export type ColorPresetKey =
  | 'emerald'
  | 'sky'
  | 'amber'
  | 'rose'
  | 'purple'
  | 'teal'
  | 'pink'
  | 'orange'
  | 'indigo'
  | 'slate';

export interface Category {
  id: string;
  userId: string;
  name: string;
  /** Null when the category uses a free-pick hex color instead of a preset. */
  colorPreset: ColorPresetKey | null;
  /** Hex value (e.g. "#3366ff") when the user picked a custom color instead of a preset. */
  customColor: string | null;
  /** Optional weekly time-budget goal, in minutes, used for progress bars. Null = no goal set. */
  weeklyGoalMinutes: number | null;
  createdAt?: string;
}

/** How a recurring task repeats. `weekly` lands on chosen weekdays; `daily` repeats every N days from its anchor date. */
export type RecurrenceFreq = 'weekly' | 'daily';

/** Which occurrences an edit to a recurring task applies to. */
export type EditScope = 'occurrence' | 'following' | 'series';

/**
 * What happened to one session of a task.
 * - `upcoming`  — scheduled, nothing recorded yet (the default)
 * - `done`      — actually taught/worked; counts toward real income
 * - `cancelled` — called off; earns nothing and does not consume a session number
 */
export type OccurrenceStatus = 'upcoming' | 'done' | 'cancelled';

/**
 * What can be written onto a session: its {@link OccurrenceStatus}, or `covered`
 * — "nghỉ vì bận, có giáo viên khác dạy thay".
 *
 * A covered session is a `cancelled` one as far as money and workload go (it
 * earns nothing and is not mine to teach), but unlike a plain cancelled session
 * it keeps its place in the course: later sessions keep their numbers and it
 * counts toward the planned total. A plain `cancelled` is the other kind of
 * nghỉ — lịch dời (lễ, Tết): it gives its number up and the course runs one
 * session longer.
 *
 * Stored without a new column: a covered date is in `cancelledDates` *and*
 * `doneDates` (a plain cancelled or done date is in exactly one).
 */
export type OccurrenceMark = OccurrenceStatus | 'covered';

/**
 * How a job converts time into money.
 * - `hourly`      — rate per hour of scheduled time
 * - `per_period`  — rate per teaching period ("tiết") of `periodMinutes`
 * - `per_session` — flat rate per occurrence, regardless of length
 * - `manual`      — amount typed in per occurrence (income that varies daily)
 * - `monthly`     — fixed salary per calendar month; the sessions on the
 *                   calendar are schedule only and are each worth 0
 * - `none`        — earns nothing at all (Gym, Xem phim); the sub-level exists
 *                   purely to organise the calendar
 */
export type PayModel = 'none' | 'hourly' | 'per_period' | 'per_session' | 'manual' | 'monthly';

/**
 * The middle level of the hierarchy: Danh mục → **Mục** → Lớp.
 *
 * Despite the name (kept because it is the table name and every call site uses
 * it), a job is not necessarily paid work — "Gym" and "Xem phim" are jobs with
 * `payModel: 'none'`. What makes it one concept is that it groups classes and
 * owns whatever pay rule applies to them.
 */
export interface Job {
  id: string;
  userId: string;
  /** The Danh mục this mục sits under. Null only for legacy rows the migration could not place. */
  categoryId: string | null;
  name: string;
  colorPreset: ColorPresetKey | null;
  customColor: string | null;
  payModel: PayModel;
  /** Money per unit of the pay model — per hour, per period, per session, or per month. Null when unset (e.g. a `manual` job). */
  rateAmount: number | null;
  /** Length of one teaching period, for `per_period`. Typically 35 or 45. */
  periodMinutes: number | null;
  /** Percentage of the standing rate a make-up session earns (e.g. 70 = 70%). Null = make-up pays the full rate. */
  makeupRatePercent: number | null;
  /** For `monthly`: first month the salary is drawn, as `YYYY-MM`. Null = no lower bound. */
  salaryStartMonth: string | null;
  /** For `monthly`: last month the salary is drawn, as `YYYY-MM`. Null = ongoing. */
  salaryEndMonth: string | null;
  isArchived: boolean;
  createdAt?: string;
}

/**
 * What became of one homework for one student.
 * - `missing`   — not handed in (the default, so it is never stored)
 * - `submitted` — handed in, not marked yet
 * - `graded`    — handed in and marked
 * - `redo`      — handed back and not yet resubmitted
 */
export type HomeworkStatus = 'missing' | 'submitted' | 'graded' | 'redo';

export interface HomeworkStudent {
  id: string;
  name: string;
}

/**
 * A class's homework record: its roster, how many homeworks it tracks, and the
 * marks that differ from the default. Marks are keyed by student id, then by
 * homework number (1-based, as a string because it is a JSON key) — "3" for the first
 * part of a homework, "3.2" for the second.
 */
export interface HomeworkBook {
  students: HomeworkStudent[];
  /**
   * The class has no homework at all (a teacher's choice, not a gap): the grid is
   * hidden and nothing counts the class's homework. Every mark and the roster are
   * kept, so switching it back on loses nothing.
   */
  disabled: boolean;
  count: number;
  /** Numbers inside 1..count this class does not have (the 4 of "1, 2, 3, 5, 6"). Their marks are kept. */
  skipped: number[];
  /** Homework numbers that are two pieces of work, each marked on its own. The rest are one. */
  doubles: number[];
  marks: Record<string, Record<string, HomeworkStatus>>;
}

/** A class, shift or route inside a job. Rates set here override the job's. */
export interface JobActivity {
  id: string;
  userId: string;
  jobId: string;
  name: string;
  rateAmount: number | null;
  periodCount: number | null;
  /**
   * Chores this class owes after every session — "Nhận xét LMS", "Chấm bài
   * tập". Empty for a class that owes none. The ticks live per session, on the
   * task (see {@link Task.checklistDone}).
   */
  checklist: string[];
  /** Roster and homework marks — see {@link HomeworkBook}. */
  homework: HomeworkBook;
  /** Nhận xét học viên theo buổi — see {@link FeedbackBook}. */
  feedback: FeedbackBook;
  isArchived: boolean;
  createdAt?: string;
}

export type JobInput = Omit<Job, 'userId' | 'createdAt' | 'id'> & { id: string | null };
/** `homework` is optional so the callers that only edit a class's name or rate cannot overwrite it with a stale copy. */
export type JobActivityInput = Omit<JobActivity, 'userId' | 'createdAt' | 'id' | 'homework' | 'feedback'> & {
  id: string | null;
  homework?: HomeworkBook;
  feedback?: FeedbackBook;
};

export type TransactionKind = 'income' | 'expense';

/**
 * A row in the money ledger. Per-session earnings are *not* stored here — they
 * are computed from the calendar — so this holds hand-entered spending, other
 * income, and the one row created when a pay period is settled.
 */
export interface Transaction {
  id: string;
  userId: string;
  kind: TransactionKind;
  amount: number;
  occurredOn: string; // YYYY-MM-DD
  category: string | null;
  note: string | null;
  /** Set when this row settles a job's pay period. */
  jobId: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  /** False for a settled period still awaiting payment. */
  isReceived: boolean;
  createdAt?: string;
}

export type TransactionInput = Omit<Transaction, 'userId' | 'createdAt' | 'id'> & { id: string | null };

export interface Task {
  id: string;
  userId: string;
  title: string;
  categoryId: string | null;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  isRecurring: boolean;
  /** Only meaningful when `isRecurring`. Normalized on read, so it is never null even for legacy rows. */
  recurrenceFreq: RecurrenceFreq;
  /** For `weekly`: weekdays it lands on, 0=Sunday..6=Saturday (matches `Date.getDay()`). Defaults to the anchor date's weekday. */
  recurrenceWeekdays: number[];
  /** For `daily`: repeat every N days counted from `date`. Always >= 1. */
  recurrenceInterval: number;
  recurrenceEndDate: string | null;
  /** Stop after this many sessions — a course that runs "14 buổi". Null = no session limit. Skipped dates do not count. */
  recurrenceCount: number | null;
  /** What number the first session carries, for courses that are numbered. Null = not numbered. */
  sessionStartNumber: number | null;
  /** Dates (YYYY-MM-DD) excluded from an otherwise-recurring task — "delete this occurrence only". */
  excludedDates: string[];
  /** Occurrences marked as actually done. Drives "thực tế" income, as opposed to what was merely scheduled. */
  doneDates: string[];
  /**
   * Occurrences called off. Unlike {@link excludedDates} these still render —
   * struck through and worth nothing — so "tháng 3 nghỉ mấy buổi" stays answerable.
   */
  cancelledDates: string[];
  notes: string | null;

  /** The Mục (level 2) this session belongs to. Null when the task sits directly under its Danh mục. */
  jobId: string | null;
  /** Class/shift/route within the mục (level 3). Null when the mục has no activities. */
  activityId: string | null;
  /** For `per_period` pay: teaching periods this session is worth. Null = fall back to the activity's, then to a duration-based guess. */
  periodCount: number | null;
  /** Fixed amount for this session, overriding whatever the pay model would compute. Required for `manual` pay. */
  earningOverride: number | null;
  /** A one-off make-up session ("dạy bù") standing in for a skipped occurrence. */
  isMakeup: boolean;
  /**
   * A session where I judged (giám khảo) rather than taught. Paid like any
   * session, but it is not one of the class's numbered sessions, so it never
   * moves "buổi x/N". Absent on rows written before it existed.
   */
  isJudge?: boolean;
  /** Set when this row was split out of a recurring series by a "chỉ sửa buổi này" edit — kept for traceability. */
  detachedFromId: string | null;

  /**
   * Which of the class's checklist items each session has finished, keyed by
   * date — `{"2026-09-18": ["Nhận xét LMS"]}`. Dates absent from the map have
   * nothing ticked. Items are recorded by their own text, so renaming one in
   * the class's list drops its existing ticks rather than carrying them onto a
   * chore the user never did.
   *
   * Not shifted when a series is moved: a tick left on a date the series no
   * longer meets simply stops being shown. Losing a tick is recoverable in one
   * click; inheriting someone else's is a silent lie about work done.
   */
  checklistDone: Record<string, string[]>;

  createdAt?: string;
}

/** Payload to create/update a task — id is null when creating, set when updating. */
export type TaskInput = Omit<Task, 'userId' | 'createdAt' | 'id'> & { id: string | null };

export type CategoryInput = Omit<Category, 'userId' | 'createdAt'>;

/** One entry in a reusable day template — a time slot without a concrete date. */
export interface ScheduleTemplateItem {
  title: string;
  categoryId: string | null;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  notes: string | null;
}

/** A named, reusable set of time slots that can be stamped onto any date. */
export interface ScheduleTemplate {
  id: string;
  userId: string;
  name: string;
  items: ScheduleTemplateItem[];
  createdAt?: string;
}

export type ScheduleTemplateInput = { id: string | null; name: string; items: ScheduleTemplateItem[] };

/** Outcome of a bulk schedule write (copy a day/week, apply a template). */
export interface BulkScheduleResult {
  created: number;
  /** Slots dropped because they would have collided with something already on the calendar. */
  skipped: number;
}

export type AnalyticsPeriodType = 'week' | 'month' | 'quarter' | 'year';

export interface DateRange {
  startDate: Date;
  endDate: Date;
}

export interface CategoryDurationStat {
  categoryId: string;
  minutes: number;
  percentage: number;
}

export interface TaskFrequencyStat {
  title: string;
  categoryId: string | null;
  durationMinutes: number;
  count: number;
}

export interface AnalyticsSummary {
  range: DateRange;
  totalMinutes: number;
  totalTaskCount: number;
  dailyAverageMinutes: number;
  categoryDurations: CategoryDurationStat[];
  topCategoryId: string | null;
  topTasks: TaskFrequencyStat[];
  trend: { label: string; minutes: number }[];
}
