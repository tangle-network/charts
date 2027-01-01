import { EventLight } from "./event-light";
import { AgentMark, AgentSeat, ToolMark } from "./marks";
/** Hub nodes and call details share the run status vocabulary. */

import { Bot, User, Wrench, X } from "lucide-react";
import { runStatus, statusMeta, RunStatusIcon } from "@tangle-network/ui/run/status-meta";
import { type CSSProperties, type KeyboardEvent, type ReactNode, type Ref, useRef } from "react";
import type { AgentGraphEdgeKind, AgentGraphNode, AgentGraphStatus } from "./agent-graph-layout";
import type { AgentGraphCall, AgentGraphCallKind, AgentGraphTool, HubNodeKind } from "./agent-hub-layout";
import { HoverCardContent } from "@tangle-network/ui/primitives/hover-card";
import { failureReason, knownCost, recordedWork } from "./agent-graph-parts";
import type { cornerAnchor } from "./canvas-theme";
import { toolLabel } from "./naming";
import { fmtDuration } from "./format";
import { formatSpanDuration as fmtMs } from "../../format.js";
import { ambientStyle, syncAmbient, useAttention } from "./run-ui-state";

/** One colour per call kind, shared by edges, the legend and popover rows. */
export const CALL_COLOR: Record<AgentGraphCallKind, string> = {
  call: "var(--brand-primary)",
  message: "var(--brand-primary)",
  answer: `var(${statusMeta("done").token})`,
  "needs-you": `var(${statusMeta("needs-you").token})`,
  failed: `var(${statusMeta("failed").token})`,
};
export const CALL_LABEL: Record<AgentGraphCallKind, string> = { call: "Call", message: "Message", answer: "Answer", "needs-you": statusMeta("needs-you").label, failed: statusMeta("failed").label };
/** What a plain line between two agents records, and its ink in the legend. */
export const EDGE_LABEL: Record<AgentGraphEdgeKind, string> = { spawn: "Started", delegation: "Delegated", message: "Messaged" };
export const EDGE_COLOR = "color-mix(in srgb, var(--ag-muted) 80%, transparent)";


export interface HubEntity {
  id: string;
  kind: HubNodeKind;
  label: string;
  sub?: string;
  status?: AgentGraphStatus;
  quiet?: string;
  agent?: AgentGraphNode;
  tool?: AgentGraphTool;
}

function NodeIcon({ entity, size }: { entity: HubEntity; size: number }) {
  if (entity.kind === "you") return <User size={size * 0.42} strokeWidth={2.2} aria-hidden />;
  if (entity.kind === "tool") {
    return <ToolMark tool={entity.tool} label={entity.label} size={size} />;
  }
  return <AgentMark agent={entity.agent} layout="hub" size={size} />;
}

/** Running has one quiet opacity signal; all other states use the shared glyph. */
function StatusBadge({ status, quiet }: { status?: AgentGraphStatus; quiet?: string }) {
  if (!status) return null;
  return <span className="ag-badge">{runStatus(status) === "running"
    ? <span className="ag-running-dot" data-motion="essential" aria-label="Running" style={quiet ? { animation: "none", background: "var(--ag-muted)" } : ambientStyle} onAnimationStart={syncAmbient} />
    : <RunStatusIcon status={status} />}</span>;
}

