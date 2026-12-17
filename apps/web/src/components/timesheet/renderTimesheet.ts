import type { Timesheet, TimesheetRow } from '@life-os/core';
import { formatTimesheetHours, parseLocalDate, timesheetStatusLabel } from '@life-os/core';
import {
  canvasToPng,
  loadAppFonts,
  measureText as measure,
  roundRect,
  setFont as font,
  shade,
  tint,
  type Ctx,
} from '../../lib/canvasPaint';
import { formatVnd } from '../../lib/money';

/**
 * The timesheet picture, painted straight onto a canvas (see `lib/canvasPaint`)
 * — the same method as the homework report, for the same reason: every glyph
 * and edge is drawn natively at the final pixel size in Inter, so the picture
 * is as crisp as the screen. The picture is exactly as wide as the columns it
 * shows, so hiding a column never leaves a gap.
 */

export interface TimesheetImageInput {
  sheet: Timesheet;
  jobName: string;
  categoryName?: string;
  /** `#rrggbb` of the mục. */
  accent: string;
  rangeLabel: string;
  /** "Theo giờ: 140.000 ₫ / giờ", or '' when there is no rate to show. */
  rateText: string;
  paid: boolean;
  showActivity: boolean;
  showPeriods: boolean;
  showSession: boolean;
  showStatus: boolean;
  /** Rows (`taskId@date`) on the tinted band of the alternating weeks. */
  shaded: Set<string>;
}

const COLOR = {
  white: '#ffffff',
  s100: '#f1f5f9',
  s200: '#e2e8f0',
  s300: '#cbd5e1',
  s400: '#94a3b8',
  s500: '#64748b',
  s600: '#475569',
  s700: '#334155',
  s800: '#1e293b',
  s900: '#0f172a',
  band: '#eef2ff',
  bandRule: '#c7d2fe',
  groupBg: '#f8fafc',
  indigo700: '#4338ca',
  amber700: '#b45309',
  emerald700: '#047857',
};

const STATUS_PILL: Record<TimesheetRow['status'], { bg: string; fg: string }> = {
  done: { bg: '#ecfdf5', fg: '#047857' },
  upcoming: { bg: '#f1f5f9', fg: '#475569' },
  cancelled: { bg: '#fff1f2', fg: '#e11d48' },
};

