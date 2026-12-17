import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Job, TimesheetGrouping, TimesheetRow } from '@life-os/core';
import {
  addDays,
  buildClassNumbering,
  buildTimesheet,
  diffInDays,
  formatDateYYYYMMDD,
  formatTimesheetHours,
  getMonday,
  parseLocalDate,
  TIMESHEET_NO_ACTIVITY,
  timesheetActivityKey,
  timesheetStatusLabel,
  timesheetToCsv,
} from '@life-os/core';
import { useAuthStore, useCategoryStore, useJobStore, useTaskStore } from '../../lib/stores';
import { useToastStore } from '../../lib/toastStore';
import { formatVnd } from '../../lib/money';
import { payModelLabel, payModelUnit } from '../../lib/payModels';
import { categoryDotColor } from '../../lib/categoryColor';
import { copyPngToClipboard, downloadPng, imageFileName } from '../../lib/captureImage';
import { renderTimesheetPng } from './renderTimesheet';
import { useMinuteTick } from '../../lib/useMinuteTick';
import { DateField } from '../ui/DateField';

type Preset = 'this-week' | 'last-week' | 'this-month' | 'last-month' | 'custom';

const PRESETS: { key: Exclude<Preset, 'custom'>; label: string }[] = [
  { key: 'this-week', label: 'Tuần này' },
  { key: 'last-week', label: 'Tuần trước' },
  { key: 'this-month', label: 'Tháng này' },
  { key: 'last-month', label: 'Tháng trước' },
];

const GROUPINGS: { key: TimesheetGrouping; label: string; icon: string }[] = [
  { key: 'session', label: 'Theo buổi', icon: 'fa-list-ol' },
  { key: 'week', label: 'Theo tuần', icon: 'fa-calendar-week' },
  { key: 'month', label: 'Theo tháng', icon: 'fa-calendar' },
];

const fmt = (d: Date) => formatDateYYYYMMDD(d);

/** A stretch still running stops at today: the sheet lists what has happened, not what is booked. */
function upToToday(start: Date, end: Date): { from: string; to: string } {
  const today = fmt(new Date());
  const from = fmt(start);
  const to = fmt(end);
  return { from, to: from <= today && today < to ? today : to };
}

function presetRange(preset: Exclude<Preset, 'custom'>, weekStartsOn: 0 | 1): { from: string; to: string } {
  const today = new Date();
  if (preset === 'this-week' || preset === 'last-week') {
    const start = addDays(getMonday(today, weekStartsOn), preset === 'last-week' ? -7 : 0);
    return upToToday(start, addDays(start, 6));
  }
  const month = today.getMonth() + (preset === 'last-month' ? -1 : 0);
  return upToToday(new Date(today.getFullYear(), month, 1), new Date(today.getFullYear(), month + 1, 0));
}

/**
 * Moves the range one step back or forward: a month stays a whole month and a
 * week a whole week (also when it was cut at today), anything else moves by its
 * own length.
 */
function shiftRange(from: string, to: string, direction: 1 | -1, weekStartsOn: 0 | 1): { from: string; to: string } {
  const start = parseLocalDate(from);
  const end = parseLocalDate(to);
  const cutAtToday = to === fmt(new Date());
  const span = diffInDays(from, to) + 1;
  const wholeMonth =
    start.getDate() === 1 &&
    (cutAtToday || addDays(end, 1).getDate() === 1) &&
    start.getMonth() === end.getMonth() &&
    start.getFullYear() === end.getFullYear();
  const wholeWeek =
    fmt(getMonday(start, weekStartsOn)) === from && (span === 7 || (cutAtToday && span < 7));
  if (wholeWeek) {
    const s = addDays(start, direction * 7);
    return upToToday(s, addDays(s, 6));
  }
  if (wholeMonth) {
    const s = new Date(start.getFullYear(), start.getMonth() + direction, 1);
    return upToToday(s, new Date(s.getFullYear(), s.getMonth() + 1, 0));
  }
  return { from: fmt(addDays(start, direction * span)), to: fmt(addDays(end, direction * span)) };
}

function displayDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

