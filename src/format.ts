import type { FlowTrace } from "./flow-trace.js";
import { formatCompact, formatCost, formatSpanDuration } from '@tangle-network/ui/utils/format';
export { formatAxisDuration as duration, formatCompact, formatSpanDuration, formatCost, formatCount, formatClock, formatLocalTime, formatUtcTime } from '@tangle-network/ui/utils/format';
import type { CostBasis, Estimate, Interval, IntervalMethod, RateRow, Tier, TierCounts } from "./types.js";

/** Bind the basis to the value even where the trace summary is hidden. */
export function costBasisLabel(basis: FlowTrace["costBasis"]): string {
  return basis === "list" ? "list price" : basis === "billed" ? "billed" : "";
}

// Rounding a floor up or a ceiling down overstates the precision of a receipt.
function priceScale(roundingMode: "floor" | "ceil") {
  const base = { style: "currency", currency: "USD", roundingMode } as const;
  return {
    cents: new Intl.NumberFormat("en-US", base),
    fractional: new Intl.NumberFormat("en-US", { ...base, maximumFractionDigits: 4 }),
    tiny: new Intl.NumberFormat("en-US", { ...base, maximumSignificantDigits: 2 }),
  };
}

const bounds = { lower: priceScale("floor"), upper: priceScale("ceil") };

export function traceAmount(usd: number, bound?: FlowTrace["costBound"]): string {
  if (!bound) return formatCost(usd);
  const scale = bounds[bound];
  const format = usd > 0 && usd < .0001 ? scale.tiny : usd > 0 && usd < .1 ? scale.fractional : scale.cents;
  return (bound === "lower" ? "≥" : "≤") + format.format(usd);
}

export function formatTraceCost(usd: number, basis: FlowTrace["costBasis"], bound?: FlowTrace["costBound"]): string {
  const label = costBasisLabel(basis);
  const price = traceAmount(usd, bound);
  return label ? `${price} ${label}` : price;
}

export const TIERS_BEST_FIRST: Tier[] = ["S", "A", "B", "C", "F"];
const LADDER: Tier[] = ["F", "C", "B", "A", "S"];

/** How many grades reach `floor`. */
export function tiersAtLeast(tiers: TierCounts, floor: Tier): number {
  return LADDER.slice(LADDER.indexOf(floor)).reduce((sum, tier) => sum + tiers[tier], 0);
}

/** Whether every tier count is a whole number of at least 0. */
export const countsTiers = (tiers: TierCounts): boolean => LADDER.every((tier) => Number.isInteger(tiers[tier]) && tiers[tier] >= 0);

/** A value to three significant digits: the default where a caller gives no format. */
export const plainValue = (value: number): string => String(Number(value.toPrecision(3)));

