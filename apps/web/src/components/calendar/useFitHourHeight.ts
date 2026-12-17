import { useCallback, useEffect, useRef, useState } from 'react';
import { HOURS_IN_GRID, HOUR_ROW_PX, MIN_HOUR_ROW_PX } from '../../lib/constants';

interface FitHourHeight {
  /** Attach to the element the grid has to fit inside. */
  boxRef: (node: HTMLElement | null) => void;
  /** Attach to anything inside that box the grid does NOT get — the sticky day header. */
  reserveRef: (node: HTMLElement | null) => void;
  /** On-screen height of one hour band right now. */
  hourPx: number;
  /** True when all 24 hours are on screen at once — the early-hours toggle then has nothing left to reveal. */
  fitsWholeDay: boolean;
}

/**
 * Tracks one element's height while `enabled`, or reports 0.
 *
 * The ref callback is stable and does no work of its own: measuring lives in an
 * effect instead. A ref that changes identity every render makes React detach
 * and re-attach it every render, and anything that callback does then happens
 * on every render too — which is exactly how the calendar lost its scroll
 * position.
 *
 * Outside full screen no observer is attached at all: the measurement is not
 * used there, and every `setState` it fired was a re-render the grid did not
 * need.
 */
function useMeasuredHeight(enabled: boolean): [(node: HTMLElement | null) => void, number] {
  const [height, setHeight] = useState(0);
  const nodeRef = useRef<HTMLElement | null>(null);
  // Bumped only when the observed element is genuinely swapped, so the effect
  // below re-runs against the new node without re-running on ordinary renders.
  const [nodeVersion, setNodeVersion] = useState(0);

  const ref = useCallback((node: HTMLElement | null) => {
    if (nodeRef.current === node) return;
    nodeRef.current = node;
    setNodeVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    const node = nodeRef.current;
    if (!enabled || !node) {
      setHeight(0);
      return;
    }
    setHeight(node.clientHeight);
    // Rotating a phone, resizing the window, entering or leaving native
    // fullscreen — the box changes height with no React render behind it.
    const observer = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height));
    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled, nodeVersion]);

  return [ref, height];
}

/**
 * Sizes an hour band so the whole 00h–23h day fits the measured box.
 *
 * Only active while `enabled`; otherwise the grid keeps its comfortable fixed
 * rows and scrolls, which is the right trade-off on the normal page where the
 * calendar is one card among several.
 *
 * There is no feedback loop here even though the measured element contains the
 * grid it is sizing: the box is a flex child with `overflow`, so its height
 * comes from the viewport, never from its content.
 */
/**
 * `hoursCount` defaults to the full day, but the immersive grid can hide
 * 00h–06h on request — fitting 18 hours instead of 24 into the same box
 * yields bigger, more readable rows, which is the whole point of hiding them.
 */
export function useFitHourHeight(enabled: boolean, hoursCount: number = HOURS_IN_GRID): FitHourHeight {
  const [boxRef, boxHeight] = useMeasuredHeight(enabled);
  const [reserveRef, reserveHeight] = useMeasuredHeight(enabled);

  const available = boxHeight - reserveHeight;
  if (!enabled || available <= 0) {
    return { boxRef, reserveRef, hourPx: HOUR_ROW_PX, fitsWholeDay: false };
  }

  // `floor` rather than round: rounding up by a fraction of a pixel per band
  // adds up to a full row of overflow across all of them.
  const raw = Math.floor(available / hoursCount);
  const hourPx = Math.max(MIN_HOUR_ROW_PX, Math.min(HOUR_ROW_PX, raw));
  return { boxRef, reserveRef, hourPx, fitsWholeDay: hourPx * hoursCount <= available };
}
