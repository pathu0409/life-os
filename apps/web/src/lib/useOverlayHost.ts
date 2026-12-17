import { useEffect, useState } from 'react';

/**
 * Where floating UI (modals, toasts) must be mounted right now.
 *
 * Native full screen renders *only* the full-screen element's subtree — every
 * other node in the document is simply not painted. A dialog left under
 * `document.body` therefore does not appear "behind" the calendar, it does not
 * appear at all, and the user is stuck with an open modal they cannot see.
 * Portalling into the full-screen element puts it back on screen, and as a
 * descendant it also stacks above the overlay's own background.
 */
export function useOverlayHost(): HTMLElement | null {
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const update = () => setHost(document.fullscreenElement instanceof HTMLElement
      ? document.fullscreenElement
      : document.body);
    update();
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  return host;
}

/**
 * Stacking tiers for portalled UI, as plain numbers.
 *
 * These deliberately sit far above every `z-*` class in the app: the
 * full-screen overlay is itself a high-z fixed layer, and a Tailwind token
 * chosen months ago in some other component must not be able to end up on top
 * of a dialog. Toasts outrank dialogs because an "undo" toast is often the
 * only way back from what the dialog just did.
 */
export const OVERLAY_Z: Record<string, number> = {
  'z-30': 200,
  'z-40': 210,
  'z-50': 220,
};

export const TOAST_Z = 300;
export const BUSY_SHIELD_Z = 400;
