import { EventLight } from "./event-light";
import { AgentMark, AgentSeat } from "./marks";
import { useEffect, useState } from "react";
import {
  BaseEdge,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  Handle,
  type InternalNode,
  type Node,
  type NodeProps,
  Position,
  useInternalNode,
} from "@xyflow/react";
import { RunStatusIcon, statusMeta } from "@tangle-network/ui/run/status-meta";
import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react";
import { ambientStyle, syncAmbient, agentQuietActivity } from "./run-ui-state";
import { useRunNow } from "@tangle-network/ui/hooks/use-live-time";
import { MOTION_CONTROL } from "./motion";
import type {
  AgentFrame,
  AgentGraphDirection,
  AgentGraphEdgeKind,
  AgentGraphNode,
  AgentGraphStatus,
} from "./agent-graph-layout";
import { shortModel } from "./naming";
import { SELECTION_OUTLINE } from "./canvas-theme";
import { formatTraceCost } from "../../format.js";
import { useWallClock } from "../wall-clock.js";
import { fmtDuration, fmtTokenTotal } from "./format";
import {
  RESTING_BORDER,
  RESTING_SHADOW,
} from "./graph-style";

/** Workflow state adaptation stays at its boundary; agent states use ui directly. */
export function agentStatus(status: AgentGraphStatus) {
  const meta = statusMeta(status);
  const flow = status === "needs-you" ? "waiting" : status === "waiting" || status === "idle" || status === "unknown" ? "queued" : status === "stopped" || status === "done" ? "succeeded" : status;
  return { ...meta, color: `var(${meta.token})`, flow };
}

export function StatusGlyph({ status, size }: { status: AgentGraphStatus; size: number }) {
  return status === "running"
    ? <span aria-hidden data-motion="essential" className="ag-running-dot" style={ambientStyle} onAnimationStart={syncAmbient} />
    : <RunStatusIcon status={status} size={size} aria-hidden />;
}

export function cardBorder(status: AgentGraphStatus) {
  if (status === "needs-you") return { borderColor: agentStatus(status).color, borderWidth: 1.5 };
  return { borderColor: RESTING_BORDER };
}

/** The words a reader without the picture receives for one agent. */
/** The newest public event describes an observation, never an inferred state. */
export function latestAction(agent: AgentGraphNode, clock?: (at: Date) => string): string | undefined {
  if (agent.status !== "running") return;
  const event = agent.events?.at(-1);
  if (!event?.label.trim()) return;
  const time = event.at != null && Number.isFinite(event.at) ? clock?.(new Date(event.at)) : "Last";
  return [time, event.label.trim()].filter(Boolean).join(" · ");
}

export function agentDescription(agent: AgentGraphNode, parentLabel?: string, tokens = fmtTokenTotal(agent.tokens)): string {
  const cost = knownCost(agent);
  return [
    agent.label,
    parentLabel && `assigned by ${parentLabel}`,
    agent.role,
    agent.harness,
    agent.model,
    agentStatus(agent.status).label,
    latestAction(agent),
    agent.turn,
    agent.result !== agent.turn && agent.result,
    recordedWork(agent),
    cost,
    tokens,
  ]
    .filter(Boolean)
    .join(", ");
}

export type AttentionStatus = "needs-you" | "failed" | "running" | "quiet";

/** Running is a session state at this clock. It can overlap quiet. */
export function useAgentHighlight(nodes: readonly AgentGraphNode[], now: number) {
  const [selected, setSelected] = useState<AttentionStatus | null>(null);
  const groups = (["needs-you", "failed", "running", "quiet"] as const)
    .map(status => ({ status, ids: new Set(nodes.filter(agent => status === "quiet" ? agentQuietActivity(agent, now) : agent.status === status).map(agent => agent.id)) }))
    .filter(group => group.ids.size);
  const active = groups.find(group => group.status === selected);
  const highlight = active?.status;
  // A live update or a scrub can remove the last member and the button
  // that would clear it. Never leave the whole graph dimmed.
  useEffect(() => { if (!highlight) setSelected(null); }, [highlight]);
  const toggle = (status: AttentionStatus) => {
    const next = status === highlight ? null : status;
    setSelected(next);
    return groups.find(group => group.status === next)?.ids;
  };
  return { groups, highlight, lit: active?.ids, toggle };
}

