import type { OccurrenceMark, OccurrenceStatus, RecurrenceFreq, Task } from '../types';
import { addDays, diffInDays, formatDateYYYYMMDD, parseLocalDate, parseTimeToMinutes } from './dateUtils';

/** The recurrence-relevant subset of a task — lets unsaved form/drag candidates reuse the same logic. */
export interface RecurrenceSpec {
  /** Anchor date (YYYY-MM-DD): the first occurrence, and the origin for `daily` interval counting. */
  date: string;
  isRecurring: boolean;
  recurrenceFreq: RecurrenceFreq;
  recurrenceWeekdays: number[];
  recurrenceInterval: number;
  recurrenceEndDate: string | null;
  /** Stop after this many sessions. Null = unbounded by count (the end date, if any, still applies). */
  recurrenceCount: number | null;
  excludedDates: string[];
  /**
   * Sessions called off. Optional because an unsaved form/drag candidate has
   * none yet; a saved task always supplies it.
   */
  cancelledDates?: string[];
  /**
   * Needed only to tell a covered session (in both lists) from a cancelled one:
   * see {@link OccurrenceMark}. Optional for the same reason as `cancelledDates`.
   */
  doneDates?: string[];
}

/** How far ahead {@link recurrencesIntersect} scans for a shared date. A year covers every realistic weekly/daily pattern pair. */
const INTERSECT_SCAN_DAYS = 366;

export const VN_WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export const VN_WEEKDAY_LONG = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

/** Recurrence defaults for a task anchored at `dateStr` — weekly on that date's own weekday, i.e. the app's original behaviour. */
export function defaultRecurrenceFor(dateStr: string): Pick<
  RecurrenceSpec,
  'recurrenceFreq' | 'recurrenceWeekdays' | 'recurrenceInterval'
> {
  return {
    recurrenceFreq: 'weekly',
    recurrenceWeekdays: [parseLocalDate(dateStr).getDay()],
    recurrenceInterval: 1,
  };
}

/** The weekday set a weekly rule fires on, defaulting to the anchor's own weekday. */
function effectiveWeekdays(spec: RecurrenceSpec): number[] {
  return spec.recurrenceWeekdays.length > 0 ? spec.recurrenceWeekdays : [parseLocalDate(spec.date).getDay()];
}

/** Whether `dateStr` matches the rule's shape, ignoring end date, count and exclusions. */
function matchesPattern(spec: RecurrenceSpec, dateStr: string, offset: number): boolean {
  if (offset < 0) return false;
  if (spec.recurrenceFreq === 'daily') {
    const interval = Math.max(1, Math.trunc(spec.recurrenceInterval));
    return offset % interval === 0;
  }
  return effectiveWeekdays(spec).includes(parseLocalDate(dateStr).getDay());
}

/**
 * Which session of the course `dateStr` is — 1 for the anchor, counting only
 * dates the series actually runs on. Returns 0 when the date is not one of them.
 *
 * Skipped dates do not consume a number: cancelling week 3 of a 14-session
 * course makes it run a week longer rather than ending a session short, which
 * is how a class is actually made up. That holds for both ways a session can be
 * skipped — deleted outright (`excludedDates`) or called off (`cancelledDates`).
 *
 * A cancelled date is itself unnumbered (returns 0): it carries a "Nghỉ" badge
 * instead, and the number it would have had passes to the next session that
 * actually runs.
 *
 * Counting is closed-form (no day-by-day walk) because this runs inside the
 * per-day expansion the whole calendar renders through.
 */
