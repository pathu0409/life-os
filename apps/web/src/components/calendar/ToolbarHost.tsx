import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface ToolbarHostProps {
  /** The app header's slot; null keeps the toolbar inline above the grid. */
  headerSlot: HTMLElement | null;
  children: ReactNode;
}

/** Renders the calendar's toolbar and actions in the app header when there is room, otherwise above the grid. */
export function ToolbarHost({ headerSlot, children }: ToolbarHostProps) {
  if (headerSlot) {
    return createPortal(<div className="flex items-center justify-end gap-3 w-full min-w-0">{children}</div>, headerSlot);
  }
  return <div className="flex flex-col sm:flex-row sm:items-center gap-x-3">{children}</div>;
}
