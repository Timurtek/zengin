import { createElement, useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent, type ReactElement, type RefObject } from "react";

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
  /** The series the others are measured against, such as the previous period: drawn dashed, quiet and unfilled. */
  compare?: boolean;
  /** In a bar chart: drawn as a line over the bars, on the same axis, for a target or a running average. */
  line?: boolean;
}

/**
 * How values read, as plain data, so a chart can be described in JSON. `percent` takes a fraction: 0.12 is 12%.
 * The axis shortens ($20K); the readout and the table show the value in full ($20,140).
 */
export type ValueFormat = "number" | "percent" | { currency: string };

export interface Formats {
  full: (n: number) => string;
  axis: (n: number) => string;
}

/** The two ways a chart writes a value. A `formatValue` function wins over a named format. */
export function formats(format?: ValueFormat, formatValue?: (n: number) => string): Formats {
  if (formatValue) return { full: formatValue, axis: formatValue };
  if (format === undefined) return { full: defaultFormat, axis: defaultFormat };
  // A fixed locale: the server and the browser have to write the same text.
  const intl = (o: Intl.NumberFormatOptions) => (n: number) => new Intl.NumberFormat("en-US", o).format(n);
  if (format === "percent") return { full: intl({ style: "percent", maximumFractionDigits: 1 }), axis: intl({ style: "percent", maximumFractionDigits: 1 }) };
  if (format === "number") return { full: (n) => intl({ maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2 })(n), axis: intl({ notation: "compact", maximumFractionDigits: 1 }) };
  const money = { style: "currency", currency: format.currency } as const;
  const [whole, cents] = [intl({ ...money, maximumFractionDigits: 0 }), intl(money)];
  const compact = intl({ ...money, notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 });
  return { full: (n) => (Math.abs(n) >= 1000 || Number.isInteger(n) ? whole(n) : cents(n)), axis: compact };
}

/** The order untoned series take. Five is what a reader can tell apart; the order is fixed and never repeats. */
export const SERIES_TONES: (ChartTone | ChartSeriesTone)[] = ["primary", "series-2", "series-3", "series-4", "series-5"];

/** Each series with its color: its own tone, else its place in the fixed order. Past the fifth they are neutral. */
export function toneSeries(series: Series[]): (Series & { tone: ChartTone | ChartSeriesTone })[] {
  let next = 0;
  return series.map((s) => ({ ...s, tone: s.tone ?? (s.compare ? "neutral" : (SERIES_TONES[next++] ?? "neutral")) }));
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
/** The point a shared cursor falls on. A day inside a week lands on that week; a day the chart does not cover lands nowhere. */
export function followed(cursor: string | null | undefined, keys: readonly string[] | undefined, isDates: boolean): number | null {
  if (!cursor || !keys?.length) return null;
  const same = keys.indexOf(cursor);
  if (same >= 0 || !isDates || cursor < keys[0]!) return same >= 0 ? same : null;
  const at = keys.filter((k) => k <= cursor).length - 1;
  const steps = keys.slice(1).map((k, i) => dayTime(k) - dayTime(keys[i]!)).sort((a, b) => a - b);
  return dayTime(cursor) - dayTime(keys[at]!) < (steps[Math.floor(steps.length / 2)] ?? 0) ? at : null;
}

export function plotProps(opts: {
  label: string;
  series: Series[];
  labels?: string[];
  count: number;
  active: number | null;
  setActive: (i: number | null) => void;
  format: (n: number) => string;
  /** The same series as shares of the whole, read after each amount. */
  parts?: Series[] | null;
}): HTMLAttributes<HTMLDivElement> {
  const { label, series, labels, count, active, setActive, format, parts } = opts;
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
    "aria-valuetext": `${point}: ${series.map((s, k) => `${s.name} ${withShare(formatOrMissing(s.values[at], format), parts?.[k]?.values[at])}`).join(", ")}`,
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

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Sent to the window when a layout has just changed and the charts cannot wait for the browser to tell them, as before printing. */
export const REMEASURE = "z-chart-measure";

/**
 * The rendered width of an element, kept current as it resizes, so charts draw at real pixels. Until it can be
 * measured (on a server, in a hidden tab) it is `initial`, so a chart is in the HTML before any script runs.
 */
export function useWidth<T extends HTMLElement>(initial = 640): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useBeforePaint(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 0) setWidth(el.clientWidth);
    };
    update();
    window.addEventListener(REMEASURE, update);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    ro?.observe(el);
    return () => {
      window.removeEventListener(REMEASURE, update);
      ro?.disconnect();
    };
  }, []);
  return [ref, width];
}

/**
 * Lowest and highest values across series, rounded to a tidy step. Includes zero unless `float` is set: a bar or
 * a fill has to start at zero to be true, a bare line does not, and forcing it there flattens small changes.
 */
