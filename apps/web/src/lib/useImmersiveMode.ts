import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

/**
 * Full-screen calendar.
 *
 * Two layers, on purpose. The in-page overlay (`fixed inset-0`) is what
 * actually makes the grid fill the screen, and it always works. On top of
 * that we *ask* for native fullscreen so the browser chrome goes away too —
 * but that request can be refused (iOS Safari has no element fullscreen, and
 * some embedded views block it), so nothing depends on it succeeding.
 *
 * Escape is handled here rather than in the global shortcut hook because the
 * browser swallows it to leave native fullscreen without ever dispatching a
 * keydown — leaving the overlay stranded on screen if this hook did not also
 * listen for `fullscreenchange`.
 */
export function useImmersiveMode() {
  const [immersive, setImmersive] = useState(false);
  const nodeRef = useRef<HTMLElement | null>(null);

  const exit = useCallback(() => {
    setImmersive(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);

  const enter = useCallback(() => {
    // Synchronous on purpose. Out of full screen the host element is
    // `display: contents` and generates no box, which `requestFullscreen`
    // cannot act on; flushing first means it is already a real, laid-out
    // element by the time we ask. Still the same task as the click, so it
    // still counts as a user gesture.
    flushSync(() => setImmersive(true));
    void nodeRef.current?.requestFullscreen?.().catch(() => {
      // Refused: the overlay alone still fills the viewport, which is the point.
    });
  }, []);

  const toggle = useCallback(() => {
    if (immersive) exit();
    else enter();
  }, [immersive, enter, exit]);

  useEffect(() => {
    if (!immersive) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') exit();
    }
    // Leaving native fullscreen by any other route (F11, the browser's own
    // Esc, the OS) has to take the overlay down with it.
    function onFullscreenChange() {
      if (!document.fullscreenElement) setImmersive(false);
    }

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [immersive, exit]);

  return { immersive, toggle, exit, nodeRef };
}