export function StatusCaption({ nodes, groups, highlight, onHighlight }: Pick<ReturnType<typeof useAgentHighlight>, "groups" | "highlight"> & {
  nodes: readonly AgentGraphNode[]; onHighlight: (status: AttentionStatus) => void;
}) {
  return <div className="flex min-h-10 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1 text-xs text-muted-foreground" aria-label="Run status">
    <span className="shrink-0 whitespace-nowrap">{nodes.length} {nodes.length === 1 ? 'agent' : 'agents'}</span>
    {groups.map((group) => <button type="button" key={group.status} aria-pressed={highlight === group.status} className="ag-status-button rounded-full border border-border px-2 py-1"
      style={{ color: group.status === "quiet" ? "var(--surface-warning-text)" : agentStatus(group.status).color }} onClick={() => onHighlight(group.status)}>
      <RunStatusIcon status={group.status === "quiet" ? "waiting" : group.status} size={14} aria-hidden />{group.ids.size} {group.status === "needs-you" ? "need you" : group.status}</button>)}
  </div>;
}

export type AgentCardNode = Node<
  { agent: AgentGraphNode; selected: boolean; direction: AgentGraphDirection; historical?: boolean; now?: number; onOpen?: () => void; parentLabel?: string; whole?: boolean },
  "agent"
>;

/** Set on each card's React Flow wrapper — the element that takes keyboard
 *  focus — so the card inside can draw the focus ring. */
export const AGENT_NODE_CLASS = "group/agent !outline-none";

const HANDLE_CLASS = "!h-1 !w-1 !min-w-0 !border-0 !bg-transparent opacity-0";

export function Handles({ direction, source = true }: { direction: AgentGraphDirection; source?: boolean }) {
  return (
    <>
      <Handle
        type="target"
        position={direction === "LR" ? Position.Left : Position.Top}
        isConnectable={false}
        className={HANDLE_CLASS}
      />
      {source && (
        <Handle
          type="source"
          position={direction === "LR" ? Position.Right : Position.Bottom}
          isConnectable={false}
          className={HANDLE_CLASS}
        />
      )}
    </>
  );
}

/** Why a failed agent failed, from wherever the producer put it; nothing when no one recorded a reason. */
export const failureReason = (agent: AgentGraphNode): string | undefined => agent.result ?? agent.turn ?? undefined;

/** A covered subscription can report a real zero bill. Legacy zeros may mean unpriced. */
export function knownCost(agent: AgentGraphNode | undefined) {
  const usd = agent?.costUsd
  if (usd == null || !Number.isFinite(usd) || usd < 0 || (usd === 0 && agent?.costBasis !== "billed")) return undefined
  return formatTraceCost(usd, agent?.costBasis, agent?.costBound)
}

/** A one-line account of completed work. A clock never turns into a charge. */
export function recordedWork(agent: AgentGraphNode) {
  if (agent.status !== "failed" && agent.status !== "done" && agent.status !== "stopped") return
  const calls = agent.toolCalls, commits = agent.commits
  const volume = commits != null && commits > 0 ? commits + (commits === 1 ? " commit" : " commits")
    : calls != null && calls > 0 ? calls + (calls === 1 ? " call" : " calls") : undefined
  return [fmtDuration(agent.durationMs), volume].filter(Boolean).join(" · ") || undefined
}

/** Keep list and grid measurements on the same baseline, outside the agent's text. */
export function AgentUsageLine({ price, tokens }: { price: string; tokens?: string }) {
  return <div className="ag-price-line">
    <span data-agent-price="">{price}</span>
    {tokens && <span data-agent-tokens="" title="Tokens">{tokens}</span>}
  </div>;
}

