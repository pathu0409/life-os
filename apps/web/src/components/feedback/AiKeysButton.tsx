import { useCallback, useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { addAiKey, keyState, listAiKeys, looksLikeGeminiKey, removeAiKey, resetAiKey, type AiKey } from '../../lib/aiKeys';
import { useToastStore } from '../../lib/toastStore';

const untilText = (iso: string) => {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? time : `${time} ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`;
};

/** "Khóa AI": the teacher adds Gemini keys here and sees which ones are full, so nobody has to touch Supabase secrets. */
export function AiKeysButton() {
  const showToast = useToastStore((s) => s.show);
  const [keys, setKeys] = useState<AiKey[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      setKeys(await listAiKeys());
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void reload();
    window.addEventListener('focus', reload);
    return () => window.removeEventListener('focus', reload);
  }, [reload]);

  const states = (keys ?? []).map((k) => keyState(k));
  const usable = states.filter((s) => s === 'ok').length;
  const total = states.length;
  const tone =
    loadError || total === 0 || usable === 0
      ? 'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300'
      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200';

  async function run(action: () => Promise<void>, done?: string) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      if (done) showToast(done, 'emerald', 'fa-solid fa-circle-check');
      await reload();
    } catch (e) {
      showToast((e as Error).message, 'rose', 'fa-solid fa-triangle-exclamation');
    } finally {
      setBusy(false);
    }
  }

  const trimmed = value.trim();
  const canAdd = trimmed.length > 0 && !busy;

  async function add() {
    if (!looksLikeGeminiKey(trimmed) && !window.confirm('Khóa này trông không giống khóa Gemini (thường bắt đầu bằng “AIza”). Vẫn thêm?')) return;
    await run(async () => {
      await addAiKey(label, trimmed);
      setValue('');
      setLabel('');
    }, 'Đã thêm khóa.');
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          void reload();
        }}
        title="Quản lý khóa API Gemini dùng để tạo nhận xét"
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border-2 hover:brightness-95 ${tone}`}
      >
        <i className="fa-solid fa-key text-[11px]" />
        Khóa AI
        <span className="tabular-nums">{keys === null ? '…' : total === 0 ? 'chưa có' : `${usable}/${total}`}</span>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        maxWidthClass="max-w-xl"
        header={
          <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-700">
            <i className="fa-solid fa-key text-indigo-500" />
            <h3 className="flex-1 text-base font-bold text-slate-900 dark:text-slate-100">Khóa AI (Gemini)</h3>
            <button type="button" onClick={() => setOpen(false)} aria-label="Đóng" className="w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
              <i className="fa-solid fa-xmark" />
            </button>
          </div>
        }
      >
        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Khi một khóa hết hạn mức miễn phí, app tự chuyển sang khóa kế tiếp theo thứ tự bên dưới và ghi lại khóa nào đang hết. Khóa chỉ được lưu trên máy chủ của bạn, không hiển thị lại sau khi thêm.
          </p>

          {loadError && <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">{loadError}</p>}

          {keys && keys.length === 0 && !loadError && (
            <p className="rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-600 px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Chưa có khóa nào. Thêm khóa đầu tiên bên dưới.
            </p>
          )}

          <ul className="space-y-2">
            {(keys ?? []).map((k, i) => {
              const st = keyState(k);
              return (
                <li key={k.id} className="rounded-xl border-2 border-slate-300 dark:border-slate-600 px-3.5 py-3 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">#{i + 1}</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100 break-all">{k.label || 'Khóa Gemini'}</span>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">AIza…{k.hint}</span>
                    <span
                      className={`ml-auto px-2 py-0.5 rounded-md text-[11px] font-bold ${
                        st === 'ok'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : st === 'full'
                            ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300'
                      }`}
                    >
                      {st === 'ok' ? 'Dùng được' : st === 'full' ? `Hết hạn mức · dùng lại lúc ${untilText(k.exhaustedUntil!)}` : 'Không hợp lệ'}
                    </span>
                  </div>
                  {st !== 'ok' && k.lastError && <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{k.lastError}</p>}
                  {st === 'ok' && k.lastUsedAt && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Dùng gần nhất lúc {untilText(k.lastUsedAt)}</p>
                  )}
                  <div className="flex gap-2 pt-0.5">
                    {st !== 'ok' && st !== 'invalid' && (
                      <button type="button" disabled={busy} onClick={() => run(() => resetAiKey(k.id), 'Đã đặt khóa về “Dùng được”.')} className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300 hover:underline">
                        Thử dùng lại ngay
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Xóa khóa …${k.hint}? Khóa vẫn còn trong tài khoản Google của bạn.`)) void run(() => removeAiKey(k.id), 'Đã xóa khóa.');
                      }}
                      className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline ml-auto"
                    >
                      Xóa
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (canAdd) void add();
            }}
            className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border-2 border-slate-300 dark:border-slate-600 p-3.5 space-y-2.5"
          >
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Thêm khóa mới</p>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Tên gợi nhớ (tùy chọn), ví dụ: Gmail phụ 2"
              maxLength={60}
              className="w-full px-3 py-2 border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 dark:text-slate-100 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Dán khóa API (AIza…)"
              type="password"
              autoComplete="off"
              spellCheck={false}
              className="w-full px-3 py-2 border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 dark:text-slate-100 rounded-lg text-sm font-mono outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={!canAdd} className="px-4 py-2 rounded-lg text-xs font-bold btn-brand disabled:opacity-50 disabled:cursor-not-allowed">
                <i className="fa-solid fa-plus text-[11px] mr-1.5" />
                Thêm khóa
              </button>
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300 hover:underline">
                Lấy khóa ở Google AI Studio <i className="fa-solid fa-arrow-up-right-from-square text-[9px]" />
              </a>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Mẹo: mỗi khóa tạo trong một dự án Google khác nhau (“Create API key in new project”) thì mới có hạn mức riêng.
            </p>
          </form>
        </div>
      </Modal>
    </>
  );
}
