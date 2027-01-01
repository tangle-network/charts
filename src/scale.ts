/** Scales and ticks, one implementation for every figure. Pixel coordinates follow SVG: +y points down. */

export type Bounds = readonly [number, number];
export type YScale = "linear" | "log";

/** How far along `domain` a value lies, 0 to 1. A log domain must be positive. */
export function share([from, to]: Bounds, type: YScale = "linear"): (value: number) => number {
  if (type === "log") { const span = Math.log(to / from) || 1; return (value) => Math.log(value / from) / span; }
  const span = to - from || 1;
  return (value) => (value - from) / span;
}

/** A value's pixel. Pass a reversed range to put small values right, or at the bottom. */
export function scale(domain: Bounds, [start, end]: Bounds, type?: YScale): (value: number) => number {
  const along = share(domain, type);
  return (value) => start + along(value) * (end - start);
}

/** Round values to label inside `domain`: about `count` on a linear axis, 1, 2 and 5 times powers of ten on a log one. */
export const ticks = ([from, to]: Bounds, count: number, type?: YScale): number[] => type === "log" ? logTicks(from, to) : linearTicks(from, to, count);

/** Evenly spaced ticks at 1, 2 or 5 × 10^k, about `count` of them. */
export function linearTicks(min: number, max: number, count: number): number[] {
  const span = max - min;
  if (span <= 0) return [min];
  const rough = span / count;
  const exp = 10 ** Math.floor(Math.log10(rough));
  const fraction = rough / exp;
  const step = (fraction < 1.5 ? 1 : fraction < 3 ? 2 : fraction < 7 ? 5 : 10) * exp;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) {
    out.push(Number(v.toFixed(10)));
  }
  return out;
}

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
/** Steps a clock axis may take, in ms. */
export const CLOCK_STEPS: readonly number[] = [
  1, 2, 5, 10, 20, 50, 100, 200, 500, ...[1, 2, 5, 10, 15, 30].map((n) => n * SECOND), ...[1, 2, 5, 10, 15, 30].map((n) => n * MINUTE),
  ...[1, 2, 3, 6, 12].map((n) => n * HOUR), ...[1, 2, 7, 14, 30].map((n) => n * DAY),
];

/** Ticks from zero on whole seconds, minutes, hours or days, at most `count` steps of them; under ten seconds they are decimal. */
export function durationTicks(maxMs: number, count: number): number[] {
  const step = CLOCK_STEPS.find((ms) => ms >= SECOND && maxMs / ms <= count);
  if (!step || maxMs < 10 * SECOND) return linearTicks(0, maxMs, count);
  return Array.from({ length: Math.floor(maxMs / step) + 1 }, (_, i) => i * step);
}

/**
 * Log ticks: the coarsest mantissa set that puts at least three ticks inside
 * the domain, so a narrow domain still reads.
 */
export function logTicks(min: number, max: number): number[] {
  const sets = [[1], [1, 2, 5], [1, 2, 3, 5], [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8]];
  let best: number[] = [];
  for (const mantissas of sets) {
    const out: number[] = [];
    for (let e = Math.floor(Math.log10(min)) - 1; e <= Math.ceil(Math.log10(max)); e++) {
      for (const m of mantissas) {
        const v = Number((m * 10 ** e).toPrecision(6));
        if (v >= min && v <= max) out.push(v);
      }
    }
    best = out;
    if (out.length >= 3) break;
  }
  return best;
}

/** Widens [lo, hi] geometrically to span at least `minFactor`, then pads each side by `pad`. */
export function logDomain(lo: number, hi: number, minFactor = 3, pad = 1.25): [number, number] {
  let a = lo;
  let b = hi;
  if (b / a < minFactor) {
    const centre = Math.sqrt(a * b);
    const half = Math.sqrt(minFactor);
    a = centre / half;
    b = centre * half;
  }
  return [a / pad, b * pad];
}
