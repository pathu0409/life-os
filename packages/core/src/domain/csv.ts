import type { Category, DateRange, Job, JobActivity, Task } from '../types';
import { enumerateDates, parseTimeToMinutes } from './dateUtils';
import { computeTaskEarning } from './earnings';
import { getTasksActiveOnDate } from './recurrence';

const CSV_HEADER = [
  'Ngày',
  'Tên công việc',
  'Danh mục',
  'Công việc có lương',
  'Lớp / Hoạt động',
  'Bắt đầu',
  'Kết thúc',
  'Số phút',
  'Thu nhập (VND)',
  'Dạy bù',
  'Ghi chú',
];

function escapeCsvField(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function toRow(values: string[]): string {
  return values.map(escapeCsvField).join(',');
}

export interface CsvLookups {
  categoriesById: Map<string, Category>;
  jobsById?: Map<string, Job>;
  activitiesById?: Map<string, JobActivity>;
}

/**
 * Serializes every task occurrence active within `range` to CSV text, expanding
 * recurring tasks per date exactly as the calendar renders them, and pricing
 * paid sessions with the same rules the app shows on screen.
 */
export function tasksToCsv(tasks: Task[], lookups: CsvLookups, range: DateRange): string {
  const { categoriesById, jobsById, activitiesById } = lookups;
  const rows: string[] = [toRow(CSV_HEADER)];

  for (const dateStr of enumerateDates(range)) {
    for (const task of getTasksActiveOnDate(tasks, dateStr)) {
      const minutes = Math.max(0, parseTimeToMinutes(task.endTime) - parseTimeToMinutes(task.startTime));
      const categoryName = task.categoryId ? (categoriesById.get(task.categoryId)?.name ?? '') : '';
      const job = task.jobId ? jobsById?.get(task.jobId) : undefined;
      const activity = task.activityId ? activitiesById?.get(task.activityId) : undefined;
      const earning = job ? computeTaskEarning(task, job, activity) : 0;

      rows.push(
        toRow([
          dateStr,
          task.title,
          categoryName,
          job?.name ?? '',
          activity?.name ?? '',
          task.startTime,
          task.endTime,
          String(minutes),
          job ? String(Math.round(earning)) : '',
          task.isMakeup ? 'x' : '',
          task.notes ?? '',
        ])
      );
    }
  }

  return rows.join('\r\n');
}
