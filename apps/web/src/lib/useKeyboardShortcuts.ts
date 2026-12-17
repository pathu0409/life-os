import { useEffect, useRef } from 'react';

export interface ShortcutHandlers {
  onNewTask: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onToggleMonth: () => void;
  onToggleImmersive: () => void;
  onSearch: () => void;
  onScheduleTools: () => void;
  onAnalytics: () => void;
  onJobManager: () => void;
  onFinance: () => void;
  onHelp: () => void;
}

export interface ShortcutDoc {
  keys: string[];
  description: string;
}

/** Reference list rendered by the help dialog — kept beside the handler so the two can't drift apart. */
export const SHORTCUT_DOCS: ShortcutDoc[] = [
  { keys: ['N'], description: 'Thêm task mới' },
  { keys: ['←', '→'], description: 'Lùi / tiến một tuần (xem tháng: một tháng)' },
  { keys: ['T'], description: 'Về hôm nay' },
  { keys: ['M'], description: 'Chuyển giữa xem Tuần và xem Tháng' },
  { keys: ['Z'], description: 'Toàn màn hình — xem trọn 00h đến 23h' },
  { keys: ['/'], description: 'Tìm kiếm task' },
  { keys: ['C'], description: 'Mở công cụ lịch (sao chép, mẫu, nghỉ lễ)' },
  { keys: ['A'], description: 'Mở phân tích báo cáo' },
  { keys: ['F'], description: 'Mở trang Thu chi' },
  { keys: ['J'], description: 'Quản lý mục & đơn giá' },
  { keys: ['Alt', 'kéo'], description: 'Kéo-thả kèm Alt để nhân bản task' },
  { keys: ['?'], description: 'Hiện bảng phím tắt này' },
  { keys: ['Esc'], description: 'Đóng cửa sổ đang mở' },
];

/** Whether the keystroke landed in something the user is typing into — shortcuts must never hijack those. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Global single-key shortcuts for the calendar.
 *
 * Disabled while any modal is open (`enabled`) so a dialog's own inputs and
 * Escape handling stay in charge, and skipped whenever a modifier is held so
 * browser/OS combos (Ctrl+N, ⌘+A…) keep working.
 */
export function useKeyboardShortcuts(enabled: boolean, handlers: ShortcutHandlers) {
  // Handlers are recreated every render; a ref keeps the listener registration stable.
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!enabled) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;

      const h = handlersRef.current;
      switch (e.key) {
        case 'n':
        case 'N':
          h.onNewTask();
          break;
        case 'ArrowLeft':
          h.onPrev();
          break;
        case 'ArrowRight':
          h.onNext();
          break;
        case 't':
        case 'T':
          h.onToday();
          break;
        case 'm':
        case 'M':
          h.onToggleMonth();
          break;
        case 'z':
        case 'Z':
          h.onToggleImmersive();
          break;
        case '/':
          h.onSearch();
          break;
        case 'c':
        case 'C':
          h.onScheduleTools();
          break;
        case 'a':
        case 'A':
          h.onAnalytics();
          break;
        case 'f':
        case 'F':
          h.onFinance();
          break;
        case 'j':
        case 'J':
          h.onJobManager();
          break;
        case '?':
          h.onHelp();
          break;
        default:
          return;
      }
      // Only reached when a shortcut matched — e.g. stops "/" opening Firefox quick-find.
      e.preventDefault();
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
