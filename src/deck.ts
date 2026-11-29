/**
 * Deck presentation: a figure for a slide engine.
 *
 * A slide wants the drawing, not the page furniture. `renderDeck` returns the figure's wide SVG with one
 * `<style>` holding every mark rule scoped to that SVG (and the host's palette), without the finding heading,
 * the HTML table or the data disclosure. `figureFootnote` keeps what the footer line needs: method, n,
 * exclusions and sources. `palette` turns a plain object of hex roles into the `--chart-*` overrides, so
 * charts stays independent of any brand-profile schema.
 */

import { figureCss } from "./css.generated.js";
import { sourceItems } from "./block.js";
import { esc } from "./text.js";
import type { Figure } from "./types.js";

/** Colour roles a deck engine maps its brand profile to. Every colour is `#rgb` or `#rrggbb`. */
export interface DeckColours {
  /** Text and strong marks. */
  ink: string;
  /** Secondary text, axis labels and tick labels. */
  inkMuted: string;
  /** Outlines and unfilled marks; defaults to `inkMuted`. */
  muted?: string;
  /** Gridlines. */
  grid: string;
  /** Rules between rows. */
  rule: string;
  /** The slide background; its lightness picks `color-scheme`. */
  canvas: string;
  /** A hover or band wash. */
  shade: string;
  /** The default mark colour. */
  accent: string;
  /** Categorical series, 1 to 8 colours; fewer than 8 repeat from the start. */
  series: readonly string[];
  /** An ordered ramp, light to strong, two colours or more; the tier ladder C, B, A, S samples it. */
  sequential: readonly string[];
  /** A diverging scale: negative end, midpoint, positive end. */
  diverging: { neg: string; mid: string; pos: string };
  /** Status: a pass, and a breach or failure. */
  pass: string;
  breach: string;
  /** Font stacks, used as `--font-sans` and `--font-mono`. */
  fonts?: { sans?: string; mono?: string };
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const FONT = /^[\w\s,"'.-]+$/;

function hex(role: string, value: unknown): string {
  if (typeof value !== "string" || !HEX.test(value)) throw new Error(`palette: ${role} must be a #rgb or #rrggbb colour, got ${JSON.stringify(value)}.`);
  return value.toLowerCase();
}

function rgb(color: string): [number, number, number] {
  const full = color.length === 4 ? `#${[...color.slice(1)].map((c) => c + c).join("")}` : color;
  return [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

const toHex = (channels: number[]) => `#${channels.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;

/** A point along an ordered ramp, `t` from 0 to 1, interpolated in sRGB. */
function ramp(stops: readonly string[], t: number): string {
  const at = t * (stops.length - 1), i = Math.min(Math.floor(at), stops.length - 2), f = at - i;
  const a = rgb(stops[i]!), b = rgb(stops[i + 1]!);
  return toHex(a.map((channel, k) => channel + (b[k]! - channel) * f));
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
function luminance(color: string): number {
  const [r, g, b] = rgb(color).map((c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * The `--chart-*` custom properties for `colours`, as declarations (`--chart-ink:#111;...`) to place in any rule:
 * `:root{${palette(c)}}`, a slide's `style` attribute, or `renderFigure`'s `palette` option. Throws on a missing
 * role or a value that is not a hex colour.
 */
export function palette(colours: DeckColours): string {
  if (colours === null || typeof colours !== "object") throw new Error("palette: colours must be an object of hex roles.");
  const c = (role: keyof DeckColours) => hex(role, colours[role]);
  const ink = c("ink"), inkMuted = c("inkMuted"), canvas = c("canvas");
  const muted = colours.muted === undefined ? inkMuted : hex("muted", colours.muted);
  if (!Array.isArray(colours.series) || colours.series.length < 1 || colours.series.length > 8) throw new Error("palette: series needs 1 to 8 colours.");
  const series = colours.series.map((value, i) => hex(`series[${i}]`, value));
  if (!Array.isArray(colours.sequential) || colours.sequential.length < 2) throw new Error("palette: sequential needs at least 2 colours, light to strong.");
  const sequential = colours.sequential.map((value, i) => hex(`sequential[${i}]`, value));
  const diverging = colours.diverging;
  if (diverging === null || typeof diverging !== "object") throw new Error("palette: diverging needs neg, mid and pos.");
  const pass = c("pass"), breach = c("breach");
  const out: Array<[string, string]> = [
    ["--chart-ink", ink], ["--chart-ink-muted", inkMuted], ["--chart-muted", muted], ["--chart-grid", c("grid")], ["--chart-rule", c("rule")],
    ["--chart-canvas", canvas], ["--chart-shade", c("shade")], ["--chart-accent", c("accent")],
  ];
  for (let i = 0; i < 8; i++) out.push([`--chart-series-${i + 1}`, series[i % series.length]!]);
  for (let i = 0; i < 3; i++) out.push([`--chart-category-${i + 1}`, series[i % series.length]!]);
  out.push(["--chart-category-other", muted]);
  for (let i = 0; i < 4; i++) out.push([`--chart-checker-${i}`, series[i % series.length]!]);
  ["c", "b", "a", "s"].forEach((tier, i) => out.push([`--chart-tier-${tier}`, ramp(sequential, i / 3)]));
  out.push(["--chart-diverging-neg", hex("diverging.neg", diverging.neg)], ["--chart-diverging-mid", hex("diverging.mid", diverging.mid)], ["--chart-diverging-pos", hex("diverging.pos", diverging.pos)]);
  out.push(["--chart-pass", pass], ["--chart-breach", breach], ["--chart-outcome-ok", pass], ["--chart-ending-solved", pass], ["--chart-ending-died", breach]);
  for (const [key, value] of [["--font-sans", colours.fonts?.sans], ["--font-mono", colours.fonts?.mono]] as const) {
    if (value === undefined) continue;
    if (typeof value !== "string" || !FONT.test(value)) throw new Error(`palette: ${key} is not a font stack.`);
    out.push([key, value]);
  }
  out.push(["color-scheme", luminance(canvas) < 0.4 ? "dark" : "light"]);
  return out.map(([key, value]) => `${key}:${value}`).join(";");
}

/** Splits CSS into top-level rules and at-rules, with comments removed. */
function topLevel(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const units: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0) { units.push(text.slice(start, i + 1).trim()); start = i + 1; }
  }
  return units.filter(Boolean);
}

const PAGE = /\.tgc-(?:figure|wide|narrow|plot|accessible-data|phone-plot|wide-fallback|view|scroll|table|scalar-table|notes|data|read|lede|finding|noteref|context|status|sources|refusals|backlink)\b/;

function scoped(selector: string, attribute: string): string {
  const parts: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i <= selector.length; i++) {
    const ch = selector[i];
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if ((ch === "," && depth === 0) || i === selector.length) { parts.push(selector.slice(from, i).trim()); from = i + 1; }
  }
  const root = `svg[${attribute}]`;
  return parts.map((part) => {
    if (part.startsWith(":where(:root)")) return root + part.slice(":where(:root)".length);
    if (part === ".tgc-svg" || part.startsWith(".tgc-svg ")) return `svg.tgc-svg[${attribute}]${part.slice(".tgc-svg".length)}`;
    return `${root} ${part}`;
  }).join(", ");
}

function scopeUnit(unit: string, attribute: string): string {
  const open = unit.indexOf("{");
  const head = unit.slice(0, open).trim(), body = unit.slice(open + 1, unit.lastIndexOf("}"));
  if (head.startsWith("@")) return `${head}{${topLevel(body).map((inner) => scopeUnit(inner, attribute)).join("")}}`;
  return `${scoped(head, attribute)}{${body.trim()}}`;
}

/** The mark rules of `figureCss` (everything after its page chrome), scoped to one deck SVG. */
export function deckCss(scope: string, colours?: string): string {
  const attribute = `data-tgc-deck="${scope}"`;
  const marks = figureCss.slice(figureCss.indexOf("/* Marks */"));
  const rules = topLevel(marks).filter((unit) => !PAGE.test(unit.startsWith("@") ? unit : unit.slice(0, unit.indexOf("{")))).map((unit) => scopeUnit(unit, attribute));
  return rules.join("\n") + (colours ? `\nsvg[${attribute}]{${colours}}` : "");
}

export interface DeckOptions {
  /** `palette(...)` output. Omit when the page already defines the `--chart-*` tokens. */
  palette?: string;
  /** A unique name for this SVG's scoped rules; defaults to the figure id. */
  scope?: string;
}

const slug = (id: string) => id.replace(/[^a-z0-9-]+/gi, "-").toLowerCase();

/** One `<style>` and the bare wide SVG, for a slide. */
export function renderDeck(f: Figure, options: DeckOptions = {}): string {
  const scope = slug(options.scope ?? f.id);
  if (!scope) throw new Error("renderFigure: a deck scope needs letters or digits.");
  if (options.palette !== undefined && (typeof options.palette !== "string" || /[<>{}]/.test(options.palette))) throw new Error("renderFigure: deck palette must be the string palette() returns.");
  const label = esc(`${f.finding} ${f.lede}`);
  const svg = f.svg.wide.replace(/^<svg([^>]*)>/, (_, attrs: string) => `<svg${attrs.replace(/\saria-hidden="true"/, "").replace(/\sfocusable="false"/, "")} role="img" aria-label="${label}" data-tgc-deck="${scope}">`);
  return `<style>${deckCss(scope, options.palette)}</style>${svg}`;
}

/** What a slide footer states about a figure: method, n, exclusions and sources, as plain text. */
export interface FigureFootnote {
  method: string;
  n: string;
  exclusions: string[];
  sources: Array<{ label: string; href: string }>;
  /** One line: method, n, exclusions, then "Source: a, b". */
  text: string;
}

export function figureFootnote(f: Figure): FigureFootnote {
  sourceItems(f);
  const sources = (f.sources ?? []).map(({ label, href }) => ({ label, href }));
  const names = sources.map((s) => s.label.trim());
  const text = [f.note.method, f.note.n, ...f.note.exclusions, names.length ? `${names.length === 1 ? "Source" : "Sources"}: ${names.join(", ")}.` : ""].map((part) => part.trim()).filter(Boolean).join(" ");
  return { method: f.note.method, n: f.note.n, exclusions: [...f.note.exclusions], sources, text };
}