export function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/** A difference in points: "+25 pts". */
export function pts(value: number): string {
  const n = Math.round(value * 100);
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)} pts`;
}

/** Axis ticks: "$30", "$2.5", "$0.05". */
export function usdTick(value: number): string {
  return value < 0.01 ? formatCost(value) : `$${Number(value.toPrecision(2)).toLocaleString("en-US", { maximumFractionDigits: 4 })}`;
}

// One formatter for every call: making one costs more than all the text of a long table.
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const plain = (value: number) => value !== 0 && Math.abs(value) < 0.01 ? String(Number(value.toPrecision(2))) : decimal.format(value);

/** Writes an amount in its unit: "12%", "2.5x", "1m 30s", "$0.12", "1.2M tokens". Any other unit follows its number, and an empty one leaves it plain. */
export function formatUnit(unit: string): (value: number) => string {
  const signed = (format: (value: number) => string) => (value: number) => (value < 0 ? `-${format(-value)}` : format(value));
  if (unit === "ms") return signed(formatSpanDuration);
  if (unit === "usd") return signed(formatCost);
  if (unit === "tokens") return (value) => `${formatCompact(value)} tokens`;
  if (unit === "%" || unit === "x") return (value) => `${plain(value)}${unit}`;
  return (value) => (unit ? `${plain(value)} ${unit}` : plain(value));
}

export function kn(k: number, n: number): string {
  return `${k}/${n}`;
}

/** The nearest-rank percentile of `values` at `p` (0 to 100); null for none. The values need no order. */
export const percentile = (values: readonly number[], p: number): number | null => values.length ? [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.max(0, Math.ceil((p / 100) * values.length) - 1))]! : null;

export const METHOD_NAME: Record<IntervalMethod, string> = {
  "student-t": "Student's t",
  "binomial-ranks": "binomial rank",
  "task-cluster-bootstrap": "task-clustered bootstrap",
  "mcnemar-exact": "exact McNemar",
  wilson: "Wilson score",
};

/** "95% Wilson score" */
export function intervalName(interval: Interval): string {
  return `${Math.round((interval.level ?? 0) * 100)}% ${interval.method ? METHOD_NAME[interval.method] : ""}`.trim();
}

/** Why an interval cannot be drawn, or null when it can. */
export function intervalGap(interval: Interval | null): string | null {
  if (!interval) return "no interval";
  const missing = [interval.level === null ? "level" : "", interval.method === null ? "method" : ""].filter(Boolean);
  if (missing.length) return `the interval names no ${missing.join(" or ")}`;
  if (!(interval.method! in METHOD_NAME)) return "the interval method is unknown";
  if (!Number.isFinite(interval.level) || interval.level! <= 0 || interval.level! >= 1) return "the interval level is outside 0–1";
  if (!Number.isFinite(interval.lower) || !Number.isFinite(interval.upper)) return "the interval bounds are not finite";
  if (!(interval.lower <= interval.upper)) return "the interval bounds are out of order";
  return null;
}

/** Whether a rate bar may be drawn for this estimate. */
export function drawable(estimate: Estimate): boolean {
  return estimate === "descriptive" || estimate === "bootstrap";
}

export function estimateNote(estimate: Estimate, units: number): string {
  if (estimate === "none") return units === 1 ? "1 unit" : `${units} units`;
  if (estimate === "insufficient") return "too few units";
  return "";
}

/**
 * The positive cost per pass this figure can print or place, or null.
 * A zero value needs a separate verified-free representation; this field alone
 * cannot distinguish a free run from missing spend, so it prints "unknown".
 */
export function perPass(cost: { perSolvedUsd: number | null; basis: CostBasis }): number | null {
  return cost.basis !== "unknown" && cost.perSolvedUsd !== null && Number.isFinite(cost.perSolvedUsd) && cost.perSolvedUsd > 0
    ? cost.perSolvedUsd
    : null;
}

/** "$23.76", "$23.76 est.", "unknown", "no pass" */
export function costText(cost: { perSolvedUsd: number | null; basis: CostBasis }, solved: number): string {
  if (solved === 0) return "no pass";
  const value = perPass(cost);
  if (value === null) return "unknown";
  return cost.basis === "receipts" ? formatCost(value) : `${formatCost(value)} est.`;
}

/** Wilson can describe an eligible rate; clustered bootstrap needs the producer's bootstrap class. */
export function rateIntervalGap(row: Pick<RateRow, "estimate" | "interval" | "rate">): string | null {
  if (!drawable(row.estimate)) return `${row.estimate} estimate`;
  if (!Number.isFinite(row.rate) || row.rate < 0 || row.rate > 1) return "rate is outside 0–1";
  const gap = intervalGap(row.interval);
  if (gap) return gap;
  if (row.interval!.method === "mcnemar-exact") return "exact McNemar applies to paired comparisons, not rates";
  if (row.estimate === "descriptive" && row.interval!.method !== "wilson") {
    return `descriptive estimate does not support ${intervalName(row.interval!)}`;
  }
  if (row.interval!.lower < 0 || row.interval!.upper > 1) return "the rate interval is outside 0–1";
  if (row.rate < row.interval!.lower - 1e-6 || row.rate > row.interval!.upper + 1e-6) {
    return "the rate falls outside its interval";
  }
  return null;
}

/** "45%", or why no rate is drawn. */
export const rateText = (row: Pick<RateRow, "rate" | "estimate" | "attempts">): string => drawable(row.estimate) ? pct(row.rate) : estimateNote(row.estimate, row.attempts);

/** "30%–60%" */
export const rateRange = (interval: Interval): string => `${pct(interval.lower)}–${pct(interval.upper)}`;

/** The interval's table cell. */
export function rateIntervalCell(row: RateRow): string {
  const gap = rateIntervalGap(row);
  return gap === null ? `${rateRange(row.interval!)} (${intervalName(row.interval!)}, ${row.attempts} attempts)` : `not drawn (${gap})`;
}

/** Check the source arithmetic before using a rate in a finding or a mark. */
export function rateDataGap(row: Pick<RateRow, "solved" | "attempts" | "rate" | "estimate">): string | null {
  if (!Number.isInteger(row.attempts) || row.attempts < 0 || !Number.isInteger(row.solved) || row.solved < 0 || row.solved > row.attempts) {
    return "passed and attempt counts are invalid";
  }
  if (!Number.isFinite(row.rate) || row.rate < 0 || row.rate > 1) return "rate is outside 0–1";
  if (row.attempts > 0 && Math.abs(row.rate - row.solved / row.attempts) > 1e-6) return "rate disagrees with passed/attempts";
  if (row.attempts === 0 && row.rate !== 0) return "rate has no attempts";
  if (drawable(row.estimate) && row.attempts === 0) return "drawable estimate has no attempts";
  return null;
}

/**
 * The order rows are drawn in. Ranked rows keep their rank. Otherwise rows
 * with enough units to draw a rate come first, highest rate first; rows with
 * too few units follow, most units first, so a 1/1 row never heads the list.
 */
export function rateOrder<T extends Pick<RateRow, "rank" | "rate" | "estimate" | "attempts">>(rows: readonly T[]): T[] {
  if (rows.length > 0 && rows.every((row) => row.rank !== null && row.estimate === "bootstrap")) {
    return [...rows].sort((a, b) => a.rank! - b.rank!);
  }
  const drawn = rows.filter((row) => drawable(row.estimate)).sort((a, b) => b.rate - a.rate);
  const counted = rows.filter((row) => !drawable(row.estimate)).sort((a, b) => b.attempts - a.attempts);
  return [...drawn, ...counted];
}

/** "2A 1F" */
export function tierSummary(tiers: TierCounts | null, unmeasured = 0, flagged = 0): string {
  const parts = tiers ? TIERS_BEST_FIRST.filter((t) => tiers[t] > 0).map((t) => `${tiers[t]}${t}`) : [];
  if (flagged) parts.push(`${flagged} flagged`);
  if (unmeasured) parts.push(`${unmeasured}U`);
  return parts.join(" ");
}

export function tierTotal(tiers: TierCounts | null): number {
  return tiers ? LADDER.reduce((sum, t) => sum + tiers[t], 0) : 0;
}

