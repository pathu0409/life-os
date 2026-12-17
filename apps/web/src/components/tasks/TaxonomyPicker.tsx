import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Category, ClassProgress, Job, JobActivity } from '@life-os/core';
import { RequiredMark } from '../ui/RequiredMark';
import { categoryDotColor } from '../../lib/categoryColor';
import { payModelLabel } from '../../lib/payModels';

interface TaxonomyPickerProps {
  categories: Category[];
  jobs: Job[];
  activities: JobActivity[];
  /**
   * How far each mục con has got, by id. With it, classes show "Buổi 9/14"
   * and finished ones fold away under "Hoàn tất"; without it, every class is
   * just a name.
   */
  activityProgress?: Map<string, ClassProgress>;
  categoryId: string | null;
  jobId: string | null;
  activityId: string | null;
  onChangeCategory: (categoryId: string | null) => void;
  onChangeJob: (jobId: string | null) => void;
  onChangeActivity: (activityId: string | null) => void;
  /** Opens the mục manager on a blank form for this danh mục — a mục needs a colour and a pay rule, not just a name. */
  onRequestCreateJob: (categoryId: string) => void;
  onCreateActivity: (name: string, jobId: string) => Promise<JobActivity>;
  onOpenCategoryManager: () => void;
  onOpenJobManager: () => void;
  /**
   * Open on the path alone, with no level's chips showing. Used when a task
   * is reopened: its filing is already decided, and a grid of chips for
   * something that is not going to change is most of the form's height.
   */
  startCollapsed?: boolean;
}

/** Which level of the cascade is showing its chips; null is the path alone. */
type Level = 1 | 2 | 3 | null;

/** Past this many chips a level gets a search box — scanning a grid of thirty classes by eye is slower than typing three letters. */
const FILTER_THRESHOLD = 8;

interface ChipProps {
  label: string;
  sublabel?: string;
  color?: string;
  selected: boolean;
  onClick: () => void;
  /** Course progress, drawn as a thin bar under the name — "how far along" at a glance. */
  progress?: { held: number; planned: number };
  /** A finished class: greyed back, with a "Hoàn tất" tick instead of a bar. */
  done?: boolean;
  /** The "— Không chọn —" chip: quieter, dashed, so it never competes with real choices. */
  quiet?: boolean;
}

