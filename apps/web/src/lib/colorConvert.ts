/**
 * Hex ↔ HSV, the two representations a spectrum picker needs at once.
 *
 * Hex is what the app stores and what a user pastes; HSV is the only model in
 * which "same colour, brighter" and "same shade, different hue" are single-axis
 * moves — which is exactly what dragging in a saturation/value square and along
 * a hue strip means. RGB has no such axis, so a picker built on it cannot keep
 * one property fixed while the other changes.
 */

export interface Hsv {
  /** Degrees, 0–360. */
  h: number;
  /** 0–1. */
  s: number;
  /** 0–1. */
  v: number;
}

export function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

/** Accepts "#rgb" and "#rrggbb", with or without the hash. Falls back to black on anything else. */
export function hexToHsv(hex: string): Hsv {
  let raw = hex.replace(/^#/, '').trim();
  if (raw.length === 3) raw = raw.replace(/./g, (c) => c + c);
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return { h: 0, s: 0, v: 0 };

  const r = parseInt(raw.slice(0, 2), 16) / 255;
  const g = parseInt(raw.slice(2, 4), 16) / 255;
  const b = parseInt(raw.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  return { h, s: max === 0 ? 0 : delta / max, v: max };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const sat = clamp01(s);
  const val = clamp01(v);
  const hue = ((h % 360) + 360) % 360;

  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  const sector = Math.floor(hue / 60) % 6;
  const [r, g, b] = (
    [
      [c, x, 0],
      [x, c, 0],
      [0, c, x],
      [0, x, c],
      [x, 0, c],
      [c, 0, x],
    ] as const
  )[sector] ?? [0, 0, 0];

  const channel = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

/**
 * True when white text reads better than black on this colour.
 *
 * Uses the WCAG relative-luminance formula rather than a plain average: the eye
 * is far more sensitive to green than to blue, so averaging the channels calls
 * pure blue "light" and puts black text on it.
 */
export function prefersLightText(hex: string): boolean {
  let raw = hex.replace(/^#/, '');
  if (raw.length === 3) raw = raw.replace(/./g, (c) => c + c);
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return true;
  const toLinear = (n: number) => {
    const c = n / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance =
    0.2126 * toLinear(parseInt(raw.slice(0, 2), 16)) +
    0.7152 * toLinear(parseInt(raw.slice(2, 4), 16)) +
    0.0722 * toLinear(parseInt(raw.slice(4, 6), 16));
  return luminance < 0.4;
}