export function occurrenceOrdinal(spec: RecurrenceSpec, dateStr: string): number {
  if (!spec.isRecurring) return spec.date === dateStr && !isCancelled(spec, dateStr) ? 1 : 0;

  const offset = diffInDays(spec.date, dateStr);
  if (!matchesPattern(spec, dateStr, offset)) return 0;
  if (isCancelled(spec, dateStr)) return 0;

  let ordinal: number;
  if (spec.recurrenceFreq === 'daily') {
    const interval = Math.max(1, Math.trunc(spec.recurrenceInterval));
    ordinal = Math.floor(offset / interval) + 1;
  } else {
    // Days [0..offset] inclusive, split into whole weeks plus a remainder that
    // is checked one weekday at a time (at most 6 checks).
    const weekdays = new Set(effectiveWeekdays(spec));
    const span = offset + 1;
    const anchorWeekday = parseLocalDate(spec.date).getDay();
    const wholeWeeks = Math.floor(span / 7);
    ordinal = wholeWeeks * weekdays.size;
    for (let i = wholeWeeks * 7; i < span; i++) {
      if (weekdays.has((anchorWeekday + i) % 7)) ordinal += 1;
    }
  }

  // Excluded dates earlier in the series never counted, so everything after
  // them shifts down by one each.
  for (const excluded of spec.excludedDates) {
    const excludedOffset = diffInDays(spec.date, excluded);
    if (excludedOffset < 0 || excludedOffset > offset) continue;
    if (matchesPattern(spec, excluded, excludedOffset)) ordinal -= 1;
  }

  // Cancelled sessions shift the rest down the same way. Strictly *earlier*
  // here, since this date is not cancelled (checked above) and a cancellation on
  // some later date must not affect a number already taught.
  for (const cancelled of spec.cancelledDates ?? []) {
    if (isCoveredDate(spec, cancelled)) continue; // keeps its number, so it shifts nothing
    const cancelledOffset = diffInDays(spec.date, cancelled);
    if (cancelledOffset < 0 || cancelledOffset >= offset) continue;
    if (spec.excludedDates.includes(cancelled)) continue; // already subtracted above
    if (matchesPattern(spec, cancelled, cancelledOffset)) ordinal -= 1;
  }

  return ordinal;
}

/** Whether this date is one of a covered session (nghỉ, giáo viên khác dạy thay) — see {@link OccurrenceMark}. */
function isCoveredDate(spec: Pick<RecurrenceSpec, 'cancelledDates' | 'doneDates'>, dateStr: string): boolean {
  return (spec.cancelledDates ?? []).includes(dateStr) && (spec.doneDates ?? []).includes(dateStr);
}

/**
 * Whether this occurrence was called off *and gave up its number*. A covered
 * session is called off for the teacher but still a numbered session of the
 * course, so it is not "cancelled" here.
 */
function isCancelled(spec: RecurrenceSpec, dateStr: string): boolean {
  return (spec.cancelledDates ?? []).includes(dateStr) && !isCoveredDate(spec, dateStr);
}

/** Whether one session of a saved task is covered by another teacher (nghỉ nhưng giữ số buổi). */
export function isCoveredOccurrence(task: Pick<Task, 'doneDates' | 'cancelledDates'>, dateStr: string): boolean {
  return isCoveredDate(task, dateStr);
}

/** The mark actually stored for one session, telling a covered session apart from a plain cancelled one. */
export function storedOccurrenceMark(task: Pick<Task, 'doneDates' | 'cancelledDates'>, dateStr: string): OccurrenceMark {
  return isCoveredDate(task, dateStr) ? 'covered' : storedOccurrenceStatus(task, dateStr);
}

/**
 * Whether cancelling a session of this task has two meanings worth asking about:
 * it is part of a course that counts its sessions (a planned total, or numbered),
 * so "dời lịch" and "có người dạy thay" lead to different numbers.
 */
export function cancelHasTwoKinds(task: Pick<Task, 'isRecurring' | 'recurrenceCount' | 'sessionStartNumber'>): boolean {
  return task.isRecurring && ((task.recurrenceCount ?? 0) > 0 || task.sessionStartNumber !== null);
}

let autoCompleteClock: (() => Date) | null = null;

/**
 * Turns on "a session that has ended counts as done unless it was called off".
 *
 * A clock rather than a flag so the rule stays a function of time the host
 * supplies. It is off by default: the domain functions and their tests are
 * about the marks themselves, and only the app opts in. Pass `null` to switch
 * it off again.
 */