export interface HubNodeProps {
  now: number;
  entity: HubEntity;
  x: number;
  y: number;
  tile: number;
  dimmed: boolean;
  selected: boolean;
  external?: boolean;
  describedBy?: string;
  parentLabel?: string;
  /** The name as it is drawn, when the full one would be cut to the same words as another. */
  name?: string;
  /** The caption has one line at most. */
  compact?: boolean;
  shortCaption?: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
  onOpen: (element: HTMLButtonElement) => void;
  onHover: (on: boolean) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

export function HubNode({ entity, now, describedBy, parentLabel, name = entity.label, compact, shortCaption, x, y, tile, dimmed, selected, external, buttonRef, onOpen, onHover, onKeyDown }: HubNodeProps) {
  const attentionRef = useRef<HTMLButtonElement>(null);
  useAttention(attentionRef, entity.status ?? "unknown");
  const attention = entity.status === "needs-you" || entity.status === "failed";
  const tone = attention ? `var(${statusMeta(entity.status!).token})` : undefined;
  // The tile's badge carries the state; the line under the name says only what the agent recorded (why it failed, what it returned).
  const sub = entity.quiet ?? (
    entity.status === "needs-you" ? "Needs you · Respond"
      : entity.status === "waiting" ? entity.agent?.turn || "Waiting on peer"
      : entity.status === "failed" ? entity.agent && (recordedWork(entity.agent) ?? failureReason(entity.agent))
      : entity.sub
  );
  const work = entity.agent && sub && sub === recordedWork(entity.agent);
  const duration = shortCaption && work ? fmtDuration(entity.agent?.durationMs) : undefined;
  // One line has no room for both the time and the step. The title and the card keep the time.
  const step = compact && !entity.quiet && entity.status === "running" ? entity.agent?.events?.at(-1)?.label.trim() : undefined;
  const price = entity.agent?.costBasis ? knownCost(entity.agent) : undefined;
  const caption = sub ? toolLabel(sub) : undefined;
  const label = [
    entity.label, parentLabel && `assigned by ${parentLabel}`, entity.agent?.harness, entity.agent?.model, sub, price,
    entity.status === "needs-you" ? "needs you" : entity.status,
  ].filter(Boolean).join(", ");
  return (
    <button
      ref={(el) => { attentionRef.current = el; if (typeof buttonRef === "function") buttonRef(el); else if (buttonRef) buttonRef.current = el; }}
      type="button"
      data-agent-graph-node={entity.id}
      data-kind={entity.kind}
      data-status={entity.status}
      data-activity={entity.quiet ? "quiet" : undefined}
      aria-label={label}
      aria-describedby={describedBy}
      aria-expanded={external ? undefined : selected}
      aria-pressed={external ? selected : undefined}
      className={`ag-node ag-node-${entity.kind}${dimmed ? " ag-dimmed" : ""}${selected ? " ag-selected" : ""}`}
      style={{ left: x, top: y, "--ag-tile": `${tile}px`, ...(tone ? { "--ag-tone": tone } : {}) } as CSSProperties}
      onClick={event => onOpen(event.currentTarget)}
      onPointerEnter={() => onHover(true)}
      onPointerLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      onKeyDown={onKeyDown}
    >
      <span className="ag-tile">
        {entity.agent && <EventLight now={now} agent={entity.agent} quiet={!!entity.quiet} />}
        <NodeIcon entity={entity} size={tile} />
        <StatusBadge status={entity.status} quiet={entity.quiet} />
      </span>
      {/* Names and subtitles clamp to two lines; each title holds the whole text shown (and the raw subtitle when it was renamed). */}
      <span className="ag-label">
      <span className="ag-name" title={entity.label}>
        {name}{parentLabel && <span className="ag-from"> · from {parentLabel}</span>}
      </span>
      {(caption || price) && <span className={price ? "ag-sub ag-priced" : "ag-sub"} data-work={work || undefined}
        style={entity.status === "needs-you" ? { color: tone } : entity.quiet ? { color: "var(--surface-warning-text)" } : undefined}
        title={!caption || caption === sub ? sub : `${caption} (${sub})`}>
        {caption && <span className="ag-caption">{duration ?? (step ? toolLabel(step) : caption)}</span>}
        {price && <span className="ag-node-price">{price}</span>}
      </span>}
      </span>
    </button>
  );
}


export interface HubPopoverProps {
  entity: HubEntity;
  entities: Map<string, HubEntity>;
  calls?: readonly AgentGraphCall[];
  now: number;
  container: HTMLElement | null;
  /** Where the details open: see `cornerAnchor`. */
  place?: ReturnType<typeof cornerAnchor>;
  summary?: ReactNode;
  onClose: () => void;
}

/** A node's recent calls: who it called or was called by, what for, how long, and what failed. */
export function HubPopover({ entity, entities, calls, now, container, place, summary, onClose }: HubPopoverProps) {
  const mine = (calls ?? []).filter((c) => (c.from === entity.id || c.to === entity.id) && c.startedAt <= now).sort((a, b) => b.startedAt - a.startedAt);
  const recent = mine.slice(0, 5);
  const lastMinute = mine.filter((c) => now - c.startedAt <= 60_000).length;
  const status = entity.status ? statusMeta(entity.status).label : undefined;
  const cost = knownCost(entity.agent);
  // The task, then what came of it, then the work so far. Each is said once, and a call's words stay in the calls below.
  const said = new Set([summary, ...recent.map(call => call.label)]);
  const activity = [...new Set([entity.agent?.result, entity.sub])].filter(text => text && !said.has(text));
  return (
    <HoverCardContent container={container} side={place?.side ?? "bottom"} align={place?.align ?? "start"} collisionPadding={8} role="dialog" aria-label={`${entity.label} calls`} className="ag-popover" onOpenAutoFocus={event => { (event.target as HTMLElement).querySelector<HTMLButtonElement>(".ag-close")?.focus({ preventScroll: true }); }} onEscapeKeyDown={event => { event.preventDefault(); onClose(); }}>
      <div className="ag-pop-head">
        <span className="ag-tile ag-tile-mini" style={{ "--ag-tile": "28px" } as CSSProperties}><NodeIcon entity={entity} size={28} /></span>
        <span className="ag-pop-title">
          <span className="ag-pop-name">{entity.label}</span>
          {entity.agent?.model ? <span className="ag-pop-sub" title={entity.agent.model}>
            <AgentSeat agent={entity.agent}>{entity.agent.model}</AgentSeat>
          </span> : (entity.agent?.harness || entity.tool?.detail) && <span className="ag-pop-sub">{entity.tool?.detail ?? entity.agent?.harness}</span>}
        </span>
        {status && <span className={`ag-pill ag-pill-${entity.status}`}>{entity.status === "running" && !entity.quiet ? <span className="ag-running-dot" data-motion="essential" style={ambientStyle} onAnimationStart={syncAmbient} /> : <RunStatusIcon status={entity.quiet ? "waiting" : entity.status!} aria-hidden />}{entity.quiet ?? status}</span>}
        <button type="button" className="ag-close" aria-label="Close" onClick={onClose}><X size={14} /></button>
      </div>
      {summary && <p className="ag-pop-summary">{summary}</p>}
      {activity.map(text => <p key={text} className="ag-pop-summary" data-activity="">{text && text !== entity.agent?.result ? toolLabel(text) : text}</p>)}
      {recent.length > 0 && <ul className="ag-pop-calls">
        {recent.map((c) => {
          const outgoing = c.from === entity.id;
          const other = entities.get(outgoing ? c.to : c.from);
          const running = c.durationMs == null;
          return (
            <li key={c.id}>
              <span className="ag-pop-dir" aria-label={outgoing ? "to" : "from"}>{outgoing ? "→" : "←"}</span>
              {other && <span className="ag-tile ag-tile-micro" style={{ "--ag-tile": "16px" } as CSSProperties}><NodeIcon entity={other} size={16} /></span>}
              <span className="ag-pop-call"><b>{other?.label ?? (outgoing ? c.to : c.from)}</b>{c.label ? ` · ${c.label}` : ""}</span>
              <span className="ag-pop-time" style={c.kind === "failed" ? { color: CALL_COLOR.failed } : undefined}>
                {c.kind === "failed" ? "Failed" : running ? <span className="ag-running-dot" data-motion="essential" aria-label="Running" style={ambientStyle} onAnimationStart={syncAmbient} /> : fmtMs(c.durationMs!)}
              </span>
            </li>
          );
        })}
      </ul>}
      {(cost || lastMinute > 0) && <p className="ag-pop-foot">
        {cost && <b>{cost}</b>}
        {lastMinute > 0 && <span>{lastMinute} {lastMinute === 1 ? "call" : "calls"} in the last minute</span>}
      </p>}
    </HoverCardContent>
  );
}
