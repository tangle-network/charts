import { Background, Controls, type Edge, MarkerType, type Node, ReactFlow, type ReactFlowInstance } from "@xyflow/react";
import { type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useGraphPositions, useGraphScroll } from "../graph-position";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { AgentGraphNode, AgentGraphProps } from "./AgentGraph";
import { HoverCard, HoverCardContent } from "@tangle-network/ui/primitives/hover-card";
import { hubAgentId } from "./agent-hub-layout";
import { fmtTokenTotal } from "./format";
import { LatestEvents } from "./latest-events";
import {
  AGENT_CARD, BRANCH_CARD, FRAME_CAPTION, LIVE_AGENT_CARD, buildAgentTopology, layoutAgents,
  type AgentGraphStatus, type AgentLayout, type AgentTopology, type CardSize,
} from "./agent-graph-layout";
import { AGENT_NODE_CLASS, AgentCard, AgentCardView, type AgentCardNode, AgentFrameBox, type AgentFrameNode, type AgentMessageEdge, AgentMessageEdgeView, agentStatus, agentDescription, type AttentionStatus, failureReason, knownCost, MESSAGE_EDGE_COLOR, StatusCaption, StatusGlyph, useAgentHighlight } from "./agent-graph-parts";
import { shortModel, toolLabel } from "./naming";
import { AgentSeat } from "./marks";
import { LiveAgentCard, LiveAgentCardView, LiveCardProvider, type LiveAgentCardNode } from "./agent-live-card";
import { cornerAnchor, useColorMode } from "./canvas-theme";
import { edgeColor } from "./graph-style";
import { agentQuietActivity, tokenMilliseconds, useMotionAllowed } from "./run-ui-state";
import { useRunNow } from "@tangle-network/ui/hooks/use-live-time";

const PRO_OPTIONS = { hideAttribution: true };
const NO_ROUTES: ReturnType<typeof messageRoutes> = [];
const NODE_TYPES = { agent: AgentCard, liveAgent: LiveAgentCard, agentFrame: AgentFrameBox };
const EDGE_TYPES = { agentMessage: AgentMessageEdgeView };
/** The fit's margin, in screen pixels. */
const FIT_PADDING = 16;
const PHONE_PAGE = 24;
/** The smallest entry zoom whose 13px card text still reads; a larger run pans from there. */
const READABLE_ZOOM = 0.8;

/** The canvas's size, once it has one. */
function useCanvasSize(): [
  { width: number; height: number } | null,
  (el: HTMLElement | null) => void,
] {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const observer = useRef<ResizeObserver | null>(null);
  const frame = useRef<number | null>(null);
  const measure = useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    if (!el || typeof ResizeObserver === "undefined") return;
    const read = () => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      setSize((prev) =>
        prev && Math.abs(prev.width - r.width) < 1 && Math.abs(prev.height - r.height) < 1
          ? prev
          : { width: r.width, height: r.height },
      );
    };
    // Crossing the list breakpoint unmounts the graph and its own observers.
    // Finish delivering the current resize before switching those elements.
    observer.current = new ResizeObserver(() => {
      frame.current ??= requestAnimationFrame(() => {
        frame.current = null;
        read();
      });
    });
    observer.current.observe(el);
    read();
  }, []);
  return [size, measure];
}

// React Flow also renders names on its focusable wrappers and team captions.
// A clock tick or a new tool event alone needn't rebuild those wrappers.
function useLiveNames(agents: ReadonlyMap<string, AgentGraphNode> | null, parentOf: ReadonlyMap<string, string>) {
  type Name = { label: string; description: string };
  const previous = useRef(new Map<string, Name>());
  // Brand's compact count uses Intl. Keep only the current frame's readings.
  const counts = useRef(new Map<number, string>());
  return useMemo(() => {
    if (!agents) return null;
    const names = new Map<string, Name>();
    const readings = new Map<number, string>();
    let changed = previous.current.size !== agents.size;
    for (const agent of agents.values()) {
      const old = previous.current.get(agent.id);
      const count = agent.tokens;
      const tokens = count == null ? undefined : readings.get(count) ?? counts.current.get(count) ?? fmtTokenTotal(count);
      if (count != null && tokens) readings.set(count, tokens);
      const description = agentDescription(agent, agents.get(parentOf.get(agent.id) ?? "")?.label, tokens);
      if (old?.label === agent.label && old.description === description) names.set(agent.id, old);
      else {
        names.set(agent.id, { label: agent.label, description });
        changed = true;
      }
    }
    counts.current = readings;
    if (changed) previous.current = names;
    return previous.current;
  }, [agents, parentOf]);
}

/** Keep a selected card or folded team's control in view without resetting zoom. */
function revealNode(inst: ReactFlowInstance, wrapper: HTMLDivElement | null, id: string) {
  const node = inst.getInternalNode(id), box = wrapper?.querySelector(".ag-graph-viewport")?.getBoundingClientRect();
  const width = node?.measured.width ?? node?.width, height = node?.measured.height ?? node?.height;
  if (!node || !box || !width || !height) return;
  const current = inst.getViewport(), position = node.internals.positionAbsolute;
  const zoom = current.zoom;
  const x = Math.max(FIT_PADDING - position.x * zoom, Math.min(box.width - FIT_PADDING - (position.x + width) * zoom, current.x));
  const y = Math.max(FIT_PADDING - position.y * zoom, Math.min(box.height - FIT_PADDING - (position.y + height) * zoom, current.y));
  if (x !== current.x || y !== current.y || zoom !== current.zoom) void inst.setViewport({ x, y, zoom });
}