/** A compact card: its state glyph and full name, then only what was recorded (identity, why it failed or what it returned, tokens). */
export function AgentCardView({
  agent, selected, direction, historical, now: fixed, onOpen, parentLabel, whole, handles = false, description,
}: AgentCardNode["data"] & { handles?: boolean; description?: string }) {
  const now = useRunNow(fixed), clock = useWallClock();
  const quiet = agentQuietActivity(agent, now);
  const failed = agent.status === "failed";
  const identity = [agent.harness, agent.model ? shortModel(agent.model) : null].filter(Boolean).join(" · ");
  const said = failed ? failureReason(agent) : (agent.status === "done" || agent.status === "stopped") ? agent.result ?? agent.turn : undefined;
  const tokens = fmtTokenTotal(agent.tokens), cost = knownCost(agent);
  // Keep the name independent of the width of a labelled price.
  const footer = !handles && agent.costBasis && cost;
  // The small fixed tree reserves its last line for usage or a quiet notice.
  const action = !quiet && !(handles && (tokens || (agent.costBasis && cost))) && latestAction(agent, clock);
  const respond = !historical && agent.status === "needs-you";
  const price = !footer && cost && <span data-agent-price={agent.costBasis ? "" : undefined} className="text-[13px] text-muted-foreground tabular-nums whitespace-nowrap" title={cost}>{cost}</span>;
  return <div data-status={agent.status} data-activity={quiet ? "quiet" : undefined} data-selected={selected || undefined}
    title={description ?? agentDescription(agent, parentLabel, tokens)}
    className={`ag-agent-card relative flex h-full w-full flex-col gap-0.5 rounded-[var(--radius-card)] border bg-card px-3 py-2 text-left ${MOTION_CONTROL}`}
    style={{ boxShadow: RESTING_SHADOW, ...cardBorder(agent.status), ...(selected ? SELECTION_OUTLINE : {}) }}>
    <EventLight now={now} agent={agent} quiet={!!quiet} />
    {handles && <Handles direction={direction} />}
    <div className="flex min-w-0 items-start gap-2">
      <AgentMark agent={agent} layout="tree" size={24} />
      <span className="mt-0.5 flex shrink-0" style={{ color: agentStatus(agent.status).color }} title={agentStatus(agent.status).label}><StatusGlyph status={agent.status} size={14} /></span>
      <span className="ag-card-name min-w-0 flex-1 text-sm font-semibold leading-[18px]" title={parentLabel ? `${parentLabel} / ${agent.label}` : agent.label}>{parentLabel && <span className="ag-parent-label">{parentLabel} / </span>}{agent.label}</span>
      {!agent.costBasis && price}
    </div>
    {identity && <p data-agent-identity="" className="m-0 truncate text-[13px] leading-[18px] text-muted-foreground" title={identity}>
      <AgentSeat agent={agent}>{identity}</AgentSeat>
    </p>}
    {action && <p data-agent-latest="" className="m-0 truncate text-[13px] leading-[18px] text-muted-foreground" title={action}>{action}</p>}
    {said && <p className={`m-0 text-[13px] leading-4 ${whole ? "line-clamp-none" : "line-clamp-2"}`} style={{ ...(whole ? { overflowWrap: "anywhere" as const } : {}) }} title={said}>{said}</p>}
    {(quiet || (tokens && !footer) || (price && agent.costBasis) || respond) && <div className="mt-auto flex flex-wrap items-center justify-between gap-1 text-[13px]">
      {agent.costBasis && price}
      {quiet && <span style={{ color: "var(--surface-warning-text)" }}>{quiet.label}</span>}
      {!footer && tokens && <span data-agent-tokens="" title="Tokens" className="ml-auto text-muted-foreground tabular-nums whitespace-nowrap">{tokens}</span>}
      {respond && <button type="button" className="ag-live-respond nodrag nopan" disabled={!onOpen} onClick={event => { event.stopPropagation(); onOpen?.(); }}>Respond</button>}
    </div>}
    {footer && <AgentUsageLine price={footer} tokens={tokens} />}
  </div>;
}

