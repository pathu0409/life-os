import { useEffect, useState } from 'react';

/**
 * A counter that ticks once a minute. Sessions turn "done" by the clock, so a
 * screen left open has to re-render when a session's end time passes — and a
 * memo that depends on the status needs something that changes to recompute on.
 */
export function useMinuteTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return tick;
}