/** Fold the same directed records for the canvas and its compact list. */
function messageRoutes(edges: AgentGraphProps["edges"], nodes: ReadonlyMap<string, AgentGraphProps["nodes"][number]>) {
  const routes = new Map<string, {
    id: string; from: string; to: string; kind: "message" | "delegation";
    count: number; title: string; label?: string; planned?: boolean; at: number;
  }>();
  for (const e of edges) {
    const source = nodes.get(e.from), target = nodes.get(e.to);
    if (e.kind === "spawn" || e.from === e.to || !source || !target) continue;
    const id = JSON.stringify([e.kind, e.from, e.to]);
    const prior = routes.get(id);
    if (e.planned && prior) continue;
    const count = e.planned ? 0 : (prior?.count ?? 0) + Math.max(1, e.count ?? 1);
    const kind = e.planned ? "Planned route" : e.kind === "delegation" ? "Delegation" : "Message";
    routes.set(id, {
      id, from: e.from, to: e.to, kind: e.kind, count, label: e.label ?? prior?.label, planned: e.planned,
      title: `${kind} from ${source.label} to ${target.label}`,
      at: Math.max(prior?.at ?? 0, e.lastEventAt ?? 0),
    });
  }
  return Array.from(routes.values());
}

export function AgentGraphCanvas({
  nodes, edges, selectedId, onSelect, onInspectEdge, direction = "TB", className, emptyState,
  live = false, renderEventIcon, showLatestEvents = true, now, wholeClaims = false,
}: AgentGraphProps) {
  const clock = useRunNow(now);
  const animateMotion = useMotionAllowed();
  const detailsId = useId();
  const hoverTarget = useRef<HTMLElement | null>(null);
  const returningFocus = useRef(false);
  const [hovered, setHovered] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const hideDetails = useCallback((open?: boolean) => { if (!open) setHovered(null); }, []);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const { groups: attention, highlight, toggle } = useAgentHighlight(nodes, clock);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [canvas, measureCanvas] = useCanvasSize();
  const place = useMemo(() => {
    if (!hovered) return null;
    const viewport = wrapperRef.current?.querySelector<HTMLElement>(".ag-graph-viewport") ?? null;
    return cornerAnchor(hovered.anchor, viewport, viewport?.querySelector(".ag-graph-controls"));
  }, [hovered, canvas]);
  const colorMode = useColorMode(wrapperRef, nodes.length > 0);
  const smallCanvas = canvas !== null && canvas.width < 600;
  const inspectRoutes = !!onInspectEdge && direction === "LR";
  // A fixed playhead can leave an agent mid-task. Keep its branch together
  // without turning the historical graph into a live stream.
  const historical = !live && now != null;
  const replay = historical && direction === "TB";
  const nextTopology = buildAgentTopology(nodes, edges, inspectRoutes, replay || (live && direction === "TB"), replay);
  const topologyRef = useRef(nextTopology);
  if (topologyRef.current.key !== nextTopology.key) topologyRef.current = nextTopology;
  const branches = topologyRef.current;
  const onlyTeam = direction === "TB" && branches.groups.length === 1 &&
    branches.groups[0].memberIds.length + 1 === branches.agentIds.length ? branches.groups[0] : null;
  const foldedTeam = onlyTeam && collapsed.has(onlyTeam.id) ? onlyTeam.id : null;
  const openTeam = onlyTeam && !foldedTeam;
  const sizeKey = `${live}:${direction}:${branches.key}`;
  const cardRef = useRef<{ key: string; size: { width: number; height: number } }>({ key: "", size: live ? LIVE_AGENT_CARD : AGENT_CARD });
  if (cardRef.current.key !== sizeKey) {
    const finished = live && nodes.every(node => ["done", "stopped", "failed"].includes(node.status));
    const settled = direction === "TB" && branches.groups.length > 1 ? BRANCH_CARD : { width: 256, height: 88 };
    cardRef.current = { key: sizeKey, size: finished ? settled : live ? LIVE_AGENT_CARD : AGENT_CARD };
  }
  const branchCard = replay && branches.groups.length > 1 ? BRANCH_CARD : cardRef.current.size;
  const compact = branchCard === BRANCH_CARD;
  const fitFloor = compact || replay ? 12 / 14 : READABLE_ZOOM;
  const columnKey = `${direction}:${live || compact}:${branches.key}`;
  const columnRef = useRef<{ key: string; columns: number } | null>(null);
  // A single open grid can reflow as its pane changes width. Keep the
  // columns stable in larger trees so resizing doesn't move other teams.
  if (canvas && !smallCanvas && (openTeam || compact || columnRef.current?.key !== columnKey)) {
    const width = canvas.width - 2 * FIT_PADDING - (!live && direction === "LR" ? branchCard.width + (inspectRoutes ? 176 : 70) : 0);
    const budget = compact ? width / branches.groups.length : width;
    columnRef.current = { key: columnKey, columns: Math.max(1, Math.min(6, onlyTeam?.memberIds.length ?? 6, Math.floor(budget / (branchCard.width + 10)))) };
  }
  const columns = columnRef.current?.columns ?? 1;
  // Prefer full cards and unbundled message routes at a fixed playhead.
  // Measure both choices in one placement pass so only the winner is drawn.
  const tryDetail = replay && compact && !branches.groups.some(group => collapsed.has(group.id));
  const layoutKey = JSON.stringify([direction, live, branches.key, columns, branchCard.width, branchCard.height, [...collapsed], tryDetail ? canvas : null]);
  const [placed, setPlaced] = useState<{ key: string; layout: AgentLayout; detail?: AgentTopology } | null>(null);
  useEffect(() => {
    if (smallCanvas || (tryDetail && !canvas)) return;
    let active = true;
    const placeCards = async (tree: AgentTopology, size: CardSize, cols: number, inline: boolean) => {
      const minColumns = size === BRANCH_CARD ? 1 : 2;
      let result = await layoutAgents(tree, direction, cols, size, collapsed, inline, inspectRoutes ? 160 : undefined);
      while (active && direction === "TB" && tree.groups.length > 0 && cols > minColumns &&
        canvas && result.width * fitFloor > canvas.width - 2 * FIT_PADDING) {
        cols--;
        result = await layoutAgents(tree, direction, cols, size, collapsed, inline);
      }
      return result;
    };
    void (async () => {
      if (tryDetail && canvas) {
        const detail = buildAgentTopology(nodes, edges);
        const width = canvas.width - 2 * FIT_PADDING;
        const cols = Math.max(1, Math.min(6, Math.floor(width / (AGENT_CARD.width + 10))));
        const layout = await placeCards(detail, AGENT_CARD, cols, false);
        if (!active) return;
        if (layout.width * fitFloor <= width && layout.height * fitFloor <= canvas.height - 2 * FIT_PADDING) {
          setPlaced({ key: layoutKey, layout, detail });
          return;
        }
      }
      const layout = await placeCards(branches, branchCard, columns, live || compact);
      if (active) setPlaced({ key: layoutKey, layout });
    })();
    return () => { active = false; };
  }, [layoutKey, smallCanvas]);
  const current = placed?.key === layoutKey ? placed : null;
  const topology = current?.detail ?? branches;
  const layout = current?.layout ?? null;
  const card = current?.detail ? AGENT_CARD : branchCard;
  const stacked = card === BRANCH_CARD;
  const inlineTeams = live || stacked;
  const minZoom = layout && canvas ? Math.max(0.02, Math.min(1, (canvas.width - 2 * FIT_PADDING) / layout.width, (canvas.height - 2 * FIT_PADDING) / layout.height)) : 0.2;
  // Tree can open mid-replay, before the full team exists. Switch to named
  // rows if any frame drops below 12px, then keep them through seeks. A new
  // run or pane size gets its own fit (useCanvasSize keeps equal sizes stable).
  const rootId = hubAgentId(nodes, edges);
  const positions = useGraphPositions();
  const framed = useRef<{ key: string; fit: string | null } | null>(null);
  const cameraKey = `${direction}:${topology.key}:${foldedTeam ?? ""}:${stacked ? columns : ""}`;
  const layoutIdentity = layout ? `${layoutKey}:${layout.columns}` : null;
  const paneKey = layoutIdentity && canvas
    ? JSON.stringify([cameraKey, layoutIdentity, inlineTeams, Math.round(canvas.width), Math.round(canvas.height)])
    : null;
  // A team that is already readable at the user's zoom need not fit all at
  // once. Settling that same tree should pan to its selection, not unmount it.
  const keepTree = onlyTeam && (framed.current?.key === cameraKey || positions.current?.tree?.key === paneKey);
  const reader = useRef<{ rootId: string; pane: typeof canvas } | null>(null);
  if (!replay || reader.current?.rootId !== rootId || reader.current?.pane !== canvas) reader.current = null;
  if ((stacked || replay) && !keepTree && rootId && layout && canvas && !smallCanvas && minZoom < fitFloor) {
    reader.current = { rootId, pane: canvas };
  }
  const narrow = smallCanvas || reader.current !== null;
  const initialTeams = useRef(false);
  useEffect(() => {
    if (initialTeams.current || !nodes.length) return;
    // Show the entire team when it fits. Decide once, so streaming, resizing
    // or a status change cannot undo the reader's choice.
    if ((onlyTeam || stacked) && (!canvas || narrow || !layout)) return;
    initialTeams.current = true;
    if (replay || ((onlyTeam || stacked) && minZoom >= READABLE_ZOOM)) return;
    const successful = new Set(nodes.filter(node => node.status === "done").map(node => node.id));
    setCollapsed(new Set(topology.groups.filter(group => !group.memberIds.includes(selectedId ?? "") &&
      group.memberIds.every(id => successful.has(id))).map(group => group.id)));
  }, [topology, onlyTeam, stacked, layout, canvas, narrow, minZoom, selectedId, replay]);
  useEffect(() => {
    const group = selectedId && topology.groupOf.get(selectedId);
    if (group) setCollapsed(current => { if (!current.has(group)) return current; const next = new Set(current); next.delete(group); return next; });
  }, [selectedId, topology.key]);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  // Edges are not keyboard stops. Name the assigning agent on each child in both layouts.
  const parentOf = useMemo(() => new Map(topology.spawns.map(s => [s.to, s.from])), [topology]);
  const showRoutes = !!(onInspectEdge || selectedId || hovered);
  const messages = useMemo(() => showRoutes ? messageRoutes(edges, byId) : NO_ROUTES, [showRoutes, edges, byId]);
  // Show each direction once. Keep a child's conversation with its parent on
  // the child so the lead card never becomes a directory of every report.
  const compactRoutes = useMemo(() => {
    const routed = new Map<string, typeof messages>();
    if (!narrow || !onInspectEdge) return routed;
    for (const route of messages) {
      const id = parentOf.get(route.to) === route.from ? route.to : route.from;
      if (!routed.has(id)) routed.set(id, []);
      routed.get(id)!.push(route);
    }
    return routed;
  }, [narrow, !!onInspectEdge, parentOf, messages]);
  const rfRef = useRef<ReactFlowInstance | null>(null);
  const liveData = useMemo(() => inlineTeams ? { agents: byId, now: clock, onSelect, renderEventIcon, compact: !live } : null,
    [inlineTeams, live, byId, clock, onSelect, renderEventIcon]);
  const liveNames = useLiveNames(inlineTeams && layout && !narrow ? byId : null, parentOf);
  const staticAgents = inlineTeams ? null : byId;
  const staticClock = inlineTeams ? undefined : clock;
  const flowNodes = useMemo((): Node[] => {
    if (!layout || narrow) return [];
    const frames: AgentFrameNode[] = layout.frames.map((frame) => ({
      id: frame.group.id,
      type: "agentFrame",
      position: { x: frame.x, y: frame.y },
      width: frame.width, height: frame.height, measured: rfRef.current?.getInternalNode(frame.group.id)?.measured,
      zIndex: -1,
      selectable: false,
      focusable: false,
      draggable: false,
      data: { frame, direction, groupParents: inlineTeams, label: (liveNames ?? staticAgents)?.get(frame.group.parentId)?.label ?? "Agent", onToggle: () => {
        if (!frame.collapsed && selectedId && frame.group.memberIds.includes(selectedId)) onSelect?.(frame.group.parentId);
        setCollapsed(current => { const next = new Set(current); next.has(frame.group.id) ? next.delete(frame.group.id) : next.add(frame.group.id); return next; });
      } },
    }));
    const cards: (AgentCardNode | LiveAgentCardNode)[] = [];
    for (const id of topology.agentIds) {
      const position = layout.positions.get(id);
      if (!position) continue;
      const agent = staticAgents?.get(id);
      const description = agent ? agentDescription(agent, staticAgents?.get(parentOf.get(id) ?? "")?.label) : liveNames?.get(id)?.description;
      if (description === undefined) continue;
      const selected = selectedId === id, owned = inlineTeams && layout.frames.find(frame => frame.group.parentId === id);
      const width = owned ? owned.width - 64 : card.width, height = owned ? FRAME_CAPTION - 16 : card.height;
      const measured = rfRef.current?.getInternalNode(id)?.measured;
      cards.push({
        id,
        type: inlineTeams ? "liveAgent" : "agent",
        position,
        width, height, measured: measured?.width === width && measured.height === height ? measured : undefined,
        className: `${AGENT_NODE_CLASS}${owned ? " ag-frame-owner" : ""}${stacked ? " ag-branch" : ""}`,
        draggable: false,
        ariaRole: "button",
        ariaLabel: description,
        domAttributes: { "aria-pressed": selected, "aria-describedby": hovered?.id === id ? detailsId : undefined },
        data: agent
          ? { agent, selected, direction, historical, now: staticClock, onOpen: onSelect ? () => onSelect(id) : undefined }
          : { selected, direction, teamOwner: !!owned, description },
      } as AgentCardNode | LiveAgentCardNode);
    }
    return [...frames, ...cards];
  }, [layout, narrow, topology, parentOf, staticAgents, staticClock, historical, liveNames, selectedId, direction, inlineTeams, card, stacked, onSelect, hovered, detailsId]);
  const routeClock = messages.length ? clock : 0;
  const flowEdges = useMemo((): Edge[] => {
    if (!layout || narrow) return [];
    const out: Edge[] = [];
    const seen = new Set<string>();
    const label = (id: string) => (liveNames ?? staticAgents)?.get(id)?.label ?? id;
    const team = (id: string) => { const group = topology.groups.find(g => g.id === id); return group ? `${label(group.parentId)} team` : label(id); };
    const routed = new Set<string>();
    if (inspectRoutes) {
      for (const { from, to } of messages) {
        if (parentOf.get(to) === from) routed.add(to);
        else if (parentOf.get(from) === to) routed.add(from);
      }
    }
    for (const s of topology.spawns) {
      // The message already joins this pair. Avoid a third rail through the controls.
      if (routed.has(s.to) && !topology.groupOf.has(s.to)) continue;
      const source = (inlineTeams && topology.groups.find(group => group.parentId === s.from)?.id) || s.from, target = topology.groupOf.get(s.to) ?? s.to;
      if (source === target) continue;
      const id = `spawn:${source}:${target}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        source,
        target,
        type: "smoothstep",
        pathOptions: { borderRadius: 14 },
        selectable: false,
        focusable: false,
        ariaLabel: `${label(s.from)} started ${team(target)}`,
        style: { stroke: edgeColor(undefined), strokeWidth: 1.5 },
      } as Edge);
    }
    const ids = new Set(layout.positions.keys());
    for (const e of messages) {
      if (!ids.has(e.from) || !ids.has(e.to)) continue;
      if (!onInspectEdge && ![selectedId, hovered?.id].some(id => id === e.from || id === e.to)) continue;
      const child = parentOf.get(e.to) === e.from ? e.to : parentOf.get(e.from) === e.to ? e.from : null;
      const lane = inspectRoutes && child && !topology.groupOf.has(child)
        ? child === e.to ? "out" : "in"
        : undefined;
      const color = MESSAGE_EDGE_COLOR[e.kind];
      const fresh = !e.planned && !!e.at && routeClock >= e.at && routeClock - e.at < 5000;
      const edge: AgentMessageEdge = {
        id: e.id,
        source: e.from,
        target: e.to,
        type: "agentMessage",
        selectable: false,
        focusable: false,
        zIndex: 0,
        markerEnd: { type: MarkerType.ArrowClosed, width: 12, height: 12, color },
        ariaLabel: e.count > 1 ? `${e.title}, ${e.count} times` : e.title,
        data: { kind: e.kind, lane, count: e.count, label: e.label, title: e.title, planned: e.planned, fresh,
          onOpen: onInspectEdge ? () => onInspectEdge(e.from, e.to) : undefined },
      };
      out.push(edge);
    }
    return out;
  }, [layout, narrow, topology, parentOf, messages, liveNames, staticAgents, selectedId, hovered, onInspectEdge, inspectRoutes, routeClock, inlineTeams]);
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState(false);
  const selection = useRef(selectedId);
  selection.current = selectedId;
  useEffect(() => { if (narrow) { rfRef.current = null; setReady(false); setShown(false); framed.current = null; } }, [narrow]);
  // Recenter a fitted team on resize, even within the same column count.
  // A panned tree keeps its camera while it remains too large to fit.
  const fit = (openTeam || stacked || replay) && canvas && minZoom >= READABLE_ZOOM ? `${canvas.width}:${canvas.height}:${inlineTeams}` : null;
  const beforeHighlight = useRef<{ key: string; camera: ReturnType<ReactFlowInstance["getViewport"]> } | null>(null);
  const viewKey = ready && !narrow ? paneKey : null;
  // Save before React Flow disposes its store. A different topology, frame
  // size or selection should use the ordinary entry framing instead.
  useLayoutEffect(() => {
    const inst = rfRef.current;
    if (!viewKey || !inst) return;
    return () => {
      if (positions.current && framed.current?.key === cameraKey)
        positions.current.tree = { key: viewKey, viewport: beforeHighlight.current?.key === viewKey ? beforeHighlight.current.camera : inst.getViewport(), selected: selection.current };
    };
  }, [viewKey, cameraKey, positions]);
  // React Activity retains refs while disconnecting the canvas and resetting
  // its store. Reframe from the saved position when the pane is shown again.
  useLayoutEffect(() => () => { framed.current = null; }, []);
  useEffect(() => {
    const saved = beforeHighlight.current;
    if (saved && !highlight && saved.key === viewKey) void rfRef.current?.setViewport(saved.camera);
    if (!highlight || saved?.key !== viewKey) beforeHighlight.current = null;
  }, [highlight, viewKey]);
  useEffect(() => {
    const inst = rfRef.current;
    if (!viewKey || !inst || !canvas) return;
    const relayout = framed.current?.key !== cameraKey;
    const preserveView = !relayout && framed.current?.fit === fit;
    if (preserveView && !selection.current && !foldedTeam) return;
    const animate = framed.current !== null && relayout && animateMotion;
    const frame = requestAnimationFrame(() => {
      const saved = !framed.current && positions.current?.tree;
      framed.current = { key: cameraKey, fit };
      if (saved && saved.key === viewKey && (!selection.current || selection.current === saved.selected)) {
        void inst.setViewport(saved.viewport);
      } else if (preserveView) revealNode(inst, wrapperRef.current, foldedTeam ?? selection.current!);
      else {
        const zoom = Math.max(READABLE_ZOOM, minZoom);
        const w = layout!.width * zoom, h = layout!.height * zoom;
        // A layout change can put the selected agent beyond the mounted
        // cards. Frame that selection on entry, otherwise start at the root.
        const id = selection.current && layout!.positions.has(selection.current) ? selection.current : rootId;
        const entry = id ? layout!.positions.get(id) : undefined;
        const owner = inlineTeams && layout!.frames.find(frame => frame.group.parentId === id);
        const width = owner ? owner.width - 64 : card.width;
        const height = owner ? FRAME_CAPTION - 16 : card.height;
        const entryOffset = (extent: number, available: number, center: number) =>
          extent <= available - 2 * FIT_PADDING ? (available - extent) / 2
            : Math.min(FIT_PADDING, Math.max(available - FIT_PADDING - extent, available / 2 - center * zoom));
        const x = entryOffset(w, canvas.width, (entry?.x ?? 0) + width / 2);
        const y = entryOffset(h, canvas.height, (entry?.y ?? 0) + height / 2);
        void inst.setViewport({ x, y, zoom }, { duration: animate ? tokenMilliseconds("--duration-base", wrapperRef.current) : 0 });
      }
      setShown(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [viewKey, positions, cameraKey, fit, foldedTeam, canvas, minZoom, animateMotion, selectedId, rootId, inlineTeams, card.width, card.height]);
  const select = useCallback((id: string) => { if (topology.agentIds.includes(id)) { onSelect?.(id); wrapperRef.current?.querySelector<HTMLElement>(`[data-agent-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" }); } }, [topology, onSelect]);
  const handleInit = useCallback((inst: ReactFlowInstance) => {
    rfRef.current = inst;
    setReady(true);
  }, []);
  const handleNodeEnter = useCallback((event: ReactMouseEvent, node: Node) => {
    const anchor = (event.target as HTMLElement).closest<HTMLElement>(".react-flow__node");
    hoverTarget.current = anchor;
    if (anchor) setHovered({ id: node.id, anchor });
  }, []);
  const handleNodeClick = useCallback((_event: ReactMouseEvent, node: Node) => select(node.id), [select]);
  const handleKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLElement)) return;
    const id = event.target.closest(".react-flow__node")?.getAttribute("data-id");
    if (!id || !byId.has(id)) return;
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); wrapperRef.current?.focus(); return; }
    if (!event.target.classList.contains("react-flow__node")) return;
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); select(id); return; }
    const origin = layout?.positions.get(id);
    const vector = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    const target = event.key === "Home" ? rootId : origin && vector ? [...(layout?.positions ?? [])]
      .filter(([key, p]) => byId.has(key) && key !== id && (p.x - origin.x) * vector[0] + (p.y - origin.y) * vector[1] > 0)
      .sort((a, b) => Math.hypot(a[1].x - origin.x, a[1].y - origin.y) - Math.hypot(b[1].x - origin.x, b[1].y - origin.y))[0]?.[0] : null;
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    // Arrow keys move focus, not the whole camera. An offscreen neighbour
    // only needs enough pan to become visible at the reader's chosen zoom.
    if (rfRef.current) revealNode(rfRef.current, wrapperRef.current, target);
    const focus = () => wrapperRef.current?.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(target)}"]`);
    const visible = focus();
    if (visible) visible.focus(); else requestAnimationFrame(() => requestAnimationFrame(() => focus()?.focus()));
  }, [byId, select, layout, rootId]);
  const activityRank = (agent: (typeof nodes)[number]) => agent.status === "needs-you" ? 0 : agent.status === "failed" ? 1 : agentQuietActivity(agent, clock) ? 2 : agent.status === "waiting" ? 3 : agent.status === "running" ? 4 : 5;
  const depthOf = (id: string) => { const seen = new Set([id]); let depth = 0; while (parentOf.has(id) && !seen.has(parentOf.get(id)!)) { id = parentOf.get(id)!; seen.add(id); depth++; } return depth; };
  const readingOrder = useRef<string[]>([]), known = new Set(readingOrder.current);
  // The producer can list a lead last. Break ties in attention with the
  // same lead as Hub, preserving the reading order as new agents arrive.
  const added = nodes.filter(agent => !known.has(agent.id)).sort((a, b) =>
    activityRank(a) - activityRank(b) || Number(b.id === rootId) - Number(a.id === rootId));
  readingOrder.current = [...readingOrder.current.filter(id => byId.has(id)), ...added.map(agent => agent.id)];
  const phoneNodes = readingOrder.current.map(id => byId.get(id)!);
  const rosterKey = JSON.stringify(readingOrder.current);
  const [phonePage, setPhonePage] = useState(() => {
    const saved = positions.current?.phone;
    return saved?.key === rosterKey ? saved.page : 0;
  });
  const previousSelection = useRef(positions.current?.phone?.key === rosterKey ? positions.current.phone.selected : undefined);
  useLayoutEffect(() => {
    if (selectedId === previousSelection.current) return;
    previousSelection.current = selectedId;
    const at = readingOrder.current.findIndex(id => id === selectedId);
    if (at >= 0) setPhonePage(Math.floor(at / PHONE_PAGE));
  }, [selectedId]);
  const first = Math.min(phonePage * PHONE_PAGE, Math.max(0, Math.ceil(nodes.length / PHONE_PAGE) - 1) * PHONE_PAGE);
  useGraphScroll(wrapperRef, "phone", narrow ? rosterKey : null, selectedId, first / PHONE_PAGE, live);
  function turnPage(delta: -1 | 1) {
    // Rewinding can shorten the roster while its old page is selected.
    setPhonePage(first / PHONE_PAGE + delta);
    wrapperRef.current?.querySelector(".ag-phone-list")?.scrollTo({ top: 0 });
  }
  const light = (status: AttentionStatus) => {
    const lit = toggle(status);
    if (!lit) return;
    const ids = Array.from(lit);
    const target = phoneNodes.findIndex(node => lit.has(node.id));
    if (narrow && target >= 0) setPhonePage(Math.floor(target / PHONE_PAGE));
    const groups = new Set(ids.flatMap(id => topology.groupOf.get(id) ?? []));
    if (groups.size) setCollapsed(current => [...groups].some(group => current.has(group)) ? new Set([...current].filter(group => !groups.has(group))) : current);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (narrow) { wrapperRef.current?.querySelector<HTMLElement>(`[data-agent-id="${CSS.escape(phoneNodes[target]?.id ?? "")}"]`)?.scrollIntoView({ block: "nearest" }); return; }
      const inst = rfRef.current;
      if (!inst || !viewKey || !canvas) return;
      const camera = inst.getViewport();
      const bounds = inst.getNodesBounds(ids);
      const left = bounds.x * camera.zoom + camera.x, top = bounds.y * camera.zoom + camera.y;
      if (left >= 0 && top >= 0 && left + bounds.width * camera.zoom <= canvas.width && top + bounds.height * camera.zoom <= canvas.height) return;
      beforeHighlight.current ??= { key: viewKey, camera };
      void inst.fitView({ nodes: ids.map(id => ({ id })), padding: `${FIT_PADDING * 4}px`, minZoom: READABLE_ZOOM, maxZoom: 1, duration: animateMotion ? tokenMilliseconds("--duration-base", wrapperRef.current) : 0 });
    }));
  };
  const caption = <StatusCaption nodes={nodes} groups={attention} highlight={highlight} onHighlight={light} />;
  if (nodes.length === 0) {
    return (
      <div
        className={`agent-graph flex items-center justify-center rounded-lg border border-border border-dashed p-4 text-center text-muted-foreground text-xs ${className ?? ""}`}
      >
        {emptyState ?? "No agents yet"}
      </div>
    );
  }
  return (
    <HoverCard anchor={place?.anchor ?? null} onOpenChange={hideDetails}><div
      ref={wrapperRef}
      className={`agent-graph ag-live${live ? "" : " ag-topology"} relative flex flex-col ${className ?? ""}`}
      tabIndex={-1}
      onKeyDownCapture={event => { if (event.target instanceof HTMLElement && event.target.closest("[data-agent-metrics]")) return; if (event.key === "Tab" && !event.shiftKey && hovered) { event.preventDefault(); document.getElementById(detailsId)?.focus(); return; } if (event.key === "Escape") hideDetails(); handleKeyDown(event); }}
      onFocusCapture={event => { if (!(event.target instanceof HTMLElement) || returningFocus.current) return; if (event.target.closest("[data-agent-metrics]")) return; if (!event.target.matches(":focus-visible")) { hideDetails(); return; } const node = event.target.closest<HTMLElement>(".react-flow__node, [data-agent-id]"); const id = node?.dataset.id ?? node?.dataset.agentId; hoverTarget.current = node ?? null; setHovered(id && byId.has(id) ? { id, anchor: node! } : null); }}
      onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget) && (event.relatedTarget as HTMLElement | null)?.id !== detailsId) hideDetails(); }}
      data-layout={narrow ? "list" : layout && shown ? "ready" : "pending"}
      data-highlight={highlight ?? undefined}
      data-historical={historical || undefined}
      data-columns={layout?.columns}
    >
      {caption}
      {showLatestEvents && live && <LatestEvents agents={nodes} now={now} live={live} selectedId={selectedId} onSelect={onSelect ? select : undefined} />}
      {narrow ? <ul ref={measureCanvas} className="ag-graph-viewport ag-phone-list min-h-0 flex-1 overflow-auto" aria-label="Agents by attention">
        {phoneNodes.slice(first, first + PHONE_PAGE).map(agent => <li key={agent.id} style={{ ["--depth" as string]: depthOf(agent.id) }}>
          <div role="button" tabIndex={0} aria-pressed={selectedId === agent.id} aria-label={agentDescription(agent, byId.get(parentOf.get(agent.id) ?? "")?.label)} data-agent-id={agent.id} className="ag-phone-select"
            onClick={() => select(agent.id)} onKeyDown={e => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); select(agent.id); } }}>
            {live
              ? <LiveAgentCardView agent={agent} parentLabel={byId.get(parentOf.get(agent.id) ?? "")?.label} selected={selectedId === agent.id} now={clock} renderEventIcon={renderEventIcon} onOpen={onSelect ? () => select(agent.id) : undefined} whole={wholeClaims} />
              : <AgentCardView agent={agent} historical={historical} parentLabel={byId.get(parentOf.get(agent.id) ?? "")?.label} selected={selectedId === agent.id} now={clock} direction={direction} onOpen={onSelect ? () => select(agent.id) : undefined} whole={wholeClaims} />}
          </div>
          {compactRoutes.has(agent.id) && <div className="ag-phone-routes">
            {compactRoutes.get(agent.id)?.map(route => {
              const incoming = route.to === agent.id;
              const peer = byId.get(incoming ? route.from : route.to)!;
              const title = route.planned ? route.title : `${route.title} · ${route.count}`;
              return <button type="button" key={route.id} aria-label={title} title={title}
                onClick={() => onInspectEdge?.(route.from, route.to)}>
                {incoming ? <ArrowLeft aria-hidden size={14} /> : <ArrowRight aria-hidden size={14} />}
                <span>{incoming ? "From" : "To"} {peer.label}</span>
                <b>{route.planned ? "Planned" : route.count}</b>
              </button>;
            })}
          </div>}
        </li>)}
        {nodes.length > PHONE_PAGE && <li className="flex items-center justify-between gap-2 border-t border-border pt-3 text-sm" aria-label="Agent pages">
          <button type="button" className="rounded px-2 py-1 hover:bg-muted disabled:opacity-40 focus-visible:outline" disabled={!first} onClick={() => turnPage(-1)}>Previous</button>
          <span>{first + 1}–{Math.min(nodes.length, first + PHONE_PAGE)} of {nodes.length}</span>
          <button type="button" className="rounded px-2 py-1 hover:bg-muted disabled:opacity-40 focus-visible:outline" disabled={first + PHONE_PAGE >= nodes.length} onClick={() => turnPage(1)}>Next</button>
        </li>}
      </ul> : <div ref={measureCanvas} className="ag-graph-viewport min-h-0 flex-1" style={{ opacity: shown ? 1 : 0 }}>
        <LiveCardProvider value={liveData}><ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        colorMode={colorMode}
        onInit={handleInit}
        onMoveStart={event => { if (event) beforeHighlight.current = null; }}
        onNodeClick={handleNodeClick}
        onNodeMouseEnter={handleNodeEnter}
        proOptions={PRO_OPTIONS}
        onlyRenderVisibleElements
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        nodesFocusable
        edgesFocusable={false}
        deleteKeyCode={null}
        panOnScroll
        zoomOnScroll={false}
        zoomOnPinch
        zoomOnDoubleClick={false}
        panOnDrag
        panActivationKeyCode={null}
        minZoom={minZoom}
        maxZoom={1.75}
        aria-label="Agent topology"
        onEdgeClick={onInspectEdge ? (_, edge) => { if (edge.type === "agentMessage") onInspectEdge(edge.source, edge.target); } : undefined}
      >
        <Background bgColor="var(--bg-root)" gap={16} size={1} color="hsl(var(--foreground) / 0.06)" />
        <Controls
          className="ag-graph-controls"
          showInteractive={false}
          position="bottom-right"
          fitViewOptions={{ padding: `${FIT_PADDING}px`, minZoom, maxZoom: 1 }}
        />
      </ReactFlow></LiveCardProvider></div>}
      {hovered && place && byId.has(hovered.id) && <AgentMetrics container={wrapperRef.current} place={place} mode={colorMode} id={detailsId} agent={byId.get(hovered.id)!} onClose={() => { hideDetails(); returningFocus.current = true; hoverTarget.current?.focus({ preventScroll: true }); returningFocus.current = false; }} />}
    </div></HoverCard>
  );
}

