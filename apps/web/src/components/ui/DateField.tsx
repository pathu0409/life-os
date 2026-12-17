import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  addDays,
  addMonths,
  diffInDays,
  formatDateYYYYMMDD,
  getMonthGrid,
  parseLocalDate,
  VN_WEEKDAY_LONG,
} from '@life-os/core';
import { shortDayName } from '../../lib/constants';
import { useAuthStore } from '../../lib/stores';

interface DateFieldProps {
  /** "YYYY-MM-DD". */
  value: string;
  onChange: (dateStr: string) => void;
  /** Earliest selectable day, "YYYY-MM-DD". Days before it are shown but not clickable. */
  min?: string;
  disabled?: boolean;
  /** Rendered under the field — e.g. an explanation of what the date anchors. */
  hint?: string;
}

/** The three boxes, in the order they are typed. */
type PartKey = 'day' | 'month' | 'year';
type Parts = Record<PartKey, string>;

const MONTH_LABEL = (d: Date) => `Tháng ${d.getMonth() + 1}, ${d.getFullYear()}`;

const MAX_LENGTH: Record<PartKey, number> = { day: 2, month: 2, year: 4 };
/** Upper bound checked on every keystroke. Day stops at 31 here; the real month length is applied on commit. */
const MAX_VALUE: Record<PartKey, number> = { day: 31, month: 12, year: 2999 };

/** Day 0 of the next month is the last day of this one. */
function daysInMonthOf(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function clamp(n: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, n));
}

function partsOf(dateStr: string): Parts {
  const d = parseLocalDate(dateStr);
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: String(d.getMonth() + 1).padStart(2, '0'),
    year: String(d.getFullYear()),
  };
}

/**
 * The date three half-typed boxes currently mean.
 *
 * Every box may be blank or hold a single digit mid-typing, so each one falls
 * back to `fallback` — the date already committed. The day is clamped to the
 * length of the resolved month, which is what makes 31 in February settle on the
 * 28th (or 29th) instead of rolling into March.
 */
function resolveParts(parts: Parts, fallback: Parts): string {
  const rawYear = parts.year === '' ? Number(fallback.year) : Number(parts.year);
  // Two digits mean this century; nobody schedules a lesson in 1926.
  const year = clamp(rawYear < 100 ? 2000 + rawYear : rawYear, 1900, 2999);
  const month = clamp(parts.month === '' ? Number(fallback.month) : Number(parts.month) || 1, 1, 12);
  const day = clamp(
    parts.day === '' ? Number(fallback.day) : Number(parts.day) || 1,
    1,
    daysInMonthOf(year, month)
  );
  return formatDateYYYYMMDD(new Date(year, month - 1, day));
}

/**
 * "Hôm nay", "3 ngày nữa", "2 ngày trước" — or nothing once the date is far
 * enough away that counting days stops helping.
 *
 * This is the half of the display a raw `<input type="date">` cannot give: the
 * ISO string tells you *which* day, never *how far* it is, and picking the wrong
 * week is the mistake worth catching here.
 */
function relativeLabel(dateStr: string, todayStr: string): string {
  const delta = diffInDays(todayStr, dateStr);
  if (delta === 0) return 'Hôm nay';
  if (delta === 1) return 'Ngày mai';
  if (delta === -1) return 'Hôm qua';
  if (delta > 1 && delta <= 30) return `${delta} ngày nữa`;
  if (delta < -1 && delta >= -30) return `${-delta} ngày trước`;
  return '';
}

/**
 * Date input: three typed boxes — ngày / tháng / năm — plus a Vietnamese month grid.
 *
 * It replaces `<input type="date">`, whose rendering the page has no say over:
 * every browser draws its own control, the text reads `2026-08-27` rather than
 * the `27/08` order used everywhere else in this app, the popup calendar is in
 * the browser's locale, and none of it follows the dark theme.
 *
 * Nothing invalid can be typed in the first place. Each box takes digits only,
 * within its own bounds, and out-of-range keystrokes are dropped rather than
 * accepted-then-scolded — an error message the user could not have avoided is
 * worse than the key simply not doing anything.
 *
 * The week's first day is read from the user's own preference rather than taken
 * as a prop, so swapping a call site over stays a one-line change and no screen
 * can drift out of step with the calendar grids.
 */
