/**
 * `taskMatrix`: where each setup succeeds and fails.
 *
 * Rows are tasks in the given (registered) order; columns are setups in rank
 * order when every setup is ranked, otherwise in the given order. Each cell
 * draws one 12 px tile per attempt, best first, then `solved/attempts`.
 * App Grade tiles fill by tier and F is an outline; U (unable to measure) is a
 * dashed outline and an integrity-flagged grade is a struck outline. Runner
 * verification fills solved tiles with the accent. A lens matrix (`show:
 * "means"`) prints each mean with a bar on one shared scale.
 *
 * Refuses: a fill for an attempt without a grade (outline with a dot); a zero
 * for a cell that never ran ("·"); counts that do not add up; any column order
 * but the given rank.
 */

import { countsTiers, kn, TIERS_BEST_FIRST, tiersAtLeast, tierSummary, tierTotal, formatCost } from "./format.js";
import { type Drawing, figure, renders, type StaticSize } from "./size.js";
import { circle, hbar, line, NARROW, rect, svgRoot, text, titled } from "./svg.js";
import { table } from "./table.js";
import { capitalize, listJoin, plural, textBlock, textWidth, wrap } from "./text.js";
import type { Exclusion, Figure, MatrixCell, Refusal, Setup, Tier, TierCounts } from "./types.js";

export interface TaskMatrixOptions extends StaticSize {
  /** The App Grade tier a pass needs; named in the legend. */
  passTier?: Tier;
  /** "attempts" draws a tile per attempt; "means" draws one tinted cell per mean. */
  show?: "attempts" | "means";
  /** Singular, lower-case nouns for rows, columns and one attempt. */
  nouns?: { task: string; setup: string; attempt?: string };
  /** The columns grade the same attempts (judges on one set of plants): the finding reports agreement. */
  agreement?: boolean;
  id?: string;
  excluded?: Exclusion[];
}

type TileKind = "S" | "A" | "B" | "C" | "F" | "flagged" | "unmeasured" | "ungraded" | "solved" | "open";

const TILE = 12;
const STEP = 14;

/** What each tile means, in the order the legend lists them. */
const KIND_LABEL: Record<TileKind, string> = {
  S: "S",
  A: "A",
  B: "B",
  C: "C",
  solved: "passed",
  F: "F",
  open: "did not pass",
  flagged: "flagged",
  unmeasured: "U, not measured",
  ungraded: "not graded",
};

function tilesOf(cell: MatrixCell): TileKind[] {
  const of = (kind: TileKind, count: number) => Array<TileKind>(count).fill(kind);
  const attempts = cell.attempts ?? 0, flagged = cell.flagged ?? 0, unmeasured = cell.unmeasured ?? 0;
  const held = [...of("flagged", flagged), ...of("unmeasured", unmeasured)];
  if (cell.tiers) {
    const graded = TIERS_BEST_FIRST.flatMap((tier) => of(tier, cell.tiers![tier]));
    return [...graded, ...held, ...of("ungraded", Math.max(0, attempts - graded.length - held.length))];
  }
  const rest = attempts - held.length;
  return cell.solved === null ? [...of("ungraded", rest), ...held] : [...of("solved", cell.solved), ...of("open", rest - cell.solved), ...held];
}

function tile(kind: TileKind, x: number, y: number): string {
  switch (kind) {
    case "S":
    case "A":
    case "B":
    case "C":
      return rect(x, y, TILE, TILE, `tgc-tier-${kind.toLowerCase()}`, 'rx="2"');
    case "solved":
      return rect(x, y, TILE, TILE, "tgc-bar", 'rx="2"');
    case "F":
    case "open":
      return rect(x + 0.75, y + 0.75, TILE - 1.5, TILE - 1.5, "tgc-open", 'rx="2"');
    case "flagged":
      return rect(x + 0.75, y + 0.75, TILE - 1.5, TILE - 1.5, "tgc-open", 'rx="2"') + line(x + 2, y + TILE - 2, x + TILE - 2, y + 2, "tgc-strike");
    case "unmeasured":
      return rect(x + 0.75, y + 0.75, TILE - 1.5, TILE - 1.5, "tgc-open tgc-dashed", 'rx="2"');
    case "ungraded":
      return rect(x + 0.75, y + 0.75, TILE - 1.5, TILE - 1.5, "tgc-open", 'rx="2"') + circle(x + TILE / 2, y + TILE / 2, 1.5, "tgc-dot");
  }
}

