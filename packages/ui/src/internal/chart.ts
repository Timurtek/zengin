import { createElement, useEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent, type ReactElement, type RefObject } from "react";

/** Tones a series can take. Each maps to a color token in the stylesheet. */
export type ChartTone = "primary" | "success" | "warning" | "danger" | "neutral";

/** Colors that only tell series apart. Unlike the status tones they say nothing about good or bad. */
export type ChartSeriesTone = "series-2" | "series-3" | "series-4" | "series-5";

export interface Series {
  name: string;
  /** One value per label. `null` is a missing value: it is left out of the drawing, never drawn as zero. */
  values: (number | null)[];
  /** A status tone when the series means one (refunds are `danger`), or a series color to pin. */
  tone?: ChartTone | ChartSeriesTone;
}

/** The order untoned series take. Five is what a reader can tell apart; the order is fixed and never repeats. */
export const SERIES_TONES: (ChartTone | ChartSeriesTone)[] = ["primary", "series-2", "series-3", "series-4", "series-5"];

/** Each series with its color: its own tone, else its place in the fixed order. Past the fifth they are neutral. */
export function toneSeries(series: Series[]): (Series & { tone: ChartTone | ChartSeriesTone })[] {
  return series.map((s, i) => ({ ...s, tone: s.tone ?? SERIES_TONES[i] ?? "neutral" }));
}

/** A value that can be drawn. `null`, `undefined` and `NaN` are all missing. */
export function isValue(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

export const NO_DATA = "No data";

export function formatOrMissing(v: number | null | undefined, format: (n: number) => string): string {
  return isValue(v) ? format(v) : NO_DATA;
}

/** The index a key moves the chart cursor to. Undefined when the key is not the chart's. */
export function nextIndex(key: string, current: number | null, count: number): number | undefined {
  if (count === 0) return undefined;
  const last = count - 1;
  if (key === "Home") return 0;
  if (key === "End") return last;
  if (key === "ArrowRight" || key === "ArrowUp") return Math.min(last, (current ?? -1) + 1);
  if (key === "ArrowLeft" || key === "ArrowDown") return Math.max(0, (current ?? count) - 1);
  return undefined;
}

/**
 * Keyboard access to the plot: one tab stop, arrows, Home and End move the cursor, Escape clears it. A slider is
 * the role whose value a screen reader reads aloud on every move, which is what stepping through points needs.
 */
export function plotProps(opts: {
  label: string;
  series: Series[];
  labels?: string[];
  count: number;
  active: number | null;
  setActive: (i: number | null) => void;
  format: (n: number) => string;
}): HTMLAttributes<HTMLDivElement> {
  const { label, series, labels, count, active, setActive, format } = opts;
  if (count === 0) return {};
  const at = active ?? count - 1;
  const point = labels?.[at] ?? `Point ${at + 1}`;
  return {
    tabIndex: 0,
    role: "slider",
    "aria-label": `${label}, values`,
    "aria-orientation": "horizontal",
    "aria-valuemin": 1,
    "aria-valuemax": count,
    "aria-valuenow": at + 1,
    "aria-valuetext": `${point}: ${series.map((s) => `${s.name} ${formatOrMissing(s.values[at], format)}`).join(", ")}`,
    onFocus: () => setActive(at),
    onBlur: () => setActive(null),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Escape" && active !== null) return setActive(null);
      const next = nextIndex(e.key, active, count);
      if (next === undefined) return;
      e.preventDefault();
      setActive(next);
    },
  };
}

/** Every value as a table: always there for assistive tech, on screen when `visible`. */
export function ChartTable({ caption, series, labels, count, format, visible }: { caption: string; series: Series[]; labels?: string[]; count: number; format: (n: number) => string; visible: boolean }): ReactElement {
  const h = createElement;
  return h(
    "div",
    { className: visible ? "z-chart__table" : "z-sr-only", ...(visible ? { tabIndex: 0, role: "region", "aria-label": `${caption}, table` } : {}) },
    h(
      "table",
      null,
      h("caption", { className: "z-sr-only" }, caption),
      h("thead", null, h("tr", null, h("td", null), ...series.map((s) => h("th", { key: s.name, scope: "col" }, s.name)))),
      h(
        "tbody",
        null,
        ...Array.from({ length: count }, (_, i) =>
          h("tr", { key: i }, h("th", { scope: "row" }, labels?.[i] ?? `Point ${i + 1}`), ...series.map((s) => h("td", { key: s.name }, formatOrMissing(s.values[i], format)))),
        ),
      ),
    ),
  );
}

/** The rendered width of an element, kept current as it resizes, so charts draw at real pixels. */
export function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(el.clientWidth);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** Lowest and highest values across series, padded to include zero and rounded to a tidy step. */
export function extent(series: Series[]): { min: number; max: number; ticks: number[] } {
  const all = series.flatMap((s) => s.values.filter(isValue));
  let min = Math.min(0, ...all);
  let max = Math.max(0, ...all);
  if (min === max) max = min + 1;
  const span = max - min;
  const step = niceStep(span / 4);
  min = Math.floor(min / step) * step;
  max = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step / 2; v += step) ticks.push(Number(v.toFixed(10)));
  return { min, max, ticks };
}

function niceStep(raw: number): number {
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / pow;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return nice * pow;
}

export interface Frame {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function xAt(frame: Frame, i: number, count: number): number {
  if (count <= 1) return frame.left;
  return frame.left + ((frame.width - frame.left - frame.right) * i) / (count - 1);
}

export function yAt(frame: Frame, v: number, min: number, max: number): number {
  const inner = frame.height - frame.top - frame.bottom;
  return frame.top + inner - ((v - min) / (max - min)) * inner;
}

/** The points split where a value is missing, so a line breaks instead of bridging a gap it knows nothing about. */
export function segments(values: (number | null)[], at: (v: number, i: number) => [number, number]): [number, number][][] {
  const out: [number, number][][] = [];
  let run: [number, number][] = [];
  values.forEach((v, i) => {
    if (isValue(v)) run.push(at(v, i));
    else if (run.length) {
      out.push(run);
      run = [];
    }
  });
  if (run.length) out.push(run);
  return out;
}

/** A polyline through the points, or a smooth curve through them (Catmull-Rom to Bézier). */
export function linePath(points: [number, number][], smooth: boolean): string {
  if (points.length === 0) return "";
  if (points.length === 1 || !smooth) return points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  let d = `M${points[0]![0].toFixed(1)} ${points[0]![1].toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(points.length - 1, i + 2)]!;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

/** The line path closed down to the baseline, for an area fill. */
export function areaPath(points: [number, number][], baseline: number, smooth: boolean): string {
  if (points.length === 0) return "";
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return `${linePath(points, smooth)} L${last[0].toFixed(1)} ${baseline.toFixed(1)} L${first[0].toFixed(1)} ${baseline.toFixed(1)} Z`;
}

export function defaultFormat(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** A sentence for assistive tech: the series, their ranges, their last values. */
export function describeSeries(series: Series[], format: (n: number) => string): string {
  return series
    .map((s) => {
      const known = s.values.filter(isValue);
      if (known.length === 0) return `${s.name}: no data`;
      const missing = s.values.length - known.length;
      const last = known[known.length - 1]!;
      return `${s.name}: ${known.length} points from ${format(Math.min(...known))} to ${format(Math.max(...known))}, latest ${format(last)}${missing ? `, ${missing} missing` : ""}`;
    })
    .join(". ");
}
