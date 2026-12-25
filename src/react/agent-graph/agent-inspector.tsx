import { type HTMLAttributes, type RefObject, useId, useMemo, useRef, useState } from "react";
import { HoverCard, HoverCardContent } from "@tangle-network/ui/primitives/hover-card";
import { useWallClock } from "../wall-clock.js";
import type { AgentGraphNode } from "./agent-graph-layout";
import { agentStatus, failureReason, knownCost, StatusGlyph } from "./agent-graph-parts";
import { cornerAnchor, useColorMode } from "./canvas-theme";
import { fmtTokenTotal } from "./format";
import { AgentSeat } from "./marks";
import { shortModel, toolLabel } from "./naming";

const TRIGGER = ".react-flow__node-agent, .react-flow__node-liveAgent, .ag-phone-select, [data-agent-graph-node]";

/** One inspector per viewport, outside the camera transform. Only a pointer
 * or keyboard focus previews a node. A tap always goes straight to the reader. */
export function useAgentInspector(root: RefObject<HTMLDivElement | null>, nodes: readonly AgentGraphNode[], disabled = false) {
  const detailsId = useId();
  const returningFocus = useRef(false);
  const [target, setTarget] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const hovered = disabled ? null : target;
  const agent = hovered && nodes.find(node => node.id === hovered.id);
  const colorMode = useColorMode(root, nodes.length > 0);
  const place = useMemo(() => {
    if (!hovered) return null;
    const viewport = root.current?.matches(".ag-canvas-wrap")
      ? root.current : root.current?.querySelector<HTMLElement>(".ag-graph-viewport") ?? null;
    return cornerAnchor(hovered.anchor, viewport, viewport?.querySelector(".ag-graph-controls"));
  }, [hovered, root]);
  function preview(element: Element) {
    const anchor = element.closest<HTMLElement>(TRIGGER);
    if (!anchor || disabled || hovered?.anchor === anchor) return;
    const id = anchor.dataset.agentGraphNode ?? anchor.dataset.agentId ?? anchor.dataset.id;
    if (id && nodes.some(node => node.id === id)) setTarget({ id, anchor });
  }
  const handlers: HTMLAttributes<HTMLElement> = {
    onPointerOverCapture(event) {
      if (event.pointerType !== "touch" && event.target instanceof Element) preview(event.target);
    },
    onFocusCapture(event) {
      const el = event.target;
      if (returningFocus.current || el.closest("[data-agent-metrics]")) return;
      if (el.matches(":focus-visible") && el.closest(TRIGGER)) preview(el);
      else setTarget(null);
    },
    onBlurCapture(event) {
      if (!event.currentTarget.contains(event.relatedTarget)) setTarget(null);
    },
    onClickCapture() { setTarget(null); },
    onKeyDownCapture(event) {
      if (!hovered || !(event.target instanceof Element) || event.target.closest("[data-agent-metrics]")) return;
      if (event.key === "Escape") setTarget(null);
      if (event.key !== "Tab" || event.shiftKey || !hovered.anchor.contains(event.target)) return;
      const details = document.getElementById(detailsId);
      if (details) {
        event.preventDefault();
        details.focus();
      }
    },
  };

  const inspector = place && hovered && agent && (
    <HoverCard key={agent.id} anchor={place.anchor} onOpenChange={open => { if (!open) setTarget(null); }}>
      <AgentMetrics container={root.current} place={place} mode={colorMode} id={detailsId} agent={agent} onClose={() => {
        setTarget(null);
        returningFocus.current = true;
        hovered.anchor.focus({ preventScroll: true });
        returningFocus.current = false;
      }} />
    </HoverCard>
  );
  return { hovered, detailsId, colorMode, handlers, inspector };
}

function AgentMetrics({ container, place, mode, id, agent, onClose }: { container: HTMLElement | null; place: ReturnType<typeof cornerAnchor>; mode: string; id: string; agent: AgentGraphNode; onClose: () => void }) {
  const clock = useWallClock();
  const usage = [knownCost(agent), fmtTokenTotal(agent.tokens)].filter(Boolean).join(" · ");
  const line = [agent.model ? shortModel(agent.model) : undefined, usage].filter(Boolean).join(" · ");
  const reason = agent.status === "failed" ? failureReason(agent) : undefined;
  const event = agent.events?.at(-1);
  const when = event?.at != null && Number.isFinite(event.at) ? clock(new Date(event.at)) : undefined;
  const last = reason ?? (event?.label ? undefined : agent.turn);
  return <HoverCardContent container={container} side={place.side} align={place.align} sideOffset={0} collisionPadding={8}
    id={id} data-agent-metrics role="tooltip" tabIndex={0} onWheel={event => event.stopPropagation()}
    onFocusOutside={event => {
      // Arrow navigation has already focused the next agent. Dismissing the
      // previous card here would also close the new agent's details.
      const next = event.detail.originalEvent.target;
      if (next instanceof HTMLElement && next.matches(":focus-visible") &&
          container?.contains(next) && next.closest(TRIGGER)) event.preventDefault();
    }}
    onEscapeKeyDown={event => { event.preventDefault(); onClose(); }}
    className={`${mode} rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground shadow-xl`}
    style={{ colorScheme: mode, width: "min(320px, calc(100vw - 24px))", maxHeight: "min(200px, 45dvh)", overflowY: "auto" }}>
    <div className="flex items-center gap-2"><span className="flex shrink-0" style={{ color: agentStatus(agent.status).color }}><StatusGlyph status={agent.status} size={14} /></span><strong className="min-w-0 flex-1 truncate">{agent.label}</strong><span className="sr-only">{agentStatus(agent.status).label}</span></div>
    {(line || agent.harness) && <p className="ag-agent-details m-0 truncate text-[13px] text-muted-foreground" title={line}>
      <AgentSeat agent={agent} after={usage}>{line || agent.harness}</AgentSeat>
    </p>}
    {last && <p className="m-0 truncate text-[13px]" style={reason ? { color: agentStatus("failed").color } : { color: "hsl(var(--muted-foreground))" }} title={last}>{toolLabel(last)}</p>}
    {event?.label && <p data-agent-event="" className="m-0 text-[13px]" style={{ overflowWrap: "anywhere" }}>
      {when && <time className="text-muted-foreground tabular-nums whitespace-nowrap">{when} · </time>}
      {toolLabel(event.label)}
    </p>}
  </HoverCardContent>;
}