function cellText(cell: MatrixCell | undefined, means: boolean): string {
  if (!cell || (means ? cell.mean === null : cell.attempts === null)) return "·";
  if (means) return cell.mean!.toFixed(2);
  if (cell.attempts === 0) return "none counted";
  if (cell.solved !== null) return kn(cell.solved, cell.attempts!);
  if (cell.tiers) return tierSummary(cell.tiers, cell.unmeasured, cell.flagged);
  return tierSummary(null, cell.unmeasured, cell.flagged)
    ? `${cell.attempts} · ${tierSummary(null, cell.unmeasured, cell.flagged)}`
    : `${cell.attempts}`;
}

function describe(task: string, setup: Setup, cell: MatrixCell | undefined, means: boolean): string {
  if (!cell || (means ? cell.mean === null : cell.attempts === null)) return `${task} · ${setup.label}: not run`;
  if (means) return `${task} · ${setup.label}: mean ${cell.mean!.toFixed(2)}`;
  const parts = [`${task} · ${setup.label}`];
  if (cell.attempts === 0) parts.push("no attempt counts");
  else if (cell.solved !== null) parts.push(`${cell.solved} of ${cell.attempts} passed`);
  else parts.push(`${cell.attempts} ${plural(cell.attempts!, "attempt")}`);
  const tiers = tierSummary(cell.tiers, cell.unmeasured, cell.flagged);
  if (tiers) parts.push(tiers);
  if (cell.costUsd !== null) parts.push(cell.costUsd > 0 ? formatCost(cell.costUsd) : "cost unknown");
  return parts.join(" · ").replace(`${setup.label} · `, `${setup.label}: `);
}

function signature(cell: MatrixCell | undefined): string {
  if (!cell || cell.attempts === null) return "not run";
  return `${cell.attempts}|${tierSummary(cell.tiers, cell.unmeasured, cell.flagged)}`;
}

export function taskMatrix(
  tasks: string[],
  setupsIn: Setup[],
  cells: MatrixCell[],
  o: TaskMatrixOptions = {},
): Figure | Refusal {
  return figure(o.id ?? "task-matrix", o, () => taskMatrixFigure(tasks, setupsIn, cells, o));
}

