import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { clamp01, hexToHsv, hsvToHex, prefersLightText } from '../../lib/colorConvert';

interface SpectrumPickerProps {
  /** "#rrggbb". */
  value: string;
  onChange: (hex: string) => void;
}

/** Arrow key nudge; Shift multiplies it for a coarse sweep. */
const STEP = 0.01;
const HUE_STEP = 2;

const HUE_GRADIENT =
  'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)';

/**
 * Saturation/value square plus a hue strip — the picker shape VS Code, Figma and
 * every design tool use.
 *
 * A grid of fixed swatches can only offer the colours someone thought of in
 * advance; dragging reaches the whole space, and more importantly it makes the
 * two adjustments people actually want — "same colour but paler", "same shade,
 * different hue" — a single straight drag each.
 *
 * Hue is held in local state rather than read back from `value` on every render.
 * Black and white have no hue at all, so sliding brightness to zero would
 * otherwise snap the strip back to red and the colour could not be brought back
 * up the way it went down.
 */
export function SpectrumPicker({ value, onChange }: SpectrumPickerProps) {
  const { s, v } = hexToHsv(value);
  const [hue, setHue] = useState(() => hexToHsv(value).h);

  const squareRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);

  // Follow the hue of a colour set from outside — a preset swatch, a pasted hex
  // — but only when that colour actually has one to read.
  useEffect(() => {
    const hsv = hexToHsv(value);
    if (hsv.s > 0.001 && hsv.v > 0.001) setHue(hsv.h);
  }, [value]);

  const applyFromSquare = useCallback(
    (clientX: number, clientY: number) => {
      const rect = squareRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const nextS = clamp01((clientX - rect.left) / rect.width);
      const nextV = 1 - clamp01((clientY - rect.top) / rect.height);
      onChange(hsvToHex(hue, nextS, nextV));
    },
    [hue, onChange]
  );

  const applyFromHue = useCallback(
    (clientX: number) => {
      const rect = hueRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0) return;
      const nextHue = clamp01((clientX - rect.left) / rect.width) * 360;
      setHue(nextHue);
      // A fully black or white swatch has no visible hue, so dragging the strip
      // would look dead. Lifting it into a real colour is what the user is
      // plainly asking for by touching the hue control at all.
      onChange(hsvToHex(nextHue, s === 0 ? 1 : s, v === 0 ? 1 : v));
    },
    [onChange, s, v]
  );

  /** Pointer capture keeps the drag alive once the cursor leaves the box — the whole point of a drag control. */
  function dragHandlers(apply: (x: number, y: number) => void) {
    return {
      onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.focus();
        apply(e.clientX, e.clientY);
      },
      onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        apply(e.clientX, e.clientY);
      },
      onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => {
        e.currentTarget.releasePointerCapture(e.pointerId);
      },
    };
  }

  function onSquareKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? STEP * 10 : STEP;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    onChange(hsvToHex(hue, clamp01(s + move[0]), clamp01(v + move[1])));
  }

  function onHueKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    const step = (e.shiftKey ? HUE_STEP * 10 : HUE_STEP) * (e.key === 'ArrowLeft' ? -1 : 1);
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const nextHue = (((hue + step) % 360) + 360) % 360;
    setHue(nextHue);
    onChange(hsvToHex(nextHue, s === 0 ? 1 : s, v === 0 ? 1 : v));
  }

  const thumbRing = prefersLightText(value) ? 'ring-white/90' : 'ring-slate-900/70';

  return (
    <div className="space-y-2.5 select-none">
      <div
        ref={squareRef}
        role="application"
        aria-label="Chọn độ đậm và độ sáng"
        tabIndex={0}
        onKeyDown={onSquareKeyDown}
        {...dragHandlers(applyFromSquare)}
        className="relative h-36 w-full rounded-xl cursor-crosshair touch-none outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-indigo-500 dark:ring-offset-slate-800"
        style={{
          // White across, black down, over the pure hue: the standard SV square.
          backgroundImage: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)`,
          backgroundColor: hsvToHex(hue, 1, 1),
        }}
      >
        <span
          className={`absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ${thumbRing} shadow pointer-events-none`}
          style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, backgroundColor: value }}
        />
      </div>

      <div
        ref={hueRef}
        role="slider"
        aria-label="Chọn tông màu"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hue)}
        tabIndex={0}
        onKeyDown={onHueKeyDown}
        {...dragHandlers((x) => applyFromHue(x))}
        className="relative h-4 w-full rounded-full cursor-pointer touch-none outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-indigo-500 dark:ring-offset-slate-800"
        style={{ backgroundImage: HUE_GRADIENT }}
      >
        <span
          className="absolute top-1/2 w-5 h-5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white shadow-md border border-black/10 pointer-events-none"
          style={{ left: `${(hue / 360) * 100}%`, backgroundColor: hsvToHex(hue, 1, 1) }}
        />
      </div>
    </div>
  );
}
