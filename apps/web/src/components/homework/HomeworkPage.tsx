import { useEffect, useMemo, useRef, useState } from 'react';
import type { HomeworkBook, JobActivity } from '@life-os/core';
import {
  classProgress,
  formatDateYYYYMMDD,
  HOMEWORK_STATUS_LABEL,
  HOMEWORK_STATUSES,
  homeworkCellCount,
  homeworkNumbers,
  homeworkOpenUpTo,
  setHomeworkDisabled,
  setHomeworkStatus,
  submittedCount,
  tallyHomework,
} from '@life-os/core';
import { copyPngToClipboard, downloadPng, imageFileName } from '../../lib/captureImage';
import { useJobStore, useTaskStore } from '../../lib/stores';
import { useToastStore } from '../../lib/toastStore';
import { AssignPanel } from './AssignPanel';
import { CellPicker } from './CellPicker';
import { renderHomeworkReportPng } from './renderHomeworkReport';
import { RateValue } from './ProgressBadge';
import { RosterPanel } from './RosterPanel';
import { STATUS_STYLE } from './statusStyle';

export function MigrationNotice() {
  return (
    <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-4 flex gap-3">
      <i className="fa-solid fa-database text-rose-500 dark:text-rose-400 mt-0.5" />
      <div className="min-w-0 text-xs text-rose-900 dark:text-rose-200 space-y-1.5 leading-relaxed">
        <p className="font-bold">Cơ sở dữ liệu chưa có cột cho bài tập — mọi thay đổi sẽ không được lưu.</p>
        <p>
          Mở Supabase → SQL Editor và chạy file <b>supabase/migrations/0011_class_homework.sql</b>, rồi tải lại trang.
        </p>
        <pre className="bg-white/70 dark:bg-slate-900/60 rounded-lg p-2.5 overflow-x-auto text-[10px] font-mono">
          {"alter table public.job_activities\n  add column if not exists homework jsonb not null default '{}'::jsonb;"}
        </pre>
      </div>
    </div>
  );
}

/**
 * One class's homework, in three views of the same record. It edits a local
 * copy and saves behind it, so a click answers at once; saves are serialised,
 * and one that lands while another is in flight is folded into a single
 * follow-up write of the newest state.
 */