function taskMatrixFigure(tasks: string[], setupsIn: Setup[], cells: MatrixCell[], o: TaskMatrixOptions): Drawing | string {
  const means = o.show === "means";
  const noun = { task: "task", setup: "setup", attempt: "attempt", ...o.nouns };
  if (tasks.length === 0 || setupsIn.length === 0) return `No ${noun.task} or no ${noun.setup} to draw.`;
  const setups = setupsIn.every((s) => s.rank !== null) ? [...setupsIn].sort((a, b) => a.rank! - b.rank!) : setupsIn;

  const byKey = new Map<string, MatrixCell>();
  for (const cell of cells) {
    const key = `${cell.task}\u0000${cell.setup}`;
    if (!tasks.includes(cell.task) || !setups.some((s) => s.id === cell.setup)) {
      return `A cell names ${cell.task} × ${cell.setup}, which is not in the ${noun.task} and ${noun.setup} lists.`;
    }
    if (byKey.has(key)) return `Two cells for ${cell.task} × ${cell.setup}.`;
    const counts = [cell.attempts, cell.solved, cell.unmeasured, cell.flagged];
    if (counts.some((n) => n !== null && n !== undefined && (!Number.isInteger(n) || n < 0))) {
      return `${cell.task} × ${cell.setup}: counts must be nonnegative whole numbers.`;
    }
    if (cell.tiers && !countsTiers(cell.tiers)) {
      return `${cell.task} × ${cell.setup}: tier counts must be nonnegative whole numbers.`;
    }
    if (cell.mean !== null && !Number.isFinite(cell.mean)) return `${cell.task} × ${cell.setup}: mean is not finite.`;
    if (cell.costUsd !== null && (!Number.isFinite(cell.costUsd) || cell.costUsd < 0)) {
      return `${cell.task} × ${cell.setup}: cost is invalid.`;
    }
    if (!means && cell.attempts !== null) {
      const graded = tierTotal(cell.tiers) + (cell.flagged ?? 0) + (cell.unmeasured ?? 0);
      if (graded > cell.attempts || (cell.solved !== null && cell.solved + (cell.flagged ?? 0) + (cell.unmeasured ?? 0) > cell.attempts)) {
        return `${cell.task} × ${cell.setup}: grades or passes exceed its ${cell.attempts} attempts.`;
      }
      if (o.passTier && cell.tiers && cell.solved !== null) {
        const passing = tiersAtLeast(cell.tiers, o.passTier);
        if (passing !== cell.solved) return `${cell.task} × ${cell.setup}: ${cell.solved} passes disagree with ${passing} grades at ${o.passTier} or better.`;
      }
    }
    byKey.set(key, cell);
  }
  const at = (task: string, setup: Setup) => byKey.get(`${task}\u0000${setup.id}`);
  const tasksN = `${tasks.length} ${plural(tasks.length, noun.task)}`;

  // Finding, keyed on what the cells carry.
  let finding: string;
  const passRule = cells.some((c) => c.solved !== null);
  if (means) {
    const leads = new Map<string, number>();
    for (const task of tasks) {
      const scored = setups.map((s) => ({ s, m: at(task, s)?.mean ?? null })).filter((x) => x.m !== null);
      if (scored.length < 2) continue;
      const top = Math.max(...scored.map((x) => x.m!));
      const leaders = scored.filter((x) => x.m === top);
      if (leaders.length === 1) leads.set(leaders[0]!.s.id, (leads.get(leaders[0]!.s.id) ?? 0) + 1);
    }
    const [leaderId, count] = [...leads.entries()].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
    finding = leaderId
      ? `${setups.find((s) => s.id === leaderId)!.label} has the highest mean on ${count} of ${tasksN}.`
      : `No ${noun.setup} has the highest mean on any ${noun.task}.`;
  } else if (o.agreement && setups.length > 1) {
    const k = tasks.filter((task) => new Set(setups.map((s) => signature(at(task, s)))).size === 1).length;
    finding =
      k === tasks.length
        ? `Every ${noun.setup} gave the same grades on all ${tasksN}.`
        : `Every ${noun.setup} gave the same grades on ${k} of ${tasksN}.`;
  } else if (passRule) {
    const everywhere = tasks.filter((task) => setups.every((s) => (at(task, s)?.solved ?? 0) > 0)).length;
    const perSetup = setups.map((s) => ({ s, k: tasks.filter((task) => (at(task, s)?.solved ?? 0) > 0).length }));
    const most = Math.max(...perSetup.map((x) => x.k));
    const leaders = perSetup.filter((x) => x.k === most).map((x) => x.s.label);
    const rest = perSetup.filter((x) => x.k !== most);
    if (setups.length > 1 && everywhere > 0) {
      finding = `Every ${noun.setup} passed at least once on ${everywhere} shared ${plural(everywhere, noun.task)} out of ${tasks.length}.`;
    } else if (most === 0) {
      finding = `No ${noun.task} passed for any ${noun.setup}.`;
    } else {
      const tail =
        rest.length && rest.every((x) => x.k === 0)
          ? `; ${rest.length === 1 ? rest[0]!.s.label : `every other ${noun.setup}`} on none`
          : "";
      finding = `${listJoin(leaders)} passed at least once on ${most} of ${tasksN}${tail}.`;
    }
  } else {
    const all = cells.reduce(
      (acc, c) => {
        for (const t of TIERS_BEST_FIRST) acc.tiers[t] += c.tiers?.[t] ?? 0;
        acc.u += c.unmeasured ?? 0;
        acc.f += c.flagged ?? 0;
        return acc;
      },
      { tiers: { S: 0, A: 0, B: 0, C: 0, F: 0 } as TierCounts, u: 0, f: 0 },
    );
    const graded = tierTotal(all.tiers) + all.u + all.f;
    finding = graded
      ? `${graded} graded ${plural(graded, noun.attempt)}: ${tierSummary(all.tiers, all.u, all.f)}.`
      : `No ${noun.attempt} in this matrix is graded.`;
  }

  const attempts = cells.reduce((s, c) => s + (c.attempts ?? 0), 0);
  const ran = cells.filter((c) => (means ? c.mean !== null : c.attempts !== null)).length;
  const excluded = (o.excluded ?? []).reduce((s, e) => s + e.count, 0);
  const lede = means
    ? `${ran} of ${tasks.length * setups.length} cells scored, over ${tasksN} and ${setups.length} ${plural(setups.length, noun.setup)}.`
    : `${attempts} ${plural(attempts, noun.attempt)} over ${tasksN} and ${setups.length} ${plural(setups.length, noun.setup)}${excluded ? `; ${excluded} more excluded` : ""}.`;

  const kinds = new Set<TileKind>();
  if (!means) for (const cell of cells) for (const k of tilesOf(cell)) kinds.add(k);
  const tiered = cells.some((c) => c.tiers !== null);
  const read = means
    ? `Each cell is one ${noun.setup}'s mean on one ${noun.task}, printed and drawn as a bar on a shared scale; · marks a pair never scored.`
    : tiered
      ? `One tile per ${noun.attempt}, best first: tiles fill by App Grade tier and an outline is F${o.passTier ? `; ${o.passTier} or better passes` : ""}. Tile order is not run order.`
      : `One tile per ${noun.attempt}: a filled tile passed and a plain outline did not. Dashed, dotted, and struck tiles keep their separate observation states. Tile order is not run order.`;

  const method = means
    ? `Each cell is the producer's mean score for one ${noun.setup} on one ${noun.task}.`
    : [
        tiered
          ? `Tiles show the App Grade tier of each ${noun.attempt}${o.passTier ? `, and ${o.passTier} or better counts as a pass` : ""}.`
          : `Filled tiles are the ${plural(2, noun.attempt)} the producer marks solved.`,
        kinds.has("unmeasured") ? `U marks ${noun.attempt === "attempt" ? "an attempt" : `a ${noun.attempt}`} the grader could not measure.` : "",
        kinds.has("flagged") ? "A struck tile is a grade that failed an integrity check and awaits human review; it never counts as a pass." : "",
        kinds.has("ungraded") ? `A dotted outline is ${noun.attempt === "attempt" ? "an attempt" : `a ${noun.attempt}`} with no grade.` : "",
      ]
        .filter(Boolean)
        .join(" ");

  const tableHtml = table(
    `${capitalize(noun.task)} by ${noun.setup}`,
    [{ label: capitalize(noun.task) }, ...setups.map((s) => ({ label: s.label, numeric: true }))],
    tasks.map((task) => [
      task,
      ...setups.map((s) => {
        const cell = at(task, s);
        const main = cellText(cell, means);
        const extra =
          !means && cell && cell.solved !== null && (cell.tiers || cell.unmeasured || cell.flagged)
            ? ` · ${tierSummary(cell.tiers, cell.unmeasured, cell.flagged)}` : "";
        const cost = cell && cell.costUsd !== null ? ` · ${formatCost(cell.costUsd)}` : "";
        return main === "·" ? "not run" : `${main}${extra}${cost}`;
      }),
    ]),
  );

  // Means share one scale from 0 to the larger of 1 and the largest mean.
  const scaleMax = Math.max(1, ...cells.map((c) => c.mean ?? 0));
  const legendKinds = (Object.keys(KIND_LABEL) as TileKind[]).filter((kind) => kinds.has(kind));

  return {
    finding,
    lede,
    read,
    svg: renders(o, (w) => wideMatrix(tasks, setups, at, means, legendKinds, o, scaleMax, w), () => blocks(tasks, setups, at, means, legendKinds, o, scaleMax, NARROW)),
    table: tableHtml,
    note: {
      method,
      n: means ? `${ran} scored cells.` : `${attempts} ${plural(attempts, noun.attempt)} in ${ran} cells.`,
      exclusions: (o.excluded ?? []).map((e) => `${e.count} ${plural(e.count, noun.attempt)} excluded: ${e.why}.`),
    },
  };
}