/** Jobs that earn sort first: a timesheet is mostly asked of paid work. */
function sortJobs(jobs: Job[]): Job[] {
  return [...jobs]
    .filter((j) => !j.isArchived)
    .sort((a, b) => Number(a.payModel === 'none') - Number(b.payModel === 'none') || a.name.localeCompare(b.name, 'vi'));
}

/**
 * Bảng công: every session of one mục over a chosen stretch, with its time
 * slot, hours and pay — grouped by buổi, tuần or tháng — ready to hand in as a
 * CSV or a picture.
 */
export function TimesheetPage() {
  const user = useAuthStore((s) => s.user);
  const weekStartsOn: 0 | 1 = user?.user_metadata?.week_starts_on === 0 ? 0 : 1;
  const tasks = useTaskStore((s) => s.tasks);
  const loadTasks = useTaskStore((s) => s.load);
  const jobs = useJobStore((s) => s.jobs);
  const activities = useJobStore((s) => s.activities);
  const loadJobs = useJobStore((s) => s.load);
  const categories = useCategoryStore((s) => s.categories);
  const showToast = useToastStore((s) => s.show);
  const tick = useMinuteTick();

  // The page can be opened before the calendar ever was.
  useEffect(() => {
    if (!user) return;
    loadJobs(user.id);
    loadTasks(user.id);
  }, [user, loadJobs, loadTasks]);

  const jobOptions = useMemo(() => sortJobs(jobs), [jobs]);
  const [jobId, setJobId] = useState<string>('');
  const job = jobOptions.find((j) => j.id === jobId) ?? jobOptions[0];

  const [preset, setPreset] = useState<Preset>('this-month');
  const [range, setRange] = useState(() => presetRange('this-month', weekStartsOn));
  const [grouping, setGrouping] = useState<TimesheetGrouping>('session');
  const [showActivity, setShowActivity] = useState(true);
  const [showCancelled, setShowCancelled] = useState(false);
  // Off by default: a sheet handed in lists sessions that were taught — the
  // status is for checking, not for the copy that goes out.
  const [showStatus, setShowStatus] = useState(false);
  const [showSession, setShowSession] = useState(true);
  /** Mục con left out of the sheet; empty = all of them. Reset whenever the mục changes. */
  const [hiddenActivities, setHiddenActivities] = useState<Set<string>>(new Set());
  useEffect(() => setHiddenActivities(new Set()), [job?.id]);

  // A preset follows the calendar: a page left open past midnight moves "Đến ngày" on.
  useEffect(() => {
    if (preset === 'custom') return;
    setRange((r) => {
      const next = presetRange(preset, weekStartsOn);
      return next.from === r.from && next.to === r.to ? r : next;
    });
  }, [tick, preset, weekStartsOn]);

  const sessionNumbers = useMemo(() => buildClassNumbering(tasks), [tasks]);
  const rangeValid = diffInDays(range.from, range.to) >= 0;

  // Every mục con that has a session in the range, with how many — the
  // filter chips. Counted off the unfiltered sheet so a hidden class still
  // shows what it would add.
  const fullSheet = useMemo(() => {
    void tick; // "đã dạy" follows the clock
    if (!job) return null;
    return buildTimesheet(tasks, job, activities, range.from, range.to, {
      includeCancelled: showCancelled,
      sessionNumbers,
    });
  }, [tasks, job, activities, range, showCancelled, sessionNumbers, tick]);

  const activityChips = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const row of fullSheet?.rows ?? []) {
      const key = timesheetActivityKey(row.activityId);
      const entry = counts.get(key) ?? { name: row.activityName || 'Không có mục con', count: 0 };
      entry.count += 1;
      counts.set(key, entry);
    }
    return [...counts.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [fullSheet]);

  const sheet = useMemo(() => {
    void tick;
    if (!job) return null;
    const keys =
      hiddenActivities.size > 0
        ? new Set(activityChips.map((c) => c.key).filter((k) => !hiddenActivities.has(k)))
        : null;
    return buildTimesheet(tasks, job, activities, range.from, range.to, {
      activityKeys: keys,
      includeCancelled: showCancelled,
      grouping,
      weekStartsOn,
      sessionNumbers,
    });
  }, [tasks, job, activities, range, hiddenActivities, activityChips, showCancelled, grouping, weekStartsOn, sessionNumbers, tick]);

  const showPeriods = job?.payModel === 'per_period';
  // "Buổi x/N" only exists for a class that numbers its sessions (or a make-up).
  // With none in the range the column would be an empty strip, so it is not
  // offered at all rather than left as a hole.
  const hasSessionInfo = sheet?.rows.some((r) => r.sessionLabel !== null || r.isMakeup) ?? false;
  const sessionCol = showSession && hasSessionInfo;
  const paid = job !== undefined && job.payModel !== 'none';
  const category = job ? categories.find((c) => c.id === job.categoryId) : undefined;
  const rangeLabel = `${displayDate(range.from)} – ${displayDate(range.to)}`;
  const sheetTitle = job ? `Bảng công ${job.name} · ${rangeLabel}` : 'Bảng công';
  const accent = job ? categoryDotColor(job) : '#4f46e5';
  const rateText =
    job && paid && job.rateAmount !== null
      ? `${payModelLabel(job.payModel)}: ${formatVnd(job.rateAmount)}${payModelUnit(job.payModel) ? ` ${payModelUnit(job.payModel)}` : ''}`
      : '';

  function choosePreset(next: Exclude<Preset, 'custom'>) {
    setPreset(next);
    setRange(presetRange(next, weekStartsOn));
  }
  function setFrom(from: string) {
    setPreset('custom');
    setRange((r) => ({ from, to: diffInDays(from, r.to) < 0 ? from : r.to }));
  }
  function setTo(to: string) {
    setPreset('custom');
    setRange((r) => ({ from: r.from, to }));
  }
  function step(direction: 1 | -1) {
    setPreset('custom');
    setRange((r) => shiftRange(r.from, r.to, direction, weekStartsOn));
  }
  function toggleActivity(key: string) {
    setHiddenActivities((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      // Hiding every class leaves an empty sheet that looks broken; treat it as "all".
      return next.size >= activityChips.length ? new Set() : next;
    });
  }

  function handleExportCsv() {
    if (!sheet || !job) return;
    const csv = timesheetToCsv(sheet, { title: sheetTitle, showActivity, showPeriods, showStatus, showSession: sessionCol });
    const bom = String.fromCharCode(0xfeff); // lets Excel read the Vietnamese correctly
    const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${imageFileName(`${job.name} ${range.from} ${range.to}`, 'bang-cong').replace(/\.png$/, '')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã xuất file CSV — mở được bằng Excel / Google Sheets.', 'emerald');
  }

  const [capturing, setCapturing] = useState<'copy' | 'save' | null>(null);
  async function handleImage(kind: 'copy' | 'save') {
    if (!sheet || !job || capturing) return;
    setCapturing(kind);
    try {
      // Painted straight onto a canvas, so it is as sharp as the screen and
      // exactly as wide as the columns shown.
      const shaded = new Set([...weekBand].filter(([, on]) => on).map(([key]) => key));
      const blob = await renderTimesheetPng({
        sheet,
        jobName: job.name,
        accent,
        rangeLabel,
        rateText,
        paid,
        showActivity,
        showPeriods,
        showSession: sessionCol,
        showStatus,
        shaded,
      });
      if (kind === 'copy') {
        await copyPngToClipboard(blob);
        showToast('Đã chép ảnh bảng công.', 'emerald');
      } else {
        const fileName = imageFileName(`${job.name} ${range.from} ${range.to}`, 'bang-cong');
        downloadPng(blob, fileName);
        showToast(`Đã lưu ${fileName}.`, 'emerald');
      }
    } catch (err) {
      showToast(`${kind === 'copy' ? 'Chép ảnh thất bại — thử Lưu ảnh' : 'Lưu ảnh thất bại'}: ${(err as Error).message}`, 'rose');
    } finally {
      setCapturing(null);
    }
  }

  const columnCount = 5 + (showActivity ? 1 : 0) + (showPeriods ? 1 : 0) + (sessionCol ? 1 : 0) + (showStatus ? 1 : 0);

  // Every row knows which week it falls in, so weeks alternate shading in
  // any grouping — a month of sessions reads as blocks, not one long list.
  const weekBand = useMemo(() => {
    const band = new Map<string, boolean>();
    let last = '';
    let odd = true;
    for (const row of sheet?.rows ?? []) {
      const week = fmt(getMonday(parseLocalDate(row.dateStr), weekStartsOn));
      if (week !== last) {
        odd = !odd;
        last = week;
      }
      band.set(`${row.taskId}@${row.dateStr}`, odd);
    }
    return band;
  }, [sheet, weekStartsOn]);

  return (
    <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {jobOptions.length === 0 ? (
        <div className="text-center py-14 text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
          <i className="fa-solid fa-file-invoice-dollar text-3xl opacity-50 block mb-2" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Chưa có mục nào</p>
          <p className="text-xs mt-1">Tạo mục (MindX, IT, Grab…) trong Mục &amp; đơn giá trước.</p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start">
          {/*
            Filter panel down the left, the sheet on the right. On wide screens
            the panel stays put while a long sheet scrolls past it.
          */}
          <section className="surface-1 rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
            <div className="space-y-4 p-4">
              <FilterGroup label="Mục">
                <div className="flex flex-wrap gap-1.5">
                  {jobOptions.map((j) => {
                    const selected = j.id === job?.id;
                    const color = categoryDotColor(j);
                    return (
                      <button
                        key={j.id}
                        type="button"
                        onClick={() => setJobId(j.id)}
                        aria-pressed={selected}
                        style={
                          selected
                            ? { borderColor: color, backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)` }
                            : undefined
                        }
                        className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold leading-none transition-all ${
                          selected
                            ? 'text-slate-900 dark:text-slate-50 shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10'
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                        {j.name}
                        {j.payModel === 'none' && (
                          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">(không lương)</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </FilterGroup>

              <FilterGroup label="Gom theo">
                <div className="flex w-full rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100/70 dark:bg-slate-800/50">
                  {GROUPINGS.map((g) => (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => setGrouping(g.key)}
                      aria-pressed={grouping === g.key}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 h-7 px-2 rounded-md text-xs font-bold leading-none transition-all ${
                        grouping === g.key
                          ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-sm ring-1 ring-indigo-200/70 dark:ring-indigo-500/30'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <i className={`fa-solid ${g.icon} text-[10px]`} />
                      {g.label}
                    </button>
                  ))}
                </div>
              </FilterGroup>

              <FilterGroup label="Khoảng thời gian">
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-1.5">
                    {PRESETS.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => choosePreset(p.key)}
                        aria-pressed={preset === p.key}
                        className={`h-8 px-3 rounded-lg text-xs font-bold border leading-none transition-all ${
                          preset === p.key
                            ? 'bg-gradient-to-br from-indigo-500 to-indigo-700 border-indigo-600 text-white shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-300 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/10'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <div>
                    <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">Từ ngày</span>
                    <DateField value={range.from} onChange={setFrom} />
                  </div>
                  <div>
                    <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">Đến ngày</span>
                    <DateField value={range.to} onChange={setTo} min={range.from} />
                  </div>
                  <div className="flex gap-2">
                    <StepButton direction={-1} onClick={() => step(-1)} />
                    <StepButton direction={1} onClick={() => step(1)} />
                  </div>
                </div>
              </FilterGroup>
            </div>

            <div className="space-y-4 p-4">
              <FilterGroup label="Hiển thị">
                <div className="flex flex-col gap-2">
                  <Toggle checked={showActivity} onChange={setShowActivity} label="Cột Mục con" />
                  <Toggle
                    checked={showSession && hasSessionInfo}
                    onChange={setShowSession}
                    label="Cột Buổi (x/N)"
                    disabled={!hasSessionInfo}
                    hint="Lớp chưa đánh số buổi"
                  />
                  <Toggle checked={showStatus} onChange={setShowStatus} label="Cột Trạng thái" />
                  <Toggle checked={showCancelled} onChange={setShowCancelled} label="Buổi nghỉ (0đ)" />
                </div>
              </FilterGroup>

              <FilterGroup
                label="Mục con trong bảng"
                action={
                  hiddenActivities.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setHiddenActivities(new Set())}
                      className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Hiện tất cả
                    </button>
                  )
                }
              >
                {activityChips.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">Không có buổi nào trong khoảng này.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {activityChips.map((chip) => {
                      const on = !hiddenActivities.has(chip.key);
                      return (
                        <button
                          key={chip.key}
                          type="button"
                          onClick={() => toggleActivity(chip.key)}
                          aria-pressed={on}
                          disabled={activityChips.length === 1}
                          className={`inline-flex items-center gap-1.5 h-7 px-2 rounded-md border text-[11px] font-semibold leading-none transition-all disabled:cursor-default ${
                            on
                              ? 'border-indigo-200 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-800 dark:text-indigo-200'
                              : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 line-through'
                          }`}
                        >
                          <i className={`fa-solid ${on ? 'fa-eye' : 'fa-eye-slash'} text-[9px]`} />
                          {chip.key === TIMESHEET_NO_ACTIVITY ? <i>{chip.name}</i> : chip.name}
                          <span className="tabular-nums px-1 rounded bg-white/70 dark:bg-slate-900/50 text-[10px]">{chip.count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </FilterGroup>

              <FilterGroup label="Xuất">
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    disabled={!sheet || sheet.rows.length === 0}
                    className="h-9 px-3 rounded-lg btn-brand text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <i className="fa-solid fa-file-csv" /> Xuất Excel (CSV)
                  </button>
                  <div className="flex gap-2">
                    <GhostButton
                      icon={capturing === 'save' ? 'fa-spinner fa-spin' : 'fa-download'}
                      label="Lưu ảnh"
                      disabled={!sheet || capturing !== null}
                      onClick={() => void handleImage('save')}
                    />
                    <GhostButton
                      icon={capturing === 'copy' ? 'fa-spinner fa-spin' : 'fa-copy'}
                      label="Chép ảnh"
                      disabled={!sheet || capturing !== null}
                      onClick={() => void handleImage('copy')}
                    />
                  </div>
                </div>
              </FilterGroup>
            </div>
          </section>

          {/* The sheet — what the picture is taken of */}
          {job && sheet && (
            <div className="min-w-0 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="bg-white dark:bg-slate-900 p-5">
                {/*
                  Title and metrics share one bar with a single background, set
                  directly on top of the table: the totals read as the head of
                  this sheet, not as cards floating above it.
                */}
                <div
                  className="flex flex-wrap items-center justify-between gap-4 rounded-t-xl border border-b-0 border-slate-200 dark:border-slate-700 px-4 py-3"
                  style={{ backgroundColor: `color-mix(in srgb, ${accent} 7%, transparent)` }}
                >
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-600 dark:text-slate-300">
                      Bảng công
                    </p>
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-50 flex items-center gap-2 leading-tight">
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: accent }} />
                      {job.name}
                      {category && <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">· {category.name}</span>}
                    </h3>
                    <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {rangeLabel}
                      {rateText && ` · ${rateText}`}
                    </p>
                  </div>
                  <div className="flex items-stretch divide-x divide-slate-300/70 dark:divide-slate-600/70">
                    <Metric label="Số buổi" value={String(sheet.sessionCount)} />
                    <Metric label="Tổng giờ" value={formatTimesheetHours(sheet.minutes)} />
                    <Metric label="Tổng tiền" value={paid ? formatVnd(sheet.amount) : '—'} color={paid ? accent : undefined} big />
                  </div>
                </div>

                {sheet.rows.length === 0 ? (
                  <p className="text-center text-sm text-slate-500 dark:text-slate-400 py-10 border border-slate-200 dark:border-slate-700 rounded-b-xl">
                    {rangeValid ? 'Không có buổi nào của mục này trong khoảng đã chọn.' : 'Ngày bắt đầu phải trước ngày kết thúc.'}
                  </p>
                ) : (
                  <div className="border border-slate-200 dark:border-slate-700 rounded-b-xl overflow-hidden">
                    <table className="w-full text-xs border-collapse whitespace-nowrap">
                      <thead>
                        <tr className="text-[10px] uppercase tracking-wider font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                          <th className="py-2.5 pl-3 pr-2 text-left w-8">#</th>
                          <th className="py-2.5 px-3 text-left">Ngày</th>
                          {showActivity && <th className="py-2.5 px-3 text-left">Mục con</th>}
                          <th className="py-2.5 px-3 text-left">Mốc giờ</th>
                          <th className="py-2.5 px-3 text-right">Số giờ</th>
                          {showPeriods && <th className="py-2.5 px-3 text-right">Số tiết</th>}
                          {sessionCol && <th className="py-2.5 px-3 text-left">Buổi</th>}
                          {showStatus && <th className="py-2.5 px-3 text-left">Trạng thái</th>}
                          <th className="py-2.5 pl-2 pr-3 text-right">Tiền</th>
                        </tr>
                      </thead>
                      {(() => {
                        let index = 0;
                        return sheet.groups.map((group) => (
                          <tbody key={group.key}>
                            {group.label && (
                              <tr className="bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700">
                                <td colSpan={columnCount} className="py-2 px-3">
                                  <div className="flex items-center justify-between gap-3 text-[11px] font-bold">
                                    <span className="text-slate-800 dark:text-slate-100">{group.label}</span>
                                    <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                                      {group.sessionCount} buổi · {formatTimesheetHours(group.minutes)}
                                      {paid && (
                                        <span className="ml-2 text-indigo-700 dark:text-indigo-300">{formatVnd(group.amount)}</span>
                                      )}
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            )}
                            {group.rows.map((row, i) => {
                              index += 1;
                              const prev = group.rows[i - 1];
                              const key = `${row.taskId}@${row.dateStr}`;
                              return (
                                <SheetRow
                                  key={key}
                                  index={index}
                                  row={row}
                                  shaded={weekBand.get(key) ?? false}
                                  weekStart={
                                    prev !== undefined &&
                                    weekBand.get(`${prev.taskId}@${prev.dateStr}`) !== weekBand.get(key)
                                  }
                                  showStatus={showStatus}
                                  showSession={sessionCol}
                                  showActivity={showActivity}
                                  showPeriods={showPeriods}
                                  paid={paid}
                                />
                              );
                            })}
                          </tbody>
                        ));
                      })()}
                      <tfoot>
                        {sheet.salaryAmount > 0 && (
                          <tr className="border-t border-slate-200 dark:border-slate-700">
                            <td colSpan={columnCount - 1} className="py-2 px-3 text-slate-700 dark:text-slate-300">
                              Lương tháng (chia đều theo ngày trong khoảng)
                            </td>
                            <td className="py-2 pl-2 pr-3 text-right font-semibold tabular-nums">{formatVnd(sheet.salaryAmount)}</td>
                          </tr>
                        )}
                      </tfoot>
                    </table>
                  </div>
                )}

                {paid && sheet.rows.length > 0 && (
                  <p className="mt-3 text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      Đã dạy: <b className="text-emerald-700 dark:text-emerald-400">{formatVnd(sheet.doneAmount + sheet.salaryAmount)}</b>
                    </span>
                    {sheet.cancelledCount > 0 && <span>{sheet.cancelledCount} buổi nghỉ không tính tiền</span>}
                    {sheet.unpricedCount > 0 && (
                      <span className="text-amber-700 dark:text-amber-400">
                        <i className="fa-solid fa-triangle-exclamation mr-1" />
                        {sheet.unpricedCount} buổi chưa nhập tiền
                      </span>
                    )}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
}

/** A filter section: its label sits tight on its controls (4px), with an optional action on the right. */
function FilterGroup({
  label,
  action,
  children,
}: {
  label: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex items-center justify-between gap-2 min-h-[16px]">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">{label}</span>
        {action}
      </div>
      {children}
    </div>
  );
}

function StepButton({ direction, onClick }: { direction: 1 | -1; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex-1 h-8 inline-flex items-center justify-center gap-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50/60 dark:hover:bg-indigo-500/10 transition-colors"
    >
      <i className={`fa-solid ${direction < 0 ? 'fa-chevron-left' : 'fa-chevron-right order-last'} text-[10px]`} />
      {direction < 0 ? 'Khoảng trước' : 'Khoảng sau'}
    </button>
  );
}

/** Secondary action: thin border, transparent fill, a clear tint on hover — visibly a button, never louder than the primary. */
function GhostButton({
  icon,
  label,
  disabled,
  onClick,
}: {
  icon: string;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex-1 h-9 px-3 rounded-lg border border-indigo-300 dark:border-indigo-500/50 bg-transparent text-xs font-bold text-indigo-700 dark:text-indigo-300 inline-flex items-center justify-center gap-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:border-indigo-400 active:bg-indigo-100 dark:active:bg-indigo-500/25 transition-colors disabled:opacity-50 disabled:hover:bg-transparent"
    >
      <i className={`fa-solid ${icon}`} /> {label}
    </button>
  );
}

function Metric({ label, value, color, big }: { label: string; value: string; color?: string; big?: boolean }) {
  return (
    <div className="px-4 first:pl-0 last:pr-0 text-right whitespace-nowrap flex flex-col justify-between gap-0.5">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">{label}</p>
      <p
        className={`tabular-nums font-extrabold leading-tight ${big ? 'text-2xl text-slate-900 dark:!text-indigo-200' : 'text-lg text-slate-900 dark:text-slate-50'}`}
        style={big && color ? { color: `color-mix(in srgb, ${color} 80%, black)` } : undefined}
      >
        {value}
      </p>
    </div>
  );
}

function SheetRow({
  index,
  row,
  shaded,
  weekStart,
  showStatus,
  showSession,
  showActivity,
  showPeriods,
  paid,
}: {
  index: number;
  row: TimesheetRow;
  /** Alternate weeks get a tinted background so each week reads as a block. */
  shaded: boolean;
  /** First row of a new week inside the same group — drawn with a firmer top rule. */
  weekStart: boolean;
  showStatus: boolean;
  showSession: boolean;
  showActivity: boolean;
  showPeriods: boolean;
  paid: boolean;
}) {
  const cancelled = row.status === 'cancelled';
  const statusClass =
    row.status === 'done'
      ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10'
      : cancelled
        ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10'
        : 'text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800';
  return (
    <tr
      className={`border-b border-slate-100 dark:border-slate-800 ${
        shaded ? 'bg-indigo-50/70 dark:bg-indigo-500/[0.07]' : 'bg-white dark:bg-slate-900'
      } ${weekStart ? 'border-t-2 border-t-indigo-200 dark:border-t-indigo-500/40' : ''} ${
        cancelled ? 'text-slate-400 dark:text-slate-500 line-through decoration-slate-300' : 'text-slate-700 dark:text-slate-200'
      }`}
    >
      <td className="py-2 pl-3 pr-2 text-slate-500 dark:text-slate-400 tabular-nums">{index}</td>
      <td className="py-2 px-3 whitespace-nowrap tabular-nums">
        <span className="inline-block w-6 font-bold text-slate-600 dark:text-slate-300">{row.weekday}</span>
        {displayDate(row.dateStr)}
      </td>
      {showActivity && <td className="py-2 px-3 font-semibold">{row.activityName || <i className="text-slate-400">—</i>}</td>}
      <td className="py-2 px-3 whitespace-nowrap tabular-nums">
        {row.startTime} – {row.endTime}
      </td>
      <td className="py-2 px-3 text-right tabular-nums">{formatTimesheetHours(row.minutes)}</td>
      {showPeriods && <td className="py-2 px-3 text-right tabular-nums">{row.periods ?? ''}</td>}
      {showSession && (
        <td className="py-2 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
          {row.sessionLabel ?? ''}
          {row.isMakeup && (
            <span className="ml-1 text-[9px] font-black uppercase px-1 py-px rounded bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 no-underline">
              Bù
            </span>
          )}
        </td>
      )}
      {showStatus && (
        <td className="py-2 px-3">
          <span className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded-md no-underline ${statusClass}`}>
            {timesheetStatusLabel(row.status)}
          </span>
        </td>
      )}
      <td className="py-2 pl-2 pr-3 text-right tabular-nums font-semibold whitespace-nowrap">
        {!paid ? '—' : row.unpriced ? <span className="text-amber-600 dark:text-amber-400 font-medium">Chưa nhập</span> : formatVnd(row.amount)}
      </td>
    </tr>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
  /** Why the switch is unavailable, shown beside it while disabled. */
  hint?: string;
}) {
  return (
    <label
      className={`flex items-center gap-2 select-none text-xs font-semibold ${
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
      } text-slate-600 dark:text-slate-300`}
      title={disabled ? hint : undefined}
    >
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative w-9 h-5 rounded-full transition-colors disabled:cursor-not-allowed ${
          checked ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-600'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-4' : ''
          }`}
        />
      </button>
      {label}
      {disabled && hint && <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">· {hint}</span>}
    </label>
  );
}
