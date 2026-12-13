import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AgentGraph, type AgentGraphNode } from "./agent-graph/AgentGraph";
import { FlowWaterfall } from "./index.js";

const lead: AgentGraphNode = { id: "lead", label: "Lead", status: "done", costUsd: 1, costBasis: "list" };
const child: AgentGraphNode = { id: "worker", label: "Worker", status: "done", costUsd: 0.56, costBasis: "list", costBound: "lower" };

function hub(other: AgentGraphNode) {
  const html = renderToStaticMarkup(<AgentGraph nodes={[lead, other]} edges={[]} layout="hub" />);
  return html.replace(/<[^>]+>/g, "");
}

describe("cost labels in a team trace", () => {
  it("keeps the list price and lower bound on the graph and the timeline without a summary", () => {
    expect(hub(child)).toContain("≥$1.56 list price");
    const spans = [{ id: child.id, kind: "pipeline" as const, name: child.label, startMs: 0, endMs: 1000,
      status: "done" as const, costUsd: 0.56, costBound: "lower" as const }];
    const html = renderToStaticMarkup(<FlowWaterfall summary={false} trace={{ spans, totalMs: 1000, costBasis: "list" }} />);
    expect(html).toContain("≥$0.56 list price");
  });

  it("keeps individual labels and never adds different kinds of prices", () => {
    const billed: AgentGraphNode = { ...child, costBasis: "billed", costBound: undefined };
    expect(hub(billed)).not.toContain("$1.56");
    expect(hub({ ...child, costBasis: undefined })).not.toContain("$1.56");
    const grid = renderToStaticMarkup(<AgentGraph nodes={[lead, billed]} edges={[]} layout="grid" />);
    expect(grid).toContain("$1.00 list price");
    expect(grid).toContain("$0.56 billed");
  });
});
