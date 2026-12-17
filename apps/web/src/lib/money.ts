const VND = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

/** "1.250.000 ₫" — VND has no subunit in practice, so amounts always render whole. */
export function formatVnd(amount: number): string {
  return `${VND.format(Math.round(amount))} ₫`;
}

/** Compact form for tight surfaces (task cards, chart axes): "1,2 tr", "450 N". */
export function formatVndCompact(amount: number): string {
  const rounded = Math.round(amount);
  if (Math.abs(rounded) >= 1_000_000) {
    return `${(rounded / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')} tr`;
  }
  if (Math.abs(rounded) >= 1_000) return `${Math.round(rounded / 1_000)} N`;
  return String(rounded);
}

/**
 * Reads a money field that may contain grouping separators the user typed or
 * pasted ("1.250.000", "1 250 000"). Returns null for anything not numeric, so
 * an empty field stays "unset" rather than collapsing to 0.
 */
export function parseVndInput(value: string): number | null {
  const digits = value.replace(/[^\d]/g, '');
  if (digits.length === 0) return null;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Groups digits as the user types, so a rate field stays readable: "1250000" -> "1.250.000". */
export function formatVndInput(amount: number | null): string {
  return amount === null ? '' : VND.format(amount);
}
