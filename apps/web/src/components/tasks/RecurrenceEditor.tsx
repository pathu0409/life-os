import type { RecurrenceFreq, RecurrenceSpec } from '@life-os/core';
import {
  VN_WEEKDAY_LONG,
  VN_WEEKDAY_SHORT,
  describeRecurrence,
  occursOnDate,
  parseLocalDate,
  shiftDateBy,
} from '@life-os/core';
import { DateField } from '../ui/DateField';
import { NumberField } from '../ui/NumberField';

interface RecurrenceEditorProps {
  anchorDate: string;
  isRecurring: boolean;
  freq: RecurrenceFreq;
  weekdays: number[];
  interval: number;
  endDate: string;
  /** Session count for a course that runs a fixed number of sessions. Null = bounded by date instead. */
  count: number | null;
  /**
   * Numbering offset from the section below ("Đánh số buổi"). Null = not numbered.
   * Only changes how the count field reads — see the input's comment.
   */
  sessionStartNumber: number | null;
  onChangeIsRecurring: (value: boolean) => void;
  onChangeFreq: (value: RecurrenceFreq) => void;
  onChangeWeekdays: (value: number[]) => void;
  onChangeInterval: (value: number) => void;
  onChangeEndDate: (value: string) => void;
  onChangeCount: (value: number | null) => void;
}

type EndMode = 'never' | 'count' | 'date';

// Monday-first ordering for display; values stay 0=Sunday to match Date.getDay().
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** Dates shown in the preview line, and how far forward it is willing to look for them. */
const PREVIEW_COUNT = 4;
const PREVIEW_SCAN_DAYS = 400;

/**
 * The first few dates the rule actually fires on, e.g. "T2 07/09 · T2 14/09 · …".
 *
 * The sentence above it describes the rule; this shows the result. A rule that
 * reads plausibly can still be the wrong one — "mỗi 1 ngày" and "T2 hàng tuần"
 * are one click apart in this form, and only the dates make the difference
 * impossible to miss.
 */
function previewDates(spec: RecurrenceSpec): string[] {
  const dates: string[] = [];
  for (let i = 0; i < PREVIEW_SCAN_DAYS && dates.length < PREVIEW_COUNT; i++) {
    const dateStr = shiftDateBy(spec.date, i);
    if (occursOnDate(spec, dateStr)) dates.push(dateStr);
  }
  return dates;
}

function shortLabel(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return `${VN_WEEKDAY_SHORT[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(
    d.getMonth() + 1
  ).padStart(2, '0')}`;
}

/**
 * Repeat-rule editor: weekly on any set of weekdays, or every N days, with an
 * optional end date. A live plain-language summary sits underneath so the rule
 * is verifiable at a glance instead of having to be mentally simulated.
 */
