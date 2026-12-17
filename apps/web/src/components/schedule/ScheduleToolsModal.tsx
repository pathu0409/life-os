import type { Category, OccurrenceStatus, ScheduleTemplate, Task } from '@life-os/core';
import { useEffect, useState } from 'react';
import type { CalendarLookups } from '../../lib/taskPresentation';
import { Modal } from '../ui/Modal';
import { CopySchedulePanel } from './CopySchedulePanel';
import { HolidayPanel } from './HolidayPanel';
import { TemplatePanel } from './TemplatePanel';

export type ScheduleToolsTab = 'copy' | 'templates' | 'holiday';

interface ScheduleToolsModalProps {
  open: boolean;
  initialTab?: ScheduleToolsTab;
  onClose: () => void;
  tasks: Task[];
  templates: ScheduleTemplate[];
  categoriesById: Map<string, Category>;
  lookups: CalendarLookups;
  focusDate: Date;
  weekStartsOn: 0 | 1;
  busy: boolean;
  onCopy: (pairs: { from: string; to: string }[]) => void;
  onSaveTemplateFromDay: (name: string, dateStr: string) => void;
  onApplyTemplate: (template: ScheduleTemplate, dateStr: string) => void;
  onDeleteTemplate: (template: ScheduleTemplate) => void;
  onApplyHoliday: (
    taskIds: string[],
    startDateStr: string,
    endDateStr: string,
    status: OccurrenceStatus
  ) => void;
}

const TABS: { value: ScheduleToolsTab; label: string; icon: string }[] = [
  { value: 'copy', label: 'Sao chép', icon: 'fa-clone' },
  { value: 'templates', label: 'Mẫu lịch', icon: 'fa-bookmark' },
  { value: 'holiday', label: 'Nghỉ lễ', icon: 'fa-umbrella-beach' },
];

/** Bulk scheduling tools — copying an existing day/week, and reusable day templates. */
export function ScheduleToolsModal({
  open,
  initialTab = 'copy',
  onClose,
  tasks,
  templates,
  categoriesById,
  lookups,
  focusDate,
  weekStartsOn,
  busy,
  onCopy,
  onSaveTemplateFromDay,
  onApplyTemplate,
  onDeleteTemplate,
  onApplyHoliday,
}: ScheduleToolsModalProps) {
  const [tab, setTab] = useState<ScheduleToolsTab>(initialTab);

  // Opening from a specific entry point (e.g. the templates button) should land on that tab.
  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      zIndexClass="z-40"
      header={
        <div className="shrink-0">
          <div className="bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-600 text-white px-5 sm:px-6 py-4 flex items-center justify-between shadow-[inset_0_-1px_0_0_rgb(255_255_255/0.15)]">
            <div>
              <h3 className="text-lg font-bold">Công Cụ Lịch</h3>
              <p className="text-[11px] text-indigo-200 mt-0.5">Dựng lịch hàng loạt thay vì nhập tay từng việc</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Đóng" className="text-indigo-200 hover:text-white transition-all text-xl">
              <i className="fa-solid fa-xmark" />
            </button>
          </div>
          <div className="flex border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
            {TABS.map((entry) => (
              <button
                key={entry.value}
                type="button"
                onClick={() => setTab(entry.value)}
                className={`flex-1 flex items-center justify-center gap-2 py-3 text-xs font-bold border-b-2 transition-all ${
                  tab === entry.value
                    ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-500/10'
                    : 'border-transparent text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <i className={`fa-solid ${entry.icon} text-[11px]`} />
                {entry.label}
              </button>
            ))}
          </div>
        </div>
      }
    >
      {tab === 'copy' ? (
        <CopySchedulePanel
          tasks={tasks}
          focusDate={focusDate}
          weekStartsOn={weekStartsOn}
          busy={busy}
          onCopy={onCopy}
        />
      ) : tab === 'holiday' ? (
        <HolidayPanel
          tasks={tasks}
          lookups={lookups}
          focusDate={focusDate}
          busy={busy}
          onApply={onApplyHoliday}
        />
      ) : (
        <TemplatePanel
          templates={templates}
          tasks={tasks}
          categoriesById={categoriesById}
          focusDate={focusDate}
          busy={busy}
          onSaveFromDay={onSaveTemplateFromDay}
          onApply={onApplyTemplate}
          onDelete={onDeleteTemplate}
        />
      )}
    </Modal>
  );
}
