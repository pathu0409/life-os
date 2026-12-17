import { minutesToOffsetPx, spanToHeightPx } from '../../lib/dragTime';
import { START_HOUR } from '../../lib/constants';
import type { DragPreview } from './useCalendarDrag';

interface DragGhostProps {
  preview: DragPreview;
  /** On-screen height of one hour — shrinks in full-screen mode. */
  hourPx: number;
  /** The grid's own floor — 0 normally, or later while the immersive grid hides 00h–06h. */
  startHour?: number;
}

/**
 * Translucent block showing exactly where the dragged task will land, with the
 * snapped times spelled out. Turns red and names the clashing task when the
 * drop would collide, so the user sees the problem before releasing rather
 * than getting a toast afterwards.
 */
export function DragGhost({ preview, hourPx, startHour = START_HOUR }: DragGhostProps) {
  const conflict = preview.conflictTitle !== null;
  const top = minutesToOffsetPx(preview.startTime, hourPx, startHour);
  const height = spanToHeightPx(preview.startTime, preview.endTime, hourPx);

  return (
    <div
      className={`absolute left-1.5 right-1.5 z-20 rounded-xl border-2 border-dashed pointer-events-none flex flex-col justify-center px-2 overflow-hidden transition-colors ${
        conflict
          ? 'border-rose-500 bg-rose-500/15 dark:bg-rose-500/20'
          : 'border-indigo-500 bg-indigo-500/10 dark:bg-indigo-400/15'
      }`}
      style={{ top: top + 2, height: Math.max(height - 4, 22) }}
    >
      <div
        className={`flex items-center gap-1 text-[10px] font-extrabold leading-tight ${
          conflict ? 'text-rose-700 dark:text-rose-300' : 'text-indigo-700 dark:text-indigo-300'
        }`}
      >
        {preview.copy && <i className="fa-solid fa-copy text-[9px]" />}
        {conflict && <i className="fa-solid fa-triangle-exclamation text-[9px]" />}
        <span className="truncate">
          {preview.startTime} - {preview.endTime}
        </span>
      </div>
      {conflict ? (
        <span className="text-[9px] font-semibold text-rose-600 dark:text-rose-400 truncate">
          Trùng: {preview.conflictTitle}
        </span>
      ) : (
        preview.copy && (
          <span className="text-[9px] font-semibold text-indigo-600 dark:text-indigo-400 truncate">Nhân bản</span>
        )
      )}
    </div>
  );
}
