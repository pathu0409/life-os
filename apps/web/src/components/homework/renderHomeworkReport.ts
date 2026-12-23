import type { HomeworkBook, HomeworkCellSummary, ProgressLevel } from '@life-os/core';
import {
  homeworkCellCount,
  homeworkCellSummary,
  homeworkNumbers,
  percentOf,
  progressLevel,
  submittedCount,
  tallyHomework,
} from '@life-os/core';
import { canvasToPng, loadAppFonts, measureText as measure, roundRect, setFont as font, type Ctx } from '../../lib/canvasPaint';
import { cellLabel } from './statusStyle';

/**
 * The homework picture sent to parents, painted straight onto a canvas.
 *
 * It used to be a DOM sheet photographed with html-to-image. That path draws
 * the page inside an SVG image first, where text loses the browser's normal
 * hinting and every edge is resampled — the result was never quite as crisp
 * as the screen, whatever the resolution. Painting with the 2D API draws each
 * glyph and edge natively at the final pixel size, in the page's own Inter, so
 * the picture is as sharp as the app.
 *
 * Layout is worked out in CSS-like units and multiplied by `scale` once.
 */

export interface HomeworkReportInput {
  book: HomeworkBook;
  title: string;
  upTo: number;
  held: number | null;
  dateLabel: string;
}

const C = {
  white: '#ffffff',
  slate100: '#f1f5f9',
  slate200: '#e2e8f0',
  slate500: '#64748b',
  slate700: '#334155',
  slate800: '#1e293b',
  slate900: '#0f172a',
  indigo600: '#4f46e5',
};

const LEVEL_COLOR: Record<ProgressLevel, string> = {
  good: '#059669',
  fair: '#d97706',
  poor: '#e11d48',
};

interface ChipPaint {
  fill: string;
  stroke: string;
  text: string;
}

/** Same colours as the grid's chips (`statusStyle.ts`), as paint. */
function chipPaint(summary: HomeworkCellSummary): ChipPaint {
  switch (summary.status) {
    case 'graded':
      return summary.count < summary.parts
        ? { fill: '#ecfdf5', stroke: '#34d399', text: '#047857' }
        : { fill: '#10b981', stroke: '#10b981', text: C.white };
    case 'submitted':
      return { fill: '#3b82f6', stroke: '#3b82f6', text: C.white };
    case 'redo':
      return { fill: '#f5f3ff', stroke: '#c4b5fd', text: '#6d28d9' };
    case 'missing':
      return { fill: '#fffbeb', stroke: '#fcd34d', text: '#b45309' };
  }
}

