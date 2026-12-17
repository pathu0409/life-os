import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { OVERLAY_Z, useOverlayHost } from '../../lib/useOverlayHost';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  maxWidthClass?: string;
  /** Relative order among stacked dialogs. Translated to a real z-index by `OVERLAY_Z`. */
  zIndexClass?: string;
  /** Non-scrolling banner/title area, e.g. the colored modal header bar. */
  header?: ReactNode;
  /** Non-scrolling action row pinned to the bottom, e.g. Save/Cancel buttons. */
  footer?: ReactNode;
  /** Scrollable body — the only part allowed to grow past the viewport. */
  children: ReactNode;
  /**
   * Pins the panel to the full 90vh instead of letting it shrink to fit — for a
   * body that lays itself out in columns which each scroll on their own and
   * therefore need a fixed height to scroll inside of.
   */
  fillHeight?: boolean;
  /** Extra classes on the scrolling body wrapper, e.g. to make it a flex column so children can take `flex-1`. */
  bodyClassName?: string;
}

/**
 * Overlay + scale/fade transition shared by every modal in the app.
 *
 * The panel is height-capped at 90vh with `header`/`footer` pinned and only
 * `children` scrolling — on short viewports (phones, or a modal whose form
 * grows taller once an optional section like recurrence is toggled on) the
 * content scrolls instead of being clipped by the panel's rounded corners.
 */
export function Modal({
  open,
  onClose,
  maxWidthClass = 'max-w-md',
  zIndexClass = 'z-40',
  header,
  footer,
  children,
  fillHeight = false,
  bodyClassName = '',
}: ModalProps) {
  const [mounted, setMounted] = useState(open);
  const [entered, setEntered] = useState(false);
  const host = useOverlayHost();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const t = setTimeout(() => setEntered(true), 10);
      return () => clearTimeout(t);
    }
    setEntered(false);
    const t = setTimeout(() => setMounted(false), 300);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Move focus into the dialog when it opens and hand it back to whatever
  // opened it when it closes, so keyboard users do not lose their place.
  useEffect(() => {
    if (!open || !mounted) return;
    const panel = panelRef.current;
    const active = document.activeElement;
    const inside = !!panel && panel.contains(active);
    const opener = !inside && active instanceof HTMLElement ? active : null;
    if (panel && !inside) panel.focus({ preventScroll: true });
    return () => opener?.focus?.({ preventScroll: true });
  }, [open, mounted]);

  if (!mounted || !host) return null;

  return createPortal(
    <div
      style={{ zIndex: OVERLAY_Z[zIndexClass] ?? OVERLAY_Z['z-40'] }}
      className={`fixed inset-0 flex items-center justify-center p-3 sm:p-4 overscroll-contain transition-opacity duration-300 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-md ${entered ? 'opacity-100' : 'opacity-0'}`}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={`outline-none surface-overlay bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl w-full ${maxWidthClass} ring-1 ring-slate-900/5 dark:ring-white/10 transform transition-transform duration-300 max-h-[92vh] sm:max-h-[90vh] ${
          fillHeight ? 'md:h-[90vh]' : ''
        } flex flex-col overflow-hidden ${entered ? 'scale-100' : 'scale-95'}`}
      >
        {header}
        <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${bodyClassName}`}>{children}</div>
        {footer}
      </div>
    </div>,
    host
  );
}
