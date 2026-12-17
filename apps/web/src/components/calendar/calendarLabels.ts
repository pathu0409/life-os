import type { CalendarViewMode } from './CalendarToolbar';

export function monthLabel(date: Date): string {
  return `Tháng ${date.getMonth() + 1}/${date.getFullYear()}`;
}

/**
 * The period the grid is currently showing.
 *
 * Lives apart from the toolbar because the full-screen bar shows the same
 * label, and two copies of this would eventually disagree about how a week
 * spanning two months is written.
 */
export function calendarRangeLabel(
  viewMode: CalendarViewMode,
  monday: Date,
  sunday: Date,
  focusDate: Date
): string {
  if (viewMode === 'month') return monthLabel(focusDate);
  return `Tuần: ${monday.getDate()}/${monday.getMonth() + 1} - ${sunday.getDate()}/${sunday.getMonth() + 1}/${sunday.getFullYear()}`;
}

/** Whole days since the epoch for a calendar date, ignoring time of day and DST. */
function dayNumber(date: Date): number {
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

/**
 * What the "back to today" button should call the period on screen relative to
 * now: it says "Tuần này" only on the current week and otherwise tells you how
 * far away you are, so the same button still reads true while it is the way back.
 */
export function todayButtonLabel(viewMode: CalendarViewMode, monday: Date, sunday: Date, focusDate: Date, today = new Date()): string {
  const unit = viewMode === 'month' ? 'tháng' : 'tuần';
  let offset: number;
  if (viewMode === 'month') {
    offset = (focusDate.getFullYear() - today.getFullYear()) * 12 + (focusDate.getMonth() - today.getMonth());
  } else {
    const t = dayNumber(today);
    if (t < dayNumber(monday)) offset = Math.ceil((dayNumber(monday) - t) / 7);
    else if (t > dayNumber(sunday)) offset = -Math.ceil((t - dayNumber(sunday)) / 7);
    else offset = 0;
  }
  if (offset === 0) return `${unit === 'tuần' ? 'Tuần' : 'Tháng'} này`;
  const name = unit === 'tuần' ? 'Tuần' : 'Tháng';
  if (offset === -1) return `${name} trước`;
  if (offset === 1) return `${name} sau`;
  return `${Math.abs(offset)} ${unit} ${offset < 0 ? 'trước' : 'sau'}`;
}
