import { useEffect, useState } from 'react';

interface NumberFieldProps {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** Extra classes on the input — width is the usual reason. */
  className?: string;
  title?: string;
  'aria-label'?: string;
}

const BASE_CLASS =
  'px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm bg-white dark:bg-slate-900 dark:text-slate-100 outline-none tabular-nums';

/**
 * A whole-number input that lets the person finish typing.
 *
 * A controlled `<input type="number">` whose every keystroke is clamped is
 * unusable for the one thing people do with it: select the old value, type
 * the new one. The empty box between those two steps parses to 0, gets
 * clamped to the minimum, and the digits that follow land after that "1" —
 * so typing 20 over 14 yields 120. Here the box holds whatever is typed while
 * it has focus; a value is pushed out the moment the text parses inside the
 * range, and whatever is left on blur is clamped once, then.
 */
export function NumberField({ value, min, max, onChange, className = 'w-20', title, 'aria-label': ariaLabel }: NumberFieldProps) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  // Follow outside changes (another field re-deriving this one) only while
  // nobody is typing here, or their half-typed number would be overwritten.
  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);

  function commit(text: string) {
    const parsed = Number(text);
    if (text.trim() === '' || !Number.isFinite(parsed)) return;
    const whole = Math.trunc(parsed);
    if (whole >= min && whole <= max) onChange(whole);
  }

  return (
    <input
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      step={1}
      value={draft}
      title={title}
      aria-label={ariaLabel}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        setDraft(e.target.value);
        commit(e.target.value);
      }}
      onBlur={() => {
        setFocused(false);
        const parsed = Math.trunc(Number(draft));
        const settled = draft.trim() === '' || !Number.isFinite(parsed) ? value : Math.min(max, Math.max(min, parsed));
        setDraft(String(settled));
        if (settled !== value) onChange(settled);
      }}
      onKeyDown={(e) => {
        // Enter settles the number; it must not also submit the form around it
        // with the half-settled value still in flight.
        if (e.key === 'Enter') {
          e.preventDefault();
          (e.target as HTMLInputElement).blur();
        }
      }}
      className={`${BASE_CLASS} ${className}`}
    />
  );
}
