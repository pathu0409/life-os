import type { Job, JobActivity } from '@life-os/core';
import { computeTaskEarning, suggestPeriodCount } from '@life-os/core';
import { RequiredMark } from '../ui/RequiredMark';
import { formatVnd, formatVndInput, parseVndInput } from '../../lib/money';
import { payModelUnit } from '../../lib/payModels';

interface WorkAssignmentFieldsProps {
  job: Job;
  activity: JobActivity | undefined;
  periodCount: number | null;
  earningOverride: number | null;
  isMakeup: boolean;
  startTime: string;
  endTime: string;
  onChangePeriodCount: (value: number | null) => void;
  onChangeEarningOverride: (value: number | null) => void;
  onChangeIsMakeup: (value: boolean) => void;
}

/**
 * The pay half of the task form — shown only once the picked mục turns out to
 * be paid work. Which mục and class this is belongs to `TaxonomyPicker`; what
 * lands here is only what can differ for this one session: period count, a
 * fixed amount, and whether it is a make-up. A live total sits at the bottom so
 * the pay is verifiable before saving rather than only in reports.
 */
export function WorkAssignmentFields({
  job,
  activity,
  periodCount,
  earningOverride,
  isMakeup,
  startTime,
  endTime,
  onChangePeriodCount,
  onChangeEarningOverride,
  onChangeIsMakeup,
}: WorkAssignmentFieldsProps) {
  const earning = computeTaskEarning(
    { startTime, endTime, periodCount, earningOverride, isMakeup },
    job,
    activity
  );
  const suggestedPeriods = suggestPeriodCount({ startTime, endTime }, job.periodMinutes ?? null);
  // A salaried job is paid per month, so this session has no amount of its own.
  const isSalaried = job.payModel === 'monthly';
  const makeupDiscounted = isMakeup && job.makeupRatePercent !== null;

  return (
    <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-3">
      {isSalaried ? (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 leading-relaxed">
          <i className="fa-solid fa-circle-info text-slate-400 mr-1" />
          &quot;{job.name}&quot; trả lương theo tháng — buổi này chỉ ghi vào lịch làm việc, tiền đã được tính ở mức
          tháng.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {job.payModel === 'per_period' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Số tiết
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={periodCount ?? ''}
                placeholder={String(activity?.periodCount ?? suggestedPeriods)}
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value);
                  onChangePeriodCount(e.target.value.trim() && parsed >= 0 ? parsed : null);
                }}
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
              />
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                Trống ={' '}
                {activity?.periodCount !== null && activity?.periodCount !== undefined ? 'theo mục con' : 'tự tính'}{' '}
                ({activity?.periodCount ?? suggestedPeriods} tiết)
              </p>
            </div>
          )}

          <div className={job.payModel === 'per_period' ? '' : 'col-span-2'}>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
              {job.payModel === 'manual' ? (
                <>
                  Thu nhập buổi này <RequiredMark />
                </>
              ) : (
                'Tiền riêng buổi này'
              )}
            </label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                value={formatVndInput(earningOverride)}
                placeholder={job.payModel === 'manual' ? 'Ví dụ: 450.000' : 'Trống = tính tự động'}
                onChange={(e) => onChangeEarningOverride(parseVndInput(e.target.value))}
                className="w-full px-3 py-2 pr-7 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 dark:text-slate-500 font-semibold">
                ₫
              </span>
            </div>
          </div>
        </div>
      )}

      <label className="flex items-center space-x-2.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={isMakeup}
          onChange={(e) => onChangeIsMakeup(e.target.checked)}
          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-600 dark:bg-slate-900"
        />
        <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">Buổi dạy bù / phát sinh</span>
      </label>

      {!isSalaried && (
        <div
          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border ${
            earning > 0
              ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
              : 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30'
          }`}
        >
          <span
            className={`text-[11px] font-semibold ${
              earning > 0 ? 'text-emerald-800 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'
            }`}
          >
            <i className="fa-solid fa-coins mr-1.5" />
            {earning > 0 ? 'Thu nhập buổi này' : 'Chưa tính được tiền'}
            {makeupDiscounted && earning > 0 && (
              <span className="font-normal opacity-80"> · bù {job.makeupRatePercent}%</span>
            )}
          </span>
          <span
            className={`text-sm font-extrabold tabular-nums ${
              earning > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {earning > 0
              ? formatVnd(earning)
              : job.payModel === 'manual'
                ? 'Cần nhập số tiền'
                : `Cần đặt đơn giá${payModelUnit(job.payModel)}`}
          </span>
        </div>
      )}
    </div>
  );
}
