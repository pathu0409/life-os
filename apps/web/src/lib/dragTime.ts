import { formatMinutesToTime, parseTimeToMinutes } from '@life-os/core';
import { DAY_END_MINUTES, MIN_DURATION_MINUTES, SNAP_MINUTES, START_HOUR } from './constants';

export interface TimeSpan {
  startTime: string;
  endTime: string;
}

/*
 * Every function here takes `hourPx` — the on-screen height of one hour —
 * rather than reading the constant. Full-screen mode squeezes all 24 hours
 * into the viewport, so the pixels-per-hour scale changes at runtime; a
 * hard-coded 60 would put cards and drops at the wrong times the moment it
 * does. There is deliberately no default value: a silently stale scale is
 * much harder to notice than a missing argument.
 */

/** Converts a vertical pixel delta into a snapped minute delta. */
function snapDeltaToMinutes(deltaY: number, hourPx: number): number {
  return Math.round((deltaY / hourPx) * 60 / SNAP_MINUTES) * SNAP_MINUTES;
}

/**
 * Moving a task: shifts both edges by the drag delta, preserving duration and
 * staying inside the day. `startHour` is the grid's own floor — normally
 * midnight, but the immersive grid can hide 00h–06h entirely, and a task must
 * not be dragged into a band that is not being rendered.
 */
export function computeDroppedTime(
  startTime: string,
  endTime: string,
  deltaY: number,
  hourPx: number,
  startHour: number = START_HOUR
): TimeSpan {
  const startMins = parseTimeToMinutes(startTime);
  const durationMins = parseTimeToMinutes(endTime) - startMins;

  const newStart = Math.max(
    startHour * 60,
    Math.min(startMins + snapDeltaToMinutes(deltaY, hourPx), DAY_END_MINUTES - durationMins)
  );

  return { startTime: formatMinutesToTime(newStart), endTime: formatMinutesToTime(newStart + durationMins) };
}

/** Resizing a task by its bottom edge: keeps the start fixed and moves only the end. */
export function computeResizedTime(
  startTime: string,
  endTime: string,
  deltaY: number,
  hourPx: number
): TimeSpan {
  const startMins = parseTimeToMinutes(startTime);
  const endMins = parseTimeToMinutes(endTime);

  const newEnd = Math.max(
    startMins + MIN_DURATION_MINUTES,
    Math.min(endMins + snapDeltaToMinutes(deltaY, hourPx), DAY_END_MINUTES)
  );

  return { startTime, endTime: formatMinutesToTime(newEnd) };
}

/** Pixel offset of a time from the top of the grid. `startHour` is the grid's own floor — see {@link computeDroppedTime}. */
export function minutesToOffsetPx(timeStr: string, hourPx: number, startHour: number = START_HOUR): number {
  return ((parseTimeToMinutes(timeStr) - startHour * 60) / 60) * hourPx;
}

/** Pixel height of a time span. */
export function spanToHeightPx(startTime: string, endTime: string, hourPx: number): number {
  return ((parseTimeToMinutes(endTime) - parseTimeToMinutes(startTime)) / 60) * hourPx;
}

/**
 * The one-hour slot a click at `offsetY` inside the grid lands on, snapped to
 * `stepMinutes` (callers pass SLOT_STEP_MINUTES) and clamped so a click near midnight cannot propose a task that ends
 * past the end of the day.
 *
 * Shared by the week and day grids, which used to carry two copies of this
 * arithmetic and could drift apart on what a click means.
 */
export function slotFromGridOffset(
  offsetY: number,
  hourPx: number,
  startHour: number = START_HOUR,
  stepMinutes: number = 30
): TimeSpan {
  const clickMinutes = startHour * 60 + (offsetY / hourPx) * 60;
  const snapped = Math.floor(clickMinutes / stepMinutes) * stepMinutes;
  const start = Math.max(startHour * 60, Math.min(snapped, DAY_END_MINUTES - MIN_DURATION_MINUTES));
  const end = Math.min(start + 60, DAY_END_MINUTES);
  return { startTime: formatMinutesToTime(start), endTime: formatMinutesToTime(end) };
}
