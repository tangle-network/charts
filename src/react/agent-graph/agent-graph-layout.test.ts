import { describe, expect, it } from "vitest";
import { AGENT_CARD, BRANCH_CARD, buildAgentTopology, layoutAgents } from "./agent-graph-layout";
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

it("keeps parallel branches together at readable scale and folds only the requested team", async () => {
  const teams = [3, 4, 3, 5, 0, 0];
  const spawn = (from: string, to: string) => ({ from, to, kind: "spawn" as const });
  const edges = teams.flatMap((size, t) => [
    spawn("root", String(t)), ...Array.from({ length: size }, (_, i) => spawn(String(t), t + "-" + i)),
  ]);
  const roster = ["root", ...edges.map(e => e.to)].map(id => ({ id, label: id, status: "done" as const }));
  const tree = buildAgentTopology(roster, edges, false, true);
  const graph = await layoutAgents(tree, "TB", 1, BRANCH_CARD);
  expect(graph.frames).toHaveLength(4);
  expect(graph.positions.size).toBe(roster.length);
  expect(Math.min(1328 / graph.width, 660 / graph.height)).toBeGreaterThan(0.9);
  // Rewind to two workers per branch. The two direct reports without
  // their own children must still be independent cards.
  const earlier = edges.filter(e => e.from === "root" || !e.to.match(/-[2-9]$/));
  const visible = roster.filter(n => n.id === "root" || earlier.some(e => e.to === n.id));
  const replay = buildAgentTopology(visible, earlier, false, true, true);
  expect(replay.groups.map(g => g.parentId)).toEqual(["0", "1", "2", "3"]);
  expect(replay.key).not.toBe(buildAgentTopology(visible, earlier, false, true).key);
  const group = graph.frames[0].group;
  const folded = await layoutAgents(tree, "TB", 1, BRANCH_CARD, new Set([group.id]));
  expect(folded.positions.size).toBe(roster.length - group.memberIds.length);
  expect(folded.positions.has(group.parentId)).toBe(true);
  for (const row of graph.frames) {
    for (const member of row.group.memberIds) {
      const pos = graph.positions.get(member)!;
      expect(pos.x + BRANCH_CARD.width).toBeLessThan(row.x + row.width);
      expect(pos.y + BRANCH_CARD.height).toBeLessThan(row.y + row.height);
    }
  }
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
