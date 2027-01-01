/** An ordered sequence of small integers, such as a checked code word, read clockwise from the top: one track per symbol. */
import { checkerClass } from "./outcomes.js";
import { fitSvg, isSized, sized, type StaticSize } from "./size.js";
import { circle, line, NARROW, svgRoot, text, titled } from "./svg.js";
import { table } from "./table.js";
import { capitalize, plural, textWidth } from "./text.js";
import type { Figure, Refusal } from "./types.js";

export interface SequenceRingOptions extends StaticSize {
  /** Every symbol the sequence may hold, in the order to draw and list them. A symbol that never occurs still shows its 0. */
  alphabet: readonly number[];
  /** What the sequence is, lower case: "code word". */
  name: string;
  id?: string;
}

const OUTER = 140, INNER = 70, SIZE = 300, MAX_TRACKS = 12;

export function sequenceRing(values: readonly number[], o: SequenceRingOptions): Figure | Refusal {
  return sized(o.id ?? "sequence-ring", o, () => sequenceRingFigure(values, o));
}

function sequenceRingFigure(values: readonly number[], o: SequenceRingOptions): Figure | Refusal {
  const id = o.id ?? "sequence-ring", { alphabet } = o, name = o.name?.trim();
  if (!name) return { id, refused: "A sequence needs a name." };
  if (!values.length) return { id, refused: `The ${name} has no entries.` };
  if (!alphabet.length || !alphabet.every(Number.isInteger) || new Set(alphabet).size !== alphabet.length) return { id, refused: "The alphabet must be distinct whole numbers." };
  if (alphabet.length > MAX_TRACKS) return { id, refused: `An alphabet of ${alphabet.length} symbols needs more tracks than a ring can show. The most is ${MAX_TRACKS}.` };
  const stray = values.findIndex((value) => !alphabet.includes(value));
  if (stray >= 0) return { id, refused: `Entry ${stray + 1} of the ${name} is ${values[stray]}, which its alphabet does not hold.` };

  // Zero is usually the gap in a sequence, so it takes the dashed circle between the other symbols.
  const symbols = alphabet.filter((symbol) => symbol !== 0), half = Math.ceil(symbols.length / 2);
  const tracks = alphabet.includes(0) ? [...symbols.slice(0, half), 0, ...symbols.slice(half)] : symbols;
  const step = Math.min(21, (OUTER - INNER) / Math.max(1, tracks.length - 1));
  const radius = new Map(tracks.map((symbol, i) => [symbol, OUTER - i * step]));
  const counts = new Map(alphabet.map((symbol) => [symbol, values.filter((value) => value === symbol).length]));
  const mark = (symbol: number) => (symbol === 0 ? "tgc-ring-zero" : `tgc-ring-bead ${checkerClass(symbols.indexOf(symbol))}`);
  const place = (symbol: number) => `${symbol === 0 ? "dashed " : ""}track ${tracks.indexOf(symbol) + 1} from the outside`;
  const bead = Math.max(1, Math.min(5, 330 / values.length));

  function ring(cx: number, cy: number): string {
    let marks = tracks.map((symbol) => circle(cx, cy, radius.get(symbol)!, symbol === 0 ? "tgc-ring-track tgc-dashed" : "tgc-ring-track")).join("");
    marks += line(cx, cy - OUTER - 9, cx, cy - OUTER + 7, "tgc-axis");
    values.forEach((value, i) => {
      const angle = (i / values.length) * 2 * Math.PI - Math.PI / 2, r = radius.get(value)!;
      marks += titled(`Entry ${i + 1}: ${value}`, circle(cx + r * Math.cos(angle), cy + r * Math.sin(angle), bead, mark(value)));
    });
    return marks + text(cx, cy + 4, values.length.toLocaleString("en-US"), { size: 32, weight: 600, cls: "tgc-ink tgc-num", anchor: "middle" })
      + text(cx, cy + 24, plural(values.length, "entry", "entries"), { size: 14, cls: "tgc-ink-muted", anchor: "middle" });
  }
  const count = (symbol: number) => `${symbol}: ${counts.get(symbol)!.toLocaleString("en-US")}`;
  const countW = Math.max(...alphabet.map((symbol) => textWidth(count(symbol), 14, "mono"))), placeW = Math.max(...alphabet.map((symbol) => textWidth(place(symbol), 14)));
  const column = Math.max(100, countW + 12), keyW = 20 + column + placeW;
  /** One line per symbol, or two where the track's name has no room beside the count. */
  function key(x: number, y: number, pitch: number): string {
    return alphabet.map((symbol, i) => circle(x + 5, y + i * pitch - 5, 5, mark(symbol)) + text(x + 20, y + i * pitch, count(symbol), { size: 14, cls: "tgc-ink tgc-num" })
      + (pitch > 24 ? text(x + 20, y + i * pitch + 18, place(symbol), { size: 14, cls: "tgc-ink-muted" }) : text(x + 20 + column, y + i * pitch, place(symbol), { size: 14, cls: "tgc-ink-muted" }))).join("");
  }
  const draw = (given: number) => {
    // Below the ring's own width the figure states the width it needs, and `fitSvg` refuses the box.
    const width = Math.max(given, SIZE, 20 + countW, 20 + placeW), pitch = keyW > width ? 44 : 24, keyH = alphabet.length * pitch;
    if (width < SIZE + 40 + keyW) return svgRoot(width, SIZE + 24 + keyH, ring(width / 2, SIZE / 2 + 4) + key(Math.max(0, Math.min(width / 2 - OUTER, width - (pitch > 24 ? 20 + Math.max(countW, placeW) : keyW))), SIZE + 24, pitch));
    return svgRoot(width, Math.max(SIZE + 8, keyH + 8), ring(SIZE / 2, Math.max(SIZE, keyH) / 2 + 4) + key(SIZE + 40, (Math.max(SIZE, keyH) - keyH) / 2 + 20, pitch));
  };
  const spoken = alphabet.map((symbol) => `${counts.get(symbol)} equal to ${symbol}`).join(", ");
  return {
    id,
    finding: `The ${name}, entry by entry.`,
    lede: `${values.length.toLocaleString("en-US")} ${plural(values.length, "entry", "entries")}: ${spoken}.`,
    read: `Entries run clockwise from the mark at the top. Each symbol has its own track${alphabet.includes(0) ? ", and 0 sits on the dashed circle" : ""}.`,
    svg: { wide: fitSvg(o, draw), narrow: isSized(o) ? null : draw(NARROW) },
    table: table(`${capitalize(name)}: entries by symbol`, [{ label: "Symbol" }, { label: "Entries", numeric: true }, { label: "Drawn on" }], alphabet.map((symbol) => [String(symbol), String(counts.get(symbol)), place(symbol)])),
    note: { method: "Every entry of the sequence, in its recorded order.", n: `${values.length} ${plural(values.length, "entry", "entries")}.`, exclusions: [] },
  };
}
