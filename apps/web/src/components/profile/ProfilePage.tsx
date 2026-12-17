import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { deleteAvatar, uploadAvatar } from '@life-os/core';
import { useAuthStore } from '../../lib/stores';
import { useToastStore } from '../../lib/toastStore';
import { supabase } from '../../lib/supabase';
import { Avatar } from '../ui/Avatar';
import { ColorSwatchPicker } from '../ui/ColorSwatchPicker';
import { PreferencesSection } from './PreferencesSection';

const MAX_AVATAR_BYTES = 3 * 1024 * 1024;

function formatJoinedDate(iso: string | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function ProfilePage() {
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const updatePassword = useAuthStore((s) => s.updatePassword);
  const updatePreferences = useAuthStore((s) => s.updatePreferences);
  const showToast = useToastStore((s) => s.show);

  const [changingPassword, setChangingPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const avatarPath = user?.user_metadata?.avatar_path as string | undefined;
  const avatarColor = (user?.user_metadata?.avatar_color as string | undefined) ?? null;

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 6) {
      setPasswordError('Mật khẩu cần tối thiểu 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Hai mật khẩu không khớp.');
      return;
    }
    setSaving(true);
    try {
      await updatePassword(newPassword);
      showToast('Đã đổi mật khẩu thành công.', 'emerald');
      setChangingPassword(false);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAvatarFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    if (!file.type.startsWith('image/')) {
      showToast('Vui lòng chọn một tệp hình ảnh.', 'rose');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      showToast('Ảnh tối đa 3MB.', 'rose');
      return;
    }
    setAvatarBusy(true);
    try {
      const path = await uploadAvatar(supabase, user.id, file, file.type);
      const nextVersion = ((user.user_metadata?.avatar_version as number | undefined) ?? 0) + 1;
      await updatePreferences({ avatar_path: path, avatar_version: nextVersion });
      showToast('Đã cập nhật ảnh đại diện.', 'emerald');
    } catch (err) {
      showToast((err as Error).message, 'rose');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleRemoveAvatar() {
    if (!user) return;
    setAvatarBusy(true);
    try {
      await deleteAvatar(supabase, user.id);
      await updatePreferences({ avatar_path: null });
      showToast('Đã xoá ảnh đại diện.', 'rose');
    } catch (err) {
      showToast((err as Error).message, 'rose');
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleAvatarColorChange(hex: string) {
    await updatePreferences({ avatar_color: hex });
  }

  return (
    <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">

      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 surface-2 space-y-5">
        <div className="flex items-center space-x-4">
          <div className="relative shrink-0">
            <Avatar user={user} sizeClass="w-16 h-16" textSizeClass="text-2xl" />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={avatarBusy}
              className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full btn-brand flex items-center justify-center shadow-md border-2 border-white dark:border-slate-900 transition-all disabled:opacity-60"
              title="Đổi ảnh đại diện"
            >
              <i className="fa-solid fa-camera text-[10px]" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={handleAvatarFileChange}
            />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">{user?.email}</h2>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              Thành viên từ {formatJoinedDate(user?.created_at)}
            </p>
            {avatarPath && (
              <button
                type="button"
                onClick={handleRemoveAvatar}
                disabled={avatarBusy}
                className="text-[11px] text-rose-500 hover:text-rose-700 font-semibold mt-1.5 disabled:opacity-60"
              >
                Xoá ảnh đại diện
              </button>
            )}
          </div>
        </div>

        {!avatarPath && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <p className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-2">
              Chưa có ảnh — chọn màu cho vòng tròn chữ cái
            </p>
            <ColorSwatchPicker presetKey={null} customColor={avatarColor} onSelectPreset={() => {}} onSelectCustom={handleAvatarColorChange} />
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 surface-2 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
            <i className="fa-solid fa-lock text-indigo-500" />
            <span>Mật khẩu</span>
          </h3>
          {!changingPassword && (
            <button
              type="button"
              onClick={() => setChangingPassword(true)}
              className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-bold transition-colors"
            >
              Đổi mật khẩu
            </button>
          )}
        </div>

        {changingPassword && (
          <form onSubmit={handleChangePassword} className="space-y-3 animate-fadeIn">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Mật khẩu mới
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Nhập lại mật khẩu mới
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all"
              />
            </div>
            {passwordError && <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{passwordError}</p>}
            <div className="flex items-center justify-end space-x-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setChangingPassword(false);
                  setPasswordError(null);
                  setNewPassword('');
                  setConfirmPassword('');
                }}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-xs font-bold transition-all"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 btn-brand disabled:opacity-60 rounded-lg text-xs font-bold transition-all"
              >
                Lưu mật khẩu
              </button>
            </div>
          </form>
        )}
      </div>

      <PreferencesSection />

      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 surface-2 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Đăng xuất</h3>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Kết thúc phiên đăng nhập trên thiết bị này.</p>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="px-4 py-2 bg-rose-50 dark:bg-rose-500/10 border border-rose-100 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 rounded-xl text-sm font-semibold transition-all"
        >
          <i className="fa-solid fa-arrow-right-from-bracket mr-1.5" />
          Đăng xuất
        </button>
      </div>
    </main>
  );
}
