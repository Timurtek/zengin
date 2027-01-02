import { areaFor, areaOf, coordinates, placeCode, spotsOf, type Area } from "./places.js";
import { add, round } from "./sum.js";
import { defaultAgg, MAX_SERIES, type Agg, type Chart, type Resolved } from "./spec.js";
import { formatValue } from "./words.js";
import { addDays, next, periodLabel, periods, startOf, weekday } from "./time.js";
import type { Field, Grain, Notice, Table, ValueFormat } from "./types.js";

export interface Series {
  name: string;
  values: (number | null)[];
  /** The period before, drawn underneath. */
  compare?: boolean;
  /** Drawn as a line over the bars. */
  line?: boolean;
}

/** Now against before, both on the days the two periods share. */
export interface Change {
  now: number;
  before: number;
  /** 0.294 for up 29.4%. Null when before is zero. */
  ratio: number | null;
}

export interface MapData {
  area: Area;
  /** For each label, the code of its state or country. Null when it is neither. */
  codes: (string | null)[] | null;
  /** For each label, where it is. */
  spots: { lat: number; lon: number }[] | null;
}

export interface ChartData {
  chart: Chart;
  title: string;
  measure: string;
  agg: Agg;
  by: string | null;
  split: string | null;
  format: ValueFormat;
  grain: Grain | null;
  /** One per point or bar. */
  labels: string[];
  /** When the points are dates: the first day of each period. */
  dates: string[] | null;
  series: Series[];
  stacked: boolean;
  /** Drawn as shares of 100%. The values stay amounts. */
  share: boolean;
  /** The measure over every row used: what the parts reconcile to. */
  total: number | null;
  change: Change | null;
  /** One per label, with a comparison. */
  changes: (Change | null)[] | null;
  comparedDays: number | null;
  /** The last period is still running. */
  partial: boolean;
  /** Scatter only: the second measure and the first, for each row. */
  points: [number, number][];
  against: { label: string; format: ValueFormat } | null;
  /** Maps only. */
  map: MapData | null;
  rowsUsed: number;
  rowsRead: number;
  range: { from: string; to: string } | null;
  notices: Notice[];
}

const BLANK = "(blank)";
const MAX_LABELS = 100_000;
const nums = (f: Field, rows: readonly number[]): number[] => rows.flatMap((i) => (typeof f.values[i] === "number" ? [f.values[i]] : []));

/** One number for a set of rows. `scope` is the wider set that decides which day is the latest. */
function measureOf(v: Pick<Resolved, "measure" | "agg" | "date">, table: Table, rows: readonly number[], scope: readonly number[] = rows): number | null {
  const { measure: f, agg, date } = v;
  if (agg === "rows" || !f) return rows.length;
  if (agg === "distinct") return new Set(rows.map((i) => f.values[i]).filter((x) => x !== null)).size;
  if (agg === "ratio") {
    const [a, b] = f.of!.map((n) => table.fields.find((x) => x.name === n)!) as [Field, Field];
    const both = rows.filter((i) => a.values[i] !== null && b.values[i] !== null);
    const under = add(nums(b, both));
    return under === 0 ? null : ((f.scale ?? 1) * add(nums(a, both))) / under;
  }
  let use = rows;
  if (agg === "latest" && date) {
    let last = "";
    for (const i of scope) if (f.values[i] !== null && typeof date.values[i] === "string" && (date.values[i] as string) > last) last = date.values[i] as string;
    use = rows.filter((i) => date.values[i] === last);
  }
  const values = nums(f, use);
  if (!values.length) return null;
  if (agg === "average") return add(values) / values.length;
  if (agg === "min" || agg === "max") return values.reduce((m, x) => (agg === "min" ? Math.min(m, x) : Math.max(m, x)));
  return round(add(values), f.decimals);
}

const before = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const keyOf = (f: Field, i: number): string => (f.values[i] === null ? BLANK : String(f.values[i]));

function group(f: Field, rows: readonly number[], key: (i: number) => string = (i) => keyOf(f, i)): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const i of rows) {
    const k = key(i);
    const g = out.get(k);
    if (g) g.push(i);
    else out.set(k, [i]);
  }
  return out;
}