export function setAutoComplete(clock: (() => Date) | null): void {
  autoCompleteClock = clock;
}

/** Whether a session has already ended — always false while auto-complete is off. */
export function sessionHasEnded(task: Partial<Pick<Task, 'endTime'>>, dateStr: string): boolean {
  if (!autoCompleteClock) return false;
  const now = autoCompleteClock();
  const todayStr = formatDateYYYYMMDD(now);
  if (dateStr !== todayStr) return dateStr < todayStr;
  // No end time to go by: it ends with the day.
  if (!task.endTime) return false;
  return parseTimeToMinutes(task.endTime) <= now.getHours() * 60 + now.getMinutes();
}

/**
 * The mark actually stored for one session. Absent from both date sets means no
 * one has said anything — the default costs no storage, which matters because
 * most sessions of a long series are never marked at all.
 */
export function storedOccurrenceStatus(
  task: Pick<Task, 'doneDates' | 'cancelledDates'>,
  dateStr: string
): OccurrenceStatus {
  if (task.cancelledDates.includes(dateStr)) return 'cancelled';
  if (task.doneDates.includes(dateStr)) return 'done';
  return 'upcoming';
}

/**
 * What happened to one session, as the app should treat it: the stored mark,
 * except that an unmarked session whose time has passed counts as done. Whoever
 * did not actually hold it calls it off (Nghỉ), which is the one correction.
 * Writes that carry a status over to another row must use the stored one, or a
 * past session dragged to tomorrow would arrive already "done".
 */
export function occurrenceStatus(
  task: Pick<Task, 'doneDates' | 'cancelledDates'> & Partial<Pick<Task, 'endTime'>>,
  dateStr: string
): OccurrenceStatus {
  const stored = storedOccurrenceStatus(task, dateStr);
  return stored === 'upcoming' && sessionHasEnded(task, dateStr) ? 'done' : stored;
}

/**
 * The date sets after moving one occurrence to a new mark, for saving back.
 * A date is in one of the two lists, so switching states removes it from the
 * other rather than leaving a session both done and cancelled — except the one
 * deliberate case, `covered`, which is in both (see {@link OccurrenceMark}).
 */
export function applyOccurrenceStatus(
  task: Pick<Task, 'doneDates' | 'cancelledDates'>,
  dateStr: string,
  status: OccurrenceMark
): { doneDates: string[]; cancelledDates: string[] } {
  const doneDates = task.doneDates.filter((d) => d !== dateStr);
  const cancelledDates = task.cancelledDates.filter((d) => d !== dateStr);
  if (status === 'done' || status === 'covered') doneDates.push(dateStr);
  if (status === 'cancelled' || status === 'covered') cancelledDates.push(dateStr);
  return { doneDates, cancelledDates };
}

/** Whether a task/candidate lands on a specific calendar date, expanding its recurrence rule. */
export function occursOnDate(spec: RecurrenceSpec, dateStr: string): boolean {
  if (!spec.isRecurring) return spec.date === dateStr;

  const offset = diffInDays(spec.date, dateStr);
  if (offset < 0) return false;
  if (spec.excludedDates.includes(dateStr)) return false;
  if (spec.recurrenceEndDate && diffInDays(spec.recurrenceEndDate, dateStr) > 0) return false;
  if (!matchesPattern(spec, dateStr, offset)) return false;

  // A course that runs "14 buổi" stops once the 14th has been taught.
  if (spec.recurrenceCount !== null && spec.recurrenceCount > 0) {
    return occurrenceOrdinal(spec, dateStr) <= spec.recurrenceCount;
  }

  return true;
}

/**
 * Returns every task instance active on a given date, expanding recurrence
 * (weekly on selected weekdays, or every N days) and skipping dates the user
 * removed via "delete this occurrence only".
 */
export function getTasksActiveOnDate(tasks: Task[], dateStr: string): Task[] {
  return tasks.filter((task) => occursOnDate(task, dateStr));
}

