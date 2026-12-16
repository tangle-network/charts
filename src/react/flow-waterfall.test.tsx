// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import postcss, { type Rule } from "postcss";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FlowTrace } from "../flow-trace.js";
import { FlowWaterfall, flowWaterfallRows, type FlowWaterfallWindow } from "./index.js";
import { FlowRow } from "./flow-waterfall-row.js";

// jsdom has no layout observers or animation frames; the component only needs them to exist.
beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  globalThis.matchMedia ??= ((query: string) => ({ matches: query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof matchMedia;
});
afterEach(cleanup);

// root (0-1000) → plan (0-200), build (200-1000) → compile (200-900), link (900-1000)
const trace: FlowTrace = {
  totalMs: 1000, promptTokens: 0, completionTokens: 0,
  spans: [
    { id: "root", kind: "tool", name: "root", startMs: 0, endMs: 1000, status: "done" },
    { id: "plan", parentId: "root", kind: "tool", name: "plan", startMs: 0, endMs: 200, status: "done" },
    { id: "build", parentId: "root", kind: "tool", name: "build", startMs: 200, endMs: 1000, status: "done" },
    { id: "compile", parentId: "build", kind: "tool", name: "compile", startMs: 200, endMs: 900, status: "done" },
    { id: "link", parentId: "build", kind: "tool", name: "link", startMs: 900, endMs: 1000, status: "done" },
  ],
};

const rowIds = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('[role="treegrid"] [role="row"][data-span-id]:not(.fw-sticky-row)')].map((row) => row.dataset.spanId);

