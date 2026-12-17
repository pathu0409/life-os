import { PointerSensor, useSensor, useSensors, type DragEndEvent, type DragMoveEvent } from '@dnd-kit/core';
import type { Task } from '@life-os/core';
import { findConflict, shiftSeriesForMove } from '@life-os/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { computeDroppedTime, computeResizedTime } from '../../lib/dragTime';
import { START_HOUR } from '../../lib/constants';
import { useCopyModifier } from '../../lib/useCopyModifier';

export type CalendarDragKind = 'move' | 'resize';

/** Payload attached to every draggable on the calendar. */
export interface CalendarDragData {
  kind: CalendarDragKind;
  task: Task;
  dateStr: string;
}

/** Where the dragged task would land right now — drives the live ghost block. */
export interface DragPreview {
  taskId: string;
  kind: CalendarDragKind;
  dateStr: string;
  startTime: string;
  endTime: string;
  copy: boolean;
  /** Title of the task this placement would clash with, or null when the slot is free. */
  conflictTitle: string | null;
}

/** A finished drag, ready to be persisted. */
export interface DragCommit {
  task: Task;
  kind: CalendarDragKind;
  sourceDateStr: string;
  dateStr: string;
  startTime: string;
  endTime: string;
  copy: boolean;
  conflictTitle: string | null;
}

interface UseCalendarDragOptions {
  tasks: Task[];
  /** On-screen height of one hour: how many minutes a pixel of drag is worth. */
  hourPx: number;
  /** The grid's own floor — 0 normally, or later while the immersive grid hides 00h–06h. */
  startHour?: number;
  onCommit: (commit: DragCommit) => void;
}

function isSamePreview(a: DragPreview | null, b: DragPreview | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.taskId === b.taskId &&
    a.kind === b.kind &&
    a.dateStr === b.dateStr &&
    a.startTime === b.startTime &&
    a.endTime === b.endTime &&
    a.copy === b.copy &&
    a.conflictTitle === b.conflictTitle
  );
}

/**
 * Shared drag behaviour for the week and day grids: vertical drag to move,
 * bottom-edge drag to resize, Alt/Ctrl to duplicate — with a live preview that
 * turns red when the resulting slot would clash with an existing task.
 *
 * Droppable ids are date strings in both grids, so the same resolver serves
 * each: `over.id` is the target day, and a resize always stays on its own day.
 */
export function useCalendarDrag({ tasks, hourPx, startHour = START_HOUR, onCommit }: UseCalendarDragOptions) {
  // Distance threshold keeps a plain click (open detail) from starting a drag.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const copyMode = useCopyModifier();

  const [preview, setPreview] = useState<DragPreview | null>(null);
  const previewRef = useRef<DragPreview | null>(null);
  // Last pointer position of the in-flight drag, so the preview can be
  // recomputed when the copy modifier is pressed/released mid-drag.
  const inFlightRef = useRef<{ data: CalendarDragData; overId: string | null; deltaY: number } | null>(null);

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  const resolve = useCallback(
    (data: CalendarDragData, overId: string | null, deltaY: number, copy: boolean): DragPreview | null => {
      const { task, kind, dateStr: sourceDateStr } = data;

      // A resize never changes day; a move follows whichever column is under the pointer.
      const targetDateStr = kind === 'resize' ? sourceDateStr : overId;
      if (!targetDateStr) return null;

      const span =
        kind === 'resize'
          ? computeResizedTime(task.startTime, task.endTime, deltaY, hourPx)
          : computeDroppedTime(task.startTime, task.endTime, deltaY, hourPx, startHour);

      // Moving a series across days carries its whole rule along — weekdays
      // and every stored date — so the conflict check has to run against the
      // *shifted* row, exactly what the store will write.
      const shifted = shiftSeriesForMove(task, sourceDateStr, targetDateStr);

      // A copy becomes a brand-new one-off task, so it must not inherit the
      // original's recurrence — and it can't "ignore itself" when checking.
      // Same-class is included so the shadow warns about a second session of
      // one class on a day, not only about overlapping hours.
      const conflict = findConflict(tasksRef.current, {
        dateStr: targetDateStr,
        startStr: span.startTime,
        endStr: span.endTime,
        ignoreTaskId: copy ? null : task.id,
        isRecurring: copy ? false : task.isRecurring,
        recurrenceFreq: task.recurrenceFreq,
        recurrenceWeekdays: copy ? [] : shifted.recurrenceWeekdays,
        recurrenceInterval: task.recurrenceInterval,
        recurrenceEndDateStr: copy ? null : task.recurrenceEndDate,
        excludedDates: copy ? [] : shifted.excludedDates,
        cancelledDates: copy ? [] : shifted.cancelledDates,
        jobId: task.jobId,
        activityId: task.activityId,
      });

      return {
        taskId: task.id,
        kind,
        dateStr: targetDateStr,
        startTime: span.startTime,
        endTime: span.endTime,
        copy,
        conflictTitle: conflict?.task.title ?? null,
      };
    },
    [hourPx, startHour]
  );

  const publish = useCallback((next: DragPreview | null) => {
    // onDragMove fires per pointermove, but the snapped slot only changes every
    // few pixels — skipping equal states keeps the overlap scan off the hot path.
    if (isSamePreview(previewRef.current, next)) return;
    previewRef.current = next;
    setPreview(next);
  }, []);

  // Pressing/releasing Alt while already dragging flips the preview to duplicate mode.
  useEffect(() => {
    const inFlight = inFlightRef.current;
    if (!inFlight) return;
    publish(resolve(inFlight.data, inFlight.overId, inFlight.deltaY, copyMode));
  }, [copyMode, publish, resolve]);

  const handleDragMove = useCallback(
    (event: DragMoveEvent) => {
      const data = event.active.data.current as CalendarDragData | undefined;
      if (!data) return;
      const overId = event.over ? String(event.over.id) : null;
      inFlightRef.current = { data, overId, deltaY: event.delta.y };
      publish(resolve(data, overId, event.delta.y, copyMode));
    },
    [copyMode, publish, resolve]
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const data = event.active.data.current as CalendarDragData | undefined;
      inFlightRef.current = null;
      publish(null);
      if (!data) return;

      const overId = event.over ? String(event.over.id) : null;
      const resolved = resolve(data, overId, event.delta.y, copyMode);
      if (!resolved) return;

      const unchanged =
        !copyMode &&
        resolved.dateStr === data.dateStr &&
        resolved.startTime === data.task.startTime &&
        resolved.endTime === data.task.endTime;
      if (unchanged) return;

      onCommit({
        task: data.task,
        kind: data.kind,
        sourceDateStr: data.dateStr,
        dateStr: resolved.dateStr,
        startTime: resolved.startTime,
        endTime: resolved.endTime,
        copy: copyMode,
        conflictTitle: resolved.conflictTitle,
      });
    },
    [copyMode, onCommit, publish, resolve]
  );

  const handleDragCancel = useCallback(() => {
    inFlightRef.current = null;
    publish(null);
  }, [publish]);

  return { sensors, preview, copyMode, handleDragMove, handleDragEnd, handleDragCancel };
}