/**
 * Whether two recurrence rules can ever land on the same calendar date.
 *
 * Two arbitrary rules (e.g. "every 3 days" vs "every 4 days") have no cheap
 * closed form, so this scans forward day by day from the later anchor. The
 * {@link INTERSECT_SCAN_DAYS} bound means a pair that would only first meet
 * beyond a year apart is reported as non-intersecting — acceptable for a
 * scheduling conflict check, and it keeps the scan bounded.
 */
export function recurrencesIntersect(a: RecurrenceSpec, b: RecurrenceSpec, scanDays = INTERSECT_SCAN_DAYS): boolean {
  if (!a.isRecurring && !b.isRecurring) return a.date === b.date;
  if (!a.isRecurring) return occursOnDate(b, a.date);
  if (!b.isRecurring) return occursOnDate(a, b.date);

  const startStr = diffInDays(a.date, b.date) > 0 ? b.date : a.date;
  const start = parseLocalDate(startStr);
  for (let i = 0; i < scanDays; i++) {
    const dateStr = formatDateYYYYMMDD(addDays(start, i));
    if (occursOnDate(a, dateStr) && occursOnDate(b, dateStr)) return true;
  }
  return false;
}

/**
 * Where a rule's anchor (and, for weekly rules, its weekday set) ends up when
 * one occurrence is dragged from `sourceDateStr` to `targetDateStr`.
 *
 * Dragging a "Mon + Wed" series from a Monday to a Tuesday means "shift the
 * whole series forward a day" — it becomes "Tue + Thu" — rather than leaving
 * the anchor pointing at a weekday the rule no longer fires on.
 */
export function shiftRecurrenceForMove(
  spec: RecurrenceSpec,
  sourceDateStr: string,
  targetDateStr: string
): { date: string; recurrenceWeekdays: number[] } {
  if (!spec.isRecurring) return { date: targetDateStr, recurrenceWeekdays: spec.recurrenceWeekdays };

  const dayDelta = diffInDays(sourceDateStr, targetDateStr);
  if (dayDelta === 0) return { date: spec.date, recurrenceWeekdays: spec.recurrenceWeekdays };

  const date = formatDateYYYYMMDD(addDays(parseLocalDate(spec.date), dayDelta));
  if (spec.recurrenceFreq !== 'weekly') return { date, recurrenceWeekdays: spec.recurrenceWeekdays };

  const weekdayShift = ((dayDelta % 7) + 7) % 7;
  return { date, recurrenceWeekdays: spec.recurrenceWeekdays.map((day) => (day + weekdayShift) % 7) };
}

/** The three per-date lists a series carries: sessions taken out, sessions taught, sessions called off. */
export type SeriesDates = Pick<Task, 'excludedDates' | 'doneDates' | 'cancelledDates'>;

/** What {@link shiftSeriesForMove} rewrites: the rule's anchor and weekday set, plus every per-date list. */
export type ShiftedSeries = { date: string; recurrenceWeekdays: number[] } & SeriesDates;

/**
 * {@link shiftRecurrenceForMove} for a whole row: the per-date lists move by
 * the same number of days as the anchor.
 *
 * A session's outcome belongs to the session, not to the calendar date it
 * happened to fall on. Moving a course from Mondays to Tuesdays without moving
 * its `doneDates` would strand every taught session on a weekday the rule no
 * longer fires on — the sessions would vanish from the calendar and from the
 * income they earned, and a deleted occurrence would come back because its
 * exclusion no longer matches a date the rule lands on.
 */
export function shiftSeriesForMove(
  spec: RecurrenceSpec & Partial<SeriesDates>,
  sourceDateStr: string,
  targetDateStr: string
): ShiftedSeries {
  const { date, recurrenceWeekdays } = shiftRecurrenceForMove(spec, sourceDateStr, targetDateStr);
  // A one-off moves the same way: its own outcome travels with it.
  const dayDelta = diffInDays(sourceDateStr, targetDateStr);
  const shift = (dates: string[] | undefined) => (dates ?? []).map((d) => shiftDateBy(d, dayDelta));
  return {
    date,
    recurrenceWeekdays,
    excludedDates: shift(spec.excludedDates),
    doneDates: shift(spec.doneDates),
    cancelledDates: shift(spec.cancelledDates),
  };
}

