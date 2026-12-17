import type { ColorPresetKey } from '@life-os/core';
import { COLOR_PRESETS, CUSTOM_COLOR_SWATCHES, isValidHex } from '@life-os/core';
import { DEFAULT_CUSTOM_COLOR } from '../../lib/constants';
import { SpectrumPicker } from './SpectrumPicker';

interface ColorSwatchPickerProps {
  presetKey: ColorPresetKey | null;
  customColor: string | null;
  onSelectPreset: (key: ColorPresetKey) => void;
  onSelectCustom: (hex: string) => void;
}

const PRESET_KEYS = Object.keys(COLOR_PRESETS) as ColorPresetKey[];

/** Shared preset + custom color picker — used by category colors and avatar fallback color. */
export function ColorSwatchPicker({ presetKey, customColor, onSelectPreset, onSelectCustom }: ColorSwatchPickerProps) {
  const isCustomMode = presetKey === null;
  const activeCustomColor = customColor ?? DEFAULT_CUSTOM_COLOR;
  const previewColor = isValidHex(activeCustomColor) ? activeCustomColor : DEFAULT_CUSTOM_COLOR;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-6 gap-2">
        {PRESET_KEYS.map((key) => {
          const preset = COLOR_PRESETS[key];
          const isSelected = presetKey === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectPreset(key)}
              title={key}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${preset.classes.accent} hover:scale-110 ${
                isSelected ? 'ring-4 ring-offset-2 ring-indigo-600 dark:ring-offset-slate-900' : 'ring-2 ring-white dark:ring-slate-800'
              }`}
            >
              {isSelected && <i className="fa-solid fa-check text-[10px] text-white" />}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onSelectCustom(activeCustomColor)}
          title="Màu tuỳ chỉnh"
          className={`w-8 h-8 rounded-full flex items-center justify-center transition-all hover:scale-110 ${
            isCustomMode ? 'ring-4 ring-offset-2 ring-indigo-600 dark:ring-offset-slate-900' : 'ring-2 ring-white dark:ring-slate-800'
          }`}
          style={{
            background: isCustomMode
              ? previewColor
              : 'conic-gradient(from 0deg, #f43f5e, #f59e0b, #10b981, #0ea5e9, #a855f7, #f43f5e)',
          }}
        >
          <i className={`fa-solid ${isCustomMode ? 'fa-check' : 'fa-palette'} text-[10px] text-white drop-shadow`} />
        </button>
      </div>

      {isCustomMode && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-3 surface-2 animate-fadeIn">
          <SpectrumPicker value={previewColor} onChange={onSelectCustom} />

          <div className="flex items-center gap-3">
            <div
              className="w-14 h-14 shrink-0 rounded-xl shadow-inner border border-black/10"
              style={{ backgroundColor: previewColor }}
              title={previewColor}
            />
            <div className="flex-1 min-w-0 space-y-1">
              <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                Mã màu Hex
              </label>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 dark:text-slate-500 font-mono text-sm">#</span>
                <input
                  type="text"
                  value={activeCustomColor.replace(/^#/, '')}
                  onChange={(e) => onSelectCustom(`#${e.target.value.replace(/^#/, '')}`)}
                  placeholder="6366f1"
                  maxLength={6}
                  className={`w-full min-w-0 px-2.5 py-1.5 border rounded-lg text-sm font-mono uppercase outline-none transition-all dark:bg-slate-900 dark:text-slate-100 ${
                    isValidHex(activeCustomColor)
                      ? 'border-slate-200 dark:border-slate-600 focus:ring-2 focus:ring-indigo-500'
                      : 'border-rose-300 dark:border-rose-500 focus:ring-2 focus:ring-rose-400'
                  }`}
                />
              </div>
            </div>
          </div>
          {!isValidHex(activeCustomColor) && (
            <p className="text-[10px] text-rose-500">Nhập đúng 6 ký tự hex, ví dụ 6366F1.</p>
          )}
          <div>
            <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1.5">
              Gợi ý nhanh
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOM_COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onSelectCustom(hex)}
                  title={hex}
                  className={`w-6 h-6 rounded-full transition-transform hover:scale-110 ${
                    activeCustomColor.toLowerCase() === hex.toLowerCase()
                      ? 'ring-2 ring-offset-1 ring-indigo-600 dark:ring-offset-slate-800'
                      : 'ring-1 ring-black/5'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
