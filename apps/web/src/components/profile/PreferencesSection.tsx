import { useState } from 'react';
import { useAuthStore } from '../../lib/stores';
import { useToastStore } from '../../lib/toastStore';
import { applyTheme, type ThemePreference } from '../../lib/theme';
import { isNotificationSupported, requestNotificationPermission } from '../../lib/notifications';

const THEME_OPTIONS: { key: ThemePreference; label: string; icon: string }[] = [
  { key: 'light', label: 'Sáng', icon: 'fa-sun' },
  { key: 'dark', label: 'Tối', icon: 'fa-moon' },
  { key: 'system', label: 'Hệ thống', icon: 'fa-desktop' },
];

export function PreferencesSection() {
  const user = useAuthStore((s) => s.user);
  const updatePreferences = useAuthStore((s) => s.updatePreferences);
  const showToast = useToastStore((s) => s.show);
  const [saving, setSaving] = useState(false);
  const [notifBusy, setNotifBusy] = useState(false);

  const weekStartsOn: 0 | 1 = user?.user_metadata?.week_starts_on === 0 ? 0 : 1;
  const themePref: ThemePreference = (user?.user_metadata?.theme as ThemePreference | undefined) ?? 'system';
  const notificationsEnabled = user?.user_metadata?.notifications_enabled === true;

  async function handleWeekStartChange(next: 0 | 1) {
    if (next === weekStartsOn) return;
    setSaving(true);
    try {
      await updatePreferences({ week_starts_on: next });
      showToast('Đã lưu tuỳ chọn.', 'emerald');
    } finally {
      setSaving(false);
    }
  }

  async function handleThemeChange(next: ThemePreference) {
    if (next === themePref) return;
    applyTheme(next); // instant feedback
    await updatePreferences({ theme: next });
  }

  async function handleToggleNotifications() {
    if (notificationsEnabled) {
      setNotifBusy(true);
      try {
        await updatePreferences({ notifications_enabled: false });
      } finally {
        setNotifBusy(false);
      }
      return;
    }
    if (!isNotificationSupported()) {
      showToast('Trình duyệt này không hỗ trợ thông báo.', 'rose');
      return;
    }
    setNotifBusy(true);
    try {
      const permission = await requestNotificationPermission();
      if (permission !== 'granted') {
        showToast('Cần cho phép thông báo trong trình duyệt để bật tính năng này.', 'rose');
        return;
      }
      await updatePreferences({ notifications_enabled: true });
      showToast('Đã bật nhắc việc — hoạt động khi tab này đang mở.', 'emerald');
    } finally {
      setNotifBusy(false);
    }
  }

  return (
    <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 surface-2 space-y-5">
      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
        <i className="fa-solid fa-sliders text-indigo-500" />
        <span>Tuỳ chọn cá nhân hoá</span>
      </h3>

      <div>
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
          Tuần bắt đầu từ
        </label>
        <div className="flex seg-track bg-slate-100 dark:bg-slate-800 p-1 rounded-xl w-fit">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleWeekStartChange(1)}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all disabled:opacity-60 ${
              weekStartsOn === 1
                ? 'seg-on bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Thứ Hai
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleWeekStartChange(0)}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all disabled:opacity-60 ${
              weekStartsOn === 0
                ? 'seg-on bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Chủ Nhật
          </button>
        </div>
        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-2">Áp dụng cho lịch tuần và báo cáo phân tích.</p>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">Giao diện</label>
        <div className="flex seg-track bg-slate-100 dark:bg-slate-800 p-1 rounded-xl w-fit">
          {THEME_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => handleThemeChange(opt.key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                themePref === opt.key
                  ? 'seg-on bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <i className={`fa-solid ${opt.icon}`} />
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 pt-1">
        <div className="min-w-0">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
            Nhắc việc trên trình duyệt
          </label>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            Báo trước 10 phút khi task sắp bắt đầu — chỉ hoạt động khi tab này đang mở.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={notificationsEnabled}
          disabled={notifBusy}
          onClick={handleToggleNotifications}
          className={`relative w-11 h-6 rounded-full shrink-0 transition-colors disabled:opacity-60 ${
            notificationsEnabled ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-700'
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
              notificationsEnabled ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
    </div>
  );
}
