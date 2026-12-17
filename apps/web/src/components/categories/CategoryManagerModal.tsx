import { useEffect, useState, type FormEvent } from 'react';
import type { Category, CategoryInput, ColorPresetKey } from '@life-os/core';
import { isValidHex } from '@life-os/core';
import { Modal } from '../ui/Modal';
import { ColorSwatchPicker } from '../ui/ColorSwatchPicker';
import { RequiredMark } from '../ui/RequiredMark';
import { DEFAULT_CUSTOM_COLOR, SYSTEM_CATEGORY_IDS } from '../../lib/constants';
import { categoryDotColor } from '../../lib/categoryColor';

interface CategoryManagerModalProps {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  onSave: (input: CategoryInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

type ColorMode = 'preset' | 'custom';

export function CategoryManagerModal({ open, onClose, categories, onSave, onDelete }: CategoryManagerModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [colorMode, setColorMode] = useState<ColorMode>('preset');
  const [colorPreset, setColorPreset] = useState<ColorPresetKey>('emerald');
  const [customColor, setCustomColor] = useState(DEFAULT_CUSTOM_COLOR);
  const [goalHours, setGoalHours] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) resetForm();
  }, [open]);

  function resetForm() {
    setEditingId(null);
    setName('');
    setColorMode('preset');
    setColorPreset('emerald');
    setCustomColor(DEFAULT_CUSTOM_COLOR);
    setGoalHours('');
  }

  function startEdit(cat: Category) {
    setEditingId(cat.id);
    setName(cat.name);
    if (cat.customColor) {
      setColorMode('custom');
      setCustomColor(cat.customColor);
    } else {
      setColorMode('preset');
      setColorPreset(cat.colorPreset ?? 'emerald');
    }
    setGoalHours(cat.weeklyGoalMinutes ? String(cat.weeklyGoalMinutes / 60) : '');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    if (colorMode === 'custom' && !isValidHex(customColor)) return;
    const parsedGoalHours = parseFloat(goalHours);
    setSaving(true);
    try {
      await onSave({
        id: editingId ?? `cat_${Date.now()}`,
        name: trimmed,
        colorPreset: colorMode === 'preset' ? colorPreset : null,
        customColor: colorMode === 'custom' ? customColor : null,
        weeklyGoalMinutes: goalHours.trim() && parsedGoalHours > 0 ? Math.round(parsedGoalHours * 60) : null,
      });
      resetForm();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-xl"
      zIndexClass="z-40"
      header={
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-900 text-white px-5 sm:px-6 py-4 flex items-center justify-between shrink-0 shadow-[inset_0_-1px_0_0_rgb(255_255_255/0.12)]">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <i className="fa-solid fa-gears text-indigo-400" />
            <span>Cấu Hình &amp; Quản Lý Danh Mục</span>
          </h3>
          <button type="button" onClick={onClose} aria-label="Đóng" className="text-slate-400 hover:text-white transition-all text-xl">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-800">
        <div className="p-6 space-y-4">
          <h4 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
            Danh mục hiện tại
          </h4>
          <div className="space-y-2 overflow-y-auto max-h-[320px] pr-1">
            {categories.map((cat) => {
              const isSystem = SYSTEM_CATEGORY_IDS.includes(cat.id);
              return (
                <div
                  key={cat.id}
                  className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-xl hover:bg-slate-100/50 dark:hover:bg-slate-800 transition-colors"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: categoryDotColor(cat) }}
                    />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">{cat.name}</span>
                    {cat.weeklyGoalMinutes && (
                      <span className="text-[9px] text-slate-400 dark:text-slate-500 font-medium shrink-0">
                        · {(cat.weeklyGoalMinutes / 60).toFixed(1)}h/tuần
                      </span>
                    )}
                  </div>
                  <div className="flex items-center space-x-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(cat)}
                      className="p-1 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors text-xs"
                      title="Sửa tên & màu"
                    >
                      <i className="fa-solid fa-pen-to-square" />
                    </button>
                    {!isSystem && (
                      <button
                        type="button"
                        onClick={() => onDelete(cat.id)}
                        className="p-1 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded text-rose-500 hover:text-rose-700 dark:hover:text-rose-400 transition-colors text-xs"
                        title="Xóa danh mục này"
                      >
                        <i className="fa-solid fa-trash-can" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-6 bg-slate-50/55 dark:bg-slate-800/30 space-y-4">
          <h4 className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
            {editingId ? 'Chỉnh sửa danh mục' : 'Thêm danh mục mới'}
          </h4>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Tên danh mục <RequiredMark />
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ví dụ: Thiết kế, Giải trí…"
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1.5">
                Màu sắc đặc trưng <RequiredMark />
              </label>
              <ColorSwatchPicker
                presetKey={colorMode === 'preset' ? colorPreset : null}
                customColor={colorMode === 'custom' ? customColor : null}
                onSelectPreset={(key) => {
                  setColorMode('preset');
                  setColorPreset(key);
                }}
                onSelectCustom={(hex) => {
                  setColorMode('custom');
                  setCustomColor(hex);
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Mục tiêu giờ / tuần <span className="normal-case font-medium text-slate-400">(tuỳ chọn)</span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={goalHours}
                  onChange={(e) => setGoalHours(e.target.value)}
                  placeholder="Ví dụ: 10"
                  className="w-full px-3 py-2 pr-10 border border-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm outline-none transition-all"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 dark:text-slate-500 font-semibold">
                  giờ
                </span>
              </div>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                Hiện thanh tiến độ ở widget "Phân bổ thời gian tuần". Để trống nếu không cần theo dõi mục tiêu.
              </p>
            </div>
            <div className="pt-3 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-end space-x-2">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-xs font-bold transition-all"
                >
                  Hủy sửa
                </button>
              )}
              <button
                type="submit"
                disabled={saving || (colorMode === 'custom' && !isValidHex(customColor))}
                className="px-4 py-2 btn-brand disabled:opacity-60 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5"
              >
                <i className="fa-solid fa-floppy-disk" />
                <span>{editingId ? 'Cập nhật' : 'Thêm danh mục'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </Modal>
  );
}