type At = (task: string, setup: Setup) => MatrixCell | undefined;

/** Tiles and the count for one cell, wrapped within `width`. Returns markup and height. */
function cellMarks(cell: MatrixCell | undefined, x: number, y: number, width: number, means: boolean, scaleMax = 1) {
  const label = cellText(cell, means);
  if (means) {
    if (!cell || cell.mean === null) return { svg: text(x, y + 16, "·", { cls: "tgc-ink-muted tgc-num" }), h: 24 };
    const barX = x + 44;
    const barW = Math.max(0, (Math.max(0, cell.mean) / scaleMax) * (width - 52));
    return {
      svg: text(x, y + 16, label, { cls: "tgc-ink tgc-num" }) + hbar(barX, y + 8, barW, 10, "tgc-bar"),
      h: 24,
    };
  }
  if (!cell || cell.attempts === null || cell.attempts === 0) {
    return { svg: text(x, y + 16, label, { cls: "tgc-ink-muted tgc-num" }), h: 24 };
  }
  const tiles = tilesOf(cell);
  const labelW = textWidth(label, 12, "mono");
  const perLine = Math.max(1, Math.floor((width - labelW - 8) / STEP));
  let svg = "";
  tiles.forEach((kind, i) => {
    svg += tile(kind, x + (i % perLine) * STEP, y + 6 + Math.floor(i / perLine) * STEP);
  });
  const lines = Math.ceil(tiles.length / perLine);
  const labelX = x + Math.min(tiles.length, perLine) * STEP + 4;
  svg += text(labelX, y + 16, label, { cls: cell.solved === 0 ? "tgc-ink-muted tgc-num" : "tgc-ink tgc-num" });
  return { svg, h: Math.max(24, lines * STEP + 10) };
}