/** The hover card: three lines like the waterfall's (who and how it ended; model, cost, tokens; why it failed or what it did last), in
 *  the viewport corner across from the hovered card so it never covers that card or its neighbours. */
function AgentMetrics({ container, place, mode, id, agent, onClose }: { container: HTMLElement | null; place: ReturnType<typeof cornerAnchor>; mode: string; id: string; agent: AgentGraphProps["nodes"][number]; onClose: () => void }) {
  const usage = [knownCost(agent), fmtTokenTotal(agent.tokens)].filter(Boolean).join(" · ");
  const line = [agent.model ? shortModel(agent.model) : undefined, usage].filter(Boolean).join(" · ");
  const reason = agent.status === "failed" ? failureReason(agent) : undefined;
  const last = reason ? undefined : agent.turn ?? agent.events?.at(-1)?.label;
  return <HoverCardContent container={container} side={place.side} align={place.align} sideOffset={0} avoidCollisions={false}
    id={id} data-agent-metrics role="tooltip" tabIndex={0} onWheel={event => event.stopPropagation()}
    onFocusOutside={event => {
      // Arrow navigation has already focused the next agent. Dismissing the
      // previous card here would also close the new agent's details.
      const next = event.detail.originalEvent.target;
      if (next instanceof HTMLElement && next.matches(":focus-visible") &&
          next.closest(".agent-graph") === container &&
          next.closest(".react-flow__node-agent, .react-flow__node-liveAgent, .ag-phone-select")) event.preventDefault();
    }}
    onEscapeKeyDown={event => { event.preventDefault(); onClose(); }}
    className={`${mode} rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground shadow-xl`}
    style={{ colorScheme: mode, width: "min(320px, calc(100vw - 24px))" }}>
    <div className="flex items-center gap-2"><span className="flex shrink-0" style={{ color: agentStatus(agent.status).color }}><StatusGlyph status={agent.status} size={14} /></span><strong className="min-w-0 flex-1 truncate">{agent.label}</strong><span className="sr-only">{agentStatus(agent.status).label}</span></div>
    {(line || agent.harness) && <p className="ag-agent-details m-0 truncate text-[13px] text-muted-foreground" title={line}>
      <AgentSeat agent={agent} after={usage}>{line || agent.harness}</AgentSeat>
    </p>}
    {(reason || last) && <p className="m-0 truncate text-[13px]" style={reason ? { color: agentStatus("failed").color } : { color: "hsl(var(--muted-foreground))" }} title={reason ?? last}>{toolLabel((reason ?? last)!)}</p>}
  </HoverCardContent>;
}