function Chip({ label, sublabel, color, selected, onClick, progress, done, quiet }: ChipProps) {
  const ref = useRef<HTMLButtonElement>(null);
  // A grid that scrolls must open on the chip that is already picked, not on
  // whatever happens to sort first.
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const accent = color ?? '#4f46e5';
  const ratio = progress && progress.planned > 0 ? Math.min(1, progress.held / progress.planned) : 0;
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      // A selected chip takes on ITS OWN colour rather than a generic indigo —
      // with a dozen coloured mục on screen, "which one is picked" has to read
      // from colour first and border second, or every selection looks the same.
      style={
        selected
          ? {
              borderColor: accent,
              backgroundColor: `color-mix(in srgb, ${accent} 12%, transparent)`,
              boxShadow: `0 0 0 2px color-mix(in srgb, ${accent} 22%, transparent), 0 4px 12px -6px color-mix(in srgb, ${accent} 55%, transparent)`,
            }
          : undefined
      }
      className={`relative px-3 py-2.5 border rounded-xl flex items-center gap-2.5 transition-all text-left min-w-0 ${
        selected
          ? 'text-slate-900 dark:text-slate-50 font-bold'
          : quiet
            ? 'border-dashed border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-700 dark:hover:text-slate-200'
            : done
              ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 hover:border-emerald-300 dark:hover:border-emerald-500/50'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10 hover:-translate-y-px hover:shadow-sm'
      }`}
    >
      {color && (
        <span
          className="shrink-0 rounded-full w-3 h-3"
          style={{
            backgroundColor: color,
            boxShadow: selected ? `0 0 0 3px color-mix(in srgb, ${color} 30%, transparent)` : undefined,
          }}
        />
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] leading-tight truncate">{label}</span>
        {sublabel && (
          <span
            className={`block text-[10px] font-semibold truncate leading-tight mt-0.5 tabular-nums ${
              done ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {sublabel}
          </span>
        )}
        {progress && !done && progress.planned > 0 && (
          <span className="block h-1 mt-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <span
              className="block h-full rounded-full bg-indigo-500 dark:bg-indigo-400"
              style={{ width: `${Math.max(4, ratio * 100)}%` }}
            />
          </span>
        )}
      </span>
      {selected ? (
        <i className="fa-solid fa-circle-check text-[14px] shrink-0" style={{ color: accent }} />
      ) : (
        done && <i className="fa-solid fa-flag-checkered text-[11px] shrink-0 text-emerald-500/70" />
      )}
    </button>
  );
}

/** The "+ Thêm" chip and the inline text box it turns into. */
function InlineCreate({ label, busy, onCreate }: { label: string; busy: boolean; onCreate: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');

  function submit() {
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreate(trimmed);
    setName('');
    setOpen(false);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    // The picker lives inside the task <form>; Enter here must create the item,
    // not submit the whole task.
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setName('');
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="px-2.5 py-2 border border-dashed border-slate-300 dark:border-slate-600 rounded-xl text-xs text-slate-500 dark:text-slate-400 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-all flex items-center gap-1.5"
      >
        <i className="fa-solid fa-plus text-[10px]" />
        <span className="truncate">{label}</span>
      </button>
    );
  }

  return (
    <div className="sm:col-span-2 flex items-center gap-1.5">
      <input
        autoFocus
        type="text"
        value={name}
        disabled={busy}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={label}
        className="flex-1 min-w-0 px-3 py-2 border border-indigo-300 dark:border-indigo-500/50 dark:bg-slate-900 dark:text-slate-100 rounded-xl focus:ring-2 focus:ring-indigo-500 text-xs outline-none"
      />
      <button
        type="button"
        onClick={submit}
        disabled={busy || !name.trim()}
        className="px-3 py-2 btn-brand disabled:opacity-50 rounded-xl text-xs font-bold transition-all shrink-0"
      >
        {busy ? <i className="fa-solid fa-spinner fa-spin" /> : 'Thêm'}
      </button>
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          setName('');
        }}
        className="px-2 py-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs shrink-0"
      >
        <i className="fa-solid fa-xmark" />
      </button>
    </div>
  );
}

interface ChipItem {
  id: string;
  label: string;
  sublabel?: string;
  color?: string;
  progress?: { held: number; planned: number };
  /** Finished classes sit in their own "Hoàn tất" group, folded away by default. */
  done?: boolean;
}

interface ChipGridProps {
  items: ChipItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Rendered before the items — the "— Không chọn —" chip. */
  leading?: ReactNode;
  /** Rendered after the items — the "+ Thêm" affordance. Hidden while a filter is active so it cannot be mistaken for a match. */
  trailing?: ReactNode;
  /** What is being searched, for the box's placeholder. */
  noun: string;
}

/**
 * One level of the cascade as a scrolling grid of chips. Grows a search box once
 * the level has more chips than fit a glance, so a form with forty classes
 * behaves the same as one with four: pick, don't hunt.
 *
 * Items marked `done` (classes that have run all their sessions) are kept out
 * of the main grid behind a "Hoàn tất" toggle: a teacher piles up finished
 * classes faster than anything else, and they are almost never what a new
 * session is for. A search still finds them, and a finished class that is
 * already picked opens the group so the selection is never hidden.
 */
function ChipGrid({ items, selectedId, onSelect, leading, trailing, noun }: ChipGridProps) {
  const [query, setQuery] = useState('');
  const doneItems = items.filter((i) => i.done);
  const activeItems = items.filter((i) => !i.done);
  const [showDone, setShowDone] = useState(() => doneItems.some((i) => i.id === selectedId));
  const filterable = items.length > FILTER_THRESHOLD;
  const q = query.trim().toLowerCase();
  const filtering = filterable && q !== '';
  const matches = (item: ChipItem) => !filtering || item.label.toLowerCase().includes(q);
  const shownActive = activeItems.filter(matches);
  const shownDone = doneItems.filter(matches);
  const nothingFound = filtering && shownActive.length === 0 && shownDone.length === 0;

  const renderChip = (item: ChipItem) => (
    <Chip
      key={item.id}
      label={item.label}
      sublabel={item.sublabel}
      color={item.color}
      progress={item.progress}
      done={item.done}
      selected={selectedId === item.id}
      onClick={() => onSelect(item.id)}
    />
  );

  return (
    <div className="space-y-2">
      {filterable && (
        <div className="relative">
          <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Enter in a filter box must not submit the task around it.
              if (e.key === 'Enter') e.preventDefault();
              if (e.key === 'Escape') setQuery('');
            }}
            placeholder={`Tìm ${noun} (${items.length})…`}
            className="w-full pl-8 pr-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-slate-100 rounded-xl focus:ring-2 focus:ring-indigo-500 text-xs outline-none"
          />
        </div>
      )}
      <div className="max-h-80 overflow-y-auto -mx-1 px-1 py-1 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {!filtering && leading}
          {shownActive.map(renderChip)}
          {!filtering && trailing}
        </div>

        {doneItems.length > 0 && (!filtering || shownDone.length > 0) && (
          <div className="space-y-2">
            {filtering ? (
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Hoàn tất
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setShowDone((v) => !v)}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl border border-emerald-200/70 dark:border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-500/5 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-colors"
                aria-expanded={showDone}
              >
                <i className="fa-solid fa-flag-checkered" />
                <span className="flex-1 text-left">
                  Hoàn tất{' '}
                  <span className="font-semibold opacity-75">
                    ({doneItems.length} {noun} đã đủ buổi)
                  </span>
                </span>
                <span className="text-[10px] font-semibold">{showDone ? 'Ẩn' : 'Hiển thị'}</span>
                <i className={`fa-solid fa-chevron-down text-[9px] transition-transform ${showDone ? 'rotate-180' : ''}`} />
              </button>
            )}
            {(filtering || showDone) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{shownDone.map(renderChip)}</div>
            )}
          </div>
        )}

        {nothingFound && (
          <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center py-3">
            Không có {noun} nào khớp &quot;{query.trim()}&quot;.
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * One level of the cascade as a card: a header row that always says what is
 * picked there, and — for the one level that is open — the choices below it.
 *
 * The earlier version showed the decided levels as a line of small pills above
 * a grid. It kept the form short but read as decoration: nothing said the
 * pills were buttons, which level was being chosen, or which ones were still
 * empty. A card per level says all three without growing much — closed cards
 * are one line each.
 */
function StepCard({
  step,
  title,
  required,
  value,
  valueSub,
  color,
  open,
  onToggle,
  action,
  children,
}: {
  step: number;
  title: string;
  required?: boolean;
  /** What is picked at this level; undefined while nothing is. */
  value?: string;
  valueSub?: string;
  color?: string;
  open: boolean;
  onToggle: () => void;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const decided = value !== undefined;
  return (
    <div
      className={`rounded-2xl border transition-all ${
        open
          ? 'border-indigo-300 dark:border-indigo-500/50 bg-white dark:bg-slate-900 shadow-sm ring-1 ring-indigo-500/10'
          : 'border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/30 hover:border-slate-300 dark:hover:border-slate-600'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full flex items-center gap-3 px-3 py-2.5 text-left rounded-2xl"
      >
        <span
          className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-[11px] font-extrabold transition-colors ${
            open
              ? 'bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-[0_4px_10px_-4px_rgb(79_70_229/0.8)]'
              : decided
                ? 'text-white'
                : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
          }`}
          style={!open && decided ? { backgroundColor: color ?? '#10b981' } : undefined}
        >
          {!open && decided ? <i className="fa-solid fa-check text-[11px]" /> : step}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {title} {required && <RequiredMark />}
          </span>
          <span
            className={`block truncate leading-snug ${
              decided
                ? 'text-sm font-bold text-slate-800 dark:text-slate-100'
                : 'text-xs font-medium text-slate-400 dark:text-slate-500 italic'
            }`}
          >
            {value ?? (open ? 'Chọn bên dưới…' : 'Chưa chọn')}
            {decided && valueSub && (
              <span className="ml-1.5 text-[10px] font-semibold text-slate-400 dark:text-slate-500">{valueSub}</span>
            )}
          </span>
        </span>
        <span
          className={`shrink-0 flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-lg ${
            open
              ? 'text-slate-500 dark:text-slate-400'
              : 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10'
          }`}
        >
          {open ? 'Thu gọn' : decided ? 'Đổi' : 'Chọn'}
          <i className={`fa-solid fa-chevron-down text-[9px] transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-2 animate-fadeIn">
          {action && <div className="flex items-center justify-end gap-2 -mt-1">{action}</div>}
          {children}
        </div>
      )}
    </div>
  );
}

function ManageLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
    >
      <i className="fa-solid fa-gear text-[9px]" />
      {children}
    </button>
  );
}