/** Groups in reading order, the smallest folded into "Other" past the limit. Every row stays in one of them. */
function ordered(v: Resolved, table: Table, f: Field, rows: readonly number[], limit: number): { name: string; rows: number[] }[] {
  const all = [...group(f, rows)].map(([name, mine]) => ({ name, rows: mine, size: measureOf(v, table, mine, rows) ?? -Infinity }));
  if (f.order) return all.sort((a, b) => rank(f.order!, a.name) - rank(f.order!, b.name) || before(a.name, b.name));
  if (f.role !== "none") return all.sort((a, b) => (a.name === BLANK ? 1 : b.name === BLANK ? -1 : Number(a.name) - Number(b.name)));
  all.sort((a, b) => b.size - a.size || before(a.name, b.name));
  if (all.length <= limit) return all;
  // Folding one group into "Other" would hide its name and save nothing.
  const rest = all.slice(limit - 1);
  return [...all.slice(0, limit - 1), { name: `Other (${rest.length})`, rows: rest.flatMap((g) => g.rows) }];
}
const rank = (order: string[], name: string): number => (order.indexOf(name) + 1 || order.length + 1);

/** Days both periods can be judged on: recorded in each, and over. A hole in the data must not look like a fall. */
function matched(v: Resolved, table: Table): { now: number[]; was: number[]; days: number } | null {
  if (!v.before || !v.range || !v.date) return null;
  const date = v.date;
  const recorded = new Set(date.values);
  const shift = v.range.days;
  const ok = new Set(periods(v.range.from, v.range.to, "day").filter((d) => d !== v.asOf && recorded.has(d) && recorded.has(addDays(d, -shift))));
  return {
    days: ok.size,
    now: v.rows.filter((i) => ok.has(date.values[i] as string)),
    was: v.before.filter((i) => ok.has(addDays(date.values[i] as string, shift))),
  };
}

export function changeOf(now: number | null, was: number | null): Change | null {
  return now === null || was === null ? null : { now, before: was, ratio: was === 0 ? null : (now - was) / Math.abs(was) };
}