function legend(kinds: TileKind[], width: number, y: number, o: TaskMatrixOptions): { svg: string; h: number } {
  if (kinds.length === 0) return { svg: "", h: 0 };
  let svg = "";
  let x = 0;
  let row = 0;
  const items: Array<{ kind: TileKind; label: string }> = kinds.map((kind) => ({
    kind,
    label: KIND_LABEL[kind] + (o.passTier && ["S", "A", "B", "C", "F"].includes(kind) && kind === o.passTier ? " (pass)" : ""),
  }));
  for (const item of items) {
    const w = STEP + textWidth(item.label, 12) + 16;
    if (x > 0 && x + w > width) {
      x = 0;
      row += 1;
    }
    svg += tile(item.kind, x, y + row * 20 + 2) + text(x + STEP + 2, y + row * 20 + 12, item.label, { cls: "tgc-ink-muted" });
    x += w;
  }
  return { svg, h: (row + 1) * 20 };
}

/** Narrowest setup column the grid draws: room for three tiles and a count. */
const MIN_COL = 76;
const GRID_X0 = 208;
const BLOCK_GAP = 24;
/** Narrowest setup block beside another: its tiles and count, and some of each task's name. */
const MIN_BLOCK = 200;

/**
 * The wide render. Setups are columns while each column fits its tiles and
 * count; with more setups than that, the wide render draws one block per
 * setup, as the phone view does, two blocks to a row.
 */
