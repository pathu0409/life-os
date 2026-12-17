import { useEffect, useMemo, useRef, useState } from 'react';
import type { ClassSession, ClassTimeline, SessionRef } from '@life-os/core';
import { classSessionLabel, parseLocalDate, VN_WEEKDAY_SHORT } from '@life-os/core';

interface ClassSessionsPanelProps {
  timeline: ClassTimeline;
  /** A number the person typed for the new session, if they chose to — checked against what comes before it. */
  typedNumber: number | null;
  /** Surplus sessions ticked to be dropped once the save lands, as `taskId@dateStr` keys. */
  dropKeys: Set<string>;
  onChangeDropKeys: (next: Set<string>) => void;
  todayStr: string;
  /** Take the full height of the parent and scroll the list inside, instead of capping the list at a fixed height. */
  fill?: boolean;
}

type Filter = 'all' | 'upcoming' | 'surplus';

export function sessionKey(ref: SessionRef): string {
  return `${ref.taskId}@${ref.dateStr}`;
}

/** "T2 06/07" — the same compact form the roster uses. */
function shortDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return `${VN_WEEKDAY_SHORT[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** "Tháng 9/2026" — the separators a long list is read by. */
function monthLabel(dateStr: string): string {
  return `Tháng ${dateStr.slice(5, 7).replace(/^0/, '')}/${dateStr.slice(0, 4)}`;
}

/**
 * The class as one list, with the session being written shown in its place —
 * so "buổi mấy" and "có dư không" are answered before the save, not after.
 *
 * Colours carry the meaning, the same on every row: indigo is the new
 * session, emerald done, struck-through is Nghỉ, and amber is a session past
 * the plan, each with a box to drop it. Ticking one session of a series ticks
 * everything after it in that series, and unticking one unticks everything
 * before it, because a series can only be ended, not have a hole punched in
 * it — the form shows the exact set of sessions the save would remove.
 *
 * A class that has run for a year is a long list, so it is broken by month,
 * opens scrolled to the new session, and can be narrowed to what is still
 * ahead or to the surplus alone.
 */
export function ClassSessionsPanel({
  timeline,
  typedNumber,
  dropKeys,
  onChangeDropKeys,
  todayStr,
  fill = false,
}: ClassSessionsPanelProps) {
  const { sessions, surplus, plannedFinalNumber, previousNumber, candidateNumber, numbered } = timeline;
  const [filter, setFilter] = useState<Filter>('all');
  const listRef = useRef<HTMLDivElement>(null);
  const candidateRef = useRef<HTMLDivElement>(null);

  const candidate = sessions.find((s) => s.isCandidate);
  const running = sessions.filter((s) => s.status !== 'cancelled').length;
  const upcomingCount = sessions.filter((s) => s.dateStr >= todayStr).length;
  const numberTooLow = typedNumber !== null && previousNumber !== null && typedNumber <= previousNumber;
  const chosenCount = surplus.filter((s) => dropKeys.has(sessionKey(s))).length;

  const shown = useMemo(() => {
    if (filter === 'upcoming') return sessions.filter((s) => s.dateStr >= todayStr || s.isCandidate);
    if (filter === 'surplus') return sessions.filter((s) => s.isSurplus || s.isCandidate);
    return sessions;
  }, [sessions, filter, todayStr]);

  // Surplus disappearing (the plan was raised, the rows re-numbered) must not
  // leave the list stuck on an empty view.
  useEffect(() => {
    if (filter === 'surplus' && surplus.length === 0) setFilter('all');
  }, [filter, surplus.length]);

  // The new session is what the person came to see; a class with sixty past
  // sessions would otherwise open on last year's.
  const candidateKey = candidate ? sessionKey(candidate) : '';
  useEffect(() => {
    const list = listRef.current;
    const row = candidateRef.current;
    if (!list || !row) return;
    // The list is the row's offset parent (it is positioned), so offsetTop is already list-relative.
    const top = row.offsetTop - list.clientHeight / 2 + row.clientHeight / 2;
    list.scrollTo({ top: Math.max(0, top) });
  }, [candidateKey, filter, fill]);

  function toggle(session: ClassSession) {
    const key = sessionKey(session);
    const next = new Set(dropKeys);
    const ticking = !next.has(key);
    if (!session.fromSeries) {
      if (ticking) next.add(key);
      else next.delete(key);
    } else {
      // Cascade along the same series so the tick set is always a tail of it.
      const siblings = surplus.filter((s) => s.taskId === session.taskId);
      const index = siblings.findIndex((s) => s.dateStr === session.dateStr);
      for (const [i, s] of siblings.entries()) {
        if (ticking && i >= index) next.add(sessionKey(s));
        if (!ticking && i <= index) next.delete(sessionKey(s));
      }
    }
    onChangeDropKeys(next);
  }

  function dropAll() {
    onChangeDropKeys(new Set(surplus.map(sessionKey)));
  }

  function keepAll() {
    onChangeDropKeys(new Set());
  }

  const filters: { value: Filter; label: string; count: number }[] = [
    { value: 'all', label: 'Tất cả', count: sessions.length },
    { value: 'upcoming', label: 'Sắp tới', count: upcomingCount },
    { value: 'surplus', label: 'Dư', count: surplus.length },
  ];

  return (
    <div
      className={`bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 space-y-2.5 ${
        fill ? 'flex flex-col lg:h-full min-h-0' : ''
      }`}
    >
      <div className="flex items-baseline justify-between gap-2 shrink-0">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Danh sách buổi của lớp</span>
        <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
          {running} buổi{plannedFinalNumber !== null ? ` · kế hoạch đến buổi ${plannedFinalNumber}` : ''}
        </span>
      </div>

      {/* Where the new session lands, and whether a typed number can stand. */}
      {candidate && (
        <p
          className={`text-[11px] leading-relaxed font-semibold shrink-0 ${
            numberTooLow ? 'text-rose-600 dark:text-rose-400' : 'text-indigo-700 dark:text-indigo-300'
          }`}
        >
          {numberTooLow ? (
            <>
              <i className="fa-solid fa-circle-exclamation mr-1" />
              Buổi ngay trước là <b>buổi {previousNumber}</b> — số của buổi này phải từ{' '}
              <b>{(previousNumber ?? 0) + 1}</b> trở lên.
            </>
          ) : candidate.status === 'cancelled' ? (
            'Buổi này đang đánh Nghỉ nên không nhận số.'
          ) : (
            <>
              <i className="fa-solid fa-arrow-turn-down mr-1 rotate-90" />
              Buổi này sẽ là <b>{classSessionLabel({ number: candidateNumber }, plannedFinalNumber) ?? '—'}</b>
              {previousNumber !== null ? ` (sau buổi ${previousNumber})` : ' (đầu tiên của lớp)'}
              {!numbered ? ' — lớp chưa bật đánh số nên số chỉ dùng để đếm.' : ''}
            </>
          )}
        </p>
      )}

      {surplus.length > 0 && (
        <div className="rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-3 py-2 space-y-1.5 shrink-0">
          <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 leading-relaxed">
            <i className="fa-solid fa-triangle-exclamation mr-1" />
            Lớp sẽ có <b>{surplus.length} buổi dư</b> so với kế hoạch (đến buổi {plannedFinalNumber}). Tích vào buổi muốn bỏ —
            hoặc để nguyên nếu lớp thật sự học thêm.
          </p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={dropAll}
              disabled={chosenCount === surplus.length}
              className="px-2.5 py-1 rounded-md btn-warn disabled:opacity-50 text-[11px] font-bold transition-colors"
            >
              Bỏ cả {surplus.length} buổi dư
            </button>
            <button
              type="button"
              onClick={keepAll}
              disabled={chosenCount === 0}
              className="px-2.5 py-1 rounded-md border border-amber-300 dark:border-amber-500/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/20 disabled:opacity-50 text-[11px] font-bold transition-colors"
            >
              Giữ tất cả
            </button>
            {chosenCount > 0 && (
              <span className="self-center text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                sẽ bỏ {chosenCount}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Narrowing only pays off once the list is longer than the box. */}
      {sessions.length > 8 && (
        <div className="flex gap-1 seg-track p-0.5 bg-slate-200/60 dark:bg-slate-900/60 rounded-lg shrink-0">
          {filters.map((option) => (
            <button
              key={option.value}
              type="button"
              disabled={option.value === 'surplus' && option.count === 0}
              onClick={() => setFilter(option.value)}
              className={`flex-1 py-1 rounded-md text-[10px] font-bold transition-all tabular-nums disabled:opacity-40 ${
                filter === option.value
                  ? 'seg-on bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300'
                  : option.value === 'surplus' && option.count > 0
                    ? 'text-amber-700 dark:text-amber-400 hover:text-amber-800'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              {option.label} <span className="opacity-70">{option.count}</span>
            </button>
          ))}
        </div>
      )}

      <div
        ref={listRef}
        className={`overflow-y-auto -mx-1 px-1 space-y-0.5 relative ${
          // Stacked under a narrow viewport the column no longer bounds it, so the list caps itself again.
          fill ? 'flex-1 min-h-0 max-h-[320px] lg:max-h-none' : 'max-h-[220px]'
        }`}
      >
        {shown.map((session, index) => {
          const key = sessionKey(session);
          const cancelled = session.status === 'cancelled';
          const covered = cancelled && session.covered;
          const done = session.status === 'done';
          const dropped = session.isSurplus && dropKeys.has(key);
          const label = classSessionLabel(session, plannedFinalNumber);
          const previous = index > 0 ? shown[index - 1] : null;
          const newMonth = previous === null || previous.dateStr.slice(0, 7) !== session.dateStr.slice(0, 7);
          return (
            <div key={key} ref={session.isCandidate ? candidateRef : undefined}>
              {newMonth && (
                <div className="sticky top-0 z-[1] -mx-1 px-3 py-1 bg-slate-50/95 dark:bg-slate-800/95 backdrop-blur-sm text-[9px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {monthLabel(session.dateStr)}
                </div>
              )}
              <div
                className={`flex items-center gap-2 px-2 py-1 rounded-lg text-[11px] ${
                  session.isCandidate
                    ? 'bg-indigo-50 dark:bg-indigo-500/10 ring-1 ring-indigo-300 dark:ring-indigo-500/40'
                    : session.isSurplus
                      ? dropped
                        ? 'bg-rose-50 dark:bg-rose-500/10'
                        : 'bg-amber-50 dark:bg-amber-500/10'
                      : ''
                } ${cancelled ? 'opacity-55' : ''}`}
              >
                {session.isSurplus ? (
                  <input
                    type="checkbox"
                    checked={dropped}
                    onChange={() => toggle(session)}
                    title={session.fromSeries ? 'Bỏ từ buổi này trở đi (cắt chuỗi)' : 'Bỏ buổi này'}
                    className="w-3.5 h-3.5 rounded text-rose-600 focus:ring-rose-500 border-slate-300 dark:border-slate-600 dark:bg-slate-900 shrink-0"
                  />
                ) : (
                  <span
                    className={`w-3.5 h-3.5 shrink-0 flex items-center justify-center text-[9px] ${
                      done ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-600'
                    }`}
                  >
                    <i className={`fa-solid ${done ? 'fa-circle-check' : session.isCandidate ? 'fa-plus' : 'fa-circle'}`} />
                  </span>
                )}
                <span
                  className={`font-bold tabular-nums w-[64px] shrink-0 ${
                    cancelled || dropped ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {shortDate(session.dateStr)}
                </span>
                <span className="text-slate-400 dark:text-slate-500 tabular-nums w-[74px] shrink-0">
                  {session.startTime}–{session.endTime}
                </span>
                <span
                  className={`flex-1 min-w-0 truncate font-semibold ${
                    cancelled
                      ? 'text-slate-400'
                      : session.isSurplus
                        ? dropped
                          ? 'text-rose-600 dark:text-rose-400 line-through'
                          : 'text-amber-700 dark:text-amber-400'
                        : session.isCandidate
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {cancelled ? (covered ? `${label ?? 'Nghỉ'} · GV khác dạy` : 'Nghỉ') : (label ?? '')}
                  {session.isSurplus && !cancelled ? (dropped ? ' · sẽ bỏ' : ' · dư') : ''}
                  {session.isCandidate ? ' · mới' : ''}
                  {!session.isCandidate && !session.fromSeries ? ' · lẻ' : ''}
                </span>
                {!session.isCandidate && session.dateStr < todayStr && session.status === 'upcoming' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" title="Đã qua nhưng chưa đánh dấu" />
                )}
              </div>
            </div>
          );
        })}
        {shown.length === 0 && (
          <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center py-4">Không có buổi nào trong mục này.</p>
        )}
      </div>
    </div>
  );
}
