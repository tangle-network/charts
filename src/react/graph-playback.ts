import { createContext, useContext } from "react";

/** How a recording is being read. Absent when a graph follows a live run or shows a whole one. */
export interface GraphPlayback {
  playing: boolean;
  /** Recorded ms that pass in one ms of the reader's time. */
  speed: number;
}

const Playback = createContext<GraphPlayback | null>(null);
/** The trace clock tells the graph it hosts how fast its playhead moves. */
export const GraphPlaybackProvider = Playback.Provider;
export const useGraphPlayback = () => useContext(Playback);

/** The least time, on the reader's clock, a replayed call stays lit. The clock paints ten times a second
 * and a slow frame can start a call late, so this is longer than the 600 ms a reader needs to see it. */
export const REPLAY_CALL_MS = 1000;
/** Then it fades instead of switching off. */
export const REPLAY_FADE_MS = 400;