export function DateField({ value, onChange, min, disabled, hint }: DateFieldProps) {
  const user = useAuthStore((s) => s.user);
  const weekStartsOn: 0 | 1 = user?.user_metadata?.week_starts_on === 0 ? 0 : 1;

  const [open, setOpen] = useState(false);
  /** In-progress text while a box has focus; null the rest of the time, when `value` drives the display. */
  const [draft, setDraft] = useState<Parts | null>(null);
  const [cursor, setCursor] = useState(() => parseLocalDate(value));

  const wrapRef = useRef<HTMLDivElement>(null);
  const boxRefs = useRef<Record<PartKey, HTMLInputElement | null>>({
    day: null,
    month: null,
    year: null,
  });

  const todayStr = formatDateYYYYMMDD(new Date());
  const committed = partsOf(value);
  const shownParts = draft ?? committed;

  // Reopening on a different value should land on that value's month, not on
  // wherever the user last browsed to.
  useEffect(() => {
    if (open) setCursor(parseLocalDate(value));
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      // The field sits inside a modal; without this the Escape that closes the
      // calendar would close the whole form behind it and drop the draft.
      e.stopPropagation();
      setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const grid = useMemo(() => getMonthGrid(cursor, weekStartsOn), [cursor, weekStartsOn]);
  const weekdayHeaders = useMemo(
    () => grid.slice(0, 7).map((d) => shortDayName(parseLocalDate(d))),
    [grid]
  );

  // While typing, the weekday and the "3 ngày nữa" line follow what is in the
  // boxes, not the committed value — that preview is what tells the user they
  // hit the wrong week before they leave the field.
  const preview = draft === null ? value : resolveParts(draft, committed);
  const weekdayName = VN_WEEKDAY_LONG[parseLocalDate(preview).getDay()] ?? '';
  const relative = relativeLabel(preview, todayStr);
  const blockedByMin = min !== undefined && preview < min;
  const focusMonth = cursor.getMonth();

  function editPart(key: PartKey, raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, MAX_LENGTH[key]);
    // Dropped, not corrected: rewriting "45" to "31" under the cursor makes the
    // box feel possessed. Refusing the second keystroke leaves "4" alone.
    if (digits !== '' && Number(digits) > MAX_VALUE[key]) return;

    const next: Parts = { ...shownParts, [key]: digits };
    setDraft(next);

    // Hop to the next box once no further digit could belong to this one — two
    // digits typed, or a first digit too large to be the start of a valid pair.
    const full = digits.length === MAX_LENGTH[key];
    const unambiguous =
      digits.length === 1 && Number(digits) * 10 > MAX_VALUE[key] && Number(digits) > 0;
    if (full || unambiguous) {
      if (key === 'day') boxRefs.current.month?.focus();
      else if (key === 'month') boxRefs.current.year?.focus();
    }
  }

  /** Reads the three boxes back into one date. Called when focus leaves the group, never mid-typing. */
  function commitDraft() {
    if (draft === null) return;
    const resolved = resolveParts(draft, committed);
    if (!(min !== undefined && resolved < min)) onChange(resolved);
    setDraft(null);
  }

  function handleBoxKeyDown(key: PartKey, e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      // The field lives in a form; without this, Enter would submit the task
      // before the typed date had been read back.
      e.preventDefault();
      commitDraft();
      (e.target as HTMLInputElement).blur();
    } else if (e.key === 'Escape' && draft !== null) {
      e.stopPropagation();
      setDraft(null);
    } else if (e.key === 'Backspace' && shownParts[key] === '' && key !== 'day') {
      // Backspacing out of an empty box should keep deleting leftwards rather
      // than sitting there doing nothing.
      e.preventDefault();
      boxRefs.current[key === 'year' ? 'month' : 'day']?.focus();
    } else if (e.key === 'ArrowLeft' && key !== 'day') {
      boxRefs.current[key === 'year' ? 'month' : 'day']?.focus();
    } else if (e.key === 'ArrowRight' && key !== 'year') {
      boxRefs.current[key === 'day' ? 'month' : 'year']?.focus();
    }
  }

  function pick(dateStr: string) {
    onChange(dateStr);
    setDraft(null);
    setOpen(false);
  }

  const shortcuts: Array<{ label: string; dateStr: string }> = [
    { label: 'Hôm nay', dateStr: todayStr },
    { label: 'Ngày mai', dateStr: formatDateYYYYMMDD(addDays(new Date(), 1)) },
    { label: 'Tuần sau', dateStr: formatDateYYYYMMDD(addDays(new Date(), 7)) },
  ];

  const boxClass =
    'bg-transparent text-center text-sm font-bold text-slate-800 dark:text-slate-100 outline-none tabular-nums rounded-md py-0.5 focus:bg-indigo-100 dark:focus:bg-indigo-500/25 placeholder:font-medium placeholder:text-slate-300 dark:placeholder:text-slate-600';

  return (
    <div ref={wrapRef} className="relative">
      <div
        // One blur handler for the whole group: moving between the three boxes
        // must not commit, or the day would be read back before the month it
        // depends on has been typed.
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) commitDraft();
        }}
        className={`w-full flex items-center gap-2.5 pl-3 pr-1.5 py-1.5 rounded-xl border transition-colors ${
          blockedByMin
            ? 'border-rose-400 dark:border-rose-500 bg-rose-50/50 dark:bg-rose-500/10'
            : open
              ? 'border-indigo-400 dark:border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus-within:border-indigo-400 dark:focus-within:border-indigo-500'
        } ${disabled ? 'opacity-50' : ''}`}
      >
        <span className="w-9 h-9 shrink-0 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 flex items-center justify-center">
          <i className="fa-solid fa-calendar-day text-indigo-500 text-sm" />
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            {(['day', 'month', 'year'] as const).map((key, i) => (
              <span key={key} className="flex items-center gap-1.5">
                {i > 0 && <span className="text-slate-400 dark:text-slate-500 font-bold px-0.5">/</span>}
                <input
                  ref={(node) => {
                    boxRefs.current[key] = node;
                  }}
                  type="text"
                  inputMode="numeric"
                  disabled={disabled}
                  aria-label={{ day: 'Ngày', month: 'Tháng', year: 'Năm' }[key]}
                  placeholder={{ day: 'dd', month: 'mm', year: 'yyyy' }[key]}
                  value={shownParts[key]}
                  onChange={(e) => editPart(key, e.target.value)}
                  onFocus={(e) => {
                    /*
                      Seed the draft only when there isn't one yet.

                      `editPart` hops to the next box the moment a part is
                      complete, and that `focus()` runs before React has
                      re-rendered — so seeding unconditionally here wrote this
                      render's stale parts back over the digits just typed, and
                      the day snapped back to its old value. Typing felt stuck
                      after two digits for exactly that reason.
                    */
                    setDraft((current) => current ?? shownParts);
                    e.target.select();
                  }}
                  onKeyDown={(e) => handleBoxKeyDown(key, e)}
                  className={`${boxClass} ${key === 'year' ? 'w-[4.25rem]' : 'w-[2.25rem]'}`}
                />
              </span>
            ))}
          </span>
          <span
            className={`block text-[11px] font-semibold truncate ${
              blockedByMin ? 'text-rose-500' : 'text-indigo-500 dark:text-indigo-400'
            }`}
          >
            {blockedByMin
              ? 'Sớm hơn ngày bắt đầu'
              : [weekdayName, relative].filter(Boolean).join(' · ')}
          </span>
        </span>

        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          aria-label="Mở lịch"
          className="w-9 h-9 shrink-0 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <i
            className={`fa-solid fa-chevron-down text-xs transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {hint && <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">{hint}</p>}

      {open && (
        <div className="absolute z-20 mt-2 w-[19rem] max-w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-3">
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => setCursor((c) => addMonths(c, -1))}
              className="w-8 h-8 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Tháng trước"
            >
              <i className="fa-solid fa-chevron-left text-xs" />
            </button>
            <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {MONTH_LABEL(cursor)}
            </span>
            <button
              type="button"
              onClick={() => setCursor((c) => addMonths(c, 1))}
              className="w-8 h-8 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Tháng sau"
            >
              <i className="fa-solid fa-chevron-right text-xs" />
            </button>
          </div>

          <div className="grid grid-cols-7 mb-1">
            {weekdayHeaders.map((label) => (
              <span
                key={label}
                className="text-center text-[10px] font-bold uppercase text-slate-400 dark:text-slate-500 py-1"
              >
                {label}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {grid.map((dateStr) => {
              const day = parseLocalDate(dateStr);
              const inMonth = day.getMonth() === focusMonth;
              const isSelected = dateStr === value;
              const isToday = dateStr === todayStr;
              const isBlocked = min !== undefined && dateStr < min;
              return (
                <button
                  key={dateStr}
                  type="button"
                  disabled={isBlocked}
                  onClick={() => pick(dateStr)}
                  className={`h-9 rounded-lg text-sm font-semibold tabular-nums transition-all ${
                    isSelected
                      ? 'bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-[0_4px_12px_-4px_rgb(79_70_229/0.7)]'
                      : isBlocked
                        ? 'text-slate-300 dark:text-slate-700 cursor-not-allowed'
                        : inMonth
                          ? 'text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 hover:text-indigo-700 dark:hover:text-indigo-300 hover:scale-105'
                          : 'text-slate-300 dark:text-slate-600 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 hover:scale-105'
                  } ${isToday && !isSelected ? 'ring-1 ring-inset ring-indigo-400' : ''}`}
                >
                  {day.getDate()}
                </button>
              );
            })}
          </div>

          <div className="flex gap-1.5 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            {shortcuts
              .filter((s) => min === undefined || s.dateStr >= min)
              .map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => pick(s.dateStr)}
                  className="flex-1 px-2 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
                >
                  {s.label}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
