import { describe, expect, it } from "vitest";
import { AGENT_CARD, buildAgentTopology, layoutAgents } from "./agent-graph-layout";
import { layoutHub } from "./agent-hub-layout";

const nodes = ["lead", "sum", "bridge", "review", "proof"].map(id => ({ id, label: id, status: "done" as const }));
const topology = buildAgentTopology(nodes, nodes.slice(1).map(node => ({ from: "lead", to: node.id, kind: "spawn" })));

it("keeps independent workers visible without inventing a delegation to the central agent", () => {
  const result = layoutHub({ nodes, tools: [], you: false, calls: [], edges: [
    { from: "lead", to: "sum", kind: "spawn" },
    { from: "sum", to: "proof", kind: "spawn" },
    { from: "proof", to: "lead", kind: "message" },
    { from: "lead", to: "bridge", kind: "spawn", planned: true },
    { from: "unknown", to: "review", kind: "spawn" },
  ] });
  expect(result.placements).toHaveLength(nodes.length);
  expect(result.links).toEqual([
    { from: "lead", to: "sum" }, { from: "sum", to: "proof" }, { from: "proof", to: "lead" },
  ]);
});

describe("a lead with a separate team frame", () => {
  it.each([true, false])("reserves the row above the team control in a vertical tree (folded %s)", async folded => {
    const closed = new Set(folded ? [topology.groups[0].id] : []);
    const layout = await layoutAgents(topology, "TB", 3, AGENT_CARD, closed, false);
    const lead = layout.positions.get("lead")!;
    expect(lead.y + AGENT_CARD.height).toBeLessThan(layout.frames[0].y);
    expect(layout.positions.size).toBe(folded ? 1 : nodes.length);
  });

  it("retains top alignment beside a horizontal team", async () => {
    const layout = await layoutAgents(topology, "LR", 3, AGENT_CARD, new Set(), false);
    const lead = layout.positions.get("lead")!;
    expect(lead.x + AGENT_CARD.width).toBeLessThan(layout.frames[0].x);
    expect(lead.y).toBe(layout.frames[0].y);
  });
});
