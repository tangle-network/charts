// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { HBars } from "./live.js";

afterEach(cleanup);

function compare(values: number[], signedDomain: readonly [number, number]) {
  const rows = values.map((value, i) => ({ label: String(i), value }));
  const { container } = render(<HBars signedDomain={signedDomain} rows={rows} />);
  return Array.from(container.querySelectorAll<HTMLElement>(".ov-hbar-track"), track => {
    const fill = track.querySelector("span");
    const zero = track.querySelector<HTMLElement>(".ov-hbar-zero");
    return fill && zero ? [fill.style.left, fill.style.width, zero.style.left] : null;
  });
}

it("keeps the same baseline when the largest value is outside the preview", () => {
  expect(compare([-2, 0, 2], [-2, 6])).toEqual([
    ["0%", "25%", "25%"], ["25%", "0%", "25%"], ["25%", "25%", "25%"],
  ]);
  expect(compare([-8, -4, -4], [-8, 0])).toEqual([
    ["0%", "100%", "100%"], ["50%", "50%", "100%"], ["50%", "50%", "100%"],
  ]);
  expect(compare([0], [0, 0])).toEqual([["50%", "0%", "50%"]]);
  const v = Number.MAX_VALUE;
  expect(compare([-v, v], [-v, v])).toEqual([["0%", "50%", "50%"], ["50%", "50%", "50%"]]);
});

it("does not draw a misleading bar if the scale misses zero or a measurement", () => {
  expect(compare([-1], [-3, -1])).toEqual([null]);
  expect(compare([3], [-1, 2])).toEqual([null]);
  expect(compare([1], [0, Infinity])).toEqual([null]);
});

it("retains exact text, independent reference positions and unsigned defaults", () => {
  const rows = [{ label: "Difference", value: -1e-8, reference: { label: "Prior", value: -1 } }];
  const { container, rerender } = render(<HBars rows={rows} signedDomain={[-2, 2]} />);
  expect(container.querySelector(".ov-hbar-value")?.textContent).toBe("-1e-8");
  expect(container.querySelector<HTMLElement>(".ov-hbar-tick")?.style.left).toBe("25%");
  rerender(<HBars rows={rows} signedDomain={[-0.5, 1]} />);
  expect(container.querySelector(".ov-hbar-tick")).toBeNull();
  expect(container.textContent).toContain("Prior -1");
  rerender(<HBars rows={[{ label: "Count", value: 2 }]} max={4} />);
  expect(container.querySelector(".ov-hbar-track > span")?.getAttribute("style")).toContain("scaleX(0.5)");
  expect(container.querySelector(".ov-hbar-zero")).toBeNull();
});
