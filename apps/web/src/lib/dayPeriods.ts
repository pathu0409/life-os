export interface DayPeriod {
  id: 'night' | 'morning' | 'afternoon' | 'evening';
  label: string;
  icon: string;
  /** First hour of the period (inclusive). */
  fromHour: number;
  /** First hour after the period (exclusive). */
  toHour: number;
  /** Faint wash laid over every row of the period — the only thing telling the bands apart on the grid. */
  band: string;
  /** Colour of the period's own label in the side column. */
  text: string;
}

/** The day, cut where people talk about it: khuya 00–05, sáng 05–12, chiều 12–18, tối 18–24. */
export const DAY_PERIODS: readonly DayPeriod[] = [
  {
    id: 'night',
    label: 'Khuya',
    icon: 'fa-bed',
    fromHour: 0,
    toHour: 5,
    band: 'bg-indigo-900/[0.09] dark:bg-indigo-400/[0.07]',
    text: 'text-indigo-900 dark:text-indigo-200',
  },
  {
    id: 'morning',
    label: 'Sáng',
    icon: 'fa-sun',
    fromHour: 5,
    toHour: 12,
    band: 'bg-amber-300/[0.14] dark:bg-amber-300/[0.06]',
    text: 'text-amber-800 dark:text-amber-200',
  },
  {
    id: 'afternoon',
    label: 'Chiều',
    icon: 'fa-cloud-sun',
    fromHour: 12,
    toHour: 18,
    band: 'bg-sky-300/[0.12] dark:bg-sky-300/[0.06]',
    text: 'text-sky-800 dark:text-sky-200',
  },
  {
    id: 'evening',
    label: 'Tối',
    icon: 'fa-moon',
    fromHour: 18,
    toHour: 24,
    band: 'bg-violet-500/[0.10] dark:bg-violet-400/[0.08]',
    text: 'text-violet-800 dark:text-violet-200',
  },
];

export function periodOfHour(hour: number): DayPeriod {
  return DAY_PERIODS.find((p) => hour >= p.fromHour && hour < p.toHour) ?? DAY_PERIODS[DAY_PERIODS.length - 1];
}
