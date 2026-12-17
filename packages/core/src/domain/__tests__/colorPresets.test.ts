import { describe, expect, it } from 'vitest';
import { hexWithAlpha, resolveCategoryColor } from '../colorPresets';

describe('hexWithAlpha', () => {
  it('appends the alpha channel to a hex color', () => {
    expect(hexWithAlpha('#3366ff', '1a')).toBe('#3366ff1a');
  });

  it('works whether or not the input already has a leading #', () => {
    expect(hexWithAlpha('3366ff', '1a')).toBe('#3366ff1a');
  });
});

describe('resolveCategoryColor', () => {
  it('resolves a preset to its curated Tailwind classes and hex', () => {
    const resolved = resolveCategoryColor({ colorPreset: 'emerald', customColor: null });
    expect(resolved.hex).toBe('#10b981');
    expect(resolved.classes).not.toBeNull();
    expect(resolved.customStyle).toBeNull();
  });

  it('resolves a custom hex to inline styles instead of classes', () => {
    const resolved = resolveCategoryColor({ colorPreset: null, customColor: '#ff00aa' });
    expect(resolved.hex).toBe('#ff00aa');
    expect(resolved.classes).toBeNull();
    expect(resolved.customStyle).toEqual({
      backgroundColor: '#ff00aa1a',
      color: '#ff00aa',
      borderColor: '#ff00aa',
    });
  });

  it('falls back to the slate preset when neither is set', () => {
    const resolved = resolveCategoryColor({ colorPreset: null, customColor: null });
    expect(resolved.hex).toBe('#64748b');
    expect(resolved.classes).not.toBeNull();
  });
});
