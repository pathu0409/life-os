import { createPortal } from 'react-dom';
import { useToastStore, type ToastTone } from '../../lib/toastStore';
import { TOAST_Z, useOverlayHost } from '../../lib/useOverlayHost';

const TONE_BORDER: Record<ToastTone, string> = {
  indigo: 'border-indigo-400/30',
  emerald: 'border-emerald-400/30',
  rose: 'border-rose-400/30',
};

/** The toast casts its own tone below it, so the news reads before the words do. */
const TONE_GLOW: Record<ToastTone, string> = {
  indigo: 'shadow-[0_18px_40px_-16px_rgb(79_70_229/0.8),0_4px_12px_-6px_rgb(15_23_42/0.6)]',
  emerald: 'shadow-[0_18px_40px_-16px_rgb(5_150_105/0.8),0_4px_12px_-6px_rgb(15_23_42/0.6)]',
  rose: 'shadow-[0_18px_40px_-16px_rgb(225_29_72/0.8),0_4px_12px_-6px_rgb(15_23_42/0.6)]',
};

const TONE_TEXT: Record<ToastTone, string> = {
  indigo: 'text-indigo-400',
  emerald: 'text-emerald-400',
  rose: 'text-rose-400',
};

export function Toast() {
  const { message, tone, icon, action, dismiss } = useToastStore();
  const host = useOverlayHost();
  const visible = message !== null;

  // Same reason as the modals: in native full screen, anything outside the
  // full-screen element is not rendered — including the "Hoàn tác" toast that
  // is the only way back from a delete.
  if (!host) return null;

  return createPortal(
    <div
      style={{ zIndex: TOAST_Z }}
      className={`fixed bottom-4 sm:bottom-6 right-4 sm:right-6 left-4 sm:left-auto sm:max-w-md bg-gradient-to-br from-slate-800 to-slate-900 text-white px-4 sm:px-5 py-3 rounded-2xl flex items-center gap-3 transition-all duration-300 border backdrop-blur ${TONE_BORDER[tone]} ${TONE_GLOW[tone]} ${
        visible ? 'translate-y-0 opacity-100 pointer-events-auto' : 'translate-y-20 opacity-0 pointer-events-none'
      }`}
    >
      <span className={`${TONE_TEXT[tone]} text-base shrink-0`}>
        <i className={icon} />
      </span>
      <span className="text-sm font-medium flex-1 min-w-0">{message}</span>
      {action && (
        <button
          type="button"
          // Dismiss first: the action may take a round trip, and leaving the
          // old toast up would let it be pressed a second time.
          onClick={() => {
            dismiss();
            action.run();
          }}
          className="shrink-0 px-2.5 py-1 rounded-lg text-xs font-bold bg-white/10 hover:bg-white/20 active:scale-95 transition-all"
        >
          <i className="fa-solid fa-rotate-left mr-1.5 text-[10px]" />
          {action.label}
        </button>
      )}
    </div>,
    host
  );
}
