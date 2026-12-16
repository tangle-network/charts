import { EventLight } from "./event-light";
import { AgentMark, AgentSeat } from "./marks";
import type { Node, NodeProps } from "@xyflow/react";
import { BookOpen, Brain, FlaskConical, Hammer, Hourglass, type LucideIcon, MessageSquare, PenLine, Repeat, RotateCcw, ScanSearch, TestTubes, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import { createContext, memo, useContext, useRef } from "react";
import type { AgentGraphActivity, AgentGraphDirection, AgentGraphEvent, AgentGraphNode } from "./agent-graph-layout";
import { AgentUsageLine, agentStatus, agentDescription, failureReason, Handles, knownCost, recordedWork, StatusGlyph, cardBorder } from "./agent-graph-parts";
import { SELECTION_OUTLINE } from "./canvas-theme";
import { fmtDuration, fmtEventTime, fmtTokenTotal } from "./format";
import { shortModel, toolLabel } from "./naming";
import { RESTING_SHADOW } from "./graph-style";
import { agentQuietActivity, useAttention } from "./run-ui-state";
import { useRunNow } from "@tangle-network/ui/hooks/use-live-time";

const LiveHandles = memo(Handles);
const LiveStatus = memo(StatusGlyph);

// React Flow owns positions, selection and accessible names. Streamed activity
// goes straight to visible cards without replacing every node in its store.
const LiveCards = createContext<{
  agents: ReadonlyMap<string, AgentGraphNode>;
  now: number;
  compact: boolean;
  onSelect?: (id: string) => void;
  renderEventIcon?: (event: AgentGraphEvent) => ReactNode;
} | null>(null);
export const LiveCardProvider = LiveCards.Provider;
export type LiveAgentCardNode = Node<
  { selected: boolean; teamOwner: boolean; direction: AgentGraphDirection; description: string }, "liveAgent"
>;

/** Each activity's icon and label; looping alone takes the serious status colour. */
export const AGENT_ACTIVITIES: Readonly<Record<AgentGraphActivity, { label: string; icon: LucideIcon }>> = {
  thinking: { label: "Thinking", icon: Brain }, reading: { label: "Reading", icon: BookOpen }, building: { label: "Building", icon: Hammer }, proving: { label: "Proving", icon: FlaskConical }, writing: { label: "Writing", icon: PenLine }, waiting: { label: "Waiting", icon: Hourglass },
  restarting: { label: "Restarting", icon: RotateCcw }, testing: { label: "Testing", icon: TestTubes }, messaging: { label: "Messaging", icon: MessageSquare }, reviewing: { label: "Reviewing", icon: ScanSearch }, looping: { label: "Looping", icon: Repeat },
};
/** The activity chip: the producer's classification with its icon; an uncalibrated classifier reads in the neutral step with the badge. */
const ActivityChip = memo(function ActivityChip({ activity, activityCalibrated }: Pick<AgentGraphNode, "activity" | "activityCalibrated">) {
  const meta = activity && AGENT_ACTIVITIES[activity], uncalibrated = activityCalibrated === false;
  return meta ? <span className="ag-live-activity" data-calibrated={uncalibrated ? "false" : undefined} data-serious={!uncalibrated && activity === "looping" ? "" : undefined} title={`${meta.label}${uncalibrated ? " · uncalibrated classifier" : ""}`}><meta.icon size={12} strokeWidth={1.75} aria-hidden />{meta.label}{uncalibrated && <small className="ag-live-badge">uncalibrated</small>}</span> : null;
});

/** One shell survives settling. A settled or failed agent compacts to its glyph, full name and what it returned or why it failed;
 *  a running one adds what it is doing and its latest event. Nothing unrecorded is printed (round s-tier: "—", "$0.00", "Done" twice). */
export function LiveAgentCardView({ agent, selected, teamOwner, direction = "TB", now: fixed, handles = false, onOpen, parentLabel, renderEventIcon, whole, description, compact = false }: {
  agent: AgentGraphNode; compact?: boolean; description?: string; selected: boolean; teamOwner?: boolean; direction?: AgentGraphDirection; now?: number; handles?: boolean; onOpen?: () => void; parentLabel?: string; renderEventIcon?: (event: AgentGraphEvent) => ReactNode; whole?: boolean;
}) {
  const now = useRunNow(fixed);
  const ref = useRef<HTMLDivElement>(null);
  useAttention(ref, agent.status);
  const failed = agent.status === "failed";
  const settled = failed || agent.status === "done" || agent.status === "stopped";
  const chip = compact || settled;
  const quiet = agentQuietActivity(agent, now);
  const s = agentStatus(agent.status);
  const meta = [agent.harness, agent.model ? shortModel(agent.model) : undefined, agent.effort].filter(Boolean).join(" · ");
  const event = agent.events?.at(-1);
  const cost = knownCost(agent);
  const elapsed = compact && !settled && agent.startedAt != null ? fmtDuration(now - agent.startedAt) : undefined;
  const work = recordedWork(agent) ?? (elapsed && (quiet?.label ?? `${elapsed} elapsed`));
  // A compact or team-owner caption has no metadata row. Keep its price
  // beside the activity. On full cards, show cost before truncatable text.
  const footer = !handles && agent.costBasis && cost;
  const inlineCost = !footer && (chip || teamOwner);
  const before = !footer && !inlineCost ? cost : undefined;
  const after = [agent.startedAt != null ? `${fmtEventTime(agent.startedAt, now, false)} elapsed` : undefined, Number.isFinite(agent.commits) ? `${agent.commits} ${agent.commits === 1 ? "commit" : "commits"}` : undefined].filter(Boolean).join(" · ");
  const metrics = [before, meta, after].filter(Boolean).join(" · ");
  const said = failed ? failureReason(agent) : settled ? agent.result ?? undefined : agent.turn ?? undefined;
  return (
    <div className="ag-live-slot">
      {handles && <LiveHandles direction={direction} />}
      <div ref={ref} className={`ag-live-card${chip ? " ag-live-chip" : ""}`} data-status={agent.status}
        data-sparse={!event || undefined} data-activity={quiet ? "quiet" : agent.activity ?? undefined} data-selected={selected || undefined}
        title={description ?? agentDescription(agent, parentLabel)}
        style={{ boxShadow: RESTING_SHADOW, ...cardBorder(agent.status), ...(selected ? SELECTION_OUTLINE : {}), ["--ag-status" as string]: s.color }}>
        <EventLight now={now} agent={agent} quiet={!!quiet} />
        <div className="ag-live-head">
          <span className="ag-live-mark"><AgentMark agent={agent} layout="tree" size={18} /></span>
          <span className="ag-live-glyph" title={quiet?.label ?? s.label}><LiveStatus status={agent.status} size={14} /></span>
          <span className="ag-live-name" title={parentLabel ? `${parentLabel} / ${agent.label}` : agent.label}>{parentLabel && <span className="ag-parent-label">{parentLabel} / </span>}{agent.label}</span>
          {!chip && quiet && <span className="ag-live-quiet">{quiet.label}</span>}
        </div>
        {chip && !handles && !teamOwner && meta && <AgentSeat agent={agent}>{null}</AgentSeat>}
        {!chip && !teamOwner && metrics && <span className="ag-live-meta" title={metrics}>
          <AgentSeat agent={agent} before={before} after={[agent.effort, after].filter(Boolean).join(" · ")}>{metrics}</AgentSeat>
        </span>}
        {work && <span className="ag-live-work">{work}</span>}
        {(said || (inlineCost && cost) || !chip) && <div className="ag-live-thinking-row">
          {said && <p className={`ag-live-thinking${failed ? " ag-live-failure" : ""}`} data-whole={whole || undefined} title={said}>{toolLabel(said)}</p>}
          {inlineCost && cost && <span className="ag-live-chip-cost" title={cost}>{cost}</span>}
          {!chip && agent.activity && <ActivityChip activity={agent.activity} activityCalibrated={agent.activityCalibrated} />}
          {!compact && agent.status === "needs-you" && <button type="button" className="ag-live-respond nodrag nopan" disabled={!onOpen} title={onOpen ? undefined : "Responses unavailable in this view"} onClick={event => { event.stopPropagation(); onOpen?.(); }}>Respond</button>}
        </div>}
        {!chip && event && <ol className="ag-live-events" aria-label="Latest events">
          <li title={event.label}>
            {renderEventIcon?.(event) ?? <Wrench size={12} strokeWidth={1.75} aria-hidden />}
            <span className="ag-live-event-label">{toolLabel(event.label)}</span>
            <time className="ag-live-event-at" dateTime={Number.isFinite(event.at) ? new Date(event.at!).toISOString() : undefined}>{fmtEventTime(event.at, now)}</time>
          </li>
        </ol>}
        {footer && <AgentUsageLine price={footer} tokens={fmtTokenTotal(agent.tokens)} />}
      </div>
    </div>
  );
}
export function LiveAgentCard({ id, data }: NodeProps<LiveAgentCardNode>) {
  const live = useContext(LiveCards);
  const agent = live?.agents.get(id);
  if (!live || !agent) return null;
  const { now, renderEventIcon, onSelect } = live;
  return <LiveAgentCardView {...data} handles compact={live.compact} agent={agent} now={now} renderEventIcon={renderEventIcon}
    onOpen={onSelect ? () => onSelect(id) : undefined} />;
}