export async function renderHomeworkReportPng(input: HomeworkReportInput, scale = 3): Promise<Blob> {
  await loadAppFonts();
  const { book, title, upTo, held, dateLabel } = input;
  const numbers = homeworkNumbers(book, upTo);
  const total = tallyHomework(book, undefined, upTo);
  const cells = homeworkCellCount(book, upTo);
  const classPct = percentOf(submittedCount(total), cells * book.students.length);

  // Layout constants, in CSS px.
  const PAD = 40;
  const GAP = 10;
  const HEAD_H = 46;
  const ROW_H = 44;
  const CHIP_H = 36;
  const CHIP_PAD_X = 18;
  const NAME_GAP = 28;

  const measureCtx = document.createElement('canvas').getContext('2d') as Ctx;

  // Column widths: every chip in a column is as wide as its widest label.
  const colWidths = numbers.map((n) => {
    let w = measure(measureCtx, `Bài ${n}`, 17, 700) + CHIP_PAD_X * 2;
    for (const s of book.students) {
      const summary = homeworkCellSummary(book, s.id, n);
      w = Math.max(w, measure(measureCtx, cellLabel(summary.status, summary.count, summary.parts), 15, 700) + CHIP_PAD_X * 2);
    }
    return Math.ceil(w);
  });
  const nameW = Math.ceil(
    Math.max(
      measure(measureCtx, 'HỌC VIÊN', 12, 700, 1),
      ...book.students.map((s) => measure(measureCtx, s.name, 17, 600))
    )
  );
  let pctW = Math.ceil(Math.max(measure(measureCtx, 'TIẾN ĐỘ', 12, 700, 1), measure(measureCtx, '100%', 20, 800)) + 8);

  // The column sits under the big class percentage, so it is at least as wide as that block.
  pctW = Math.max(pctW, Math.ceil(measure(measureCtx, 'TIẾN ĐỘ CẢ LỚP', 12, 700, 1)));

  const tableW = nameW + NAME_GAP + colWidths.reduce((a, b) => a + b + GAP, 0) + pctW;

  // Header block.
  const subtitle = 'TÌNH TRẠNG BÀI TẬP VỀ NHÀ';
  const titleW = Math.max(measure(measureCtx, subtitle, 13, 700, 1.2), measure(measureCtx, title, 34, 800, -0.5));
  const heldText = held !== null ? `Đã học ${held} buổi` : '';
  const dateText = `Cập nhật ${dateLabel}`;
  const metaW = Math.max(measure(measureCtx, heldText, 17, 700), measure(measureCtx, dateText, 15, 500));
  const pctLabel = 'TIẾN ĐỘ CẢ LỚP';
  const bigPct = `${classPct}%`;
  const pctBlockW = Math.max(measure(measureCtx, pctLabel, 12, 700, 1), measure(measureCtx, bigPct, 42, 800));
  const headerW = titleW + 48 + metaW + 28 + pctBlockW;

  const contentW = Math.max(tableW, headerW, 520);
  // With only one or two assignments the header is the wider part. Spread the
  // spare width over the assignment columns (up to a sensible chip width) and
  // park "Tiến độ" under the big class percentage, instead of leaving the whole
  // right half of the picture empty.
  const spare = Math.max(0, contentW - tableW);
  const grow = numbers.length > 0 ? Math.min(spare / numbers.length, 110) : 0;
  for (let i = 0; i < colWidths.length; i++) colWidths[i] = Math.round(colWidths[i]! + grow);
  const pctCenterX = PAD + contentW - pctBlockW / 2;
  const headerH = 96;
  const tableTop = PAD + headerH + 22;
  const height = tableTop + HEAD_H + 12 + book.students.length * (ROW_H + GAP) + PAD - GAP;
  const width = contentW + PAD * 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d') as Ctx;
  ctx.scale(scale, scale);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = C.white;
  ctx.fillRect(0, 0, width, height);

  // ── Header ──
  ctx.textAlign = 'left';
  font(ctx, 13, 700, 1.2);
  ctx.fillStyle = C.indigo600;
  ctx.fillText(subtitle, PAD, PAD + 12);
  font(ctx, 34, 800, -0.5);
  ctx.fillStyle = C.slate900;
  ctx.fillText(title, PAD, PAD + 54);

  const right = PAD + contentW;
  ctx.textAlign = 'center';
  const pctCenter = right - pctBlockW / 2;
  font(ctx, 12, 700, 1);
  ctx.fillStyle = C.slate500;
  ctx.fillText(pctLabel, pctCenter, PAD + 14);
  font(ctx, 42, 800, -1);
  ctx.fillStyle = LEVEL_COLOR[progressLevel(classPct)];
  ctx.fillText(bigPct, pctCenter, PAD + 58);

  const dividerX = right - pctBlockW - 24;
  ctx.fillStyle = C.slate200;
  ctx.fillRect(dividerX, PAD + 2, 2, 78);

  ctx.textAlign = 'right';
  if (heldText) {
    font(ctx, 17, 700);
    ctx.fillStyle = C.slate700;
    ctx.fillText(heldText, dividerX - 24, PAD + 30);
  }
  font(ctx, 15, 500);
  ctx.fillStyle = C.slate500;
  ctx.fillText(dateText, dividerX - 24, PAD + 58);

  ctx.fillStyle = C.slate900;
  ctx.fillRect(PAD, PAD + headerH, contentW, 2);

  // ── Table head ──
  let x = PAD;
  const headMid = tableTop + HEAD_H / 2;
  ctx.textAlign = 'left';
  font(ctx, 12, 700, 1);
  ctx.fillStyle = C.slate500;
  ctx.fillText('HỌC VIÊN', x, headMid);
  x += nameW + NAME_GAP;
  for (let i = 0; i < numbers.length; i++) {
    const w = colWidths[i]!;
    ctx.fillStyle = C.slate100;
    roundRect(ctx, x, tableTop, w, HEAD_H, 8);
    ctx.fill();
    ctx.textAlign = 'center';
    font(ctx, 17, 700);
    ctx.fillStyle = C.slate700;
    ctx.fillText(`Bài ${numbers[i]}`, x + w / 2, headMid);
    x += w + GAP;
  }
  ctx.textAlign = 'center';
  font(ctx, 12, 700, 1);
  ctx.fillStyle = C.slate500;
  ctx.fillText('TIẾN ĐỘ', pctCenterX, headMid);

  // ── Rows ──
  let y = tableTop + HEAD_H + 12;
  for (const student of book.students) {
    const mid = y + ROW_H / 2;
    ctx.textAlign = 'left';
    font(ctx, 17, 600);
    ctx.fillStyle = C.slate800;
    ctx.fillText(student.name, PAD, mid);

    x = PAD + nameW + NAME_GAP;
    for (let i = 0; i < numbers.length; i++) {
      const w = colWidths[i]!;
      const summary = homeworkCellSummary(book, student.id, numbers[i]!);
      const paint = chipPaint(summary);
      const top = y + (ROW_H - CHIP_H) / 2;
      roundRect(ctx, x + 0.75, top + 0.75, w - 1.5, CHIP_H - 1.5, 7);
      ctx.fillStyle = paint.fill;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = paint.stroke;
      ctx.stroke();
      ctx.textAlign = 'center';
      font(ctx, 15, 700);
      ctx.fillStyle = paint.text;
      ctx.fillText(cellLabel(summary.status, summary.count, summary.parts), x + w / 2, mid + 0.5);
      x += w + GAP;
    }

    const tally = tallyHomework(book, student.id, upTo);
    const pct = percentOf(submittedCount(tally), cells);
    ctx.textAlign = 'center';
    font(ctx, 20, 800);
    ctx.fillStyle = LEVEL_COLOR[progressLevel(pct)];
    ctx.fillText(`${pct}%`, pctCenterX, mid);

    y += ROW_H + GAP;
  }

  return canvasToPng(canvas);
}
