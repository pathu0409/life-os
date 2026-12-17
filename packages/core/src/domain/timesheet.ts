import type { Job, JobActivity, OccurrenceStatus, Task } from '../types';
import { diffInDays, enumerateDates, formatDateYYYYMMDD, getMonday, parseLocalDate } from './dateUtils';
import { computeTaskEarning, durationMinutes, monthlySalaryOnDate, resolvePeriodCount } from './earnings';
import { getTasksActiveOnDate, occurrenceStatus, VN_WEEKDAY_SHORT } from './recurrence';

/**
 * Bảng công — the sessions of one mục over a date range, priced and timed,
 * in the shape a timesheet is handed in: one line per buổi, optionally
 * grouped by week or month with subtotals.
 *
 * Built off the calendar exactly as the grid expands it (same recurrence, same
 * pricing, same class numbering), so the sheet can never disagree with what
 * the week view or the Thu chi page say.
 */

export type TimesheetGrouping = 'session' | 'week' | 'month';

/** Stands in for "no mục con" wherever a filter needs a key. */
export const TIMESHEET_NO_ACTIVITY = '__none__';

export interface TimesheetRow {
  taskId: string;
  dateStr: string;
  /** "T2", "CN" … */
  weekday: string;
  activityId: string | null;
  activityName: string;
  title: string;
  startTime: string;
  endTime: string;
  minutes: number;
  /** Teaching periods, only for a per-period mục. */
  periods: number | null;
  amount: number;
  status: OccurrenceStatus;
  isMakeup: boolean;
  /** "Buổi 3/14" when the class numbers its sessions. */
  sessionLabel: string | null;
  /** A "linh động" session nobody has entered an amount for yet. */
  unpriced: boolean;
}

export interface TimesheetGroup {
  key: string;
  /** "Tuần 03/11 – 09/11/2026", "Tháng 11/2026", or '' for the ungrouped sheet. */
  label: string;
  rows: TimesheetRow[];
  sessionCount: number;
  minutes: number;
  amount: number;
}

export interface Timesheet {
  rows: TimesheetRow[];
  groups: TimesheetGroup[];
  /** Sessions that count — cancelled ones never do, even when shown. */
  sessionCount: number;
  cancelledCount: number;
  minutes: number;
  /** Sessions plus salary. */
  amount: number;
  /** The part of the session money from sessions already marked done. */
  doneAmount: number;
  /** A monthly-salary mục's share of the range; 0 for every other kind. */
  salaryAmount: number;
  unpricedCount: number;
}

export interface TimesheetOptions {
  /** Mục con to include (use {@link TIMESHEET_NO_ACTIVITY} for sessions with none). Null = all. */
  activityKeys?: Set<string> | null;
  /** Show called-off sessions as 0đ lines. They never count toward totals. */
  includeCancelled?: boolean;
  grouping?: TimesheetGrouping;
  weekStartsOn?: 0 | 1;
  /** Class-wide labels from `buildClassNumbering`, keyed by row then date. */
  sessionNumbers?: Map<string, Map<string, { label: string | null }>>;
}

export function timesheetActivityKey(activityId: string | null): string {
  return activityId ?? TIMESHEET_NO_ACTIVITY;
}

const pad = (n: number) => String(n).padStart(2, '0');
function shortDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

function groupKeyOf(dateStr: string, grouping: TimesheetGrouping, weekStartsOn: 0 | 1): { key: string; label: string } {
  if (grouping === 'session') return { key: 'all', label: '' };
  const d = parseLocalDate(dateStr);
  if (grouping === 'month') {
    return { key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, label: `Tháng ${d.getMonth() + 1}/${d.getFullYear()}` };
  }
  const start = getMonday(d, weekStartsOn);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const startStr = formatDateYYYYMMDD(start);
  return {
    key: startStr,
    label: `Tuần ${shortDate(startStr)} – ${shortDate(formatDateYYYYMMDD(end))}/${end.getFullYear()}`,
  };
}