/**
 * The three-level cascade a task is filed under: Danh mục → Mục → Mục con.
 *
 * Each level narrows the next. Levels 2 and 3 are optional — a task can sit
 * directly under its danh mục ("đi khám răng") or directly under its mục ("Gym"
 * with no split.)
 *
 * Each level is a card; only one is open at a time. Picking at one level
 * opens the next, and picking a mục con (or "— Không chọn —") closes them all,
 * leaving one-line cards that read as the task's filing.
 */
export function TaxonomyPicker({
  categories,
  jobs,
  activities,
  activityProgress,
  categoryId,
  jobId,
  activityId,
  onChangeCategory,
  onChangeJob,
  onChangeActivity,
  onRequestCreateJob,
  onCreateActivity,
  onOpenCategoryManager,
  onOpenJobManager,
  startCollapsed = false,
}: TaxonomyPickerProps) {
  const [creating, setCreating] = useState(false);
  // A new task opens on the first undecided level; a reopened one closed.
  const [openLevel, setOpenLevel] = useState<Level>(() => (startCollapsed ? null : categoryId ? 2 : 1));
  useEffect(() => {
    setOpenLevel(startCollapsed ? null : categoryId ? 2 : 1);
    // Only the opening state is meant here; the level then follows the clicks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startCollapsed]);

  const selectedCategory = categoryId ? categories.find((c) => c.id === categoryId) : undefined;
  const categoryJobs = categoryId ? jobs.filter((j) => j.categoryId === categoryId && !j.isArchived) : [];
  // A mục whose danh mục was deleted (or which predates the hierarchy) belongs
  // to no branch, so it can never be picked here. Surface it rather than let it
  // silently disappear from the form.
  const orphanJobs = jobs.filter((j) => !j.isArchived && (!j.categoryId || !categories.some((c) => c.id === j.categoryId)));
  const jobActivities = jobId ? activities.filter((a) => a.jobId === jobId && !a.isArchived) : [];
  const selectedJob = jobId ? jobs.find((j) => j.id === jobId) : undefined;
  const selectedActivity = activityId ? activities.find((a) => a.id === activityId) : undefined;

  // Picking at one level opens the next; picking "— Không chọn —" or a mục con
  // settles the filing, and the closed cards alone remain.
  function pickCategory(id: string) {
    onChangeCategory(id);
    setOpenLevel(2);
  }
  function pickJob(id: string | null) {
    onChangeJob(id);
    setOpenLevel(id ? 3 : null);
  }
  function pickActivity(id: string | null) {
    onChangeActivity(id);
    setOpenLevel(null);
  }
  const toggle = (level: 1 | 2 | 3) => setOpenLevel((current) => (current === level ? null : level));

  async function handleCreateActivity(name: string) {
    if (!jobId) return;
    setCreating(true);
    try {
      const created = await onCreateActivity(name, jobId);
      pickActivity(created.id);
    } finally {
      setCreating(false);
    }
  }

  // A level that cannot be opened is skipped: no mục without a danh mục, no
  // mục con without a mục.
  const canOpen = (level: Level) => level === 1 || (level === 2 && !!categoryId) || (level === 3 && !!selectedJob);
  const showing = canOpen(openLevel) ? openLevel : categoryId ? null : 1;

  /** How far each class has got, as the chip shows it — and whether it belongs under "Hoàn tất". */
  function classStatus(id: string): Pick<ChipItem, 'sublabel' | 'progress' | 'done'> {
    const progress = activityProgress?.get(id);
    if (!progress) return {};
    if (progress.scheduled === 0) return { sublabel: 'Chưa xếp buổi' };
    if (progress.isComplete) return { sublabel: `Hoàn tất · ${progress.planned} buổi`, done: true };
    if (progress.planned !== null) {
      return {
        sublabel: `Buổi ${progress.held}/${progress.planned}`,
        progress: { held: progress.held, planned: progress.planned },
      };
    }
    return { sublabel: `Đã học ${progress.held} buổi` };
  }

  const completeCount = jobActivities.filter((a) => activityProgress?.get(a.id)?.isComplete).length;
  const selectedProgress = selectedActivity ? activityProgress?.get(selectedActivity.id) : undefined;

  return (
    <div className="space-y-2">
      <StepCard
        step={1}
        title="Danh mục"
        required
        value={selectedCategory?.name}
        color={selectedCategory ? categoryDotColor(selectedCategory) : undefined}
        open={showing === 1}
        onToggle={() => toggle(1)}
        action={<ManageLink onClick={onOpenCategoryManager}>Quản lý danh mục</ManageLink>}
      >
        {categories.length === 0 ? (
          <p className="text-[11px] text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl px-3 py-4 text-center leading-relaxed">
            Chưa có danh mục nào. Bấm &quot;Quản lý danh mục&quot; để tạo — ví dụ Công việc, Cá nhân, Giải trí.
          </p>
        ) : (
          <ChipGrid
            noun="danh mục"
            items={categories.map((cat) => ({ id: cat.id, label: cat.name, color: categoryDotColor(cat) }))}
            selectedId={categoryId}
            onSelect={pickCategory}
          />
        )}
      </StepCard>

      {categoryId && (
        <StepCard
          step={2}
          title="Mục"
          value={selectedJob?.name ?? (showing === 2 ? undefined : 'Không có mục')}
          valueSub={selectedJob && selectedJob.payModel !== 'none' ? payModelLabel(selectedJob.payModel) : undefined}
          color={selectedJob ? categoryDotColor(selectedJob) : '#94a3b8'}
          open={showing === 2}
          onToggle={() => toggle(2)}
          action={<ManageLink onClick={onOpenJobManager}>Quản lý mục &amp; đơn giá</ManageLink>}
        >
          <ChipGrid
            noun="mục"
            items={categoryJobs.map((job) => ({
              id: job.id,
              label: job.name,
              sublabel: job.payModel === 'none' ? 'Không lương' : payModelLabel(job.payModel),
              color: categoryDotColor(job),
            }))}
            selectedId={jobId}
            onSelect={pickJob}
            leading={<Chip quiet label="— Không chọn —" selected={jobId === null} onClick={() => pickJob(null)} />}
            trailing={
              <button
                type="button"
                onClick={() => onRequestCreateJob(categoryId)}
                className="px-3 py-2.5 border border-dashed border-indigo-300 dark:border-indigo-500/40 rounded-xl text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-all flex items-center gap-1.5"
                title="Mở phần Mục & đơn giá để khai màu và cách tính tiền"
              >
                <i className="fa-solid fa-plus text-[10px]" />
                <span className="truncate">Mục mới…</span>
              </button>
            }
          />
          {categoryJobs.length === 0 && (
            <p className="text-[10px] text-slate-400 dark:text-slate-500 leading-relaxed">
              Danh mục này chưa có mục nào. Ví dụ: Công việc → MindX, VAS · Cá nhân → Gym, Cà phê · Giải trí → Xem
              phim, Chơi game.
            </p>
          )}

          {orphanJobs.length > 0 && (
            <p className="text-[10px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg px-2.5 py-2 leading-relaxed">
              <i className="fa-solid fa-triangle-exclamation mr-1" />
              Có <b>{orphanJobs.length}</b> mục chưa xếp danh mục ({orphanJobs.map((j) => j.name).join(', ')}) nên
              không chọn được ở đây.{' '}
              <button type="button" onClick={onOpenJobManager} className="font-bold underline hover:no-underline">
                Xếp danh mục cho chúng
              </button>
              .
            </p>
          )}
        </StepCard>
      )}

      {selectedJob && (
        <StepCard
          step={3}
          title={`Mục con · ${selectedJob.name}`}
          value={selectedActivity?.name ?? (showing === 3 ? undefined : 'Không có mục con')}
          valueSub={
            selectedProgress?.isComplete
              ? 'Hoàn tất'
              : selectedProgress?.planned
                ? `Buổi ${selectedProgress.held}/${selectedProgress.planned}`
                : undefined
          }
          color={selectedActivity ? categoryDotColor(selectedJob) : '#94a3b8'}
          open={showing === 3}
          onToggle={() => toggle(3)}
          action={
            activityProgress && jobActivities.length > 0 ? (
              <span className="mr-auto text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                <span className="text-indigo-600 dark:text-indigo-400">{jobActivities.length - completeCount} đang học</span>
                {completeCount > 0 && (
                  <>
                    {' · '}
                    <span className="text-emerald-600 dark:text-emerald-400">{completeCount} hoàn tất</span>
                  </>
                )}
              </span>
            ) : undefined
          }
        >
          <ChipGrid
            noun="lớp"
            items={jobActivities.map((activity) => ({
              id: activity.id,
              label: activity.name,
              color: categoryDotColor(selectedJob),
              ...classStatus(activity.id),
            }))}
            selectedId={activityId}
            onSelect={pickActivity}
            leading={
              <Chip quiet label="— Không chọn —" selected={activityId === null} onClick={() => pickActivity(null)} />
            }
            trailing={<InlineCreate label="Mục con mới" busy={creating} onCreate={handleCreateActivity} />}
          />
        </StepCard>
      )}
    </div>
  );
}
