import { EventClock } from "./event-light";
import { useMotionAllowed } from "./run-ui-state";
import { GraphMarksProvider, type GraphMarks } from "./marks";
import { GraphPositionProvider, useGraphPositions } from "../graph-position";
import { lazy, type ReactNode, Suspense, useMemo, useState } from "react";
import type {
  AgentGraphDirection,
  AgentGraphEvent,
  AgentGraphEdge,
  AgentGraphNode,
} from "./agent-graph-layout";
import { AgentGridCanvas } from "./AgentGridCanvas";
import { AgentHubCanvas } from "./AgentHubCanvas";
import type { AgentGraphCall, AgentGraphTool } from "./agent-hub-layout";
import { GraphErrorBoundary, retryImport } from "./graph-lazy";

export type { AgentGraphCall, AgentGraphCallKind, AgentGraphTool } from "./agent-hub-layout";
export type {
  AgentGraphActivity,
  AgentGraphDirection,
  AgentGraphEvent,
  AgentGraphEdge,
  AgentGraphEdgeKind,
  AgentGraphNode,
  AgentGraphStatus,
} from "./agent-graph-layout";

export interface AgentGraphProps extends GraphMarks {
  nodes: readonly AgentGraphNode[];
  /** `spawn` edges shape the tree; `message` and `delegation` edges are drawn
   *  over it as dashed curves and never move a card. */
  edges: readonly AgentGraphEdge[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Let the host open its own agent reader in place of the hub popover.
   * Tools and the requester retain their built-in details. */
  externalAgentReader?: boolean;
  /** Expose communication edges throughout the tree and open their directional exchange. */
  onInspectEdge?: (from: string, to: string) => void;
  /** Tree direction. Default `TB` (root at the top). */
  direction?: AgentGraphDirection;
  /** Sizes the canvas; the graph fills it. Give it a height. */
  className?: string;
  /** Shown instead of the canvas when there are no agents. */
  emptyState?: ReactNode;
  /**
   * `tree` (default) lays out a spawn tree of cards for large runs. `hub` draws
   * the run around its orchestrator: You, the agents, the tools they call, and
   * each call travelling along its edge in its kind's colour. `grid` draws every
   * agent's card at once in reading order (root first, then each spawn subtree
   * by start time) with no edges or camera, so a run of a hundred agents scrolls
   * like a list; it needs neither React Flow nor ELK.
   */
  layout?: "tree" | "hub" | "grid";
  /** Hub tools/services. Omit unreported inventory; [] records no tools. */
  tools?: readonly AgentGraphTool[];
  /** Hub calls, newest last. Omit unreported history; [] records no calls. They colour edges and fill popovers. */
  calls?: readonly AgentGraphCall[];
  /** Hub layout: draw the person who asked as "You". */
  you?: { label?: string; summary?: string } | boolean;
  /** Hub layout and live cards: epoch ms to draw at (a replay position); defaults to now, ticking. */
  now?: number;
  /** Hub layout: the header title. Default "Agent graph". */
  title?: ReactNode;
  /** Live task, identity and latest event; desktop slots stay fixed through status updates. */
  live?: boolean;
  /** Optional host tool identity for a recorded event. */
  renderEventIcon?: (event: AgentGraphEvent) => ReactNode;
  /** Live tree activity; false when a shared workspace already supplies its strip. */
  showLatestEvents?: boolean;
  /** Cards wrap an agent's recorded words whole where a card sizes to its
   *  content — the grid layout and the narrow phone list, for both a live
   *  agent's thinking and a settled agent's result or failure — instead of
   *  clamping them to two lines (one inside an owner frame). The tree canvas
   *  lays out fixed-height cards and keeps the clamp. */
  wholeClaims?: boolean;
}

function lazyCanvas() {
  return lazy(() =>
    retryImport(() =>
      import("./AgentGraphCanvas").then((m) => ({ default: m.AgentGraphCanvas })),
    ),
  );
}

/** The agents as a list, for when the canvas cannot load. */
function AgentListFallback({
  nodes,
  selectedId,
  onSelect,
  className,
  onRetry,
}: AgentGraphProps & { onRetry: () => void }) {
  return (
    <div className={`agent-graph overflow-auto rounded-lg border border-border bg-background p-2 ${className ?? ""}`}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-[13px]">Couldn't draw the graph — showing the agents.</p>
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded border border-border px-1.5 py-0.5 text-muted-foreground text-[13px] transition hover:text-foreground"
        >
          Retry
        </button>
      </div>
      <ul className="space-y-0.5">
        {nodes.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              aria-pressed={selectedId === n.id}
              onClick={() => onSelect?.(n.id)}
              className="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-foreground text-[13px] hover:bg-muted aria-pressed:bg-muted"
            >
              <span className="truncate">{n.label}</span>
              <span className="shrink-0 text-muted-foreground">{n.status}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AgentGraphBody(props: AgentGraphProps) {
  if (props.layout === "grid") return <AgentGridCanvas {...props} />;
  if (props.layout === "hub") {
    if (props.nodes.length === 0 && props.emptyState) return <>{props.emptyState}</>;
    return <AgentHubCanvas {...props} />;
  }
  return <AgentGraphTree {...props} />;
}

function AgentGraphTree(props: AgentGraphProps) {
  const [attempt, setAttempt] = useState(0);
  // A fresh lazy() per attempt: React.lazy caches a rejected import.
  const Canvas = useMemo(() => lazyCanvas(), [attempt]);
  return (
    <GraphErrorBoundary
      key={attempt}
      fallback={<AgentListFallback {...props} onRetry={() => setAttempt((a) => a + 1)} />}
    >
      <Suspense
        fallback={
          <div
            className={`agent-graph flex items-center justify-center rounded-lg border border-border border-dashed text-muted-foreground text-[13px] ${props.className ?? ""}`}
          >
            Loading graph…
          </div>
        }
      >
        <Canvas {...props} />
      </Suspense>
    </GraphErrorBoundary>
  );
}

export function AgentGraph(props: AgentGraphProps) {
  const { renderAgentMark, renderAgentSeat, renderToolMark } = props;
  const marks = useMemo(() => ({ renderAgentMark, renderAgentSeat, renderToolMark }), [renderAgentMark, renderAgentSeat, renderToolMark]);
  const positions = useGraphPositions();
  const clock = !useMotionAllowed() ? null : props.live ? "live" : props.now != null ? "replay" : null;
  return <GraphPositionProvider value={positions}>
    <GraphMarksProvider value={marks}>
      <EventClock.Provider value={clock}><AgentGraphBody {...props} /></EventClock.Provider>
    </GraphMarksProvider>
  </GraphPositionProvider>;
}
