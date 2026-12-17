import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useActionLock } from '../../lib/actionLock';
import { BUSY_SHIELD_Z, useOverlayHost } from '../../lib/useOverlayHost';

/** Long enough that a fast save never flashes anything, short enough that a slow one never feels frozen. */
const SPINNER_DELAY_MS = 250;

/**
 * Swallows input while a write is in flight.
 *
 * The blocking layer goes up the instant a write starts, so a second click
 * never reaches a button at all — the drop rule in `useActionLock` is the
 * safety net, this is what stops the user generating the presses in the first
 * place. Only the *visible* part waits: below a quarter of a second nothing
 * appears, so ordinary saves stay silent instead of strobing an overlay.
 */
export function BusyShield() {
  const busy = useActionLock((s) => s.busy);
  const host = useOverlayHost();
  const [showSpinner, setShowSpinner] = useState(false);

  useEffect(() => {
    if (!busy) {
      setShowSpinner(false);
      return;
    }
    const timer = setTimeout(() => setShowSpinner(true), SPINNER_DELAY_MS);
    return () => clearTimeout(timer);
  }, [busy]);

  if (!busy || !host) return null;

  return createPortal(
    <div
      aria-busy="true"
      style={{ zIndex: BUSY_SHIELD_Z }}
      className={`fixed inset-0 cursor-wait transition-colors duration-200 ${
        showSpinner ? 'bg-slate-900/10 dark:bg-slate-950/25' : ''
      }`}
    >
      {showSpinner && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/85 text-white text-xs font-semibold shadow-lg">
          <i className="fa-solid fa-circle-notch fa-spin text-[11px]" />
          Đang xử lý…
        </div>
      )}
    </div>,
    host
  );
}