describe("FlowWaterfall stylesheet", () => {
  it("paints only Brand roles: no color of its own", () => {
    const css = readFileSync("src/react/flow-waterfall.css", "utf8");
    expect(css.match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\((?!var\()/gi) ?? []).toEqual([]);
  });

  // Lightning CSS (Vite's minifier) rewrites a selector list that holds a :has() selector as one
  // :is(...) subject, which hosts' scoped-:has checks refuse (agent-container sandbox-web, Charts 4.0.48).
  // It also merges neighbouring rules that share their declarations into such a list (Charts 4.0.52).
  it("keeps every :has() selector out of a selector list, written or merged", () => {
    const body = (rule?: Rule) => rule?.nodes.filter((node) => node.type === "decl").map(String).join(";");
    const listed: string[] = [];
    postcss.parse(readFileSync("src/react/flow-waterfall.css", "utf8")).walkRules(/:has\(/i, (rule) => {
      const rules = rule.parent?.nodes.filter((node): node is Rule => node.type === "rule") ?? [];
      const at = rules.indexOf(rule);
      if (rule.selectors.length > 1 || [rules[at - 1], rules[at + 1]].some((next) => body(next) === body(rule))) listed.push(rule.selector);
    });
    expect(listed).toEqual([]);
  });
});

describe("FlowWaterfall host-owned state", () => {
  it("marks the chain that gates the trace's end when asked", () => {
    const { container } = render(<FlowWaterfall trace={trace} criticalPath />);
    const critical = [...container.querySelectorAll<HTMLElement>("[data-critical]")].map((row) => row.dataset.spanId);
    expect(new Set(critical)).toEqual(new Set(["root", "build", "link"]));
    cleanup();
    const plain = render(<FlowWaterfall trace={trace} />);
    expect(plain.container.querySelectorAll("[data-critical]")).toHaveLength(0);
  });

  it("shows the host's search text and reports edits without applying them", () => {
    const seen: string[] = [];
    const { container, rerender } = render(<FlowWaterfall trace={trace} query="link" onQueryChange={(q) => seen.push(q)} />);
    const input = container.querySelector<HTMLInputElement>('input[type="search"]')!;
    expect(input.value).toBe("link");
    expect(rowIds(container)).toContain("link");
    expect(rowIds(container)).not.toContain("plan");
    fireEvent.change(input, { target: { value: "plan" } });
    expect(seen).toEqual(["plan"]);
    expect(input.value).toBe("link");
    rerender(<FlowWaterfall trace={trace} query="plan" onQueryChange={(q) => seen.push(q)} />);
    expect(rowIds(container)).toContain("plan");
    expect(rowIds(container)).not.toContain("link");
  });

  it("folds from the host's set and reports toggles", () => {
    const seen: string[][] = [];
    const { container, rerender, getByRole } = render(
      <FlowWaterfall trace={trace} collapsed={new Set(["build"])} onCollapsedChange={(next) => seen.push([...next])} />,
    );
    expect(rowIds(container)).toEqual(["root", "plan", "build"]);
    fireEvent.click(getByRole("button", { name: "Expand build" }));
    expect(seen).toEqual([[]]);
    rerender(<FlowWaterfall trace={trace} collapsed={new Set()} onCollapsedChange={(next) => seen.push([...next])} />);
    expect(rowIds(container)).toEqual(["root", "plan", "build", "compile", "link"]);
  });

  it("searches with the host's matcher when given", () => {
    const { container } = render(
      <FlowWaterfall trace={trace} query="tag:fast" matchSpan={(span, query) => query === "tag:fast" && span.name === "link"} />,
    );
    expect(rowIds(container)).toEqual(["root", "build", "link"]);
  });

  it("marks matched rows apart from the ancestors shown for context", () => {
    const { container } = render(<FlowWaterfall trace={trace} query="link" />);
    const mark = (id: string) =>
      container.querySelector<HTMLElement>(`[role="treegrid"] [role="row"][data-span-id="${id}"]:not(.fw-sticky-row)`)?.dataset.search;
    expect(mark("link")).toBe("match");
    expect(mark("build")).toBe("context");
    expect(mark("root")).toBe("context");
  });

  it("zooms from the host's window and reports each change", () => {
    const seen: (FlowWaterfallWindow | null)[] = [];
    const window = { startMs: 200, endMs: 600 };
    const { container } = render(<FlowWaterfall trace={trace} zoom={window} onZoomChange={(next) => seen.push(next)} />);
    container.querySelector<HTMLElement>('[role="row"][tabindex="0"]')!.focus();
    fireEvent.keyDown(document, { key: "+" });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.endMs - seen[0]!.startMs).toBeLessThan(window.endMs - window.startMs);
    fireEvent.keyDown(document, { key: "0" });
    expect(seen[1]).toBeNull();
  });
});

describe("FlowWaterfall wall-clock axis", () => {
  const at = (element: Element) => Number((element as HTMLElement).style.getPropertyValue("--s"));
  it("labels relative ticks with the UTC minute of startedAt plus the tick", () => {
    const startedAt = Date.UTC(2026, 10, 23, 14, 5, 30);
    const { container } = render(<FlowWaterfall trace={{ ...trace, totalMs: 300_000 }} startedAt={startedAt} />);
    const relative = [...container.querySelectorAll(".fw-axis-track .fw-tick")].map(at);
    const utc = [...container.querySelectorAll(".fw-axis-track .fw-tick-utc")];
    expect(utc[0]!.textContent).toBe("14:05Z");
    for (const label of utc) {
      expect(relative).toContain(at(label));
      expect(label.textContent).toBe(`${new Date(startedAt + at(label)).toISOString().slice(11, 16)}Z`);
    }
    expect(new Set(utc.map((label) => label.textContent)).size).toBe(utc.length);
  });

  it("keeps the axis relative without startedAt", () => {
    const { container } = render(<FlowWaterfall trace={trace} />);
    expect(container.querySelector(".fw-axis-track .fw-tick")).not.toBeNull();
    expect(container.querySelector(".fw-tick-utc, .fw-axis-utc")).toBeNull();
  });
});

describe("FlowWaterfall cost", () => {
  // A Codex agent records tool runs but no priced model call (Discovery 31c, Drew 10-31: lanes read "$0.00").
  const agents: FlowTrace = {
    totalMs: 1000,
    spans: [
      { id: "codex", kind: "pipeline", name: "codex worker", startMs: 0, endMs: 1000, status: "done" },
      { id: "codex#0", parentId: "codex", kind: "tool", name: "bash", startMs: 0, endMs: 10, status: "done" },
      { id: "priced", kind: "pipeline", name: "priced worker", startMs: 0, endMs: 1000, status: "done" },
      { id: "priced#0", parentId: "priced", kind: "tool", name: "bash", startMs: 0, endMs: 10, status: "done" },
      { id: "priced#1", parentId: "priced", kind: "model", name: "gpt", startMs: 10, endMs: 20, status: "done", costUsd: 0.5 },
    ],
  };

  it("leaves an agent whose steps carry no cost unpriced, never $0.00", () => {
    const rows = new Map(flowWaterfallRows(agents).map((row) => [row.id, row]));
    expect(rows.get("codex")!.rollupCostUsd).toBeUndefined();
    expect(rows.get("priced")!.rollupCostUsd).toBe(0.5);
    const { container } = render(<FlowWaterfall trace={agents} />);
    expect(container.textContent).not.toContain("$0.00");
    expect(container.textContent).toContain("$0.50");
  });
});

it("keeps an exact completed charge while the replay total is a lower bound", () => {
  const run: FlowTrace = {
    totalMs: 3000, costBasis: "billed",
    spans: [{ id: "worker", name: "Worker", kind: "pipeline", startMs: 0, endMs: 1000, status: "done", costUsd: 0.58 }],
  };
  const draw = (trace: FlowTrace) => <FlowWaterfall trace={trace} position={2000} summary={false}/>;
  const ui = render(draw(run));
  const label = () => ui.container.querySelector('[data-span-id="worker"] .fw-duration')?.textContent;
  expect(label()).toContain("$0.58 billed");
  expect(label()).not.toContain("≥");
  ui.rerender(draw({ ...run, costBound: "lower" }));
  expect(label()).toContain("≥$0.58 billed");
});

it("keeps an unfinished agent's total a lower bound between its priced steps", () => {
  // Replay pauses after the worker and the lead's first call finish, before the lead's second call starts.
  const run: FlowTrace = {
    totalMs: 3000, costBasis: "billed",
    spans: [
      { id: "lead", name: "Lead", kind: "pipeline", startMs: 0, endMs: 3000, status: "done" },
      { id: "worker", parentId: "lead", name: "Worker", kind: "pipeline", startMs: 0, endMs: 1000, status: "done" },
      { id: "worker#0", parentId: "worker", name: "Call", kind: "model", startMs: 0, endMs: 1000, status: "done", costUsd: 1 },
      { id: "lead#0", parentId: "lead", name: "Call", kind: "model", startMs: 1000, endMs: 1200, status: "done", costUsd: 1 },
      { id: "lead#1", parentId: "lead", name: "Call", kind: "model", startMs: 2000, endMs: 3000, status: "done", costUsd: 1 },
    ],
  };
  const draw = (position: number) => <FlowWaterfall trace={run} position={position} summary={false} />;
  const ui = render(draw(1500));
  const label = (id: string) => ui.container.querySelector(`[data-span-id="${id}"] .fw-duration`)?.textContent;
  expect(label("lead")).toContain("Σ ≥$2.00 billed");
  expect(label("worker")).toContain("$1.00 billed");
  expect(label("worker")).not.toContain("≥");
  ui.rerender(draw(3000));
  expect(label("lead")).toContain("Σ $3.00 billed");
  expect(label("lead")).not.toContain("≥");
});

it("restores the price and duration after jumping over a completed step in either direction", () => {
  const run: FlowTrace = {
    totalMs: 3000, costBasis: "list",
    spans: [{ id: "lead", name: "Lead", kind: "pipeline", startMs: 500, endMs: 2500, status: "done", costUsd: 0.61, costBound: "lower" }],
  };
  // The public playback view drops future rows entirely. Keep a single row
  // mounted to exercise the clock comparison when layout and clock update apart.
  const [row] = flowWaterfallRows(run);
  const noop = () => {};
  const view = (clockMs: number) => <FlowRow row={row!} clockMs={clockMs} view="spans" top={0}
    collapsed={false} searching={false} slowest={false} active={false} focusable selected={false}
    onToggle={noop} onActivate={noop} onInspect={noop} onPin={noop} />;
  const ui = render(view(3000));
  const label = () => ui.container.querySelector('[data-span-id="lead"] .fw-duration')?.textContent;
  const finished = label();
  expect(finished).toContain("≥$0.61 list price");
  ui.rerender(view(0));
  const before = label();
  expect(before).toBeTruthy();
  expect(before).not.toContain("$");
  ui.rerender(view(3000));
  expect(label()).toBe(finished);
  ui.rerender(view(0));
  expect(label()).toBe(before);
  const seek = (position: number) => <FlowWaterfall trace={run} position={position} summary={false} />;
  ui.rerender(seek(0));
  expect(rowIds(ui.container)).toEqual([]);
  ui.rerender(seek(3000));
  expect(rowIds(ui.container)).toEqual(["lead"]);
  expect(label()).toBe(finished);
});

it("keeps undated totals out of the last tick of a disconnected recording", () => {
  const run: FlowTrace = {
    totalMs: 3000, costBasis: "list",
    spans: [{ id: "lead", name: "Lead", kind: "pipeline", startMs: 0, endMs: 3000,
      approx: true, status: "failed", costUsd: 0.61, costBound: "lower" }],
  };
  const draw = (position: number | null) => <FlowWaterfall trace={run} position={position} live={false} summary={false} />;
  const ui = render(draw(3000));
  const label = () => ui.container.querySelector('[data-span-id="lead"] .fw-duration')?.textContent;
  expect(label()).toBeTruthy();
  expect(label()).not.toContain("$");
  ui.rerender(draw(null));
  expect(label()).toContain("≥$0.61 list price");
  ui.rerender(draw(3000));
  expect(label()).not.toContain("$");
});

it("keeps graph actions with their view selector and outside the plot", () => {
  const actions = <button>Team usage</button>;
  const ui = render(<FlowWaterfall trace={trace} graph={<div>Topology</div>}
    headerActions={actions} graphControls={<button>Layout</button>} />);
  const usage = ui.getByRole("button", { name: "Team usage" });
  const graph = ui.getByRole("radio", { name: "Graph" });
  expect(ui.queryByText("Layout")).toBeNull();
  fireEvent.click(graph);
  expect(ui.getByText("Layout").closest("header")).toBe(graph.closest("header"));
  expect(ui.getByText("Topology").closest("header")).toBeNull();
  expect(ui.queryByRole("slider", { name: "Playback position" })).toBeNull();
  expect(usage.closest("header")).toBe(graph.closest("header"));
  fireEvent.click(ui.getByRole("radio", { name: "Steps" }));
  expect(ui.queryByText("Layout")).toBeNull();
});

it("steps between recorded team changes in both directions and returns to the full trace", () => {
  const run: FlowTrace = {
    totalMs: 38_828_000,
    spans: [
      { id: "lead", name: "Lead", kind: "pipeline", startMs: 0, endMs: 38_828_000, status: "running" },
      { id: "b", name: "Second", kind: "pipeline", startMs: 120_001, endMs: 130_000, status: "failed" },
      { id: "a", name: "First", kind: "pipeline", startMs: 120_000, endMs: 120_001, status: "done" },
      { id: "c", name: "Estimated", kind: "pipeline", startMs: 120_001, endMs: 150_000, status: "done", approx: true },
      { id: "tool", name: "Check", kind: "tool", parentId: "lead", startMs: 200_000, endMs: 201_000, status: "done" },
    ],
  };
  const positions: (number | null)[] = [];
  const ui = render(<FlowWaterfall trace={run} live={false} defaultView="graph" graph={<div>Team</div>}
    graphPlayback onTimeChange={at => positions.push(at)} />);
  const previous = ui.getByRole("button", { name: "Previous team change" });
  const next = ui.getByRole("button", { name: "Next team change" });
  fireEvent.click(previous);
  expect(next.hasAttribute("disabled")).toBe(true);
  fireEvent.click(previous);
  fireEvent.click(previous);
  fireEvent.click(previous);
  expect(previous.hasAttribute("disabled")).toBe(true);
  fireEvent.click(next);
  fireEvent.click(next);
  fireEvent.click(next);
  expect((ui.getByRole("slider") as HTMLInputElement).value).toBe("130000");
  fireEvent.click(ui.getByRole("button", { name: "Show full trace" }));
  expect(positions).toEqual([130_000, 120_001, 120_000, 0, 120_000, 120_001, 130_000, null]);
  expect((ui.getByRole("slider") as HTMLInputElement).value).toBe(String(run.totalMs));
});