export function HomeworkBoard({
  activity,
  userId,
  view,
  onOpenRoster,
}: {
  activity: JobActivity;
  userId: string;
  /** `grid` is the marking grid; `setup` is the roster and the homeworks. The hub's tabs pick between them. */
  view: 'grid' | 'setup';
  onOpenRoster: () => void;
}) {
  const saveActivity = useJobStore((s) => s.saveActivity);
  const activities = useJobStore((s) => s.activities);
  const showToast = useToastStore((s) => s.show);
  const tasks = useTaskStore((s) => s.tasks);
  const tasksLoading = useTaskStore((s) => s.loading);
  const jobs = useJobStore((s) => s.jobs);

  const [book, setBook] = useState<HomeworkBook>(activity.homework);
  const [exporting, setExporting] = useState<'copy' | 'save' | null>(null);
  const latest = useRef(book);
  const saving = useRef(false);
  const dirty = useRef(false);

  async function flush() {
    if (saving.current) {
      dirty.current = true;
      return;
    }
    saving.current = true;
    try {
      do {
        dirty.current = false;
        await saveActivity(userId, {
          id: activity.id,
          jobId: activity.jobId,
          name: activity.name,
          rateAmount: activity.rateAmount,
          periodCount: activity.periodCount,
          checklist: activity.checklist,
          isArchived: activity.isArchived,
          homework: latest.current,
        });
      } while (dirty.current);
    } catch {
      showToast('Không lưu được, thử lại nhé.', 'rose');
    } finally {
      saving.current = false;
    }
  }

  function commit(next: HomeworkBook) {
    latest.current = next;
    setBook(next);
    void flush();
  }

  // Homework N goes with session N: it opens once the class has held that session.
  const today = formatDateYYYYMMDD(new Date());
  const progress = useMemo(
    () => classProgress(tasks, { jobId: activity.jobId, activityId: activity.id }, today),
    [tasks, activity.jobId, activity.id, today]
  );
  const scheduled = progress.scheduled > 0;
  const held = scheduled ? progress.held : null;
  // While the sessions are still loading nothing is open, rather than flashing open and locking a moment later.
  const openUpTo = tasksLoading && !scheduled ? 0 : homeworkOpenUpTo(held);
  const jobName = jobs.find((j) => j.id === activity.jobId)?.name;
  const reportTitle = jobName ? `${jobName} · ${activity.name}` : activity.name;

  // The picture is painted straight onto a canvas (see `renderHomeworkReport`)
  // — sharper than photographing a DOM sheet.
  useEffect(() => {
    if (!exporting) return;
    let alive = true;
    void (async () => {
      try {
        const blob = await renderHomeworkReportPng({
          book: latest.current,
          title: reportTitle,
          upTo: openUpTo,
          held,
          dateLabel: new Date().toLocaleDateString('vi-VN'),
        });
        if (!alive) return;
        if (exporting === 'copy') {
          await copyPngToClipboard(blob);
          showToast('Đã chép ảnh — dán thẳng vào Zalo, Messenger để gửi phụ huynh.', 'emerald');
        } else {
          const fileName = imageFileName(activity.name, 'bai-tap');
          downloadPng(blob, fileName);
          showToast(`Đã lưu ${fileName}.`, 'emerald');
        }
      } catch (err) {
        showToast(
          `${exporting === 'copy' ? 'Chép ảnh thất bại — thử nút Lưu ảnh' : 'Lưu ảnh thất bại'}: ${(err as Error).message}`,
          'rose'
        );
      } finally {
        if (alive) setExporting(null);
      }
    })();
    return () => {
      alive = false;
    };
    // Only a new export request should repaint; the inputs are read as they are at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exporting]);

  return (
    <div className="space-y-4">
      {view === 'grid' && (
        <GradeGrid
          book={book}
          commit={commit}
          onOpenTab={onOpenRoster}
          openUpTo={openUpTo}
          held={held}
          planned={progress.planned}
          exporting={exporting}
          onExport={setExporting}
        />
      )}
      {view === 'setup' && (
        <div className="grid gap-4 xl:grid-cols-2 items-start">
          <RosterPanel
            book={book}
            commit={commit}
            onToast={showToast}
            classes={activities}
            activityId={activity.id}
            openUpTo={openUpTo}
          />
          <AssignPanel book={book} commit={commit} onError={(m) => showToast(m, 'rose')} openUpTo={openUpTo} />
        </div>
      )}

    </div>
  );
}

/**
 * The marking grid: students down, assigned homeworks across. Homework N waits
 * for session N — columns the class has not reached are shown but locked.
 */
function GradeGrid({
  book,
  commit,
  onOpenTab,
  openUpTo,
  held,
  planned,
  exporting,
  onExport,
}: {
  book: HomeworkBook;
  commit: (next: HomeworkBook) => void;
  onOpenTab: () => void;
  openUpTo: number;
  held: number | null;
  planned: number | null;
  exporting: 'copy' | 'save' | null;
  onExport: (kind: 'copy' | 'save') => void;
}) {
  const numbers = homeworkNumbers(book);
  const openCount = homeworkNumbers(book, openUpTo).length;
  const total = tallyHomework(book, undefined, openUpTo);
  const cells = homeworkCellCount(book, openUpTo);
  const canExport = book.students.length > 0 && openCount > 0 && !exporting;

  if (book.disabled) {
    return (
      <div className="text-center py-14 text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
        <i className="fa-solid fa-book-open-reader text-3xl opacity-50 block mb-2" />
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Lớp này không có bài tập về nhà</p>
        <p className="text-xs mt-1">Dữ liệu đã chấm trước đó (nếu có) vẫn được giữ.</p>
        <button
          type="button"
          onClick={() => commit(setHomeworkDisabled(book, false))}
          className="mt-3 btn-brand px-4 py-2 rounded-lg text-xs font-bold"
        >
          Bật lại bài tập
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">
          {numbers.length} bài · {book.students.length} học viên
        </span>
        {HOMEWORK_STATUSES.map((status) => (
          <span key={status} className={`px-2 py-1 rounded-md border text-[11px] font-bold tabular-nums ${STATUS_STYLE[status]}`}>
            {HOMEWORK_STATUS_LABEL[status]} {total[status]}
          </span>
        ))}
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            disabled={!canExport}
            onClick={() => onExport('copy')}
            title={
              openCount === 0
                ? 'Lớp chưa tới buổi nào để chép'
                : `Chép ảnh bài 1–${Math.max(...homeworkNumbers(book, openUpTo))} để gửi phụ huynh`
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold btn-brand disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <i className={`fa-solid ${exporting === 'copy' ? 'fa-spinner fa-spin' : 'fa-copy'} text-[11px]`} />
            Chép ảnh
          </button>
          <button
            type="button"
            disabled={!canExport}
            onClick={() => onExport('save')}
            title="Lưu ảnh về máy"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <i className={`fa-solid ${exporting === 'save' ? 'fa-spinner fa-spin' : 'fa-download'} text-[11px]`} />
            Lưu ảnh
          </button>
        </div>
      </div>

      <p className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
        <i className={`fa-solid ${held === null ? 'fa-calendar-xmark' : 'fa-calendar-check'} text-slate-400`} />
        {held === null
          ? 'Lớp chưa có lịch dạy nên chưa khoá bài nào — tạo lịch để bài tự mở theo từng buổi.'
          : `Đã dạy ${held}${planned !== null ? `/${planned}` : ''} buổi — bài tập mở dần theo từng buổi đã học.`}
      </p>

      {book.students.length === 0 ? (
        <div className="text-center py-14 text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl">
          <i className="fa-solid fa-users text-3xl opacity-50 block mb-2" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Lớp chưa có học viên</p>
          <button
            type="button"
            onClick={() => onOpenTab()}
            className="mt-3 btn-brand px-4 py-2 rounded-lg text-xs font-bold"
          >
            Thêm học viên
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.08),0_6px_16px_-4px_rgba(15,23,42,0.08)] overflow-x-auto">
          <table className="border-separate border-spacing-x-2 border-spacing-y-1.5 min-w-full">
            <thead>
              <tr>
                <th className="sticky left-0 z-[1] bg-white dark:bg-slate-900 min-w-[150px] text-left text-[10px] font-bold uppercase tracking-wide text-slate-400 px-3 pt-3">
                  Học viên
                </th>
                {numbers.map((n) => {
                  const locked = n > openUpTo;
                  return (
                    <th
                      key={n}
                      className={`min-w-[132px] rounded-md px-2 py-2 text-sm font-semibold ${
                        locked
                          ? 'bg-slate-50 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      Bài {n}
                      <span className="block text-[10px] font-semibold">
                        {locked ? (
                          <>
                            <i className="fa-solid fa-lock text-[8px] mr-1" />
                            Chưa tới buổi {n}
                          </>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500">Buổi {n}</span>
                        )}
                      </span>
                    </th>
                  );
                })}
                <th className="min-w-[84px] text-[10px] font-bold uppercase tracking-wide text-slate-400 pt-3">Tiến độ</th>
              </tr>
            </thead>
            <tbody>
              {book.students.map((student) => {
                const tally = tallyHomework(book, student.id, openUpTo);
                return (
                  <tr key={student.id}>
                    <td className="sticky left-0 z-[1] bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                      {student.name}
                    </td>
                    {numbers.map((n) => (
                      <td key={n} className="text-center">
                        <CellPicker
                          book={book}
                          studentId={student.id}
                          studentName={student.name}
                          number={n}
                          locked={n > openUpTo}
                          onSet={(part, status) => commit(setHomeworkStatus(book, student.id, n, status, part))}
                        />
                      </td>
                    ))}
                    <td className="text-center">
                      <RateValue done={submittedCount(tally)} total={cells} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
