import { HoverCard } from "@tangle-network/ui/primitives/hover-card";
/** The hub presents agent and tool calls on a stable canvas or a readable list. */

import { type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { AgentGraphEdge, AgentGraphEdgeKind, AgentGraphNode } from "./agent-graph-layout";
import { useWallClock } from "../wall-clock.js";
import { latestAction, recordedWork, useAgentHighlight } from "./agent-graph-parts";
import { useAgentInspector } from "./agent-inspector";
import { distinctNames } from "./naming";
import { useGraphScroll } from "../graph-position";
import { REPLAY_CALL_MS, REPLAY_FADE_MS, useGraphPlayback } from "../graph-playback";
import { AGENT_HUB_CSS } from "./agent-hub-css";
import {
  type AgentGraphCall, type AgentGraphTool, hubFrame, layoutHub, orthogonalPath, YOU_ID,
} from "./agent-hub-layout";
import { CALL_COLOR, CALL_LABEL, EDGE_COLOR, EDGE_LABEL, type HubEntity, HubNode, HubPopover } from "./agent-hub-parts";
import { agentQuietActivity, tokenMilliseconds, useMotionAllowed } from "./run-ui-state";
import { useRunNow } from "@tangle-network/ui/hooks/use-live-time";
import { RunStatusIcon, statusMeta } from "@tangle-network/ui/run/status-meta";
import { costBasisLabel, traceAmount } from "../../format.js";
import { cornerAnchor } from "./canvas-theme";

export interface AgentHubCanvasProps {
  nodes: readonly AgentGraphNode[];
  edges: readonly AgentGraphEdge[];
  tools?: readonly AgentGraphTool[]; // Omitted inventory is unknown; [] is recorded zero.
  calls?: readonly AgentGraphCall[]; // Omitted history is unknown; [] is recorded zero.
  /** Draw the person who asked as "You"; `summary` is the ask, shown in its popover. */
  you?: { label?: string; summary?: string } | boolean;
  /** Epoch ms the graph is drawn at; calls after it are not shown yet. Defaults to now, ticking. */
  now?: number;
  live?: boolean;
  title?: ReactNode;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Let the host open its own agent reader in place of the hub popover.
   * Tools and the requester retain their built-in details. */
  externalAgentReader?: boolean;
  className?: string;
}

function useCanvasBox(ref: RefObject<HTMLElement | null>) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth, height = el.clientHeight;
      setBox(old => old.width === width && old.height === height ? old : { width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return box;
}

/** `speed` is the recorded time that passes per ms of the reader's; `hold` is the recorded time a replayed call stays lit. */
function CallStroke({ call, d, length, now, forward, animate, speed, hold }: { call: AgentGraphCall; d: string; length: number; now: number; forward: boolean; animate: boolean; speed: number; hold: number }) {
  const ref = useRef<SVGPathElement>(null);
  const routeRef = useRef<SVGPathElement>(null);
  const [chevron, setChevron] = useState<{ x: number; y: number; angle: number; travel: number; decay: number }>();
  const end = call.durationMs == null ? Infinity : call.startedAt + call.durationMs;
  // Played fast, a call can start and end between two paints. Show it going out before it comes back.
  const heldUntil = call.startedAt + hold, held = now < heldUntil;
  const returning = now >= end && !held && call.kind !== "message";
  useLayoutEffect(() => {
    const path = routeRef.current;
    if (!path) return;
    const middle = path.getTotalLength() / 2, point = path.getPointAtLength(middle), before = path.getPointAtLength(middle - 1), after = path.getPointAtLength(middle + 1);
    const ambient = tokenMilliseconds("--duration-ambient", path);
    setChevron({ x: point.x, y: point.y, angle: Math.atan2(after.y - before.y, after.x - before.x) * 180 / Math.PI + (forward === returning ? 180 : 0), travel: Math.min(ambient * .9, Math.max(ambient * .3, length / 320 * 1000)), decay: ambient * 4 });
  }, [d, length, forward, returning]);
  useEffect(() => {
    const el = ref.current;
    const duration = chevron?.travel;
    if (!el || !animate || call.kind === "failed" || !duration) return;
    const age = (now - (returning ? Math.max(end, heldUntil) : call.startedAt)) / speed;
    if (age > duration) return;
    const reverse = forward === returning, opacity = hold ? 1 : .35;
    const animation = el.animate([{ strokeDashoffset: reverse ? -length : 24, opacity }, { strokeDashoffset: reverse ? 24 : -length, opacity }], { duration, easing: "linear" });
    animation.currentTime = Math.max(0, age);
    return () => animation.cancel();
  }, [call.id, returning, animate, length, forward, chevron?.travel]);
  const settled = now >= end && !held;
  const fade = Math.max(chevron?.decay || 1, hold ? REPLAY_FADE_MS * speed : 0);
  const tint = settled ? Math.max(0, .55 * (1 - (now - Math.max(end, heldUntil)) / fade)) : held ? .75 : .55;
  return <g data-call-id={call.id} data-direction={forward !== returning ? "forward" : "return"} data-held={held || undefined} style={{ stroke: CALL_COLOR[call.kind] }}>
    <path ref={routeRef} d={d} className="ag-edge-live" opacity={tint} />
    {chevron && <path data-call-arrow opacity={settled ? tint / .55 : 1} d="M-3,-3 L1,0 L-3,3" fill="none" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" transform={`translate(${chevron.x},${chevron.y}) rotate(${chevron.angle})`} />}
    {animate && <path ref={ref} d={d} className="ag-flow" strokeDasharray={`24 ${length}`} opacity={0} />}
  </g>;
}

export function AgentHubCanvas(props: AgentHubCanvasProps) {
  const { nodes, edges, tools = [], calls = [], you, now: nowProp, title = "Agent graph", selectedId, onSelect, className } = props;
  const wrap = useRef<HTMLDivElement>(null);
  const { width, height } = useCanvasBox(wrap);
  const now = useRunNow(nowProp), clock = useWallClock();
  const [hover, setHover] = useState<string | null>(null);
  const external = Boolean(props.externalAgentReader && onSelect);
  const [selection, setSelection] = useState<{ id: string; invoker?: HTMLButtonElement } | null>(selectedId && !external ? { id: selectedId } : null);
  const open = selection?.id ?? null;
  const { handlers, hovered, detailsId, inspector } = useAgentInspector(wrap, nodes, open !== null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const buttonRef = (id: string) => (element: HTMLButtonElement | null) => { if (element) buttons.current.set(id, element); else buttons.current.delete(id); };
  const playback = useGraphPlayback();
  const speed = playback?.speed ?? 1, hold = playback ? REPLAY_CALL_MS * speed : 0;
  const historical = !props.live && nowProp != null && !playback?.playing;
  const animate = useMotionAllowed() && !historical;
  const visibleCalls = useMemo(() => calls.every(c => c.startedAt <= now)
    ? calls : calls.filter(c => c.startedAt <= now), [calls, now]);
  const nextLayout = useMemo(() => layoutHub({ nodes, edges, tools, calls: visibleCalls, you: Boolean(you) }),
    [nodes, edges, tools, visibleCalls, you]);
  const layoutKey = JSON.stringify(nextLayout);
  const layoutRef = useRef({ key: layoutKey, layout: nextLayout });
  if (layoutRef.current.key !== layoutKey) layoutRef.current = { key: layoutKey, layout: nextLayout };
  const layout = layoutRef.current.layout;
  const callSummaries = useMemo(() => {
    const summaries = { call: new Map<string, AgentGraphCall>(), answer: new Map<string, AgentGraphCall>(), "needs-you": new Map<string, AgentGraphCall>() };
    for (const call of visibleCalls) if (call.kind !== "failed") {
      const bucket = summaries[call.kind === "message" ? "call" : call.kind], id = call.kind === "call" || call.kind === "message" ? call.to : call.from;
      if (!bucket.has(id) || bucket.get(id)!.startedAt < call.startedAt) bucket.set(id, call);
    }
    return summaries;
  }, [visibleCalls]);

  const { w, h, scale, list, metrics, nameWidth, compact, wrapName, namesOnly, naturalHeight } = useMemo(
    () => hubFrame(layout, width, height), [layout, width, height],
  );

  // About 7.4px a letter at the name's size and weight.
  const names = useMemo(() => {
    const shown = distinctNames(nodes.map(node => node.label), Math.floor(nameWidth / 7.4), namesOnly ? 1 : 2);
    return new Map(nodes.map((node, index) => [node.id, shown[index]]));
  }, [nodes, nameWidth, namesOnly]);

  const entities = useMemo(() => {
    const map = new Map<string, HubEntity>();
    for (const p of layout.placements) {
      if (p.kind === "you") map.set(p.id, { id: p.id, kind: "you", label: typeof you === "object" && you.label ? you.label : "You" });
      else if (p.kind === "tool") {
        const tool = tools.find((t) => t.id === p.id)!;
        map.set(p.id, { id: p.id, kind: "tool", label: tool.label, tool });
      } else {
        const agent = nodes.find((n) => n.id === p.id)!;
        const sub = latestAction(agent, clock) ?? recordedWork(agent)
          ?? (agent.status === "done" ? agent.result ?? callSummaries.answer.get(agent.id)?.label : undefined)
          ?? agent.turn
          ?? (agent.status === "needs-you" ? callSummaries["needs-you"].get(agent.id)?.label : undefined)
          ?? callSummaries.call.get(agent.id)?.label ?? undefined;
        map.set(p.id, { id: p.id, kind: p.kind, label: agent.label, sub, status: agent.status, quiet: agentQuietActivity(agent, now)?.label, agent });
      }
    }
    return map;
  }, [layout, nodes, tools, you, now, callSummaries, clock]);

  const parents = useMemo(() => {
    const parents = new Map<string, string>();
    for (const edge of edges) {
      if (edge.kind === "spawn" && !edge.planned && entities.get(edge.from)?.agent &&
          entities.get(edge.to)?.agent && edge.from !== edge.to) parents.set(edge.to, edge.from);
    }
    return parents;
  }, [entities, edges]);
  const roster = useMemo(() => {
    if (!list) return [];
    const rank = (e: HubEntity) => e.status === "needs-you" ? 0 : e.status === "failed" ? 1 : e.quiet ? 2
      : e.status === "waiting" ? 3 : e.status === "running" ? 4 : 5;
    return [...entities.values()].filter(e => e.agent).sort((a, b) => rank(a) - rank(b));
  }, [entities, list]);
  useGraphScroll(wrap, "hub", list && width ? JSON.stringify(roster.map(agent => agent.id)) : null);
  const { positions, routes } = useMemo(() => {
    const positions = new Map(layout.placements.map(p => [p.id, { x: (p.col - layout.minCol + .5) * metrics.cellX, y: (p.row - layout.minRow + .5) * metrics.cellY - metrics.label / 2, tile: p.kind === "hub" ? metrics.hubTile : p.kind === "you" ? metrics.tile - 8 : metrics.tile }]));
    // Phone lists keep keyboard positions without routing hidden SVGs.
    if (list || !width) return { positions, routes: new Map<string, ReturnType<typeof orthogonalPath>>() };
    const bounds = layout.placements.map(p => {
      const { x, y, tile } = positions.get(p.id)!;
      const half = nameWidth / 2 + 4;
      const label = p.kind === "tool" || p.kind === "you" ? Math.min(half, 70) : half;
      return {
        id: p.id,
        tile: { left: x - tile / 2 - 4, right: x + tile / 2 + 4, top: y - tile / 2 - 4, bottom: y + tile / 2 + 4 },
        label: { left: x - label, right: x + label, top: y + tile / 2 + 4, bottom: y + tile / 2 + metrics.label },
      };
    });
    let lanes = 0;
    const routes = new Map(layout.links.map(link => {
      const a = positions.get(link.from)!, b = positions.get(link.to)!;
      const fromHub = layout.placements.find(p => p.id === link.from)?.kind === "hub";
      const lane = fromHub ? (++lanes % 2 ? -1 : 1) * Math.ceil(lanes / 2) * 12 : 0;
      return [`${link.from}|${link.to}`, orthogonalPath(a, b, b.y < a.y, lane, 10, bounds.flatMap(rect => [...(rect.id === link.from || rect.id === link.to ? [] : [rect.tile]), rect.label]))];
    }));
    return { positions, routes };
  }, [layout, metrics, list, width, nameWidth]);
  const at = (id: string) => positions.get(id)!;

  /** The link's latest call, over the one it answers while a replay still holds that lit. */
  const edgeCalls = (from: string, to: string) => {
    let out: AgentGraphCall | undefined, back: AgentGraphCall | undefined;
    for (const c of visibleCalls) {
      if (c.from === from && c.to === to) { if (!out || c.startedAt > out.startedAt) out = c; }
      else if (c.from === to && c.to === from && (!back || c.startedAt > back.startedAt)) back = c;
    }
    if (!out || !back) return [out ?? back].filter(call => call !== undefined);
    const [latest, prior] = back.startedAt > out.startedAt ? [back, out] : [out, back];
    return now < prior.startedAt + hold ? [prior, latest] : [latest];
  };

  const candidate = hover ?? open ?? selectedId;
  const focus = candidate && entities.has(candidate) ? candidate : undefined;
  const focused = focus && entities.get(focus);
  const route = useMemo(() => {
    const path: string[] = [];
    const seen = new Set<string>();
    for (let id = focus; id && !seen.has(id); id = parents.get(id)) {
      seen.add(id);
      path.push(id);
    }
    return path.reverse();
  }, [focus, parents]);
  const traced = useMemo(() => new Set(route), [route]);
  const related = useMemo(() => {
    if (!focus) return null;
    const set = new Set(route);
    for (const l of layout.links) {
      if (l.from === focus) set.add(l.to);
      if (l.to === focus) set.add(l.from);
    }
    return set;
  }, [focus, layout, route]);

  const availableTools = tools.filter(tool => !visibleCalls.some(call => call.from === tool.id || call.to === tool.id));
  const lastMinute = visibleCalls.filter((c) => now - c.startedAt <= 60_000).length;
  const messages = calls.length > 0 && calls.every(call => call.kind === "message");
  // Explain only what is drawn: what a plain line records, then each kind of call made by now.
  const legend = useMemo(() => {
    const plain = (Object.keys(EDGE_LABEL) as AgentGraphEdgeKind[]).filter(kind =>
      edges.some(edge => edge.kind === kind && !edge.planned && edge.from !== edge.to && entities.has(edge.from) && entities.has(edge.to)));
    return [...(plain.length ? [{ color: EDGE_COLOR, label: plain.map(kind => EDGE_LABEL[kind]).join(", ") }] : []),
      ...(Object.keys(CALL_LABEL) as AgentGraphCall["kind"][])
        .filter(kind => visibleCalls.some(call => call.kind === kind && entities.has(call.from) && entities.has(call.to)))
        .map(kind => ({ color: CALL_COLOR[kind], label: CALL_LABEL[kind] }))];
  }, [edges, entities, visibleCalls]);
  const basis = nodes[0]?.costBasis;
  const comparable = nodes.every(n => n.costBasis === basis && n.costUsd != null && Number.isFinite(n.costUsd) && n.costUsd >= 0);
  const cost = comparable ? nodes.reduce((sum, n) => sum + n.costUsd!, 0) : undefined;
  const priced = nodes.filter(n => n.costBasis && n.costUsd != null && Number.isFinite(n.costUsd) &&
    (n.costUsd > 0 || n.costUsd === 0 && n.costBasis === "billed")).length;
  const { groups: attention, highlight, toggle, lit } = useAgentHighlight(nodes, now);

  const openNode = (id: string, invoker?: HTMLButtonElement) => {
    if (external && entities.get(id)?.agent) {
      setSelection(null);
      onSelect?.(id);
      return;
    }
    const next = open === id ? null : { id, invoker };
    setSelection(next);
    if (next) onSelect?.(next.id);
  };

  const keydown = (id: string) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const dir = dirs[event.key];
    if (event.key === "Escape") { setSelection(null); buttons.current.get(id)?.focus(); return; }
    if (list) {
      const i = roster.findIndex(person => person.id === id);
      const next = event.key === "Home" ? roster[0] : event.key === "End" ? roster.at(-1)
        : event.key === "ArrowDown" ? roster[i + 1] : event.key === "ArrowUp" ? roster[i - 1] : undefined;
      if (next) { event.preventDefault(); buttons.current.get(next.id)?.focus(); }
      return;
    }
    if (event.key === "Home") { event.preventDefault(); nodes[0] && buttons.current.get(nodes[0].id)?.focus(); return; }
    if (!dir) return;
    event.preventDefault();
    const from = at(id);
    let best: string | undefined, bestScore = Infinity;
    for (const p of layout.placements) {
      if (p.id === id) continue;
      const to = at(p.id);
      const dx = to.x - from.x, dy = to.y - from.y;
      const along = dx * dir[0] + dy * dir[1];
      if (along <= 0) continue;
      const score = along + Math.abs(dx * dir[1] - dy * dir[0]) * 2;
      if (score < bestScore) { bestScore = score; best = p.id; }
    }
    if (best) buttons.current.get(best)?.focus();
  };

  const openEntity = open ? entities.get(open) : undefined;
  const invoker = selection?.invoker ?? (open ? buttons.current.get(open) : undefined);
  // The details open in the canvas corner across from the node, never over it or the agents around it.
  const place = useMemo(() => invoker ? cornerAnchor(invoker, list ? null : wrap.current) : undefined, [invoker, list]);
  const popover = openEntity && (() => {
    const summary = openEntity.kind === "you" ? (typeof you === "object" ? you.summary : undefined) : openEntity.agent?.turn ?? undefined;
    return <HubPopover key={openEntity.id} entity={openEntity} entities={entities} calls={props.calls === undefined ? undefined : visibleCalls} now={now} container={wrap.current} place={place} summary={summary}
      onClose={() => setSelection(null)} />;
  })();


  return (
    <HoverCard anchor={place?.anchor ?? null} open={!!openEntity}><section className={`ag-root ${className ?? ""}`} data-highlight={highlight} data-historical={historical || undefined} aria-label={typeof title === "string" ? title : "Agent graph"}>
      <style>{AGENT_HUB_CSS}</style>
      <header className="ag-head">
        <span className="ag-title"><span className="ag-title-mark" aria-hidden />{title}</span>
        {attention.map(group => <button type="button" key={group.status} aria-pressed={highlight === group.status} className={`ag-chip ag-chip-${group.status === "quiet" ? "waiting" : group.status}`} onClick={() => {
          const matches = toggle(group.status);
          const first = list && matches && roster.find(entity => matches.has(entity.id));
          if (first) buttons.current.get(first.id)?.scrollIntoView({ block: "nearest" });
        }}>
          <RunStatusIcon status={group.status === "quiet" ? "waiting" : group.status} aria-hidden />{group.ids.size} {group.status === "needs-you" ? "need you" : group.status}</button>)}
        {width >= 880 && <span className="ag-route" aria-hidden>
          {focused && <>
            {route.slice(0, -1).map(id => <span key={id}>{entities.get(id)?.label} → </span>)}
            <b>{focused.label}</b>
            {focused.agent && recordedWork(focused.agent) && <> · {recordedWork(focused.agent)}</>}
          </>}
        </span>}
        <span className="ag-stats">
          {priced > 0 && priced < nodes.length
            ? <span><b>{priced}</b> of {nodes.length} priced</span>
            : <span><b>{nodes.length}</b> {nodes.length === 1 ? "agent" : "agents"}</span>}
          {props.tools !== undefined && tools.length > 0 && <span><b>{tools.length}</b> {tools.length === 1 ? "tool" : "tools"}</span>}
          {props.calls !== undefined && lastMinute > 0 && <span><b>{lastMinute}</b> {messages ? "message" : "call"}{lastMinute === 1 ? "" : "s"}/min</span>}
          {cost !== undefined && (cost > 0 || basis === "billed") && Number.isFinite(cost) && <span>
            <b>{traceAmount(cost, nodes.some(n => n.costBound === "lower") ? "lower" : undefined)}</b> {costBasisLabel(basis) || "cost"}
          </span>}
        </span>
      </header>
      <div ref={wrap} {...handlers} className={`ag-canvas-wrap${list ? " ag-list-mode" : ""}`} style={list ? undefined : { height: naturalHeight }} onKeyDown={(e) => { if (e.key === "Escape") setSelection(null); }}>
        {/* The host can start hidden. Route and paint the canvas on the same measurement. */}
        {!width ? null : list ? <><ul className="ag-mobile">{roster.map(entity => <li key={entity.id}>
          <HubNode now={now} entity={entity} describedBy={hovered?.id === entity.id ? detailsId : undefined} parentLabel={entities.get(parents.get(entity.id) ?? "")?.label}
            x={0} y={0} tile={32} dimmed={Boolean(lit && !lit.has(entity.id))} external={external}
            selected={(external ? selectedId : open) === entity.id}
            buttonRef={buttonRef(entity.id)}
            onOpen={element => openNode(entity.id, element)} onHover={() => {}} onKeyDown={keydown(entity.id)} />
          <div className="ag-tools">{tools.filter(t => visibleCalls.some(c => c.from === entity.id && c.to === t.id || c.to === entity.id && c.from === t.id)).map(t =>
            <button ref={buttonRef(t.id)} type="button" key={t.id} onClick={event => openNode(t.id, event.currentTarget)}>{t.label}</button>)}</div>
        </li>)}</ul>{availableTools.length > 0 && <div className="ag-available"><span>Available tools</span><div className="ag-tools">{availableTools.map(tool => <button ref={buttonRef(tool.id)} type="button" key={tool.id} onClick={event => openNode(tool.id, event.currentTarget)}>{tool.label}</button>)}</div></div>}</> : (
          <div className="ag-stage" data-density={namesOnly ? "names" : wrapName ? "wrap" : compact ? "compact" : "full"} style={{ width: w * scale, height: h * scale }}>
          <div className="ag-canvas" style={{ width: w, height: h, "--ag-label-w": nameWidth + "px", transform: `scale(${scale})` } as CSSProperties}>
          <svg className="ag-edges" width={w} height={h} aria-hidden>
            {layout.links.map((l) => {
              const { d, length } = routes.get(`${l.from}|${l.to}`)!;
              const touches = l.from === focus || l.to === focus ||
                (traced.has(l.from) && traced.has(l.to) && (parents.get(l.from) === l.to || parents.get(l.to) === l.from));
              return (
                <g key={`${l.from}-${l.to}`} className={!related ? undefined : touches ? "ag-traced" : "ag-dimmed"}>
                  {touches && <path d={d} className="ag-trace-halo" />}
                  <path d={d} className="ag-edge" />
                  {edgeCalls(l.from, l.to).map(call => <CallStroke key={call.from === l.from ? "out" : "back"} call={call} d={d} length={length} now={now} forward={call.from === l.from} animate={animate} speed={speed} hold={hold} />)}
                </g>
              );
            })}
          </svg>
          {layout.placements.map((p) => {
            const entity = entities.get(p.id)!;
            const { x, y } = at(p.id);
            const tile = p.kind === "hub" ? metrics.hubTile : p.kind === "you" ? metrics.tile - 8 : metrics.tile;
            return <HubNode key={p.id} now={now} entity={entity} describedBy={hovered?.id === p.id ? detailsId : undefined} x={x} y={y} tile={tile} dimmed={Boolean(lit ? entity.agent && !lit.has(p.id) : related && !related.has(p.id))}
              name={names.get(p.id)} compact={compact} shortCaption={compact && nameWidth < 164}
              external={external && !!entity.agent} selected={(external && entity.agent ? selectedId : open) === p.id} buttonRef={buttonRef(p.id)}
              onOpen={element => openNode(p.id, element)} onHover={(on) => setHover((prev) => (on ? p.id : prev === p.id ? null : prev))} onKeyDown={keydown(p.id)} />;
          })}
          </div></div>)}
        {popover}
        {inspector}
      </div>
      {!list && legend.length > 0 && <ul className="ag-legend" aria-label="What the lines mean">
        {legend.map(({ label, color }) => <li key={label}><span className="ag-legend-line" style={{ background: color }} />{label}</li>)}
      </ul>}
    </section></HoverCard>
  );
}