type ColKey = 'idx' | 'date' | 'activity' | 'time' | 'hours' | 'periods' | 'session' | 'status' | 'amount';
interface Col {
  key: ColKey;
  head: string;
  align: 'left' | 'right';
  w: number;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
function displayDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

const PAD = 28;
const CELL_PX = 16;
const ROW_H = 34;
const HEAD_H = 36;
const GROUP_H = 34;
const HEADER_H = 96;
/** Title above, the three totals on a row of their own below it — for a table too narrow to carry both side by side. */
const HEADER_H_STACKED = 160;
const WEEKDAY_W = 30;
const PILL_H = 20;

export async function renderTimesheetPng(input: TimesheetImageInput, scale = 3): Promise<Blob> {
  await loadAppFonts();
  const { sheet, accent, paid } = input;
  const mctx = document.createElement('canvas').getContext('2d') as Ctx;

  // ── Columns, each as wide as its widest content ──
  const cols: Col[] = [
    { key: 'idx', head: '#', align: 'left', w: 0 },
    { key: 'date', head: 'NGÀY', align: 'left', w: 0 },
    ...(input.showActivity ? [{ key: 'activity' as const, head: 'MỤC CON', align: 'left' as const, w: 0 }] : []),
    { key: 'time', head: 'MỐC GIỜ', align: 'left', w: 0 },
    { key: 'hours', head: 'SỐ GIỜ', align: 'right', w: 0 },
    ...(input.showPeriods ? [{ key: 'periods' as const, head: 'SỐ TIẾT', align: 'right' as const, w: 0 }] : []),
    ...(input.showSession ? [{ key: 'session' as const, head: 'BUỔI', align: 'left' as const, w: 0 }] : []),
    ...(input.showStatus ? [{ key: 'status' as const, head: 'TRẠNG THÁI', align: 'left' as const, w: 0 }] : []),
    { key: 'amount', head: 'TIỀN', align: 'right', w: 0 },
  ];
  const rows = sheet.rows;
  const MAKEUP_W = 30;

  function cellWidth(key: ColKey, row: TimesheetRow, index: number): number {
    switch (key) {
      case 'idx':
        return measure(mctx, String(index), 13, 500);
      case 'date':
        return WEEKDAY_W + measure(mctx, displayDate(row.dateStr), 13, 500);
      case 'activity':
        return measure(mctx, row.activityName || '—', 13, 600);
      case 'time':
        return measure(mctx, `${row.startTime} – ${row.endTime}`, 13, 500);
      case 'hours':
        return measure(mctx, formatTimesheetHours(row.minutes), 13, 500);
      case 'periods':
        return measure(mctx, String(row.periods ?? ''), 13, 500);
      case 'session':
        return measure(mctx, row.sessionLabel ?? '', 13, 500) + (row.isMakeup ? MAKEUP_W + (row.sessionLabel ? 6 : 0) : 0);
      case 'status':
        return measure(mctx, timesheetStatusLabel(row.status), 11, 700) + 18;
      case 'amount':
        return measure(mctx, amountText(row), 13, 600);
    }
  }
  function amountText(row: TimesheetRow): string {
    if (!paid) return '—';
    return row.unpriced ? 'Chưa nhập' : formatVnd(row.amount);
  }

  for (const col of cols) {
    let w = measure(mctx, col.head, 10.5, 700, 0.8);
    rows.forEach((row, i) => {
      w = Math.max(w, cellWidth(col.key, row, i + 1));
    });
    col.w = Math.ceil(w) + CELL_PX * 2;
  }
  const totalHours = formatTimesheetHours(sheet.minutes);
  const totalAmountText = paid ? formatVnd(sheet.amount) : '—';
  for (const g of sheet.groups) {
    if (!g.label) continue;
    // A group line has to fit beside its own subtotals.
    const need = measure(mctx, g.label, 12, 700) + 40 + measure(mctx, groupFigures(g), 12, 700);
    const have = cols.reduce((sum, c) => sum + c.w, 0);
    if (need + CELL_PX * 2 > have) cols[1]!.w += Math.ceil(need + CELL_PX * 2 - have);
  }
  function groupFigures(g: { sessionCount: number; minutes: number; amount: number }): string {
    return `${g.sessionCount} buổi · ${formatTimesheetHours(g.minutes)}${paid ? `   ${formatVnd(g.amount)}` : ''}`;
  }

  // ── Header bar ──
  const eyebrow = 'BẢNG CÔNG';
  const subLine = input.rateText ? `${input.rangeLabel} · ${input.rateText}` : input.rangeLabel;
  const nameW = 12 + measure(mctx, input.jobName, 22, 800) + (input.categoryName ? 10 + measure(mctx, `· ${input.categoryName}`, 12, 600) : 0);
  const leftW = Math.max(measure(mctx, eyebrow, 10, 700, 2), nameW, measure(mctx, subLine, 12, 500));
  const metrics = [
    { label: 'SỐ BUỔI', value: String(sheet.sessionCount), size: 20, color: COLOR.s900 },
    { label: 'TỔNG GIỜ', value: totalHours, size: 20, color: COLOR.s900 },
    { label: 'TỔNG TIỀN', value: totalAmountText, size: 30, color: paid ? shade(accent, 0.2) : COLOR.s900 },
  ].map((m) => ({ ...m, w: Math.ceil(Math.max(measure(mctx, m.label, 10, 700, 1), measure(mctx, m.value, m.size, 800))) }));
  const METRIC_GAP = 36;
  const metricsW = metrics.reduce((sum, m) => sum + m.w, 0) + METRIC_GAP * (metrics.length - 1);
  const headerNeed = leftW + 48 + metricsW + 40;
  const stackedNeed = Math.max(leftW, metricsW) + 40;

  // ── Sizes ──
  const naturalTableW = cols.reduce((sum, c) => sum + c.w, 0);
  // With few columns shown, stretching the table to the width of a one-row
  // header would leave gaps between its columns; stack the header instead.
  const stacked = naturalTableW < headerNeed * 0.85;
  const headerH = stacked ? HEADER_H_STACKED : HEADER_H;
  const blockW = Math.ceil(Math.max(naturalTableW, stacked ? stackedNeed : headerNeed, 420));
  const extra = blockW - naturalTableW;
  if (extra > 0) {
    // Spread the spare width over the columns rather than leaving one hole.
    const each = extra / cols.length;
    for (const c of cols) c.w += each;
  }

  const groupCount = sheet.groups.filter((g) => g.label).length;
  const bodyH = rows.length === 0 ? 90 : rows.length * ROW_H + groupCount * GROUP_H;
  const salaryH = sheet.salaryAmount > 0 ? ROW_H : 0;
  const tableH = HEAD_H + bodyH + (rows.length === 0 ? 0 : salaryH);
  const blockH = headerH + tableH;
  // Only the note about called-off sessions, and only when some are shown.
  const showFootnote = rows.length > 0 && sheet.cancelledCount > 0;
  const footH = showFootnote ? 34 : 0;
  const width = blockW + PAD * 2;
  const height = PAD + blockH + footH + PAD;

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d') as Ctx;
  ctx.scale(scale, scale);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOR.white;
  ctx.fillRect(0, 0, width, height);

  const X0 = PAD;
  const Y0 = PAD;

  // Everything of the block is clipped to one rounded frame.
  ctx.save();
  roundRect(ctx, X0, Y0, blockW, blockH, 12);
  ctx.clip();

  // Header bar
  ctx.fillStyle = tint(accent, 0.08);
  ctx.fillRect(X0, Y0, blockW, headerH);
  ctx.textAlign = 'left';
  font(ctx, 10, 700, 2);
  ctx.fillStyle = COLOR.s600;
  ctx.fillText(eyebrow, X0 + 20, Y0 + 24);
  ctx.beginPath();
  ctx.arc(X0 + 26, Y0 + 50, 6, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
  font(ctx, 22, 800, -0.2);
  ctx.fillStyle = COLOR.s900;
  ctx.fillText(input.jobName, X0 + 38, Y0 + 50);
  if (input.categoryName) {
    const nx = X0 + 38 + measure(ctx, input.jobName, 22, 800, -0.2) + 10;
    font(ctx, 12, 600);
    ctx.fillStyle = COLOR.s600;
    ctx.fillText(`· ${input.categoryName}`, nx, Y0 + 52);
  }
  font(ctx, 12, 500);
  ctx.fillStyle = COLOR.s700;
  ctx.fillText(subLine, X0 + 20, Y0 + 76);

  // Metrics, with hairlines between
  if (stacked) {
    let sx = X0 + 20;
    ctx.textAlign = 'left';
    metrics.forEach((m, i) => {
      font(ctx, 10, 700, 1);
      ctx.fillStyle = COLOR.s600;
      ctx.fillText(m.label, sx, Y0 + 108);
      font(ctx, m.size, 800, -0.3);
      ctx.fillStyle = m.color;
      ctx.fillText(m.value, sx, Y0 + 134);
      sx += m.w;
      if (i < metrics.length - 1) {
        ctx.fillStyle = COLOR.s300;
        ctx.fillRect(sx + METRIC_GAP / 2, Y0 + 100, 1, 44);
        sx += METRIC_GAP;
      }
    });
    ctx.fillStyle = COLOR.s200;
    ctx.fillRect(X0 + 20, Y0 + 92, blockW - 40, 1);
  } else {
    let mx = X0 + blockW - 20;
    for (let i = metrics.length - 1; i >= 0; i--) {
      const m = metrics[i]!;
      ctx.textAlign = 'right';
      font(ctx, 10, 700, 1);
      ctx.fillStyle = COLOR.s600;
      ctx.fillText(m.label, mx, Y0 + 30);
      font(ctx, m.size, 800, -0.3);
      ctx.fillStyle = m.color;
      ctx.fillText(m.value, mx, Y0 + 62);
      mx -= m.w;
      if (i > 0) {
        ctx.fillStyle = COLOR.s300;
        ctx.fillRect(mx - METRIC_GAP / 2, Y0 + 20, 1, HEADER_H - 40);
        mx -= METRIC_GAP;
      }
    }
  }
  ctx.fillStyle = COLOR.s200;
  ctx.fillRect(X0, Y0 + headerH - 1, blockW, 1);

  // Column positions
  const colX: number[] = [];
  {
    let cx = X0;
    for (const c of cols) {
      colX.push(cx);
      cx += c.w;
    }
  }
  const textX = (i: number) => (cols[i]!.align === 'left' ? colX[i]! + CELL_PX : colX[i]! + cols[i]!.w - CELL_PX);

  // Table head
  let y = Y0 + headerH;
  ctx.fillStyle = COLOR.s100;
  ctx.fillRect(X0, y, blockW, HEAD_H);
  font(ctx, 10.5, 700, 0.8);
  ctx.fillStyle = COLOR.s700;
  cols.forEach((c, i) => {
    ctx.textAlign = c.align;
    ctx.fillText(c.head, textX(i), y + HEAD_H / 2 + 0.5);
  });
  ctx.fillStyle = COLOR.s200;
  ctx.fillRect(X0, y + HEAD_H - 1, blockW, 1);
  y += HEAD_H;

  if (rows.length === 0) {
    ctx.textAlign = 'center';
    font(ctx, 14, 500);
    ctx.fillStyle = COLOR.s500;
    ctx.fillText('Không có buổi nào của mục này trong khoảng đã chọn.', X0 + blockW / 2, y + 45);
  } else {
    let index = 0;
    let prevShaded: boolean | null = null;
    for (const group of sheet.groups) {
      if (group.label) {
        ctx.fillStyle = COLOR.groupBg;
        ctx.fillRect(X0, y, blockW, GROUP_H);
        ctx.fillStyle = COLOR.s200;
        ctx.fillRect(X0, y, blockW, 1);
        ctx.textAlign = 'left';
        font(ctx, 12, 700);
        ctx.fillStyle = COLOR.s800;
        ctx.fillText(group.label, X0 + CELL_PX, y + GROUP_H / 2 + 0.5);
        ctx.textAlign = 'right';
        const figures = `${group.sessionCount} buổi · ${formatTimesheetHours(group.minutes)}`;
        if (paid) {
          const money = formatVnd(group.amount);
          font(ctx, 12, 700);
          ctx.fillStyle = COLOR.indigo700;
          ctx.fillText(money, X0 + blockW - CELL_PX, y + GROUP_H / 2 + 0.5);
          const mw = measure(ctx, money, 12, 700);
          font(ctx, 12, 700);
          ctx.fillStyle = COLOR.s600;
          ctx.fillText(`${figures}   `, X0 + blockW - CELL_PX - mw, y + GROUP_H / 2 + 0.5);
        } else {
          font(ctx, 12, 700);
          ctx.fillStyle = COLOR.s600;
          ctx.fillText(figures, X0 + blockW - CELL_PX, y + GROUP_H / 2 + 0.5);
        }
        y += GROUP_H;
      }
      for (const row of group.rows) {
        index += 1;
        const key = `${row.taskId}@${row.dateStr}`;
        const shaded = input.shaded.has(key);
        const cancelled = row.status === 'cancelled';
        ctx.fillStyle = shaded ? COLOR.band : COLOR.white;
        ctx.fillRect(X0, y, blockW, ROW_H);
        if (prevShaded !== null && prevShaded !== shaded) {
          ctx.fillStyle = COLOR.bandRule;
          ctx.fillRect(X0, y, blockW, 2);
        }
        prevShaded = shaded;
        ctx.fillStyle = COLOR.s100;
        ctx.fillRect(X0, y + ROW_H - 1, blockW, 1);

        const mid = y + ROW_H / 2 + 0.5;
        const ink = cancelled ? COLOR.s400 : COLOR.s800;
        const strike = (text: string, x: number, align: 'left' | 'right', size: number, weight: number) => {
          if (!cancelled || !text) return;
          const w = measure(ctx, text, size, weight);
          const left = align === 'left' ? x : x - w;
          ctx.fillStyle = COLOR.s400;
          ctx.fillRect(left, mid - 0.5, w, 1);
        };
        cols.forEach((c, i) => {
          const x = textX(i);
          ctx.textAlign = c.align;
          switch (c.key) {
            case 'idx':
              font(ctx, 13, 500);
              ctx.fillStyle = COLOR.s500;
              ctx.fillText(String(index), x, mid);
              break;
            case 'date': {
              ctx.textAlign = 'left';
              font(ctx, 13, 700);
              ctx.fillStyle = cancelled ? COLOR.s400 : COLOR.s600;
              ctx.fillText(row.weekday, x, mid);
              font(ctx, 13, 500);
              ctx.fillStyle = ink;
              const date = displayDate(row.dateStr);
              ctx.fillText(date, x + WEEKDAY_W, mid);
              strike(date, x + WEEKDAY_W, 'left', 13, 500);
              break;
            }
            case 'activity': {
              font(ctx, 13, 600);
              ctx.fillStyle = ink;
              const t = row.activityName || '—';
              ctx.fillText(t, x, mid);
              strike(t, x, 'left', 13, 600);
              break;
            }
            case 'time': {
              font(ctx, 13, 500);
              ctx.fillStyle = ink;
              const t = `${row.startTime} – ${row.endTime}`;
              ctx.fillText(t, x, mid);
              strike(t, x, 'left', 13, 500);
              break;
            }
            case 'hours': {
              font(ctx, 13, 500);
              ctx.fillStyle = ink;
              const t = formatTimesheetHours(row.minutes);
              ctx.fillText(t, x, mid);
              strike(t, x, 'right', 13, 500);
              break;
            }
            case 'periods': {
              font(ctx, 13, 500);
              ctx.fillStyle = ink;
              ctx.fillText(String(row.periods ?? ''), x, mid);
              break;
            }
            case 'session': {
              ctx.textAlign = 'left';
              font(ctx, 13, 500);
              ctx.fillStyle = cancelled ? COLOR.s400 : COLOR.s600;
              let cx = x;
              if (row.sessionLabel) {
                ctx.fillText(row.sessionLabel, cx, mid);
                cx += measure(ctx, row.sessionLabel, 13, 500) + 6;
              }
              if (row.isMakeup) {
                roundRect(ctx, cx, mid - 9, MAKEUP_W - 4, 18, 4);
                ctx.fillStyle = '#fef3c7';
                ctx.fill();
                ctx.textAlign = 'center';
                font(ctx, 10, 800, 0.4);
                ctx.fillStyle = COLOR.amber700;
                ctx.fillText('BÙ', cx + (MAKEUP_W - 4) / 2, mid + 0.5);
              }
              break;
            }
            case 'status': {
              const label = timesheetStatusLabel(row.status);
              const w = measure(ctx, label, 11, 700) + 18;
              const pill = STATUS_PILL[row.status];
              roundRect(ctx, colX[i]! + CELL_PX, mid - PILL_H / 2, w, PILL_H, 6);
              ctx.fillStyle = pill.bg;
              ctx.fill();
              ctx.textAlign = 'center';
              font(ctx, 11, 700);
              ctx.fillStyle = pill.fg;
              ctx.fillText(label, colX[i]! + CELL_PX + w / 2, mid + 0.5);
              break;
            }
            case 'amount': {
              const t = amountText(row);
              font(ctx, 13, 600);
              ctx.fillStyle = row.unpriced && paid ? COLOR.amber700 : ink;
              ctx.fillText(t, x, mid);
              strike(t, x, 'right', 13, 600);
              break;
            }
          }
        });
        y += ROW_H;
      }
    }

    if (sheet.salaryAmount > 0) {
      ctx.fillStyle = COLOR.white;
      ctx.fillRect(X0, y, blockW, ROW_H);
      ctx.fillStyle = COLOR.s200;
      ctx.fillRect(X0, y, blockW, 1);
      ctx.textAlign = 'left';
      font(ctx, 13, 500);
      ctx.fillStyle = COLOR.s700;
      ctx.fillText('Lương tháng (chia đều theo ngày trong khoảng)', X0 + CELL_PX, y + ROW_H / 2 + 0.5);
      ctx.textAlign = 'right';
      font(ctx, 13, 700);
      ctx.fillText(formatVnd(sheet.salaryAmount), X0 + blockW - CELL_PX, y + ROW_H / 2 + 0.5);
      y += ROW_H;
    }
  }
  ctx.restore();

  ctx.lineWidth = 1;
  ctx.strokeStyle = COLOR.s200;
  roundRect(ctx, X0 + 0.5, Y0 + 0.5, blockW - 1, blockH - 1, 12);
  ctx.stroke();

  if (showFootnote) {
    ctx.textAlign = 'left';
    font(ctx, 12, 500);
    ctx.fillStyle = COLOR.s600;
    ctx.fillText(`${sheet.cancelledCount} buổi nghỉ không tính tiền`, X0 + 2, Y0 + blockH + 22);
  }

  return canvasToPng(canvas);
}