/** Shifts a "YYYY-MM-DD" string by whole calendar days (negative moves earlier). */
export function shiftDateBy(dateStr: string, days: number): string {
  return formatDateYYYYMMDD(addDays(parseLocalDate(dateStr), days));
}

/**
 * Removes a single date from a series so that occurrence can be replaced by a
 * standalone task ("chỉ sửa buổi này"), or simply dropped.
 *
 * This is the iCalendar EXDATE + detached-instance pattern: the series row keeps
 * its rule and simply skips the date, and the edited values live on a new
 * one-off row. Every read path (`occursOnDate`, overlap, analytics) therefore
 * needs no knowledge of per-occurrence edits at all.
 *
 * Whatever outcome the date held goes with it: a session that is no longer
 * part of the series cannot still be one it taught or called off.
 */
export function detachOccurrence(spec: RecurrenceSpec & Partial<SeriesDates>, dateStr: string): SeriesDates {
  return {
    excludedDates: spec.excludedDates.includes(dateStr) ? spec.excludedDates : [...spec.excludedDates, dateStr],
    doneDates: (spec.doneDates ?? []).filter((d) => d !== dateStr),
    cancelledDates: (spec.cancelledDates ?? []).filter((d) => d !== dateStr),
  };
}

/**
 * The task list as it reads once one session is taken out of it: a series
 * skips the date, a one-off is gone. This is what a save that *replaces* that
 * session (a make-up scheduled in its stead) checks itself against, so the
 * session being replaced can neither block its own replacement nor still be
 * counted beside it.
 */
export function tasksWithoutOccurrence(tasks: Task[], ref: { taskId: string; dateStr: string }): Task[] {
  const result: Task[] = [];
  for (const task of tasks) {
    if (task.id !== ref.taskId) {
      result.push(task);
    } else if (task.isRecurring) {
      result.push({ ...task, ...detachOccurrence(task, ref.dateStr) });
    }
    // A one-off is the occurrence; without it there is no row.
  }
  return result;
}

/** A series cut in two at a date: everything before stays on the original row, everything from `dateStr` on moves to a new row. */
export interface SeriesSplit {
  /** New `recurrenceEndDate` for the original row — the day before the cut. */
  headEndDate: string;
  /** Anchor date for the continuation row. */
  tailStartDate: string;
  /** Excluded dates that belong to the original row (before the cut). */
  headExcludedDates: string[];
  /** Excluded dates that belong to the continuation row (on/after the cut). */
  tailExcludedDates: string[];
  /** Sessions taught before the cut. */
  headDoneDates: string[];
  /** Sessions taught on/after the cut — normally empty, unless the cut is placed in the past. */
  tailDoneDates: string[];
  /** Sessions called off before the cut. */
  headCancelledDates: string[];
  /** Sessions called off on/after the cut — a holiday already marked ahead. */
  tailCancelledDates: string[];
  /**
   * False when the cut lands on or before the series' own start, i.e. there is
   * no "before" part at all — the caller should just edit the whole series
   * instead of leaving an empty head row behind.
   */
  hasHead: boolean;
}

/**
 * Splits a recurring series at `dateStr` so "this and following occurrences"
 * can be edited without touching earlier ones.
 *
 * Every per-date list is divided along the same boundary, so an occurrence
 * deleted back in March stays deleted after a rule change made in July, and a
 * session taught in March stays taught — on the row that still covers March.
 */
export function splitSeriesAt(spec: RecurrenceSpec & Partial<SeriesDates>, dateStr: string): SeriesSplit {
  const partition = (dates: string[] | undefined): [string[], string[]] => {
    const head: string[] = [];
    const tail: string[] = [];
    for (const d of dates ?? []) {
      if (diffInDays(dateStr, d) < 0) head.push(d);
      else tail.push(d);
    }
    return [head, tail];
  };
  const [headExcludedDates, tailExcludedDates] = partition(spec.excludedDates);
  const [headDoneDates, tailDoneDates] = partition(spec.doneDates);
  const [headCancelledDates, tailCancelledDates] = partition(spec.cancelledDates);

  return {
    headEndDate: shiftDateBy(dateStr, -1),
    tailStartDate: dateStr,
    headExcludedDates,
    tailExcludedDates,
    headDoneDates,
    tailDoneDates,
    headCancelledDates,
    tailCancelledDates,
    hasHead: diffInDays(spec.date, dateStr) > 0,
  };
}