export function extent(series: Series[], stacked = false, float = false): { min: number; max: number; ticks: number[] } {
  const all = stacked
    ? Array.from({ length: Math.max(0, ...series.map((s) => s.values.length)) }, (_, i) => series.map((s) => s.values[i]).filter(isValue)).flatMap((vs) => [vs.filter((v) => v > 0).reduce((a, b) => a + b, 0), vs.filter((v) => v < 0).reduce((a, b) => a + b, 0)])
    : series.flatMap((s) => s.values.filter(isValue));
  const floats = float && all.length > 0 && Math.min(...all) !== Math.max(...all);
  let min = floats ? Math.min(...all) : Math.min(0, ...all);
  let max = floats ? Math.max(...all) : Math.max(0, ...all);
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

/** Room for the longest axis label, so "$1,250,000" never runs off the chart. */
export function axisWidth(labels: string[]): number {
  return Math.max(28, Math.max(0, ...labels.map((l) => l.length)) * 6.8 + 14);
}

/** Where the readout sits: beside the cursor, on the other side when it would not fit, never off the chart. */
export const READOUT_WIDTH = 216;
/** With an amount and its share on each row. */
export const READOUT_WIDE = 272;
export function readoutLeft(x: number, width: number, size = READOUT_WIDTH): number {
  const right = x + 14;
  return right + size <= width ? right : Math.max(0, Math.min(x - 14 - size, width - size));
}

/** On a narrow chart no side has room, so the readout would hide the point it describes. It goes above instead. */
export function readoutAbove(x: number, width: number, size = READOUT_WIDTH): boolean {
  const left = readoutLeft(x, width, size);
  return left < x + 8 && left + size > x - 8;
}

const DAY = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "2026-12-04" as a point in time. Dates are calendar days, read in UTC, so no time zone moves one. */
export function dayTime(iso: string): number {
  return Date.parse(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
}

export function dayLabel(time: number, weekday = false): string {
  const d = new Date(time);
  return `${weekday ? `${WEEKDAYS[d.getUTCDay()]}, ` : ""}${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** Ticks on calendar steps (days, Mondays, month starts), as many as fit: dates people recognize, evenly apart. */
export function timeTicks(from: number, to: number, slots: number): { time: number; label: string }[] {
  const out: { time: number; label: string }[] = [];
  const fits = Math.max(2, slots);
  for (const step of [1, 2, 7, 14]) {
    if ((to - from) / DAY / step > fits) continue;
    // 1970-01-05 was a Monday, so weekly ticks land on Mondays.
    const start = step < 7 ? from : Math.ceil((from - 4 * DAY) / (step * DAY)) * step * DAY + 4 * DAY;
    for (let t = start; t <= to; t += step * DAY) out.push({ time: t, label: dayLabel(t) });
    return out;
  }
  const first = new Date(from);
  const months = (to - from) / DAY / 30.4;
  const every = [1, 2, 3, 6, 12].find((n) => months / n <= fits) ?? 24;
  for (let m = first.getUTCMonth() + (first.getUTCDate() > 1 ? 1 : 0); ; m += every) {
    const t = Date.UTC(first.getUTCFullYear(), m, 1);
    if (t > to) return out;
    const d = new Date(t);
    out.push({ time: t, label: d.getUTCMonth() === 0 ? String(d.getUTCFullYear()) : MONTHS[d.getUTCMonth()]! });
  }
}

/** Labels pushed apart vertically until none overlap, each staying as near its own place as it can. */
export function spread(ys: number[], gap: number, top: number, bottom: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  order.forEach((o, k) => (o.y = Math.max(k ? order[k - 1]!.y + gap : top, o.y)));
  for (let k = order.length - 1; k >= 0; k--) order[k]!.y = Math.min(k === order.length - 1 ? bottom : order[k + 1]!.y - gap, order[k]!.y);
  const out = [...ys];
  for (const o of order) out[o.i] = o.y;
  return out;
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

/** The slope of the curve at each point (Fritsch-Carlson), flat at every peak and valley. */
function tangents(points: [number, number][]): number[] {
  const n = points.length;
  const dx = points.slice(1).map((p, i) => p[0] - points[i]![0]);
  const slope = points.slice(1).map((p, i) => (p[1] - points[i]![1]) / (dx[i]! || 1));
  return points.map((_, i) => {
    if (i === 0) return slope[0]!;
    if (i === n - 1) return slope[n - 2]!;
    const [l, r] = [slope[i - 1]!, slope[i]!];
    if (l * r <= 0) return 0;
    const [wl, wr] = [2 * dx[i]! + dx[i - 1]!, dx[i]! + 2 * dx[i - 1]!];
    return (wl + wr) / (wl / l + wr / r);
  });
}

/** The last index whose value is at or before `x`, in a rising list. */
export function indexBefore(xs: readonly number[], x: number): number {
  let [lo, hi] = [0, xs.length - 1];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (xs[mid]! <= x) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * The height of a drawn line at any x, exactly as `linePath` draws it, so a dot can travel along the line. Between
 * two runs it crosses straight over, and past the ends it stays at the end.
 */
export function lineAt(runs: [number, number][][], smooth: boolean): (x: number) => number {
  const drawn = runs.filter((r) => r.length);
  const points = drawn.flat();
  const xs = points.map((p) => p[0]);
  const slopes = drawn.flatMap((r) => (smooth && r.length > 2 ? tangents(r) : r.map(() => null)));
  const ends = new Set<number>();
  let n = 0;
  for (const r of drawn) ends.add((n += r.length) - 1);
  return (x) => {
    if (!points.length) return 0;
    const i = indexBefore(xs, x);
    const [p, q] = [points[i]!, points[i + 1]];
    if (!q || x <= p[0]) return p[1];
    const w = q[0] - p[0];
    const t = (x - p[0]) / w;
    const [a, b] = [slopes[i], slopes[i + 1]];
    if (ends.has(i) || a == null || b == null) return p[1] + (q[1] - p[1]) * t;
    const u = 1 - t;
    return u ** 3 * p[1] + 3 * u * u * t * (p[1] + (a * w) / 3) + 3 * u * t * t * (q[1] - (b * w) / 3) + t ** 3 * q[1];
  };
}

/**
 * A polyline through the points, or a smooth curve that never leaves the range of the two values it joins
 * (Fritsch-Carlson monotone cubic): a curve that overshoots draws a peak that is not in the data.
 */
export function linePath(points: [number, number][], smooth: boolean): string {
  if (points.length === 0) return "";
  const at = ([x, y]: [number, number]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  if (points.length < 3 || !smooth) return points.map((p, i) => `${i === 0 ? "M" : "L"}${at(p)}`).join(" ");
  const n = points.length;
  const tangent = tangents(points);
  let d = `M${at(points[0]!)}`;
  for (let i = 0; i < n - 1; i++) {
    const [p, q] = [points[i]!, points[i + 1]!];
    const h = (q[0] - p[0]) / 3;
    d += ` C${at([p[0] + h, p[1] + tangent[i]! * h])}, ${at([q[0] - h, q[1] - tangent[i + 1]! * h])}, ${at(q)}`;
  }
  return d;
}

/** A bar with its value end rounded and its baseline end square. `up` is false below zero. */
export function barPath(x: number, y: number, w: number, h: number, radius: number, up: boolean): string {
  const r = Math.min(radius, w / 2, h);
  const f = (v: number) => v.toFixed(1);
  return up
    ? `M${f(x)} ${f(y + h)}V${f(y + r)}q0 ${f(-r)} ${f(r)} ${f(-r)}h${f(w - 2 * r)}q${f(r)} 0 ${f(r)} ${f(r)}V${f(y + h)}Z`
    : `M${f(x)} ${f(y)}V${f(y + h - r)}q0 ${f(r)} ${f(r)} ${f(r)}h${f(w - 2 * r)}q${f(r)} 0 ${f(r)} ${f(-r)}V${f(y)}Z`;
}

/** Which x labels fit: the first, then every nth. Even steps matter more than naming the last point, which the readout does. */
export function axisLabelIndexes(count: number, slots: number): number[] {
  if (count === 0) return [];
  if (count === 1) return [0];
  const step = Math.max(1, Math.ceil((count - 1) / Math.max(1, slots - 1)));
  return Array.from({ length: Math.floor((count - 1) / step) + 1 }, (_, k) => k * step);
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

/** Each series' top edge in a stack. A series missing where others have values adds nothing; where all are missing, the stack has a gap. */
export function pile(series: Series[], count: number): Series[] {
  const sum = Array.from({ length: count }, () => 0);
  const parts = series.filter((s) => !s.compare);
  const known = sum.map((_, i) => parts.some((s) => isValue(s.values[i])));
  return series.map((s) => (s.compare ? s : { ...s, values: sum.map((_, i) => (known[i] ? (sum[i]! += isValue(s.values[i]) ? s.values[i]! : 0) : null)) }));
}

/** Each series as its part of the whole at every point. Nothing to divide, or a negative part, leaves a gap. */
export function shares(series: Series[], count: number): Series[] {
  const parts = series.filter((s) => !s.compare && !s.line);
  const whole = Array.from({ length: count }, (_, i) => {
    const at = parts.map((s) => s.values[i]).filter(isValue);
    return at.some((v) => v < 0) ? 0 : at.reduce((a, b) => a + b, 0);
  });
  return parts.map((s) => ({ ...s, values: whole.map((w, i) => (w > 0 ? (s.values[i] ?? 0) / w : null)) }));
}

/** A whole, in quarters. */
export const WHOLE = { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1] };
export const asPercent = formats("percent");

/** "$1,200 · 35.2%", or the amount alone where there is no share to give. */
export const withShare = (value: string, part: number | null | undefined): string => (isValue(part) ? `${value} · ${asPercent.full(part)}` : value);

/** The space between two lines over the same points. */
export function bandPath(top: [number, number][], bottom: [number, number][], smooth: boolean): string {
  return `${linePath(top, smooth)} ${linePath([...bottom].reverse(), smooth).replace("M", "L")} Z`;
}
