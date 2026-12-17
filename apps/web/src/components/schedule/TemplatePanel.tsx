import type { Category, ScheduleTemplate, Task } from '@life-os/core';
import { formatDateYYYYMMDD, formatVietnameseDate, getTasksActiveOnDate, parseLocalDate } from '@life-os/core';
import { useMemo, useState } from 'react';
import { categoryDotColor } from '../../lib/categoryColor';

interface TemplatePanelProps {
  templates: ScheduleTemplate[];
  tasks: Task[];
  categoriesById: Map<string, Category>;
  focusDate: Date;
  busy: boolean;
  onSaveFromDay: (name: string, dateStr: string) => void;
  onApply: (template: ScheduleTemplate, dateStr: string) => void;
  onDelete: (template: ScheduleTemplate) => void;
}

/**
 * Reusable day templates: capture whatever a given day looks like, then stamp
 * it onto any other date. This is the answer to rebuilding the same fixed
 * routine (standup, lunch, gym) by hand every time a new week starts.
 */
export function TemplatePanel({
  templates,
  tasks,
  categoriesById,
  focusDate,
  busy,
  onSaveFromDay,
  onApply,
  onDelete,
}: TemplatePanelProps) {
  const [captureDate, setCaptureDate] = useState(() => formatDateYYYYMMDD(focusDate));
  const [applyDate, setApplyDate] = useState(() => formatDateYYYYMMDD(focusDate));
  const [newName, setNewName] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const captureCount = useMemo(() => getTasksActiveOnDate(tasks, captureDate).length, [tasks, captureDate]);
  const canSave = newName.trim().length > 0 && captureCount > 0 && !busy;

  return (
    <div className="p-6 space-y-5">
      <section className="space-y-3">
        <div>
          <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Tạo mẫu từ một ngày</h4>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
            Lưu lại toàn bộ khung giờ của một ngày để dùng lại về sau.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1">
              Tên mẫu
            </label>
            <input
              type="text"
              value={newName}
              maxLength={60}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ví dụ: Ngày làm việc chuẩn"
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1">
              Lấy từ ngày
            </label>
            <input
              type="date"
              value={captureDate}
              onChange={(e) => setCaptureDate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={!canSave}
          onClick={() => {
            onSaveFromDay(newName.trim(), captureDate);
            setNewName('');
          }}
          className="w-full py-2.5 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 border border-indigo-100 dark:border-indigo-500/30 disabled:opacity-50 disabled:cursor-not-allowed text-indigo-700 dark:text-indigo-400 rounded-xl text-sm font-semibold transition-all"
        >
          <i className="fa-solid fa-bookmark mr-1.5" />
          {captureCount > 0 ? `Lưu ${captureCount} khung giờ thành mẫu` : 'Ngày này chưa có task nào'}
        </button>
      </section>

      <section className="space-y-3 pt-5 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Áp mẫu vào lịch</h4>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
              {formatVietnameseDate(parseLocalDate(applyDate))}
            </p>
          </div>
          <input
            type="date"
            value={applyDate}
            onChange={(e) => setApplyDate(e.target.value)}
            className="w-40 shrink-0 px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
          />
        </div>

        {templates.length === 0 ? (
          <div className="border border-dashed border-slate-200 dark:border-slate-700 rounded-xl px-4 py-8 text-center">
            <i className="fa-regular fa-bookmark text-2xl text-slate-300 dark:text-slate-600" />
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">
              Chưa có mẫu nào. Hãy tạo mẫu đầu tiên từ một ngày ở trên.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {templates.map((template) => {
              const expanded = expandedId === template.id;
              return (
                <li
                  key={template.id}
                  className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900"
                >
                  <div className="flex items-center gap-2 px-3.5 py-2.5">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : template.id)}
                      className="flex-1 min-w-0 flex items-center gap-2 text-left rounded-lg -mx-1.5 px-1.5 py-1 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <i
                        className={`fa-solid fa-chevron-right text-[9px] text-slate-400 transition-transform ${expanded ? 'rotate-90' : ''}`}
                      />
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        {template.name}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                        {template.items.length} khung giờ
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={busy || template.items.length === 0}
                      onClick={() => onApply(template, applyDate)}
                      className="shrink-0 px-3 py-1.5 btn-brand disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-[11px] font-bold transition-all"
                    >
                      Áp dụng
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onDelete(template)}
                      title="Xoá mẫu"
                      className="shrink-0 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <i className="fa-regular fa-trash-can text-xs" />
                    </button>
                  </div>

                  {expanded && (
                    <ul className="border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-50 dark:divide-slate-800/60">
                      {template.items.map((item, index) => {
                        const category = item.categoryId ? categoriesById.get(item.categoryId) : undefined;
                        return (
                          <li key={`${item.title}-${index}`} className="flex items-center gap-2.5 px-3.5 py-2">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: categoryDotColor(category) }}
                            />
                            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate flex-1 min-w-0">
                              {item.title}
                            </span>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                              {item.startTime} - {item.endTime}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <p className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 px-3 py-2 rounded-xl">
          <i className="fa-solid fa-circle-info mt-0.5 text-slate-400" />
          Khung giờ nào bị trùng lịch ở ngày đích sẽ tự động được bỏ qua, phần còn lại vẫn được thêm.
        </p>
      </section>
    </div>
  );
}