/** The day after `dateStr` — where a bounded "this and following" edit hands control back to the original rule. */
export function nextDayAfter(dateStr: string): string {
  return shiftDateBy(dateStr, 1);
}

/** The session-numbering subset of a task, so an unsaved form can be labelled the same way a saved one is. */
export interface SessionSpec extends RecurrenceSpec {
  sessionStartNumber: number | null;
}

/**
 * The badge a given occurrence carries — "Buổi 3/14", "Buổi 3", or null when
 * the task is not numbered.
 *
 * Numbering starts wherever the user said it does, so standing in for someone
 * else's course from its 5th session reads "Buổi 5" rather than "Buổi 1".
 */
export function sessionLabel(spec: SessionSpec, dateStr: string): string | null {
  if (spec.sessionStartNumber === null) return null;

  const ordinal = occurrenceOrdinal(spec, dateStr);
  if (ordinal <= 0) return null;

  const number = spec.sessionStartNumber + ordinal - 1;
  if (spec.recurrenceCount !== null && spec.recurrenceCount > 0) {
    // The last session is numbered from the same origin, so a course starting
    // at 5 and running 3 sessions ends at 7 — not at 3.
    return `Buổi ${number}/${spec.sessionStartNumber + spec.recurrenceCount - 1}`;
  }
  return `Buổi ${number}`;
}

/** One session of a series, as the course roster lists it. */
export interface OccurrenceEntry {
  dateStr: string;
  /** Session number, or 0 for a cancelled session (which carries no number). */
  ordinal: number;
  /** "Buổi 3/14" when the task is numbered, null otherwise. */
  label: string | null;
  status: OccurrenceStatus;
}

/** How far {@link listOccurrences} will walk for an open-ended series before giving up. */
const ROSTER_SCAN_DAYS = 366 * 2;

/**
 * Every session of a task in date order — what the course roster shows.
 *
 * Unlike the rest of this module this walks day by day, which is fine because
 * it runs once when a roster is opened rather than on every calendar render.
 * An unbounded series is capped at `maxEntries` so "Gym mỗi thứ 3, mãi mãi"
 * cannot hang the UI.
 */
export function listOccurrences(
  task: Task,
  options: { maxEntries?: number } = {}
): OccurrenceEntry[] {
  const maxEntries = options.maxEntries ?? 200;
  const entries: OccurrenceEntry[] = [];

  if (!task.isRecurring) {
    return [
      {
        dateStr: task.date,
        ordinal: 1,
        label: sessionLabel(task, task.date),
        status: occurrenceStatus(task, task.date),
      },
    ];
  }

  const start = parseLocalDate(task.date);
  for (let i = 0; i < ROSTER_SCAN_DAYS && entries.length < maxEntries; i++) {
    const dateStr = formatDateYYYYMMDD(addDays(start, i));
    if (task.recurrenceEndDate && diffInDays(task.recurrenceEndDate, dateStr) > 0) break;
    if (!occursOnDate(task, dateStr)) continue;
    entries.push({
      dateStr,
      ordinal: occurrenceOrdinal(task, dateStr),
      label: sessionLabel(task, dateStr),
      status: occurrenceStatus(task, dateStr),
    });
  }

  return entries;
}

/** Longest window {@link listOccurrencesInRange} will scan — a holiday is days or weeks, never years. */
export const RANGE_SCAN_MAX_DAYS = 366;

/** What a task does inside a date window, for the bulk "nghỉ lễ" tools. */
export interface RangeOccurrences {
  taskId: string;
  /** Every date in the window the task actually lands on, in order. */
  dateStrs: string[];
  cancelledCount: number;
  doneCount: number;
}

