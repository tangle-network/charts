import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AgentGraph, type AgentGraphNode } from "./agent-graph/AgentGraph";
import { FlowWaterfall } from "./index.js";
import { agentFamilies, agentViewRows, costSummary, flowWaterfallRows, rowCostText } from "./flow-waterfall-model.js";

const lead: AgentGraphNode = { id: "lead", label: "Lead", status: "done", costUsd: 1, costBasis: "list" };
const child: AgentGraphNode = { id: "worker", label: "Worker", status: "done", costUsd: 0.56, costBasis: "list", costBound: "lower" };

// Attributes and titles alone cannot explain a price on touch screens.
function textOf(view: React.ReactElement) {
  return renderToStaticMarkup(view).replace(/<[^>]+>/g, "");
}

function hub(other: AgentGraphNode, root = lead) {
  return textOf(<AgentGraph nodes={[root, other]} edges={[]} layout="hub" />);
}

describe("cost labels in a team trace", () => {
  it("keeps displayed bounds on the supported side of the measurement", () => {
    expect(costSummary(1.555256, { costBound: "lower" }).value).toBe("≥$1.55");
    expect(costSummary(1.551, { costBound: "upper" }).value).toBe("≤$1.56");
    expect(costSummary(0.0000879, { costBound: "lower" }).value).toBe("≥$0.000087");
    expect(costSummary(0.00987, { costBound: "upper" }).value).toBe("≤$0.0099");
    expect(hub({ ...child, costUsd: 0.555256 })).toContain("≥$1.55 list price");
  });

  it("preserves partial, exact and upper prices when folding calls and merging marks", () => {
    function compact(prices: { costUsd?: number; costBound?: "lower" | "upper" }[]) {
      const rows = flowWaterfallRows({ totalMs: 1000, costBasis: "billed", spans: [
        { id: "root", name: "Lead", kind: "pipeline", startMs: 0, endMs: 1000 },
        ...prices.map((price, i) => ({ id: String(i), name: "Call", parentId: "root", kind: "model" as const,
          startMs: i * 10, endMs: i * 10 + 10, status: "done" as const, ...price })),
      ] }, 100);
      const [parent, group] = agentViewRows([rows[0]!], rows, new Set(), new Set(["root"]));
      const merged = parent!.own;
      expect(merged).toHaveLength(1);
      expect(merged[0]!.costUsd).toBe(group!.rollupCostUsd);
      expect(merged[0]!.costBound).toBe(group!.rollupCostBound);
      return rowCostText(group!, group!.rollupCostUsd);
    }
    const one = { costUsd: 1 }, two = { costUsd: 2 };
    expect(compact([one, {}, two])).toBe("≥$3.00 billed");
    expect(compact([one, one, two])).toBe("$4.00 billed");
    expect(compact([one, one, { ...two, costBound: "upper" }])).toBe("≤$4.00 billed");
    expect(compact([{ ...one, costBound: "upper" }, {}, two])).toBe("≥$2.00 billed");
    expect(compact([one, { ...two, costBound: "lower" }, one])).toBe("≥$4.00 billed");
  });

  it("keeps the list price and lower bound on the graph and the timeline without a summary", () => {
    expect(hub(child)).toContain("≥$1.56 list price");
    const spans = [{ id: child.id, kind: "pipeline" as const, name: child.label, startMs: 0, endMs: 1000,
      status: "done" as const, costUsd: 0.56, costBound: "lower" as const }];
    const html = textOf(<FlowWaterfall summary={false} trace={{ spans, totalMs: 1000, costBasis: "list" }} />);
    expect(html).toContain("≥$0.56 list price");
  });

  it("keeps individual labels and never adds different kinds of prices", () => {
    const billed: AgentGraphNode = { ...child, costBasis: "billed", costBound: undefined };
    expect(hub(billed)).not.toContain("$1.56");
    expect(hub({ ...child, costBasis: undefined })).not.toContain("$1.56");
    const grid = textOf(<AgentGraph nodes={[lead, billed]} edges={[]} layout="grid" />);
    expect(grid).toContain("$1.00 list price");
    expect(grid).toContain("$0.56 billed");
  });

  it("keeps price and tokens with the live card when the model name is long", () => {
    const running: AgentGraphNode = { ...child, status: "running", model: "a-model-with-a-long-name", tokens: 321 };
    const grid = textOf(<AgentGraph nodes={[running]} edges={[]} layout="grid" live now={1000} />);
    expect(grid.match(/≥\$0\.56 list price/g)).toHaveLength(1);
    expect(grid).toContain("321 tok");
  });

  it("distinguishes reported zero bills from unknown charges", () => {
    const covered = { ...lead, costUsd: 0, costBasis: "billed" as const };
    const other = { ...covered, id: "other" };
    expect(hub(other, covered)).toContain("$0.00 billed");
    expect(hub({ ...other, costUsd: undefined }, covered)).not.toContain("$0.00 billed");
    const grid = textOf(<AgentGraph nodes={[covered, { ...other, costBasis: undefined }]} edges={[]} layout="grid" />);
    expect(grid.match(/\$0\.00/g)).toHaveLength(1);
    expect(grid).toContain("$0.00 billed");
  });

  it("shows billed totals and preserves unlabelled legacy amounts without inferring a basis", () => {
    const root = { ...lead, costBasis: "billed" as const };
    expect(hub({ ...child, costBasis: "billed" }, root)).toContain("≥$1.56 billed");
    expect(hub({ ...child, costBasis: undefined }, { ...lead, costBasis: undefined })).toContain("≥$1.56 cost");
    expect(hub({ ...child, costUsd: null })).not.toContain("$1.00 list price");
  });

  it("retains the basis when multiple agents fold into one partially priced role", () => {
    const worker = { parentId: "root", kind: "pipeline" as const, startMs: 20, endMs: 80 };
    const rows = flowWaterfallRows({ costBasis: "list", totalMs: 100, spans: [
      { id: "root", name: "Lead", kind: "pipeline", startMs: 0, endMs: 100 },
      { ...worker, id: "a", name: "Reviewer 1", costUsd: 0.56 },
      { ...worker, id: "b", name: "Reviewer 2" },
    ] });
    const family = agentFamilies(rows, new Set()).find(row => row.members)!;
    expect(rowCostText(family, family.rollupCostUsd)).toBe("Σ ≥$0.56 list price");
  });
});
