import { describe, expect, it } from "vitest";
import { AGENT_CARD, buildAgentTopology, layoutAgents } from "./agent-graph-layout";

const nodes = ["lead", "sum", "bridge", "review", "proof"].map(id => ({ id, label: id, status: "done" as const }));
const topology = buildAgentTopology(nodes, nodes.slice(1).map(node => ({ from: "lead", to: node.id, kind: "spawn" })));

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
