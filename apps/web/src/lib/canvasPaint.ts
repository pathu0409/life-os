/**
 * Small helpers shared by the pictures the app paints straight onto a canvas
 * (the homework report and the timesheet) instead of photographing the DOM.
 * Painting natively draws every glyph and edge at the final pixel size in the
 * page's own Inter, which is what keeps the picture as sharp as the screen.
 */

export type Ctx = CanvasRenderingContext2D & { letterSpacing?: string };

export const FONT_STACK = 'Inter, "Segoe UI", system-ui, sans-serif';

export function setFont(ctx: Ctx, size: number, weight: number, tracking = 0) {
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${tracking}px`;
}

export function measureText(ctx: Ctx, text: string, size: number, weight: number, tracking = 0): number {
  setFont(ctx, size, weight, tracking);
  return ctx.measureText(text).width;
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Same rounded rectangle with only the top or only the bottom corners rounded. */
export function roundRectSides(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, side: 'top' | 'bottom') {
  const top = side === 'top' ? r : 0;
  const bottom = side === 'bottom' ? r : 0;
  ctx.beginPath();
  ctx.moveTo(x + top, y);
  ctx.lineTo(x + w - top, y);
  if (top) ctx.arcTo(x + w, y, x + w, y + top, top);
  else ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - bottom);
  if (bottom) ctx.arcTo(x + w, y + h, x + w - bottom, y + h, bottom);
  else ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + bottom, y + h);
  if (bottom) ctx.arcTo(x, y + h, x, y + h - bottom, bottom);
  else ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + top);
  if (top) ctx.arcTo(x, y, x + top, y, top);
  else ctx.lineTo(x, y);
  ctx.closePath();
}

/** Makes sure every weight a picture uses is loaded before a single glyph is drawn. */
export async function loadAppFonts(): Promise<void> {
  if (!document.fonts) return;
  const sample = 'Đã chấm Chưa nộp lại Tình trạng bài tập 0123456789%';
  await Promise.all([400, 500, 600, 700, 800].map((w) => document.fonts.load(`${w} 16px Inter`, sample).catch(() => [])));
}

/** `#rrggbb` mixed toward white (`amount` 0 = white, 1 = the colour) — a tint without alpha, so it prints the same on any background. */
export function tint(hex: string, amount: number): string {
  const [r, g, b] = rgbOf(hex);
  const mix = (c: number) => Math.round(255 - (255 - c) * amount);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

/** `#rrggbb` mixed toward black — a darker shade of the same hue, for text on a tint of it. */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = rgbOf(hex);
  const mix = (c: number) => Math.round(c * (1 - amount));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

function rgbOf(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.replace(/./g, '$&$&') : clean.slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [79, 70, 229];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Trình duyệt không tạo được ảnh.'))), 'image/png')
  );
}
