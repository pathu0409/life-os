import { Skeleton } from '../ui/Skeleton';

interface CalendarSkeletonProps {
  columns?: number;
}

/** Mimics the shape of WeekCalendar/DayCalendar while tasks are loading, instead of a blank spinner. */
export function CalendarSkeleton({ columns = 7 }: CalendarSkeletonProps) {
  return (
    <section className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl surface-2 flex flex-col overflow-hidden min-h-[600px] lg:min-h-0">
      <div className="grid border-b border-slate-200 dark:border-slate-800 p-3 gap-3" style={{ gridTemplateColumns: `64px repeat(${columns}, 1fr)` }}>
        <Skeleton className="h-8" />
        {Array.from({ length: columns }, (_, i) => (
          <Skeleton key={i} className="h-8" />
        ))}
      </div>
      <div className="flex-1 p-4 space-y-3">
        {Array.from({ length: 8 }, (_, row) => (
          <div key={row} className="grid gap-3" style={{ gridTemplateColumns: `64px repeat(${columns}, 1fr)` }}>
            <Skeleton className="h-12" />
            {Array.from({ length: columns }, (_, col) => (
              <Skeleton key={col} className={`h-12 ${(row + col) % 3 === 0 ? 'opacity-60' : 'opacity-20'}`} />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
