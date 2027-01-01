// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, expect, it } from "vitest";
import type { FlowTrace } from "../flow-trace.js";
import { AgentGraph, type AgentGraphCall, type AgentGraphEdge, type AgentGraphNode } from "./agent-graph/index.js";
import { FlowWaterfall } from "./index.js";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  globalThis.matchMedia ??= ((query: string) => ({ matches: query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof matchMedia;
});
afterEach(cleanup);

/** A lead and two workers, with times and states and nothing else recorded. */
const sparse: FlowTrace = {
  totalMs: 252_000,
  spans: [
    { id: "root", name: "Lead", kind: "pipeline", startMs: 0, endMs: 252_000, status: "running" },
    { id: "intake", parentId: "root", name: "Intake", kind: "pipeline", startMs: 10_000, endMs: 90_000, status: "done" },
    { id: "build", parentId: "root", name: "Build", kind: "pipeline", startMs: 120_000, endMs: 252_000, status: "running" },
  ],
};
function strip(trace: FlowTrace, position?: number) {
  const { container } = render(<FlowWaterfall trace={trace} live={false} position={position} />);
  const cells = [...container.querySelectorAll(".fw-summary > div")].map((cell) => [cell.querySelector("dt")!.textContent, cell.querySelector("dd")!.textContent]);
  cleanup();
  return cells;
}

it("leads a sparse trace with what happened last and names once what nobody recorded", () => {
  const missing = ["Not recorded", "cost, tokens, model calls, tool calls, errors"];
  expect(strip(sparse)).toEqual([["Duration", "4m 12s"], ["Last change at 2m", "Build started"], missing]);
  expect(strip(sparse, 100_000)).toEqual([["Duration", "1m 40s"], ["Last change at 1m 30s", "Intake finished"], missing]);
});

it("says that a step ended when its end was recorded without a status", () => {
  const plain: FlowTrace = { totalMs: 252_000, spans: [sparse.spans[0]!, { id: "intake", parentId: "root", name: "Intake", kind: "pipeline", startMs: 10_000, endMs: 90_000 }] };
  expect(strip(plain)).toContainEqual(["Last change at 1m 30s", "Intake ended"]);
});

it("keeps a recorded zero, and keeps a count's place while the playhead is before its first value", () => {
  const counted: FlowTrace = { ...sparse, costUsd: 0.5, errors: 0, spans: [...sparse.spans,
    { id: "call", parentId: "build", name: "draft", kind: "model", startMs: 130_000, endMs: 140_000, status: "done", promptTokens: 900, completionTokens: 100, costUsd: 0.5 }] };
  const names = (cells: ReturnType<typeof strip>) => cells.map(([name]) => name);
  expect(strip(counted)).toContainEqual(["Errors", "0"]);
  expect(names(strip(counted))).not.toContain("Last change at 2m 20s");
  const early = strip(counted, 50_000), late = strip(counted, 200_000);
  expect(names(early)).toEqual(names(late));
  expect(early).toContainEqual(["Model steps", "—"]);
  expect(late).toContainEqual(["Model steps", "1"]);
});

const agents: AgentGraphNode[] = ["lead", "maps", "text"].map((id) => ({ id, label: id, status: "running" }));
const started: AgentGraphEdge[] = [{ from: "lead", to: "maps", kind: "spawn" }, { from: "lead", to: "text", kind: "spawn" }];
const call = (kind: AgentGraphCall["kind"], startedAt: number): AgentGraphCall => ({ id: kind, from: "lead", to: "maps", kind, startedAt, durationMs: 10 });
function legend(calls?: AgentGraphCall[], edges = started) {
  const html = renderToStaticMarkup(<AgentGraph layout="hub" nodes={agents} edges={edges} calls={calls} now={1_000} />);
  const list = /<ul class="ag-legend"[^>]*>(.*?)<\/ul>/.exec(html)?.[1] ?? "";
  return list.split("</li>").map((item) => item.replace(/<[^>]+>/g, "")).filter(Boolean);
}

it("explains only the lines a hub draws", () => {
  expect(legend()).toEqual(["Started"]);
  expect(legend([call("call", 500), call("answer", 2_000)])).toEqual(["Started", "Call"]);
  expect(legend([call("message", 500)], [])).toEqual(["Message"]);
  expect(legend([], [])).toEqual([]);
});
