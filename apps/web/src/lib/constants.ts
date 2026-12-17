export const START_HOUR = 0; // 00:00
export const END_HOUR = 23; // 23:00
/** Starting hex for the free-pick colour panel, before the user touches anything. */
export const DEFAULT_CUSTOM_COLOR = '#6366f1';

/** Height of one hour in the normal, scrolling grid. */
export const HOUR_ROW_PX = 50;

/**
 * Floor for the squeezed full-screen grid.
 *
 * Below roughly this, an hour band is thinner than the text inside a card and
 * a 30-minute task becomes an unreadable sliver — better to keep a little
 * scrolling on a short window than to render a day nobody can read.
 */
export const MIN_HOUR_ROW_PX = 22;

/** Hours the grid renders, start to end inclusive. */
export const HOURS_IN_GRID = END_HOUR - START_HOUR + 1;

// Grid renders the full 24h range, but starts scrolled to this hour since most
// activity happens in daytime — a toggle lets the user scroll up to 00h-06h.
export const DEFAULT_SCROLL_HOUR = 6;

/** Exclusive end of the day in minutes — the bottom edge of the last grid row (24:00). */
export const DAY_END_MINUTES = (END_HOUR + 1) * 60;
/** Drag/resize snapping granularity. */
export const SNAP_MINUTES = 15;

/** Hover suggestion and click-to-create snap: every quarter hour. */
export const SLOT_STEP_MINUTES = 15;
/** Shortest task a resize is allowed to produce. */
export const MIN_DURATION_MINUTES = 15;

export const VN_SHORT_DAY_NAMES = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/** The same names indexed the way `Date.getDay()` reports them (0 = Chủ Nhật). */
const VN_SHORT_DAY_BY_DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/**
 * Weekday label for an actual date. Grid headers must go through this rather
 * than index `VN_SHORT_DAY_NAMES` by column, or every label shifts by one when
 * the user sets the week to start on Sunday.
 */
export function shortDayName(date: Date): string {
  return VN_SHORT_DAY_BY_DOW[date.getDay()] ?? '';
}

/** Task chips a month cell shows before collapsing the rest into "+N nữa". */
export const MONTH_CELL_MAX_CHIPS = 3;

export const SYSTEM_CATEGORY_IDS = ['work', 'personal', 'study', 'health', 'entertainment'];