/** Does the arithmetic for a view the validator has passed. */
export function compute(v: Resolved, table: Table): ChartData {
  const notices: Notice[] = [];
  const name = v.measure ? v.measure.label : "Rows";
  const spoken = v.agg === "distinct" ? `Number of ${name.toLowerCase()}` : v.agg === "average" ? `Average ${name.replace(/^(average|avg|mean) /i, "").toLowerCase()}` : v.agg === "min" ? `Lowest ${name.toLowerCase()}` : v.agg === "max" ? `Highest ${name.toLowerCase()}` : name;
  const value = (rows: readonly number[], scope?: readonly number[]): number | null => measureOf(v, table, rows, scope);
  const pair = matched(v, table);
  const isTime = v.by?.kind === "date" && v.grain !== null;
  const undated = isTime ? v.rows.filter((i) => v.by!.values[i] === null) : [];
  const used = undated.length ? v.rows.filter((i) => v.by!.values[i] !== null) : v.rows;
  if (undated.length) notices.push({ code: "no-date", level: "warn", message: `${undated.length} row${undated.length > 1 ? "s have" : " has"} no date and ${undated.length > 1 ? "are" : "is"} left out.`, lines: undated.slice(0, 5).map((i) => table.lines[i]!) });

  const out: ChartData = {
    chart: v.chart, title: v.title ?? spoken, measure: spoken, agg: v.agg, by: v.by?.label ?? null, split: v.split?.label ?? null, format: v.format, grain: isTime ? v.grain : null,
    labels: [], dates: null, series: [], stacked: v.stacked, share: v.share, total: value(used),
    change: pair ? changeOf(value(pair.now), value(pair.was)) : null, changes: null, comparedDays: pair?.days ?? null,
    partial: false, points: [], against: null, map: null, rowsUsed: used.length, rowsRead: table.size, range: v.range ? { from: v.range.from, to: v.range.to } : null, notices,
  };

  if (v.chart === "scatter") {
    out.points = used.flatMap((i) => (typeof v.measure!.values[i] === "number" && typeof v.against!.values[i] === "number" ? [[v.against!.values[i], v.measure!.values[i]] as [number, number]] : [])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    out.against = { label: v.against!.label, format: v.against!.format };
    if (!v.title) out.title = `${name} against ${v.against!.label.toLowerCase()}`;
    return out;
  }
  if (v.chart === "map" && !v.by) {
    const at = coordinates(table)!;
    const found = spotsOf(at, used);
    const size = new Map(found.map((s) => [s, value(s.rows, used) ?? 0]));
    const spots = found.sort((a, b) => size.get(b)! - size.get(a)! || before(a.name, b.name) || a.lat - b.lat || a.lon - b.lon);
    const placed = spots.flatMap((s) => s.rows);
    const lost = used.length - placed.length;
    if (lost) notices.push({ code: "no-place", level: "warn", message: `${lost} row${lost > 1 ? "s have" : " has"} no latitude and longitude and ${lost > 1 ? "are" : "is"} left out.` });
    const values = spots.map((s) => value(s.rows, placed));
    if (!v.title) out.title = v.measure ? `${spoken} by place` : "Where they are";
    return { ...out, by: "Place", labels: spots.map((s) => s.name || `${s.lat}, ${s.lon}`), series: [{ name: spoken, values }], total: value(placed), rowsUsed: placed.length, map: { area: areaFor(spots), codes: null, spots: spots.map(({ lat, lon }) => ({ lat, lon })) } };
  }
  if (v.chart === "histogram") return Object.assign(out, spreadOf(v, used, name), v.title ? { title: v.title } : {});
  if (v.chart === "combo") {
    // The same points for both, so the bars decide the order and the line follows it.
    const [bars, line] = [v.measure!, v.against!].map((f, i) => compute({ ...v, chart: "bar", measure: f, agg: i ? defaultAgg(f) : v.agg, before: null, limit: MAX_LABELS }, table)) as [ChartData, ChartData];
    const place = new Map(line.labels.map((l, i) => [l, i]));
    const keep = isTime ? bars.labels.length : Math.min(v.limit, bars.labels.length);
    if (keep < bars.labels.length) notices.push({ code: "cut", level: "warn", message: `Shows the largest ${keep} of ${bars.labels.length}; the total covers them all.` });
    notices.push(...bars.notices);
    return { ...bars, chart: "combo", title: v.title ?? `${bars.measure} and ${line.measure.toLowerCase()} by ${isTime ? v.grain : v.by!.label.toLowerCase()}`, labels: bars.labels.slice(0, keep), series: [{ name: bars.measure, values: bars.series[0]!.values.slice(0, keep) }, { name: line.measure, line: true, values: bars.labels.slice(0, keep).map((l) => line.series[0]!.values[place.get(l)!] ?? null) }], notices };
  }
  if (!v.by) {
    if (v.date && used.length) Object.assign(out, trend(v, table));
    return out;
  }
  if (!v.title) out.title = `${v.share ? `Share of ${spoken.toLowerCase()}` : spoken} by ${isTime ? v.grain : v.by.label.toLowerCase()}`;

  if (isTime) {
    const time = timeline(v, table, used, notices);
    out.labels = time.starts.map((s) => periodLabel(s, v.grain!));
    out.dates = time.starts;
    out.partial = time.partial;
    const draw = (rows: readonly number[]): (number | null)[] => {
      const by = group(v.by!, rows, (i) => startOf(v.by!.values[i] as string, v.grain!, v.by!.weekStart));
      return time.starts.map((s) => (time.recorded.has(s) ? value(by.get(s) ?? [], time.scope.get(s)) ?? (v.agg === "sum" ? 0 : null) : v.missing === "zero" && (v.agg === "sum" || v.agg === "rows") ? 0 : null));
    };
    if (v.split) {
      const parts = ordered(v, table, v.split, used, MAX_SERIES);
      folded(parts, v.split, notices);
      out.series = parts.map((g) => ({ name: g.name, values: draw(g.rows) }));
      if (!v.title) out.title += `, by ${v.split.label.toLowerCase()}`;
    } else out.series = [{ name: v.before ? "This period" : spoken, values: draw(used) }];
    if (v.before && v.range) {
      const shift = v.range.days;
      const by = group(v.by, v.before, (i) => startOf(addDays(v.by!.values[i] as string, shift), v.grain!, v.by!.weekStart));
      const there = new Set(v.by.values.map((d) => (typeof d === "string" ? startOf(addDays(d, shift), v.grain!, v.by!.weekStart) : "")));
      out.series.push({ name: "Previous", compare: true, values: time.starts.map((s) => (there.has(s) ? value(by.get(s) ?? []) ?? (v.agg === "sum" ? 0 : null) : null)) });
    }
    return out;
  }

  const bars = ordered(v, table, v.by, used, v.limit);
  folded(bars, v.by, notices);
  out.labels = bars.map((g) => g.name);
  const area = v.chart === "map" ? areaOf(v.by) : null;
  if (area) out.map = { area, codes: out.labels.map((l) => placeCode(area, l)), spots: null };
  if (v.split) {
    const parts = ordered(v, table, v.split, used, MAX_SERIES);
    folded(parts, v.split, notices);
    out.series = parts.map((p) => {
      const mine = new Set(p.rows);
      return { name: p.name, values: bars.map((b) => { const both = b.rows.filter((i) => mine.has(i)); return both.length ? value(both, used) : null; }) };
    });
    if (!v.title) out.title += ` and ${v.split.label.toLowerCase()}`;
  } else out.series = [{ name: spoken, values: bars.map((b) => value(b.rows, used)) }];
  if (pair) {
    const named = new Set(bars.filter((b) => !/^Other \(\d+\)$/.test(b.name)).map((b) => b.name));
    const part = (rows: number[], name: string): number[] => rows.filter((i) => { const k = keyOf(v.by!, i); return named.has(name) ? k === name : !named.has(k); });
    const zero = v.agg === "sum" || v.agg === "rows" ? 0 : null;
    out.changes = bars.map((b) => changeOf(value(part(pair.now, b.name), pair.now) ?? zero, value(part(pair.was, b.name), pair.was) ?? zero));
  }
  return out;
}

/** How many rows fall in each range of the measure. Ranges are round numbers, each holding its lower end. */
function spreadOf(v: Resolved, used: readonly number[], name: string): Partial<ChartData> {
  const f = v.measure!;
  const values = nums(f, used);
  const [low, high] = values.reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [Infinity, -Infinity]);
  const raw = (high - low) / Math.min(20, Math.max(5, Math.ceil(Math.sqrt(values.length)))) || 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const nice = ([1, 2, 5, 10].find((n) => n * pow >= raw * 0.999) ?? 10) * pow;
  const step = f.decimals === 0 ? Math.max(1, Math.round(nice)) : nice;
  // Counted in steps and not in sums of them, so 0.3 lands in the range that starts at 0.3.
  const slot = (x: number): number => Math.floor(Number((x / step).toFixed(9)));
  const first = values.length ? slot(low) : 0;
  const counts = Array.from({ length: values.length ? slot(high) - first + 1 : 0 }, () => 0);
  for (const x of values) counts[slot(x) - first]!++;
  const edge = (i: number): string => {
    const n = Number(((first + i) * step).toFixed(9));
    // Round ranges need no cents: $0 to $100.
    return typeof f.format === "object" && Number.isInteger(step) ? formatValue(n, f.format).replace(/\.00$/, "") : formatValue(n, f.format);
  };
  const single = f.decimals === 0 && step === 1;
  const missing = used.length - values.length;
  return {
    title: `How ${name.toLowerCase()} is spread`, measure: "Rows", agg: "rows", by: name, format: "number", total: values.length, change: null, comparedDays: null,
    labels: counts.map((_, i) => (single ? edge(i) : `${edge(i)} to ${edge(i + 1)}`)), series: [{ name: "Rows", values: counts }],
    ...(missing ? { notices: [{ code: "no-value", level: "info" as const, message: `${missing} row${missing > 1 ? "s have" : " has"} no ${name.toLowerCase()} and ${missing > 1 ? "are" : "is"} not counted.` }] } : {}),
  };
}