export function AgentCard({ data }: NodeProps<AgentCardNode>) { return <AgentCardView {...data} handles />; }

export type AgentFrameNode = Node<
  { frame: AgentFrame; direction: AgentGraphDirection; label: string; groupParents: boolean; onToggle: () => void },
  "agentFrame"
>;

export function AgentFrameBox({ data }: NodeProps<AgentFrameNode>) {
  const { frame, direction } = data;
  return (
    <div
      className="ag-team-frame relative h-full w-full rounded-2xl border"
      style={{
        background: "color-mix(in srgb, hsl(var(--muted-foreground)) 7%, transparent)",
        borderColor: "hsl(var(--foreground) / 0.08)",
      }}
    >
      <Handles direction={direction} />
      <button type="button" className={`nodrag nopan absolute top-2 flex h-16 items-center justify-center gap-2 rounded text-sm text-muted-foreground hover:bg-muted focus-visible:outline ${data.groupParents ? "right-3 w-8 flex-col" : "left-3 right-3 justify-start"}`} aria-label={`${frame.collapsed ? "Expand" : "Collapse"} ${data.label} team`} aria-expanded={!frame.collapsed} title={`${data.label} · ${frame.group.memberIds.length} agents`} onClick={event => { event.stopPropagation(); data.onToggle(); }}><ChevronDown size={16} className={frame.collapsed ? "-rotate-90" : undefined} />{!data.groupParents && <strong>{data.label} team</strong>}<span>{frame.group.memberIds.length}</span></button>
    </div>
  );
}

export type AgentMessageEdge = Edge<
  { kind: Exclude<AgentGraphEdgeKind, "spawn">; count?: number; label?: string; planned?: boolean; title?: string; fresh?: boolean; lane?: "in" | "out"; onOpen?: () => void },
  "agentMessage"
>;

/** Resting message and delegation edges stay neutral. */
export const MESSAGE_EDGE_COLOR: Record<Exclude<AgentGraphEdgeKind, "spawn">, string> = {
  message: "color-mix(in srgb, hsl(var(--muted-foreground)) 70%, transparent)",
  delegation: "color-mix(in srgb, hsl(var(--muted-foreground)) 80%, transparent)",
};

type Box = { x: number; y: number; w: number; h: number };

function boxOf(node: InternalNode): Box {
  return {
    x: node.internals.positionAbsolute.x,
    y: node.internals.positionAbsolute.y,
    w: node.measured.width ?? node.width ?? 0,
    h: node.measured.height ?? node.height ?? 0,
  };
}

/** Where the line from a box's centre toward `toward` leaves the box, `gap`px out. */
function exitPoint(b: Box, toward: { x: number; y: number }, gap: number) {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: cx, y: cy };
  const scale = Math.min(
    dx === 0 ? Number.POSITIVE_INFINITY : b.w / 2 / Math.abs(dx),
    dy === 0 ? Number.POSITIVE_INFINITY : b.h / 2 / Math.abs(dy),
  );
  return { x: cx + dx * scale + (dx / len) * gap, y: cy + dy * scale + (dy / len) * gap };
}

/**
 * A curve from one card's border to another's, bowed to the right of its
 * direction of travel: two agents messaging each other both ways draw two
 * separate arcs instead of one line over another, and a curve never hides
 * under the straight spawn edges of the tree.
 */
export function messageCurve(a: Box, b: Box) {
  const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  const bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const dx = bc.x - ac.x;
  const dy = bc.y - ac.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(90, Math.max(24, len * 0.22));
  const control = { x: (ac.x + bc.x) / 2 - (dy / len) * bend, y: (ac.y + bc.y) / 2 + (dx / len) * bend };
  const start = exitPoint(a, control, 2);
  const end = exitPoint(b, control, 4);
  return {
    path: `M${start.x},${start.y} Q${control.x},${control.y} ${end.x},${end.y}`,
    mid: {
      x: 0.25 * start.x + 0.5 * control.x + 0.25 * end.x,
      y: 0.25 * start.y + 0.5 * control.y + 0.25 * end.y,
    },
  };
}

