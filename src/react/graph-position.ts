import { createContext, useContext, useLayoutEffect, useRef, type RefObject } from "react";
import type { Viewport } from "@xyflow/react";

// Keep small coordinates in the mounted workspace, never hidden copies of
// the canvases. Each layout has its own position and no run outlives its host.
interface ReadingPosition {
  key: string;
  top: number;
  page: number;
  selected?: string | null;
  anchor?: "bottom" | { index: number; offset: number };
}
interface Positions {
  tree?: { key: string; viewport: Viewport; selected?: string | null };
  phone?: ReadingPosition;
  grid?: ReadingPosition;
  hub?: ReadingPosition;
}

const GraphPosition = createContext<RefObject<Positions> | null>(null);
export const GraphPositionProvider = GraphPosition.Provider;

export function useGraphPositions() {
  const inherited = useContext(GraphPosition);
  const local = useRef<Positions>({});
  return inherited ?? local;
}

// A change from live to recorded replaces every card. WebKit can clamp
// scrollTop while the rows are empty, before layout effects can read it.
// Remember the first visible row while scrolling, not the outgoing pixels.
function rowAnchor(list: HTMLElement): ReadingPosition["anchor"] {
  if (list.scrollTop <= 0) return;
  if (list.scrollTop + list.clientHeight >= list.scrollHeight - 1) return "bottom";
  const top = list.getBoundingClientRect().top;
  const rows = list.children;
  let lo = 0, hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (rows[mid]!.getBoundingClientRect().bottom <= top) lo = mid + 1;
    else hi = mid;
  }
  if (rows[lo]) return { index: lo, offset: rows[lo]!.getBoundingClientRect().top - top };
}

/** Restore only the same reading order. A changed selection can still reveal itself. */
export function useGraphScroll(
  root: RefObject<HTMLElement | null>, view: "phone" | "grid" | "hub", key: string | null,
  selected?: string | null, page = 0, live = false,
) {
  const positions = useGraphPositions();
  useLayoutEffect(() => {
    const list = view === "hub" ? root.current : root.current?.querySelector<HTMLElement>("ul.ag-graph-viewport");
    if (!list || !key) return;
    const saved = positions.current?.[view];
    if (saved?.key === key && saved.page === page && (!selected || saved.selected === selected)) {
      const anchor = saved.anchor;
      if (anchor === "bottom") list.scrollTop = list.scrollHeight;
      else if (anchor && list.children[anchor.index]) {
        const row = list.children[anchor.index]!.getBoundingClientRect();
        list.scrollTop += row.top - list.getBoundingClientRect().top - Math.max(1 - row.height, anchor.offset);
      } else list.scrollTop = saved.top;
    } else if (selected && (selected !== saved?.selected || saved.page !== page)) {
      list.querySelector<HTMLElement>(`[data-agent-id="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: "nearest" });
    }
    const remember = () => {
      if (!positions.current || !list.clientHeight) return;
      const anchor = view === "hub" ? undefined : rowAnchor(list);
      positions.current[view] = { key, top: list.scrollTop, page, selected, anchor };
    };
    remember();
    list.addEventListener("scroll", remember, { passive: true });
    return () => list.removeEventListener("scroll", remember);
  }, [root, view, key, page, selected, live, positions]);
}
