import { createContext, useContext, useLayoutEffect, useRef, type RefObject } from "react";
import type { Viewport } from "@xyflow/react";

// Keep small coordinates in the mounted workspace, never hidden copies of
// the canvases. Each layout has its own position and no run outlives its host.
interface Positions {
  tree?: { key: string; viewport: Viewport; selected?: string | null };
  phone?: { key: string; top: number };
  grid?: { key: string; top: number };
}

const GraphPosition = createContext<RefObject<Positions> | null>(null);
export const GraphPositionProvider = GraphPosition.Provider;

export function useGraphPositions() {
  const inherited = useContext(GraphPosition);
  const local = useRef<Positions>({});
  return inherited ?? local;
}

/** Restore only the same reading order. A changed selection can still reveal itself. */
export function useGraphScroll(root: RefObject<HTMLElement | null>, view: "phone" | "grid", key: string | null) {
  const positions = useGraphPositions();
  useLayoutEffect(() => {
    const list = root.current?.querySelector<HTMLElement>("ul.ag-graph-viewport");
    if (!list || !key) return;
    const saved = positions.current?.[view];
    if (saved?.key === key) list.scrollTop = saved.top;
    return () => {
      if (positions.current && list.clientHeight) positions.current[view] = { key, top: list.scrollTop };
    };
  }, [root, view, key, positions]);
}