/**
 * Which tasks run inside a date window and on exactly which days.
 *
 * Tết, a public holiday or a week away all mean the same thing to a schedule:
 * a contiguous block where nothing happens. This is the one scan behind both
 * the preview list and the write, so what the user is shown and what gets
 * marked can never disagree.
 *
 * Tasks with no occurrence in the window are left out entirely.
 */
export function listOccurrencesInRange(
  tasks: Task[],
  startDateStr: string,
  endDateStr: string
): RangeOccurrences[] {
  // Defensive only — callers validate the window; this keeps a fat-fingered
  // year from turning into a 40-year scan.
  const span = Math.min(diffInDays(startDateStr, endDateStr), RANGE_SCAN_MAX_DAYS - 1);
  if (span < 0) return [];

  const result: RangeOccurrences[] = [];
  for (const task of tasks) {
    const dateStrs: string[] = [];
    let cancelledCount = 0;
    let doneCount = 0;

    for (let i = 0; i <= span; i++) {
      const dateStr = shiftDateBy(startDateStr, i);
      if (!occursOnDate(task, dateStr)) continue;
      dateStrs.push(dateStr);
      const status = occurrenceStatus(task, dateStr);
      if (status === 'cancelled') cancelledCount += 1;
      else if (status === 'done') doneCount += 1;
    }

    if (dateStrs.length > 0) result.push({ taskId: task.id, dateStrs, cancelledCount, doneCount });
  }
  return result;
}

/** One task and the dates a bulk status change would actually rewrite. */
export interface RangeStatusChange {
  taskId: string;
  dateStrs: string[];
}

/**
 * Narrows {@link listOccurrencesInRange} to the sessions whose status would
 * really change, so re-applying the same holiday is a no-op instead of a round
 * of writes that rewrite each row to the value it already had.
 */
export function planRangeStatusChange(
  tasks: Task[],
  startDateStr: string,
  endDateStr: string,
  status: OccurrenceStatus
): RangeStatusChange[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const changes: RangeStatusChange[] = [];

  for (const { taskId, dateStrs } of listOccurrencesInRange(tasks, startDateStr, endDateStr)) {
    const task = byId.get(taskId);
    if (!task) continue;
    const pending = dateStrs.filter((dateStr) => occurrenceStatus(task, dateStr) !== status);
    if (pending.length > 0) changes.push({ taskId, dateStrs: pending });
  }

  return changes;
}

/** Human-readable Vietnamese summary of a recurrence rule, e.g. "Lặp lại T2, T4, T6 — đến 31/12/2026". */
export function describeRecurrence(spec: RecurrenceSpec): string {
  if (!spec.isRecurring) return 'Không lặp lại';

  let base: string;
  if (spec.recurrenceFreq === 'daily') {
    const interval = Math.max(1, Math.trunc(spec.recurrenceInterval));
    base = interval === 1 ? 'Lặp lại hằng ngày' : `Lặp lại mỗi ${interval} ngày`;
  } else {
    const weekdays =
      spec.recurrenceWeekdays.length > 0 ? spec.recurrenceWeekdays : [parseLocalDate(spec.date).getDay()];
    const sorted = [...weekdays].sort((x, y) => ((x + 6) % 7) - ((y + 6) % 7));
    if (sorted.length === 7) base = 'Lặp lại tất cả các ngày trong tuần';
    else base = `Lặp lại ${sorted.map((d) => VN_WEEKDAY_SHORT[d]).join(', ')} hàng tuần`;
  }

  if (spec.recurrenceCount !== null && spec.recurrenceCount > 0) {
    return `${base} — ${spec.recurrenceCount} buổi`;
  }
  if (!spec.recurrenceEndDate) return `${base} (vô hạn)`;
  const end = parseLocalDate(spec.recurrenceEndDate);
  return `${base} — đến ${end.getDate()}/${end.getMonth() + 1}/${end.getFullYear()}`;
}
