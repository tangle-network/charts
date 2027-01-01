export { type RenderFigureOptions, renderFigure, renderNotes, renderRefusals } from "./block.js";
export { type BreakdownOptions, breakdown } from "./breakdown.js";
export { type DumbbellRow, type DumbbellsOptions, dumbbells } from "./dumbbells.js";
export { histogram, type HistogramMarker, type HistogramOptions, type HistogramRow } from "./histogram.js";
export { type CallState, dotStrip, type CallStripOptions, type CallStripRow } from "./dot-strip.js";
export { scatter, type ScatterAxis, type ScatterOptions, type ScatterPoint } from "./scatter.js";
export { slope, type SlopeOptions, type SlopeRow } from "./slope.js";
export { type DeckColours, type DeckOptions, type FigureFootnote, deckCss, figureFootnote, palette } from "./deck.js";
export { type StaticSize } from "./size.js";
export { heatmap, type HeatmapCell, type HeatmapColumn, type HeatmapOptions, type HeatmapRow, type HeatmapStatus } from "./heatmap.js";
export { forestRows, type ForestRow, type ForestRowsOptions } from "./forest-rows.js";
export { latencyRange, type LatencyRangeOptions, type LatencyRangeRow } from "./latency-range.js";
export { phaseWaterfall, type PhaseWaterfallOptions, type WaterfallPhase } from "./phase-waterfall.js";
export { runCurves, type CurveRun, type RunAmounts, type RunAverage, type RunAxis, type RunCurvesData, type RunCurvesOptions, type RunEndState, type RunEvent, type RunLine, type RunVersion, type RunView } from "./run-curves.js";
export { sequenceRing, type SequenceRingOptions } from "./sequence-ring.js";
export { type ComparisonIntervalsOptions, comparisonIntervals } from "./comparison-intervals.js";
export { type CostFrontierOptions, costFrontier } from "./cost-frontier.js";
export { chartTokensCss, figureCss } from "./css.generated.js";
export { duration, formatSpanDuration, formatCost, formatCount, formatCompact, formatClock, formatUtcTime, percentile, rateOrder } from "./format.js";
export { type RateIdentity } from "./identity.js";
export { type RankedRatesOptions, rankedRates } from "./ranked-rates.js";
export { type TaskMatrixOptions, taskMatrix } from "./task-matrix.js";
export {
  type BreakdownInput,
  type ComparisonRow,
  type CostBasis,
  type Estimate,
  type Exclusion,
  type Figure,
  type FigureSource,
  type FigureStatus,
  type Interval,
  type IntervalMethod,
  isRefusal,
  type MatrixCell,
  type RateRow,
  type Refusal,
  type Setup,
  type Tier,
  type TierCounts,
} from "./types.js";

export { metricBars, type MetricBarsOptions, type MetricRow } from "./metric-bars.js";
export { HERO_COLORS, type Hero, type HeroMotif, type HeroOptions, renderHero } from "./hero.js";
export { timeSeries, type TimePoint, type TimeSeriesOptions, type TimeSeriesRow } from "./time-series.js";
export { type XCategory, type YTarget, type YTick } from "./axis.js";
export { type YScale } from "./scale.js";
export { type PointFields, type PointGlyph } from "./points.js";
export { CHECKER_HUES, checkerColor, ENDING_COLORS, ENDING_ORDER, OUTCOME_COLORS, OUTCOME_ORDER } from "./outcomes.js";
export type { RunEnding } from "./outcomes.js";
export { type BandKind, type ChartBand, type ChartMark, type MarkKind, type MarkVerdict } from "./events.js";
export { type TickOutcome, timeline, type TimelineLane, type TimelineOptions, type TimelineSpan, type TimelineTick } from "./timeline.js";
export { type MultiplePanel, smallMultiples, type SmallMultiplesOptions } from "./small-multiples.js";
export { type Observations } from "./scalar.js";
export { type DotGroup, type DotGroupRect, type UnitDotLayout, unitDotLayout, type UnitDotOptions } from "./unit-dots.js";

export { reportedCount, sumReportedCounts, type FlowMarker, type FlowOutcome, type FlowSpan, type FlowTrace } from "./flow-trace.js";
export { catalogPrice, otlpFlowTrace, type OtlpSpan, type OtlpTraceOptions, parseOtlpJsonl } from "./otlp-trace.js";