/** In a left-to-right tree the end of each child's incoming corridor is
 * exclusive to that child. Anchor both buttons there so that long, sloping
 * links cannot stack over a sibling, a team caption, or one another. */
function familyRoute(a: Box, b: Box, lane: "in" | "out") {
  const outgoing = lane === "out";
  const parent = outgoing ? a : b, child = outgoing ? b : a;
  const x = parent.x + parent.w;
  const end = child.x;
  if (end - x < 116) return;
  const offset = outgoing ? -18 : 18;
  const startY = parent.y + parent.h / 2 + offset;
  const endY = child.y + child.h / 2 + offset;
  const turn = end - 78;
  const one = x + (turn - x) / 2;
  return {
    path: outgoing
      ? `M${x + 3},${startY} C${one},${startY} ${one},${endY} ${turn},${endY} H${end - 5}`
      : `M${end - 3},${endY} H${turn} C${one},${endY} ${one},${startY} ${x + 5},${startY}`,
    mid: { x: end - 44, y: endY },
  };
}

export function AgentMessageEdgeView({ id, source, target, data, markerEnd }: EdgeProps<AgentMessageEdge>) {
  const from = useInternalNode(source);
  const to = useInternalNode(target);
  if (!from || !to || !data) return null;
  const a = boxOf(from), b = boxOf(to);
  const route = data.lane && familyRoute(a, b, data.lane);
  const { path, mid } = route ?? messageCurve(a, b);
  const Arrow = data.lane === "in" ? ArrowLeft : ArrowRight;
  const color = MESSAGE_EDGE_COLOR[data.kind] ?? MESSAGE_EDGE_COLOR.message;
  const count = data.count ?? 1;

  const title = data.title && !data.planned ? `${data.title} · ${count}` : data.title;
  const Badge = data.onOpen ? "button" : "div";
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={data.onOpen ? 20 : 10}
        style={{ stroke: data.fresh ? "var(--surface-info-text)" : color, strokeWidth: data.fresh ? 3 : 1.25, strokeDasharray: data.planned ? "4 5" : undefined, fill: "none" }}
      />
      {(count > 1 || data.onOpen) && (
        <EdgeLabelRenderer>
          <Badge
            type={data.onOpen ? "button" : undefined}
            aria-label={data.onOpen ? title : undefined}
            onClick={data.onOpen}
            title={title ?? data.label ?? `${count} ${data.kind}s`}
            className="nodrag nopan pointer-events-auto absolute rounded-full border bg-card px-1.5 font-medium text-muted-foreground tabular-nums leading-4 shadow-sm focus-visible:outline"
            data-direction={route ? data.lane : undefined}
            data-fresh={data.fresh || undefined}
            style={{
              transform: `translate(-50%, -50%) translate(${mid.x}px, ${mid.y}px)`,
              borderColor: data.fresh ? "var(--surface-info-text)" : color,
              fontSize: route ? 12 : 10,
              display: "inline-flex", alignItems: "center", gap: 4,
              whiteSpace: "nowrap", height: route ? 26 : 20,
              cursor: data.onOpen ? "pointer" : "default",
              color: data.fresh ? "var(--surface-info-text)" : undefined,
            }}
          >
            {data.planned ? "Planned" : route ? <><Arrow aria-hidden size={13} />{count}</> : count > 1 ? `×${count}` : <ArrowRight aria-hidden size={12} style={{ transform: `rotate(${Math.atan2(b.y + b.h / 2 - a.y - a.h / 2, b.x + b.w / 2 - a.x - a.w / 2)}rad)` }} />}
          </Badge>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
