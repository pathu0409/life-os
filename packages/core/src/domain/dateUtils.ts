import type { DateRange } from '../types';

/**
 * Returns the start of the calendar week containing `d`. Despite the name
 * (kept for call-site familiarity), the returned day depends on
 * `weekStartsOn`: `1` (default) anchors to Monday, `0` anchors to Sunday.
 */
export function getMonday(d: Date, weekStartsOn: 0 | 1 = 1): Date {
  const date = new Date(d);
  const day = date.getDay();
  const diff = weekStartsOn === 1 ? date.getDate() - day + (day === 0 ? -6 : 1) : date.getDate() - day;
  return new Date(date.setDate(diff));
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

/**
 * The same day-of-month `months` away, clamped to the end of the target month.
 *
 * `setMonth` on its own rolls the overflow forward — 31/01 plus one month lands
 * on 03/03 — which would make "tháng sau" skip February entirely.
 */
export function addMonths(date: Date, months: number): Date {
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return target;
}

export function formatDateYYYYMMDD(date: Date): string {
  const d = new Date(date);
  let month = String(d.getMonth() + 1);
  let day = String(d.getDate());
  const year = d.getFullYear();

  if (month.length < 2) month = '0' + month;
  if (day.length < 2) day = '0' + day;

  return [year, month, day].join('-');
}

const VN_DAY_NAMES = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

export function formatVietnameseDate(date: Date): string {
  return `${VN_DAY_NAMES[date.getDay()]} - Ngày ${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
}

export function getQuarterRange(year: number, quarter: number): DateRange {
  const startMonth = (quarter - 1) * 3;
  return {
    startDate: new Date(year, startMonth, 1),
    endDate: new Date(year, startMonth + 3, 0),
  };
}

export function getYearRange(year: number): DateRange {
  return { startDate: new Date(year, 0, 1), endDate: new Date(year, 11, 31) };
}

export function getMonthRange(year: number, month: number): DateRange {
  return { startDate: new Date(year, month, 1), endDate: new Date(year, month + 1, 0) };
}

/**
 * Every cell of a month grid: the month containing `reference`, padded out to
 * whole weeks so the first row starts on the configured first weekday and the
 * last row ends on the last. 35 or 42 date strings, always a multiple of 7.
 *
 * The leading and trailing days belong to the neighbouring months and are meant
 * to be drawn dimmed — a month is easier to read when its weeks are intact.
 */
export function getMonthGrid(reference: Date, weekStartsOn: 0 | 1 = 1): string[] {
  const year = reference.getFullYear();
  const month = reference.getMonth();
  const start = getMonday(new Date(year, month, 1), weekStartsOn);
  const end = addDays(getMonday(new Date(year, month + 1, 0), weekStartsOn), 6);
  const startStr = formatDateYYYYMMDD(start);
  const count = diffInDays(startStr, formatDateYYYYMMDD(end)) + 1;
  return Array.from({ length: count }, (_, i) => formatDateYYYYMMDD(addDays(start, i)));
}

/**
 * Parses a "YYYY-MM-DD" string as local midnight.
 *
 * `new Date("2026-07-20")` is parsed by the spec as *UTC* midnight, so in any
 * timezone behind UTC `.getDay()` on it reports the previous weekday. Every
 * date string in this app denotes a calendar day (never an instant), so
 * recurrence and comparison logic parses through here instead.
 */
export function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
}

/** Whole calendar days from `fromDateStr` to `toDateStr` (negative when `to` is earlier). DST-safe. */
export function diffInDays(fromDateStr: string, toDateStr: string): number {
  const from = parseLocalDate(fromDateStr);
  const to = parseLocalDate(toDateStr);
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

/** The `YYYY-MM` a date string falls in — the granularity monthly salaries are drawn at. */
export function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

/** Number of days in a `YYYY-MM`, used to spread a monthly salary across the days of that month. */
export function daysInMonth(month: string): number {
  const [year, monthNum] = month.split('-').map(Number);
  // Day 0 of the next month is the last day of this one.
  return new Date(year ?? 1970, monthNum ?? 1, 0).getDate();
}

export function parseTimeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

export function formatMinutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

/** Inclusive list of every date string within a range, in order. */
export function enumerateDates(range: DateRange): string[] {
  const days: string[] = [];
  const diffDays = Math.ceil((+range.endDate - +range.startDate) / 86_400_000) + 1;
  const cursor = new Date(range.startDate);
  for (let i = 0; i < diffDays; i++) {
    days.push(formatDateYYYYMMDD(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}