function folded(parts: { name: string }[], f: Field, notices: Notice[]): void {
  const last = parts[parts.length - 1]?.name ?? "";
  if (/^Other \(\d+\)$/.test(last) && !f.values.includes(last)) notices.push({ code: "folded", level: "info", message: `The smallest ${/\d+/.exec(last)![0]} of ${f.label.toLowerCase()} are added together as "${last}".` });
}

/** The line behind a single number. */
function trend(v: Resolved, table: Table): Partial<ChartData> {
  const line = compute({ ...v, chart: "line", by: v.date, before: null }, table);
  return { notices: line.notices, labels: line.labels, dates: line.dates, series: line.series, grain: line.grain, partial: line.partial };
}

interface Timeline {
  starts: string[];
  recorded: Set<string>;
  scope: Map<string, number[]>;
  partial: boolean;
}

function timeline(v: Resolved, table: Table, used: readonly number[], notices: Notice[]): Timeline {
  const [f, grain] = [v.by!, v.grain!];
  const start = (d: string): string => startOf(d, grain, f.weekStart);
  const mine = used.map((i) => f.values[i] as string);
  const first = v.range?.from ?? mine.reduce((m, d) => (d < m ? d : m));
  const last = v.range?.to ?? mine.reduce((m, d) => (d > m ? d : m));
  const starts = periods(start(first), start(last), grain);
  // A period other rows cover was recorded, even if nothing in it passes the filters.
  const recorded = new Set(f.values.flatMap((d) => (typeof d === "string" && d >= first && d <= last ? [start(d)] : [])));
  const scope = group(f, used, (i) => start(f.values[i] as string));
  const gaps = starts.filter((s) => !recorded.has(s));
  const isWeekend = (d: string): boolean => [0, 6].includes(weekday(d));
  // Only a table that never has a weekend skips them. One weekend missing among others is a hole.
  const weekends = grain === "day" && gaps.length > 0 && gaps.every(isWeekend) && !f.values.some((d) => typeof d === "string" && isWeekend(d));
  if (gaps.length && v.missing === "gap") {
    const shown = gaps.slice(0, 3).map((s) => periodLabel(s, grain)).join("; ");
    notices.push(
      weekends
        ? { code: "no-weekends", level: "info", message: `The table has no rows for ${gaps.length} weekend days; the line passes over them.` }
        : { code: "missing-periods", level: "warn", message: `No rows for ${gaps.length} ${grain}${gaps.length > 1 ? "s" : ""}: ${shown}${gaps.length > 3 ? "; and more" : ""}. Shown as a gap, not as zero.`, fix: 'If nothing happened then, use "missing": "zero".' },
    );
  }
  const kept = weekends && v.missing === "gap" ? starts.filter((s) => recorded.has(s)) : starts;
  const end = kept[kept.length - 1]!;
  const running = v.asOf !== null && v.asOf < next(end, grain) && v.asOf >= end;
  // Daily rows that stop mid-month make that month look like a fall.
  const cut = grain !== "day" && f.grain === "day" && addDays(next(end, grain), -1) > last;
  const late = grain !== "day" && f.grain === "day" && first > kept[0]! && kept.length > 1;
  if (cut && v.agg !== "average" && v.agg !== "ratio") notices.push({ code: "part-period", level: "info", message: `The rows stop on ${periodLabel(last, "day")}, so the last ${grain} is not complete.` });
  if (late && v.agg !== "average" && v.agg !== "ratio") notices.push({ code: "part-start", level: "warn", message: `The rows start on ${periodLabel(first, "day")}, so the first ${grain} is not complete and reads low.` });
  return { starts: kept, recorded, scope, partial: running || cut };
}