export function RecurrenceEditor({
  anchorDate,
  isRecurring,
  freq,
  weekdays,
  interval,
  endDate,
  count,
  sessionStartNumber,
  onChangeIsRecurring,
  onChangeFreq,
  onChangeWeekdays,
  onChangeInterval,
  onChangeEndDate,
  onChangeCount,
}: RecurrenceEditorProps) {
  const endMode: EndMode = count !== null ? 'count' : endDate ? 'date' : 'never';

  function selectEndMode(mode: EndMode) {
    // The three are mutually exclusive, so switching clears the other one
    // rather than leaving a stale bound that would silently keep applying.
    if (mode === 'count') {
      onChangeEndDate('');
      onChangeCount(count ?? 14);
    } else if (mode === 'date') {
      onChangeCount(null);
      onChangeEndDate(endDate || anchorDate);
    } else {
      onChangeCount(null);
      onChangeEndDate('');
    }
  }

  function toggleWeekday(day: number) {
    const next = weekdays.includes(day) ? weekdays.filter((d) => d !== day) : [...weekdays, day];
    // Never let the set empty out — an empty weekly rule would silently never fire.
    if (next.length === 0) return;
    onChangeWeekdays(next);
  }

  const spec: RecurrenceSpec = {
    date: anchorDate,
    isRecurring,
    recurrenceFreq: freq,
    recurrenceWeekdays: weekdays,
    recurrenceInterval: interval,
    recurrenceEndDate: endDate || null,
    recurrenceCount: count,
    excludedDates: [],
  };
  const summary = describeRecurrence(spec);
  const preview = isRecurring ? previewDates(spec) : [];

  return (
    <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 space-y-3">
      <label className="flex items-center space-x-2.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={isRecurring}
          onChange={(e) => onChangeIsRecurring(e.target.checked)}
          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-600 dark:bg-slate-900 transition-all"
        />
        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Lặp lại task</span>
      </label>

      {isRecurring && (
        <div className="space-y-3 animate-fadeIn">
          <div className="grid grid-cols-2 gap-1 seg-track p-1 bg-slate-200/60 dark:bg-slate-900/60 rounded-xl">
            {(
              [
                { value: 'weekly', label: 'Theo thứ trong tuần', icon: 'fa-calendar-week' },
                // Not "theo số ngày": that reads as "a number of sessions" and
                // sits one click away from the box where sessions are counted.
                { value: 'daily', label: `Cách mỗi ${interval} ngày`, icon: 'fa-calendar-day' },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => onChangeFreq(option.value)}
                className={`flex items-center justify-center gap-1.5 py-1.5 px-1 rounded-lg text-xs font-bold text-center leading-tight transition-all ${
                  freq === option.value
                    ? 'seg-on bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <i className={`fa-solid ${option.icon} text-[10px] shrink-0`} />
                <span>{option.label}</span>
              </button>
            ))}
          </div>

          {freq === 'weekly' ? (
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase mb-1.5">
                Lặp vào các ngày
              </label>
              <div className="flex gap-1">
                {WEEKDAY_ORDER.map((day) => {
                  const selected = weekdays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleWeekday(day)}
                      title={VN_WEEKDAY_LONG[day]}
                      aria-pressed={selected}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                        selected
                          ? 'bg-gradient-to-br from-indigo-500 to-indigo-700 border-indigo-600 text-white shadow-sm'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10 hover:-translate-y-px'
                      }`}
                    >
                      {VN_WEEKDAY_SHORT[day]}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase mb-1.5">
                Khoảng cách lặp
              </label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Mỗi</span>
                <NumberField value={interval} min={1} max={365} onChange={onChangeInterval} aria-label="Số ngày giữa hai lần" />
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">ngày một lần</span>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase mb-1.5">
              Kết thúc khi
            </label>
            <div className="grid grid-cols-3 gap-1 seg-track p-1 bg-slate-200/60 dark:bg-slate-900/60 rounded-xl mb-2">
              {(
                [
                  { value: 'never', label: 'Không giới hạn' },
                  { value: 'count', label: 'Đủ số buổi' },
                  { value: 'date', label: 'Đến ngày' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => selectEndMode(option.value)}
                  className={`py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                    endMode === option.value
                      ? 'seg-on bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {endMode === 'count' && (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {sessionStartNumber !== null ? 'Chạy đến buổi' : 'Chạy đủ'}
                  </span>
                  {/*
                    When numbered, "N" here is read the same as the badge on the
                    last card — "đến buổi 14" — not "14 more from wherever
                    numbering starts". Typing 14 with "bắt đầu từ buổi 3" must
                    stop the course at buổi 14 (12 real sessions), matching what
                    the person actually asked the field for, not 16.
                  */}
                  <NumberField
                    value={sessionStartNumber !== null ? (count ?? 14) + sessionStartNumber - 1 : (count ?? 14)}
                    min={sessionStartNumber ?? 1}
                    max={500 + (sessionStartNumber ?? 1) - 1}
                    onChange={(typed) =>
                      onChangeCount(sessionStartNumber !== null ? Math.max(1, typed - sessionStartNumber + 1) : typed)
                    }
                    aria-label={sessionStartNumber !== null ? 'Số buổi cuối cùng' : 'Số buổi'}
                  />
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {sessionStartNumber !== null ? 'rồi dừng' : 'buổi rồi dừng'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 leading-relaxed">
                  {sessionStartNumber !== null
                    ? `Tức ${Math.max(1, count ?? 14)} buổi thật (buổi ${sessionStartNumber} → ${
                        (count ?? 14) + sessionStartNumber - 1
                      }). Buổi nào bị nghỉ sẽ không bị tính, nên khoá vẫn dạy đủ số buổi — chỉ kết thúc muộn hơn.`
                    : 'Buổi nào bị nghỉ sẽ không bị tính, nên khoá vẫn dạy đủ số buổi — chỉ kết thúc muộn hơn.'}
                </p>
                {/*
                  A count-bounded series can also carry an end date: that is how
                  "bỏ buổi dư" and "xoá từ buổi này trở đi" are stored, so the count
                  keeps saying what was planned. Left invisible, it would quietly
                  cap a course someone later tries to extend.
                */}
                {endDate && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30">
                    <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <i className="fa-solid fa-scissors mr-1.5" />
                      Đang dừng sớm sau {shortLabel(endDate)} (đã bỏ buổi dư / cắt chuỗi)
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeEndDate('')}
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:underline shrink-0"
                    >
                      Chạy lại đủ số buổi
                    </button>
                  </div>
                )}
              </>
            )}

            {endMode === 'date' && (
              <DateField value={endDate} min={anchorDate} onChange={onChangeEndDate} />
            )}
          </div>

          <div className="bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/30 px-3 py-2 rounded-xl space-y-1">
            <div className="flex items-start gap-2">
              <i className="fa-solid fa-arrows-rotate text-indigo-500 text-[11px] mt-0.5 shrink-0" />
              <span className="text-[11px] font-semibold text-indigo-800 dark:text-indigo-300 leading-snug">
                {summary}
              </span>
            </div>
            {preview.length > 0 && (
              <div className="flex items-start gap-2">
                <i className="fa-solid fa-calendar-check text-indigo-400 text-[11px] mt-0.5 shrink-0" />
                <span className="text-[11px] font-medium text-indigo-700/80 dark:text-indigo-300/70 tabular-nums leading-snug">
                  {preview.map(shortLabel).join(' · ')}
                  {preview.length === PREVIEW_COUNT ? ' …' : ''}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
