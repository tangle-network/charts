import { createContext, useContext, useLayoutEffect, useRef, type RefObject } from "react";
import type { Viewport } from "@xyflow/react";

// Keep small coordinates in the mounted workspace, never hidden copies of
// the canvases. Each layout has its own position and no run outlives its host.
interface Positions {
  tree?: { key: string; viewport: Viewport; selected?: string | null };
  phone?: { key: string; top: number; page: number };
  grid?: { key: string; top: number };
  hub?: { key: string; top: number };
}

const GraphPosition = createContext<RefObject<Positions> | null>(null);
export const GraphPositionProvider = GraphPosition.Provider;

export function useGraphPositions() {
  const inherited = useContext(GraphPosition);
  const local = useRef<Positions>({});
  return inherited ?? local;
}

/** Restore only the same reading order. A changed selection can still reveal itself. */
export function useGraphScroll(root: RefObject<HTMLElement | null>, view: "phone" | "grid" | "hub", key: string | null, page = 0) {
  const positions = useGraphPositions();
  useLayoutEffect(() => {
    const list = view === "hub" ? root.current : root.current?.querySelector<HTMLElement>("ul.ag-graph-viewport");
    if (!list || !key) return;
    const saved = positions.current?.[view];
    if (saved?.key === key && (!("page" in saved) || saved.page === page)) list.scrollTop = saved.top;
    return () => {
      if (positions.current && list.clientHeight) positions.current[view] = { key, top: list.scrollTop, page };
    };
  }, [root, view, key, page, positions]);
}