export function buildTimesheet(
  tasks: Task[],
  job: Job,
  activities: JobActivity[],
  fromDate: string,
  toDate: string,
  options: TimesheetOptions = {}
): Timesheet {
  const grouping = options.grouping ?? 'session';
  const weekStartsOn = options.weekStartsOn ?? 1;
  const activityById = new Map(activities.map((a) => [a.id, a]));
  const ownTasks = tasks.filter((t) => t.jobId === job.id);
  const empty: Timesheet = {
    rows: [],
    groups: [],
    sessionCount: 0,
    cancelledCount: 0,
    minutes: 0,
    amount: 0,
    doneAmount: 0,
    salaryAmount: 0,
    unpricedCount: 0,
  };
  if (diffInDays(fromDate, toDate) < 0) return empty;

  const dates = enumerateDates({ startDate: parseLocalDate(fromDate), endDate: parseLocalDate(toDate) });
  const rows: TimesheetRow[] = [];
  let salaryAmount = 0;

  for (const dateStr of dates) {
    salaryAmount += monthlySalaryOnDate(job, dateStr);
    const day = getTasksActiveOnDate(ownTasks, dateStr).sort((a, b) => a.startTime.localeCompare(b.startTime));
    for (const task of day) {
      if (options.activityKeys && !options.activityKeys.has(timesheetActivityKey(task.activityId))) continue;
      const status = occurrenceStatus(task, dateStr);
      if (status === 'cancelled' && !options.includeCancelled) continue;
      const activity = task.activityId ? activityById.get(task.activityId) : undefined;
      const cancelled = status === 'cancelled';
      rows.push({
        taskId: task.id,
        dateStr,
        weekday: VN_WEEKDAY_SHORT[parseLocalDate(dateStr).getDay()]!,
        activityId: task.activityId,
        activityName: activity?.name ?? '',
        title: task.title,
        startTime: task.startTime,
        endTime: task.endTime,
        minutes: durationMinutes(task),
        periods: job.payModel === 'per_period' ? resolvePeriodCount(task, job, activity) : null,
        amount: cancelled ? 0 : computeTaskEarning(task, job, activity),
        status,
        isMakeup: task.isMakeup,
        sessionLabel: options.sessionNumbers?.get(task.id)?.get(dateStr)?.label ?? null,
        unpriced: !cancelled && job.payModel === 'manual' && task.earningOverride === null,
      });
    }
  }

  const groups: TimesheetGroup[] = [];
  const byKey = new Map<string, TimesheetGroup>();
  for (const row of rows) {
    const { key, label } = groupKeyOf(row.dateStr, grouping, weekStartsOn);
    let group = byKey.get(key);
    if (!group) {
      group = { key, label, rows: [], sessionCount: 0, minutes: 0, amount: 0 };
      byKey.set(key, group);
      groups.push(group);
    }
    group.rows.push(row);
    if (row.status === 'cancelled') continue;
    group.sessionCount += 1;
    group.minutes += row.minutes;
    group.amount += row.amount;
  }

  const counted = rows.filter((r) => r.status !== 'cancelled');
  const sessionAmount = counted.reduce((sum, r) => sum + r.amount, 0);
  return {
    rows,
    groups,
    sessionCount: counted.length,
    cancelledCount: rows.length - counted.length,
    minutes: counted.reduce((sum, r) => sum + r.minutes, 0),
    amount: sessionAmount + salaryAmount,
    doneAmount: counted.filter((r) => r.status === 'done').reduce((sum, r) => sum + r.amount, 0),
    salaryAmount,
    unpricedCount: counted.filter((r) => r.unpriced).length,
  };
}

/** "1h30", "2h", "45p" — how a timesheet reads a duration. */
export function formatTimesheetHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}p`;
  return m === 0 ? `${h}h` : `${h}h${pad(m)}`;
}

const STATUS_LABEL: Record<OccurrenceStatus, string> = {
  done: 'Đã dạy',
  upcoming: 'Sắp tới',
  cancelled: 'Nghỉ',
};

export function timesheetStatusLabel(status: OccurrenceStatus): string {
  return STATUS_LABEL[status];
}

function csvField(value: string): string {
  return /[",\n;]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * The sheet as CSV, laid out the way it is shown: the same columns (the mục
 * con column only when it is shown), a subtotal line under each week or
 * month, and a grand total — so the file opened in Excel is the table on
 * screen, not a raw dump to be re-summed by hand.
 */
export function timesheetToCsv(
  sheet: Timesheet,
  options: { title: string; showActivity: boolean; showPeriods: boolean; showStatus?: boolean; showSession?: boolean }
): string {
  const showStatus = options.showStatus ?? true;
  const showSession = options.showSession ?? true;
  const hours = (minutes: number) => String(Math.round((minutes / 60) * 100) / 100);
  const header = [
    'STT',
    'Ngày',
    'Thứ',
    ...(options.showActivity ? ['Mục con'] : []),
    'Bắt đầu',
    'Kết thúc',
    'Số giờ',
    ...(options.showPeriods ? ['Số tiết'] : []),
    ...(showSession ? ['Buổi'] : []),
    ...(showStatus ? ['Trạng thái'] : []),
    'Dạy bù',
    'Tiền (VND)',
  ];
  const width = header.length;
  const lines: string[][] = [[options.title], header];
  const totalLine = (label: string, sessions: number, minutes: number, amount: number) => {
    const line = new Array<string>(width).fill('');
    line[1] = label;
    line[2] = `${sessions} buổi`;
    line[header.indexOf('Số giờ')] = hours(minutes);
    line[width - 1] = String(Math.round(amount));
    return line;
  };

  let index = 0;
  for (const group of sheet.groups) {
    if (group.label) lines.push([group.label]);
    for (const row of group.rows) {
      index += 1;
      const d = parseLocalDate(row.dateStr);
      lines.push([
        String(index),
        `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`,
        row.weekday,
        ...(options.showActivity ? [row.activityName] : []),
        row.startTime,
        row.endTime,
        hours(row.minutes),
        ...(options.showPeriods ? [row.periods === null ? '' : String(row.periods)] : []),
        ...(showSession ? [row.sessionLabel ?? ''] : []),
        ...(showStatus ? [STATUS_LABEL[row.status]] : []),
        row.isMakeup ? 'x' : '',
        String(Math.round(row.amount)),
      ]);
    }
    if (group.label) lines.push(totalLine(`Cộng ${group.label.toLowerCase()}`, group.sessionCount, group.minutes, group.amount));
  }
  if (sheet.salaryAmount > 0) {
    const line = new Array<string>(width).fill('');
    line[1] = 'Lương tháng (chia theo ngày)';
    line[width - 1] = String(Math.round(sheet.salaryAmount));
    lines.push(line);
  }
  lines.push(totalLine('TỔNG CỘNG', sheet.sessionCount, sheet.minutes, sheet.amount));
  return lines.map((l) => l.map(csvField).join(',')).join('\r\n');
}
