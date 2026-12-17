import { formatMinutesToTime } from '@life-os/core';

/**
 * Inclusive list of "HH:MM" labels from `fromMinutes` to `toMinutes`.
 *
 * Minutes (not hours) so callers can express the end-of-day boundary: an end
 * time of 24:00 is a valid Postgres `time` and is how a task running to
 * midnight is stored.
 */
export function buildTimeOptions(fromMinutes: number, toMinutes: number, stepMinutes = 30): string[] {
  const options: string[] = [];
  for (let m = fromMinutes; m <= toMinutes; m += stepMinutes) {
    options.push(formatMinutesToTime(m));
  }
  return options;
}
