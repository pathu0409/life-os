import type { Category, Task } from '@life-os/core';
import { formatDateYYYYMMDD, getTasksActiveOnDate, parseTimeToMinutes } from '@life-os/core';

const LEAD_MINUTES = 10;

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!isNotificationSupported()) return 'denied';
  if (Notification.permission !== 'default') return Notification.permission;
  return Notification.requestPermission();
}

/**
 * Schedules a browser notification `LEAD_MINUTES` before each of today's
 * remaining task start times. Client-side `setTimeout` only — these fire
 * while this tab stays open, not a real push notification (no service
 * worker / backend involved). Returns a cleanup function that clears every
 * pending timer, meant to be re-run whenever `tasks` changes.
 */
export function scheduleTaskReminders(tasks: Task[], categoriesById: Map<string, Category>): () => void {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return () => {};
  }

  const now = new Date();
  const todayStr = formatDateYYYYMMDD(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const timers: ReturnType<typeof setTimeout>[] = [];

  for (const task of getTasksActiveOnDate(tasks, todayStr)) {
    const startMinutes = parseTimeToMinutes(task.startTime);
    const fireInMinutes = startMinutes - LEAD_MINUTES - nowMinutes;
    if (fireInMinutes <= 0) continue;

    const categoryName = task.categoryId ? (categoriesById.get(task.categoryId)?.name ?? '') : '';
    const timer = setTimeout(
      () => {
        new Notification(`Sắp đến giờ: ${task.title}`, {
          body: `${task.startTime} - ${task.endTime}${categoryName ? ` · ${categoryName}` : ''}`,
          tag: task.id,
        });
      },
      fireInMinutes * 60 * 1000
    );
    timers.push(timer);
  }

  return () => timers.forEach(clearTimeout);
}
