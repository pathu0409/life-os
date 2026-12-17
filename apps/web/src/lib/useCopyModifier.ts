import { useEffect, useState } from 'react';

/**
 * Whether a "copy instead of move" modifier is currently held (Alt, or
 * Ctrl/⌘). Tracked globally rather than read off the drag's activator event so
 * the user can decide mid-drag — pressing Alt after picking a task up still
 * turns the drop into a duplicate, and the preview updates live.
 */
export function useCopyModifier(): boolean {
  const [active, setActive] = useState(false);

  useEffect(() => {
    function sync(e: KeyboardEvent | MouseEvent) {
      setActive(e.altKey || e.ctrlKey || e.metaKey);
    }
    // Focus loss (e.g. Alt+Tab) never delivers the keyup, so clear on blur too.
    function clear() {
      setActive(false);
    }

    window.addEventListener('keydown', sync);
    window.addEventListener('keyup', sync);
    window.addEventListener('pointerdown', sync);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', sync);
      window.removeEventListener('keyup', sync);
      window.removeEventListener('pointerdown', sync);
      window.removeEventListener('blur', clear);
    };
  }, []);

  return active;
}
