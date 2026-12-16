import { createContext, useContext, useLayoutEffect, useRef } from "react";
import type { AgentGraphNode } from "./agent-graph-layout";
import { tokenMilliseconds } from "./run-ui-state";

// A ticking wall clock is never evidence. A replay advances only when
// its playhead actually crosses the timestamp of a recorded observation.
type Clock = "live" | number | null;
export const EventClock = createContext<"live" | "replay" | null>(null);

const time = (value?: number) => value != null && Number.isFinite(value) ? value : -Infinity;

type Observation = {
  clock: Clock;
  start: AgentGraphNode["startedAt"];
  at: number;
  id?: string;
  events: AgentGraphNode["events"];
};

/** Each mounted actor remembers its own high-water mark. Reopening a layout,
 * scrolling a virtual card into view and refreshing the same tail start no
 * animations. A burst in one paint lights that actor once. */
export function EventLight({ agent, now, quiet }: { agent: AgentGraphNode; now: number; quiet: boolean }) {
  // React Flow applies a node update after the surrounding render. Read
  // the playhead from that same node so an old card cannot eat a crossing.
  const mode = useContext(EventClock);
  const clock = mode === "replay" ? now : mode;
  const light = useRef<HTMLSpanElement>(null);
  const seen = useRef<Observation | null>(null);
  const active = useRef<Animation | null>(null);

  useLayoutEffect(() => {
    const element = light.current;
    const { events, startedAt: start, lastActivityAt } = agent;
    const last = events?.at(-1);
    const at = Math.max(time(last?.at), time(lastActivityAt));
    const id = last?.at === at ? last.id : undefined;
    const prior = seen.current;
    const live = clock === "live" && prior?.clock === "live";
    const previousClock = prior?.clock;
    const replay = typeof clock === "number" && typeof previousClock === "number" && clock > previousClock;
    const reset = !prior || start !== prior.start || (!live && !replay);
    if (!reset && live && at < prior.at) return; // A stale poll cannot rewind the live watermark.
    seen.current = { clock, start, at, id, events };
    // Polling may replace a held card while its light is fading. Keep the
    // same animation until it finishes, even if the snapshot is a new object.
    if (prior && prior.clock === clock && prior.start === start && prior.at === at && prior.id === id &&
        !quiet && !document.hidden) return;
    if (reset || quiet || !element || document.hidden) {
      active.current?.cancel();
      return;
    }

    // Equal timestamps can contain several calls. Require an actual append
    // after the previous ID, not a reorder or an alternative roll-up.
    const appended = at === prior.at && id && prior.id && !prior.events?.some(e => e.id === id) &&
      events?.some(e => e.id === prior.id && e.at === at);
    const advanced = live
      ? (at > prior.at && (!id || id !== prior.id)) || appended
      : replay && at > previousClock && at <= clock;
    if (!advanced) return;
    const duration = tokenMilliseconds("--duration-arrive", element);
    if (!duration) return;
    active.current?.cancel();
    active.current = element.animate([{ opacity: 1 }, { opacity: 0 }], {
      id: "agent-event", duration, easing: getComputedStyle(element).getPropertyValue("--ease-exit").trim() || "ease-out",
    });
  }, [agent, clock, quiet]);

  return <span className="ag-event-light" ref={light} aria-hidden />;
}
