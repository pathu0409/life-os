import type { ColorPresetKey } from '../types';

export interface ColorPreset {
  key: ColorPresetKey;
  /** Tailwind utility classes for web UI. */
  classes: { bg: string; text: string; border: string; accent: string; dot: string };
  /** Hex value for chart libraries that can't consume Tailwind classes. */
  hex: string;
}

// Single source of truth — the old app kept a Tailwind-class map and a hex
// map in sync by hand in two different places; that duplication is fixed here.
export const COLOR_PRESETS: Record<ColorPresetKey, ColorPreset> = {
  emerald: { key: 'emerald', hex: '#10b981', classes: { bg: 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30', text: 'text-emerald-700 dark:text-emerald-400', border: 'border-emerald-500', accent: 'bg-emerald-500', dot: 'bg-emerald-500 ring-emerald-200' } },
  sky: { key: 'sky', hex: '#0ea5e9', classes: { bg: 'bg-sky-50 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/30', text: 'text-sky-700 dark:text-sky-400', border: 'border-sky-500', accent: 'bg-sky-500', dot: 'bg-sky-500 ring-sky-200' } },
  amber: { key: 'amber', hex: '#f59e0b', classes: { bg: 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30', text: 'text-amber-700 dark:text-amber-400', border: 'border-amber-500', accent: 'bg-amber-500', dot: 'bg-amber-500 ring-amber-200' } },
  rose: { key: 'rose', hex: '#f43f5e', classes: { bg: 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30', text: 'text-rose-700 dark:text-rose-400', border: 'border-rose-500', accent: 'bg-rose-500', dot: 'bg-rose-500 ring-rose-200' } },
  purple: { key: 'purple', hex: '#a855f7', classes: { bg: 'bg-purple-50 dark:bg-purple-500/10 border-purple-200 dark:border-purple-500/30', text: 'text-purple-700 dark:text-purple-400', border: 'border-purple-500', accent: 'bg-purple-500', dot: 'bg-purple-500 ring-purple-200' } },
  teal: { key: 'teal', hex: '#14b8a6', classes: { bg: 'bg-teal-50 dark:bg-teal-500/10 border-teal-200 dark:border-teal-500/30', text: 'text-teal-700 dark:text-teal-400', border: 'border-teal-500', accent: 'bg-teal-500', dot: 'bg-teal-500 ring-teal-200' } },
  pink: { key: 'pink', hex: '#ec4899', classes: { bg: 'bg-pink-50 dark:bg-pink-500/10 border-pink-200 dark:border-pink-500/30', text: 'text-pink-700 dark:text-pink-400', border: 'border-pink-500', accent: 'bg-pink-500', dot: 'bg-pink-500 ring-pink-200' } },
  orange: { key: 'orange', hex: '#f97316', classes: { bg: 'bg-orange-50 dark:bg-orange-500/10 border-orange-200 dark:border-orange-500/30', text: 'text-orange-700 dark:text-orange-400', border: 'border-orange-500', accent: 'bg-orange-500', dot: 'bg-orange-500 ring-orange-200' } },
  indigo: { key: 'indigo', hex: '#6366f1', classes: { bg: 'bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/30', text: 'text-indigo-700 dark:text-indigo-400', border: 'border-indigo-500', accent: 'bg-indigo-500', dot: 'bg-indigo-500 ring-indigo-200' } },
  slate: { key: 'slate', hex: '#64748b', classes: { bg: 'bg-slate-50 dark:bg-slate-500/10 border-slate-200 dark:border-slate-500/30', text: 'text-slate-700 dark:text-slate-400', border: 'border-slate-500', accent: 'bg-slate-500', dot: 'bg-slate-500 ring-slate-200' } },
};

export const DEFAULT_CATEGORY_SEEDS: {
  id: string;
  name: string;
  colorPreset: ColorPresetKey;
  customColor: null;
  weeklyGoalMinutes: null;
}[] = [
  { id: 'work', name: 'Công việc', colorPreset: 'emerald', customColor: null, weeklyGoalMinutes: null },
  { id: 'personal', name: 'Cá nhân', colorPreset: 'sky', customColor: null, weeklyGoalMinutes: null },
  { id: 'study', name: 'Học tập', colorPreset: 'amber', customColor: null, weeklyGoalMinutes: null },
  { id: 'health', name: 'Sức khỏe', colorPreset: 'rose', customColor: null, weeklyGoalMinutes: null },
  { id: 'entertainment', name: 'Giải trí', colorPreset: 'purple', customColor: null, weeklyGoalMinutes: null },
];

export function getColorPreset(key: string | undefined | null): ColorPreset {
  return COLOR_PRESETS[key as ColorPresetKey] ?? COLOR_PRESETS.slate;
}

/** Curated quick-pick hex values shown in the custom color panel, beyond the 10 main presets. */
export const CUSTOM_COLOR_SWATCHES: string[] = [
  '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16',
  '#22c55e', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9',
  '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef',
  '#ec4899', '#f43f5e', '#78716c',
];

/** True for a well-formed 6-digit hex color string, e.g. "#6366f1". */
export function isValidHex(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

/** Appends an alpha channel to a 6-digit hex color, e.g. ("#3366ff", "1f") -> "#3366ff1f". */
export function hexWithAlpha(hex: string, alphaHex: string): string {
  const normalized = hex.startsWith('#') ? hex.slice(1) : hex;
  return `#${normalized}${alphaHex}`;
}

export interface ResolvedCategoryColor {
  /** Solid color usable directly as backgroundColor for dots/bars/charts, in both modes. */
  hex: string;
  /** Set when the category uses a curated preset — apply these Tailwind classes for card-style surfaces. */
  classes: ColorPreset['classes'] | null;
  /** Set when the category uses a free-pick color — apply these as inline styles for card-style surfaces. */
  customStyle: { backgroundColor: string; color: string; borderColor: string } | null;
}

/**
 * Single entry point for turning a category's color choice (preset or custom
 * hex) into something a component can render. Presets keep their hand-tuned
 * Tailwind classes; custom colors get inline styles computed from the hex.
 */
export function resolveCategoryColor(input: {
  colorPreset: ColorPresetKey | null;
  customColor: string | null;
}): ResolvedCategoryColor {
  if (input.customColor) {
    const hex = input.customColor;
    return {
      hex,
      classes: null,
      customStyle: {
        backgroundColor: hexWithAlpha(hex, '1a'), // ~10% alpha tint, mirrors preset's *-50 background
        color: hex,
        borderColor: hex,
      },
    };
  }
  const preset = getColorPreset(input.colorPreset);
  return { hex: preset.hex, classes: preset.classes, customStyle: null };
}
