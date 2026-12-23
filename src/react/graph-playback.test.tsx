// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeAll, expect, it } from "vitest";
import { AgentGraph, type AgentGraphCall } from "./agent-graph/index.js";
import { type GraphPlayback, GraphPlaybackProvider, REPLAY_CALL_MS } from "./graph-playback.js";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  globalThis.matchMedia ??= ((query: string) => ({ matches: query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof matchMedia;
  // The hub draws nothing until it has been measured.
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 900 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 600 });
  SVGElement.prototype.getTotalLength ??= () => 100;
  SVGElement.prototype.getPointAtLength ??= () => ({ x: 0, y: 0 }) as DOMPoint;
});
afterEach(cleanup);

const sent = 1_000_000;
const agents = [{ id: "lead", label: "Lead", status: "running" as const }, { id: "maps", label: "Maps", status: "running" as const }];
/** The message took four seconds to arrive: 13 ms of the reader's time at 300x. */
const message: AgentGraphCall = { id: "m", from: "lead", to: "maps", kind: "message", startedAt: sent, durationMs: 4_000, label: "Draw one map" };
function stroke(readerMs: number, playback: GraphPlayback | null, call = message) {
  const { container } = render(<GraphPlaybackProvider value={playback}>
    <AgentGraph layout="hub" nodes={agents} edges={[]} calls={[call]} live={false} now={sent + readerMs * (playback?.speed ?? 1)} />
  </GraphPlaybackProvider>);
  const found = container.querySelector<SVGGElement>("[data-call-id]");
  const seen = found && { held: found.dataset.held !== undefined, direction: found.dataset.direction, opacity: Number(found.querySelector(".ag-edge-live")!.getAttribute("opacity")) };
  cleanup();
  return seen;
}

it("holds a replayed message lit for the reader's time, whatever the speed", () => {
  for (const speed of [1, 60, 300]) {
    const early = stroke(100, { playing: true, speed }), late = stroke(REPLAY_CALL_MS - 1, { playing: true, speed });
    expect(early?.held).toBe(true);
    expect(late).toEqual(early);
  }
  expect(stroke(REPLAY_CALL_MS + 3_000, { playing: true, speed: 300 })).toMatchObject({ held: false, opacity: 0 });
});

it("keeps a message pointing at who received it, and lets a call come back", () => {
  const replay = { playing: true, speed: 300 };
  expect(stroke(REPLAY_CALL_MS + 100, replay)?.direction).toBe(stroke(100, replay)?.direction);
  const call = { ...message, kind: "call" as const };
  expect(stroke(REPLAY_CALL_MS + 100, replay, call)?.direction).not.toBe(stroke(100, replay, call)?.direction);
});
