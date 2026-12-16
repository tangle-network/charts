/**
 * The run as a grid of cards: every agent at once, root first and then each spawn subtree by start time, with no edges
 * and no camera, so a hundred cards scroll like a list and a status update never moves one. The cards are the tree's
 * (one node model for the tree, the hub and the grid); the host's `renderAgentMark` and each card's harness and model
 * line identify them.
 */
import { useRunNow } from "@tangle-network/ui/hooks/use-live-time";
import { useAgentInspector } from "./agent-inspector";
import { useGraphScroll } from "../graph-position";
import { type KeyboardEvent, useMemo, useRef } from "react";
import type { AgentGraphProps } from "./AgentGraph";
import type { AgentGraphEdge, AgentGraphNode } from "./agent-graph-layout";
import { AgentCardView, agentDescription, StatusCaption, useAgentHighlight } from "./agent-graph-parts";
import { LiveAgentCardView } from "./agent-live-card";

/** Reading order: each agent nobody spawned, then its spawned children by start time, depth first. */
export function gridOrder(nodes: readonly AgentGraphNode[], edges: readonly AgentGraphEdge[]): AgentGraphNode[] {
  return agentGrid(nodes, edges).ordered;
}

// Use the same recorded spawn for reading order, visible names and speech.
function agentGrid(nodes: readonly AgentGraphNode[], edges: readonly AgentGraphEdge[]) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const children = new Map<string, string[]>(), parents = new Map<string, string>();
  for (const edge of edges) {
    if (edge.kind !== "spawn" || edge.planned || edge.from === edge.to || parents.has(edge.to)) continue;
    const parent = byId.get(edge.from);
    if (!parent || !byId.has(edge.to)) continue;
    parents.set(edge.to, parent.label);
    const siblings = children.get(edge.from);
    if (siblings) siblings.push(edge.to);
    else children.set(edge.from, [edge.to]);
  }
  const start = (id: string) => byId.get(id)?.startedAt ?? Number.MAX_SAFE_INTEGER;
  const out: AgentGraphNode[] = [], seen = new Set<string>();
  const walk = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push(byId.get(id)!);
    for (const child of [...(children.get(id) ?? [])].sort((a, b) => start(a) - start(b))) walk(child);
  };
  for (const node of nodes) if (!parents.has(node.id)) walk(node.id);
  for (const node of nodes) walk(node.id);
  return { ordered: out, parents };
}

export function AgentGridCanvas({ nodes, edges, selectedId, onSelect, className, emptyState, live = false, renderEventIcon, now, wholeClaims = false }: AgentGraphProps) {
  const clock = useRunNow(now);
  const { groups, highlight, toggle } = useAgentHighlight(nodes, clock);
  const root = useRef<HTMLDivElement>(null);
  const { handlers, hovered, detailsId, inspector } = useAgentInspector(root, nodes);
  const { ordered, parents } = useMemo(() => agentGrid(nodes, edges), [nodes, edges]);
  useGraphScroll(root, "grid", ordered.length ? JSON.stringify(ordered.map(agent => agent.id)) : null, selectedId, 0, live);
  /** Arrows move across the grid as it is drawn: left and right by one card, up and down by one row. */
  const move = (event: KeyboardEvent<HTMLElement>, index: number) => {
    const list = root.current?.querySelector<HTMLElement>(".ag-grid");
    if (!list) return;
    const cards = [...list.querySelectorAll<HTMLElement>("[data-agent-id]")], columns = getComputedStyle(list).gridTemplateColumns.split(" ").length;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key];
    const target = event.key === "Home" ? 0 : event.key === "End" ? cards.length - 1 : step === undefined ? -1 : index + step;
    if (target < 0 || target >= cards.length) return;
    event.preventDefault();
    cards[target]!.focus();
  };
  if (nodes.length === 0) {
    return <div className={`agent-graph flex items-center justify-center rounded-lg border border-border border-dashed p-4 text-center text-muted-foreground text-xs ${className ?? ""}`}>{emptyState ?? "No agents yet"}</div>;
  }
  return (
    <div ref={root} {...handlers} className={`agent-graph ag-live${live ? "" : " ag-topology"} relative flex flex-col ${className ?? ""}`} data-layout="grid" data-highlight={highlight} data-historical={(!live && now != null) || undefined}>
      <StatusCaption nodes={nodes} groups={groups} highlight={highlight} onHighlight={status => {
        const lit = toggle(status);
        const first = lit && ordered.find(agent => lit.has(agent.id));
        if (first) root.current?.querySelector<HTMLElement>(`[data-agent-id="${CSS.escape(first.id)}"]`)?.scrollIntoView({ block: "nearest" });
      }} />
      <ul className="ag-grid ag-graph-viewport" aria-label="Agents">
        {ordered.map((agent, index) => {
          const selected = selectedId === agent.id, parentLabel = parents.get(agent.id);
          const open = onSelect ? () => onSelect(agent.id) : undefined;
          const description = agentDescription(agent, parentLabel);
          const card = { agent, description, parentLabel, selected, now: clock, onOpen: open, whole: wholeClaims };
          return <li key={agent.id}>
            <div role="button" tabIndex={0} aria-pressed={selected} aria-label={description} data-agent-id={agent.id} aria-describedby={hovered?.id === agent.id ? detailsId : undefined} className="ag-phone-select"
              onClick={open} onKeyDown={(event) => { if ((event.key === "Enter" || event.key === " ") && event.target === event.currentTarget) { event.preventDefault(); open?.(); } else move(event, index); }}>
              {live
                ? <LiveAgentCardView {...card} renderEventIcon={renderEventIcon} />
                : <AgentCardView {...card} historical={now != null} direction="TB" />}
            </div>
          </li>;
        })}
      </ul>
      {inspector}
    </div>
  );
}
