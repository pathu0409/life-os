import { useState } from 'react';
import type { Category, Job } from '@life-os/core';
import { categoryDotColor } from '../../lib/categoryColor';

interface CategoryFilterListProps {
  categories: Category[];
  jobs: Job[];
  /** Keyed by danh mục id *and* mục id — both levels of the hierarchy share one filter map. */
  activeFilters: Record<string, boolean>;
  onToggle: (id: string) => void;
  /** Merges a batch of filter changes at once — used by "chỉ mình nó" and the show/hide-all buttons. */
  onApply: (updates: Record<string, boolean>) => void;
  onOpenManager: () => void;
  onOpenJobManager: () => void;
}

interface FilterRowProps {
  id: string;
  name: string;
  color?: string;
  active: boolean;
  /** Dimmed and indented — a mục sitting under its danh mục. */
  nested?: boolean;
  disabled?: boolean;
  onToggle: (id: string) => void;
  /** Rendered between the checkbox row and the isolate button — the expand chevron. */
  leading?: React.ReactNode;
  /** Small muted text after the name, e.g. "2/3". */
  badge?: React.ReactNode;
  /** Restricts the view to this row alone; clicking again restores everything. */
  onIsolate?: () => void;
  isolateLabel?: string;
}

function FilterRow({
  id,
  name,
  color,
  active,
  nested = false,
  disabled = false,
  onToggle,
  leading,
  badge,
  onIsolate,
  isolateLabel = 'Chỉ mình mục này',
}: FilterRowProps) {
  return (
    <div
      className={`group flex items-center gap-1 rounded-xl transition-colors ${
        nested ? 'py-1.5 pl-2 pr-2' : 'py-2 pl-1 pr-2'
      } ${disabled ? 'opacity-40' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}
    >
      {leading ?? <span className={nested ? 'w-5 shrink-0' : 'w-5 shrink-0'} />}
      <label
        className={`flex items-center gap-2.5 select-none flex-1 min-w-0 ${
          disabled ? 'cursor-default' : 'cursor-pointer'
        }`}
      >
        <input
          type="checkbox"
          checked={active}
          disabled={disabled}
          onChange={() => onToggle(id)}
          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-600 dark:bg-slate-800 transition-all shrink-0"
        />
        {color && <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />}
        <span
          className={`truncate text-slate-700 dark:text-slate-300 ${
            nested ? 'text-[11px] font-medium' : 'text-xs font-semibold'
          }`}
        >
          {name}
        </span>
        {badge}
      </label>
      {onIsolate && !disabled && (
        // Visible by default on touch screens, hover-revealed on desktop where a
        // button per row would otherwise clutter the whole sidebar.
        <button
          type="button"
          onClick={onIsolate}
          title={isolateLabel}
          className="shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-bold text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-all opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
        >
          Chỉ mình
        </button>
      )}
    </div>
  );
}

function Chevron({ open, onClick, title }: { open: boolean; onClick: () => void; title: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-expanded={open}
      className="w-5 h-5 shrink-0 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all"
    >
      <i className={`fa-solid fa-chevron-right text-[9px] transition-transform ${open ? 'rotate-90' : ''}`} />
    </button>
  );
}

/**
 * The sidebar filter, shaped like the taxonomy itself: Danh mục with their Mục
 * nested underneath.
 *
 * Groups stay collapsed by default so a dozen mục do not fill the sidebar — but
 * a group whose mục are partly hidden opens itself, because a filter you cannot
 * see is a filter you will forget you set. Unchecking a danh mục greys its mục
 * rather than removing them: the state is still theirs to come back to.
 */
export function CategoryFilterList({
  categories,
  jobs,
  activeFilters,
  onToggle,
  onApply,
  onOpenManager,
  onOpenJobManager,
}: CategoryFilterListProps) {
  // Undefined = follow the automatic rule; a real boolean = the user decided.
  const [manualExpanded, setManualExpanded] = useState<Record<string, boolean>>({});

  const orphanJobs = jobs.filter((j) => !j.categoryId || !categories.some((c) => c.id === j.categoryId));
  const everything = [...categories, ...jobs];
  const hiddenCount = everything.filter((entry) => activeFilters[entry.id] === false).length;

  /** Everything off except `keepIds` — or everything back on if that is already the state. */
  function isolate(keepIds: string[]) {
    const keep = new Set(keepIds);
    const alreadyIsolated = everything.every((entry) => (activeFilters[entry.id] !== false) === keep.has(entry.id));
    const updates: Record<string, boolean> = {};
    for (const entry of everything) {
      updates[entry.id] = alreadyIsolated ? true : keep.has(entry.id);
    }
    onApply(updates);
  }

  function setAll(value: boolean) {
    const updates: Record<string, boolean> = {};
    for (const entry of everything) updates[entry.id] = value;
    onApply(updates);
  }

  return (
    <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 surface-2 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
          <span className="tile-brand w-7 h-7 rounded-lg flex items-center justify-center text-[11px]">
            <i className="fa-solid fa-filter" />
          </span>
          <span>Bộ lọc</span>
        </h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenManager}
            className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-bold transition-colors"
            title="Quản lý danh mục & màu sắc"
          >
            Danh mục
          </button>
          <span className="text-slate-300 dark:text-slate-600 text-xs">·</span>
          <button
            type="button"
            onClick={onOpenJobManager}
            className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-bold transition-colors"
            title="Quản lý mục & đơn giá"
          >
            Mục
          </button>
        </div>
      </div>

      {everything.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-1">
          <span
            className={`text-[10px] font-bold uppercase tracking-wide ${
              hiddenCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {hiddenCount > 0 ? `Đang ẩn ${hiddenCount}` : 'Hiện tất cả'}
          </span>
          <div className="flex items-center gap-1.5">
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={() => setAll(true)}
                className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Bỏ lọc
              </button>
            )}
            {hiddenCount < everything.length && (
              <button
                type="button"
                onClick={() => setAll(false)}
                className="text-[10px] font-bold text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300"
                title="Bỏ chọn hết rồi bật lại từng cái"
              >
                Ẩn hết
              </button>
            )}
          </div>
        </div>
      )}

      {categories.length === 0 ? (
        <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed px-2.5">
          Chưa có danh mục nào. Bấm &quot;Danh mục&quot; ở trên để tạo — ví dụ Công việc, Cá nhân, Giải trí.
        </p>
      ) : (
        <div className="space-y-0.5 max-h-[420px] overflow-y-auto -mx-1 px-1">
          {categories.map((cat) => {
            const categoryActive = activeFilters[cat.id] !== false;
            const categoryJobs = jobs.filter((j) => j.categoryId === cat.id);
            const visibleJobs = categoryJobs.filter((j) => activeFilters[j.id] !== false).length;
            const partiallyFiltered = visibleJobs < categoryJobs.length;
            const expanded = manualExpanded[cat.id] ?? partiallyFiltered;

            return (
              <div key={cat.id}>
                <FilterRow
                  id={cat.id}
                  name={cat.name}
                  color={categoryDotColor(cat)}
                  active={categoryActive}
                  onToggle={onToggle}
                  onIsolate={() => isolate([cat.id, ...categoryJobs.map((j) => j.id)])}
                  isolateLabel={`Chỉ xem ${cat.name}`}
                  leading={
                    categoryJobs.length > 0 ? (
                      <Chevron
                        open={expanded}
                        onClick={() => setManualExpanded((prev) => ({ ...prev, [cat.id]: !expanded }))}
                        title={expanded ? 'Thu gọn' : `Xem ${categoryJobs.length} mục`}
                      />
                    ) : undefined
                  }
                  badge={
                    categoryJobs.length > 0 ? (
                      <span
                        className={`shrink-0 text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                          partiallyFiltered
                            ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10'
                            : 'text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800'
                        }`}
                      >
                        {partiallyFiltered ? `${visibleJobs}/${categoryJobs.length}` : categoryJobs.length}
                      </span>
                    ) : undefined
                  }
                />
                {expanded &&
                  categoryJobs.map((job) => (
                    <FilterRow
                      key={job.id}
                      id={job.id}
                      name={job.name}
                      active={categoryActive && activeFilters[job.id] !== false}
                      nested
                      disabled={!categoryActive}
                      onToggle={onToggle}
                      onIsolate={() => isolate([cat.id, job.id])}
                      isolateLabel={`Chỉ xem ${job.name}`}
                      leading={<span className="w-5 shrink-0" />}
                    />
                  ))}
              </div>
            );
          })}
        </div>
      )}

      {orphanJobs.length > 0 && (
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
          <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-2.5 mb-1">
            Chưa xếp danh mục
          </p>
          {orphanJobs.map((job) => (
            <FilterRow
              key={job.id}
              id={job.id}
              name={job.name}
              color={categoryDotColor(job)}
              active={activeFilters[job.id] !== false}
              onToggle={onToggle}
              onIsolate={() => isolate([job.id])}
              isolateLabel={`Chỉ xem ${job.name}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