function wideMatrix(tasks: string[], setups: Setup[], at: At, means: boolean, kinds: TileKind[], o: TaskMatrixOptions, scaleMax: number, available: number): string {
  if ((available - GRID_X0) / setups.length < MIN_COL) return blocks(tasks, setups, at, means, kinds, o, scaleMax, available);
  const labelW = 196;
  const x0 = GRID_X0;
  const colW = (available - x0) / setups.length;
  let head = "";
  let headH = 0;
  for (const [j, s] of setups.entries()) {
    const label = wrap(s.label, colW - 8, 12, "sans", 3);
    headH = Math.max(headH, label.lines.length * 16);
    head += titled(s.label, textBlock(label.lines, x0 + j * colW, 14, 16, `class="tgc-ink" font-size="12"`));
  }
  let y = headH + 12;
  head += line(0, y - 4, available, y - 4, "tgc-rule");
  let body = "";
  for (const [i, task] of tasks.entries()) {
    const label = wrap(task, labelW, 12, "sans", 2);
    let h = label.lines.length * 16 + 8;
    let marks = "";
    for (const [j, s] of setups.entries()) {
      const cell = at(task, s);
      const m = cellMarks(cell, x0 + j * colW, y, colW - 8, means, scaleMax);
      h = Math.max(h, m.h);
      marks += titled(describe(task, s, cell, means), m.svg);
    }
    body += titled(task, textBlock(label.lines, 0, y + 16, 16, `class="tgc-ink" font-size="12"`)) + marks;
    y += h + 4;
    if (i < tasks.length - 1) body += line(0, y - 2, available, y - 2, "tgc-gridline");
  }
  const lg = legend(kinds, available, y + 10, o);
  return svgRoot(available, y + 10 + lg.h + 4, head + body + lg.svg);
}

/** One setup's block at `width`: its name, then one row per task. Drawn at the origin. */
function setupBlock(tasks: string[], s: Setup, at: At, means: boolean, width: number, scaleMax: number): { svg: string; h: number } {
  const cellW = 128;
  const labelW = width - cellW - 8;
  let y = 0;
  const head = wrap(s.label, width, 14, "sans-semibold", 2);
  let svg = textBlock(head.lines, 0, y + 16, 18, `class="tgc-ink" font-size="14" font-weight="600"`);
  y += head.lines.length * 18 + 8;
  svg += line(0, y, width, y, "tgc-rule");
  y += 2;
  for (const task of tasks) {
    const label = wrap(task, labelW, 12, "sans", 2);
    const cell = at(task, s);
    const m = cellMarks(cell, width - cellW, y, cellW, means, scaleMax);
    const h = Math.max(label.lines.length * 16 + 8, m.h);
    svg += titled(describe(task, s, cell, means), textBlock(label.lines, 0, y + 16, 16, `class="tgc-ink" font-size="12"`) + m.svg);
    y += h + 2;
  }
  return { svg, h: y };
}

/** Setup blocks, two to a row where both fit, in the given order: left to right, then down. */
function blocks(tasks: string[], setups: Setup[], at: At, means: boolean, kinds: TileKind[], o: TaskMatrixOptions, scaleMax: number, available: number): string {
  const columns = available < 2 * MIN_BLOCK + BLOCK_GAP ? 1 : 2, width = (available - BLOCK_GAP * (columns - 1)) / columns;
  let body = "";
  let y = 0;
  for (let i = 0; i < setups.length; i += columns) {
    const row = setups.slice(i, i + columns).map((s) => setupBlock(tasks, s, at, means, width, scaleMax));
    body += row.map((b, j) => `<g transform="translate(${j * (width + BLOCK_GAP)} ${y})">${b.svg}</g>`).join("");
    y += Math.max(...row.map((b) => b.h)) + 16;
  }
  const lg = legend(kinds, available, y, o);
  return svgRoot(available, y + lg.h + 4, body + lg.svg);
}
