import { periodOfHour, type DayPeriod } from '../../lib/dayPeriods';

interface PeriodColumnProps {
  /** The hours the grid actually draws, in order — a period shows only the part of it that is visible. */
  hours: number[];
  hourPx: number;
}

interface Block {
  period: DayPeriod;
  rows: number;
}

/** Below this the block has no room for a vertical label, so only the tint remains. */
const MIN_LABEL_PX = 56;

/** The leftmost column of a time grid: one tinted block per part of the day (Khuya, Sáng, Chiều, Tối). */
export function PeriodColumn({ hours, hourPx }: PeriodColumnProps) {
  const blocks: Block[] = [];
  for (const h of hours) {
    const period = periodOfHour(h);
    const last = blocks[blocks.length - 1];
    if (last && last.period.id === period.id) last.rows += 1;
    else blocks.push({ period, rows: 1 });
  }

  return (
    <div className="border-r border-slate-300 dark:border-slate-600 bg-slate-200/40 dark:bg-slate-800/40">
      {blocks.map(({ period, rows }) => {
        const height = rows * hourPx;
        return (
          <div
            key={period.id}
            style={{ height }}
            className={`relative flex items-center justify-center border-b border-slate-300/70 dark:border-slate-600/70 ${period.band}`}
          >
            {height >= MIN_LABEL_PX && (
              <div
                className={`flex flex-col items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest select-none ${period.text}`}
              >
                <i className={`fa-solid ${period.icon} text-xs`} aria-hidden="true" />
                <span className="[writing-mode:vertical-rl] rotate-180">{period.label}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
