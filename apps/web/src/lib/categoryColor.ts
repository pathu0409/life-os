import type { CSSProperties } from 'react';
import type { Category, ColorPresetKey, Job, Task } from '@life-os/core';
import { resolveCategoryColor } from '@life-os/core';

/** Anything that carries the app's preset-or-custom colour choice — categories and jobs both do. */
export type ColorSource = { colorPreset: ColorPresetKey | null; customColor: string | null } | undefined;

/**
 * A named, coloured thing a task can be filed under. Both `Category` and `Job`
 * satisfy it structurally, which is what lets the analytics views draw one row
 * per bucket without caring which of the two taxonomies it came from.
 */
export type TaskBucket = { id: string; name: string; colorPreset: ColorPresetKey | null; customColor: string | null };

function resolve(source: ColorSource) {
  return resolveCategoryColor({
    colorPreset: source?.colorPreset ?? null,
    customColor: source?.customColor ?? null,
  });
}

/**
 * Which entity a task takes its colour from. A task attached to paid work reads
 * as that job on the grid; everything else falls back to its category.
 */
export function taskColorSource(
  task: Pick<Task, 'jobId' | 'categoryId'>,
  categoriesById: Map<string, Category>,
  jobsById: Map<string, Job>
): ColorSource {
  if (task.jobId) {
    const job = jobsById.get(task.jobId);
    if (job) return job;
  }
  return task.categoryId ? categoriesById.get(task.categoryId) : undefined;
}

/** Solid hex — for dots, progress bars, chart segments. Works the same for preset and custom colors. */
export function categoryDotColor(source: ColorSource): string {
  return resolve(source).hex;
}

/**
 * className + style for the "light tint background, colored text, colored
 * left border" card pattern (task cards, category badges/chips). Presets
 * use their curated Tailwind classes; custom colors compute the same look
 * inline — callers apply both props unconditionally.
 */
export function categoryCardAppearance(source: ColorSource): { className: string; style: CSSProperties } {
  const resolved = resolve(source);
  if (resolved.classes) {
    return { className: `${resolved.classes.bg} ${resolved.classes.text} ${resolved.classes.border}`, style: {} };
  }
  return {
    className: '',
    style: {
      backgroundColor: resolved.customStyle!.backgroundColor,
      color: resolved.customStyle!.color,
      borderColor: resolved.customStyle!.borderColor,
    },
  };
}
