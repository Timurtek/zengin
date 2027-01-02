import { groups, headlineOf, isContact, isGuess } from "./choose.js";
import type { ChartData } from "./compute.js";
import { build } from "./index.js";
import { defaultAgg, type BoardSpec, type ViewSpec } from "./spec.js";
import { areaOf, coordinates } from "./places.js";
import { addDays, daysBetween } from "./time.js";
import type { Field, Problem, Table, ValueFormat } from "./types.js";
import { percent } from "./words.js";

/** What a reader can change on a board. Everything else is the spec's. */
export interface BoardState {
  /** Null is every day there is. */
  range: BoardSpec["range"] | null;
  compare: boolean;
  where: Record<string, string[]>;
  /** The number the main chart shows, when the reader chose one of the tiles. */
  measure: string | null;
}

export interface BoardPart {
  view: ViewSpec;
  /** What it shows, also when there is nothing to show. */
  title: string;
  chart: ChartData | null;
  /** Why it is not drawn. Empty when it only has no rows. */
  problems: Problem[];
  /** The column its names filter the rest of the board by. */
  filter: string | null;
  picked: string[];
  /** The chart the tiles choose the number for. */
  main: boolean;
  /** A table's other columns: the numbers of the tiles, for the same names. */
  columns: { label: string; format: ValueFormat; values: (number | null)[]; total: number | null }[];
  /** A table's line per name, without the last point when its period is not over. Null for names added together. */
  trends: ((number | null)[] | null)[];
}

export interface BoardFilter {
  name: string;
  label: string;
  options: string[];
  picked: string[];
}

export interface BoardData {
  parts: BoardPart[];
  filters: BoardFilter[];
  /** The names in each column, commonest first, whatever is filtered: a name keeps its color by its place here. */
  order: Record<string, string[]>;
  /** What the main chart says, in words. Only what was computed, never a cause. */
  finding: string | null;
  /** The first and last day in the table. */
  days: { from: string; to: string } | null;
  rowsRead: number;
}

const isName = (f: Field | undefined): f is Field => f !== undefined && f.kind === "category";
const daysOf = (range: BoardState["range"]): number => (!range ? 0 : typeof range === "string" ? Number(/\d+/.exec(range)?.[0] ?? 0) : daysBetween(range.from, range.to) + 1);
const BLANK = "(blank)";

export function startState(spec: BoardSpec): BoardState {
  return { range: spec.range ?? null, compare: spec.compare !== undefined, where: Object.fromEntries(Object.entries(spec.where ?? {}).map(([k, v]) => [k, [v].flat()])), measure: null };
}

/** Two columns that say the same thing twice, such as a code and its name. */
function sameSplit(a: Field, b: Field): boolean {
  if (a.distinct !== b.distinct) return false;
  const [there, back] = [new Map<unknown, unknown>(), new Map<unknown, unknown>()];
  return a.values.every((v, i) => {
    const w = b.values[i];
    if (!there.has(v)) there.set(v, w);
    if (!back.has(w)) back.set(w, v);
    return there.get(v) === w && back.get(w) === v;
  });
}

/**
 * A board for a table nobody has described yet: its numbers, the first of them over time, and who it comes from.
 * A number whose name says nothing is used only when there is no better, and rows are counted before one is trusted.
 */
export function proposeViews(table: Table): ViewSpec[] {
  const date = table.fields.find((f) => f.kind === "date" && f.distinct > 1);
  // Months by number, or a company's own weeks: a line can follow them when there are no dates.
  const period = date ?? table.fields.find((f) => f.order && f.distinct > 2);
  const rank = (f: Field): number => headlineOf(f) + (f.kind === "money" ? 5 : 0) + (f.decimals > 0 ? 1 : 0);
  const filled = (f: Field): boolean => f.distinct > 0 && f.values.filter((v) => v !== null).length * 2 >= table.size;
  const added = table.fields.filter((f) => f.role === "additive" && filled(f)).sort((a, b) => rank(b) - rank(a));
  const known = added.filter((f) => !isGuess(table, f));
  const isLog = table.size > 20 && table.fields.some((f) => f.kind === "id" && f.distinct > table.size * 0.9);
  const sums = known.length ? known : isLog ? [] : added;
  // One row a day of who knows what: an average of it is true whatever it is, and a sum may not be.
  const unsure = !known.length && date !== undefined && date.distinct === table.size;
  const of = (f: Field): ViewSpec => ({ measure: f.name, ...(unsure ? { agg: "average" as const } : {}) });

  const leading = sums.slice(0, 4).map((f) => f.name);
  const ratios = table.fields.filter((f) => f.of && f.of.some((n) => leading.includes(n)));
  const ratio = ratios.sort((a, b) => b.of!.filter((n) => leading.includes(n)).length - a.of!.filter((n) => leading.includes(n)).length || Math.min(...a.of!.map((n) => leading.indexOf(n) + 5 * Number(!leading.includes(n)))) - Math.min(...b.of!.map((n) => leading.indexOf(n) + 5 * Number(!leading.includes(n)))))[0];
  const levels = date ? table.fields.filter((f) => f.role === "snapshot" && filled(f)) : [];
  const level = levels.find((f) => /end|clos|hand|available/i.test(f.name)) ?? levels[0];
  const extra = [ratio, level].filter((f): f is Field => f !== undefined);
  const tiles: ViewSpec[] = [...sums.slice(0, 4 - extra.length).map(of), ...extra.map((f) => ({ measure: f.name }))];

  const first: ViewSpec = sums[0] ? of(sums[0]) : level ? { measure: level.name } : {};
  const names: Field[] = [];
  const currencies = new Set(table.fields.map((f) => f.currencyField));
  const splits = table.fields.filter((f) => isName(f) && !isContact(f) && !currencies.has(f.name) && !f.order && filled(f) && f.distinct > 1);
  for (const f of splits.filter((x) => x.distinct <= 50).sort((a, b) => groups(b) - groups(a))) if (names.length < 2 && !names.some((n) => sameSplit(n, f))) names.push(f);
  if (!names.length) names.push(...splits.filter((f) => f.distinct <= 200).sort((a, b) => a.distinct - b.distinct).slice(0, 1));
  // States and countries go on a map, and the lists beside it show something else where there is something else.
  const where = splits.find((f) => f.distinct >= 8 && areaOf(f) !== null);
  if (where && names.includes(where) && splits.length > 2) {
    names.splice(names.indexOf(where), 1);
    const next = splits.filter((f) => f !== where && f.distinct <= 50 && !names.some((n) => sameSplit(n, f))).sort((a, b) => groups(b) - groups(a))[0];
    if (next) names.push(next);
  }
  const adds = !unsure && (!sums[0] ? !level : true);
  return [
    ...(tiles.length ? tiles : [{}]).map((v): ViewSpec => ({ chart: "stat", ...v })),
    ...(period ? [{ chart: adds ? "area" : "line", ...first, by: period.name } as ViewSpec] : []),
    ...names.map((f, i): ViewSpec => ({ chart: i ? "table" : "bar", ...first, by: f.name })),
    ...(where ? [{ chart: "map", ...first, by: where.name } as ViewSpec] : adds && coordinates(table) ? [{ chart: "map", ...first } as ViewSpec] : []),
  ];
}

/** Drops what the table no longer holds, so a filter from an old link, or from before a refresh, cannot empty the board. */
export function settle(state: BoardState, table: Table): BoardState {
  const where = Object.fromEntries(
    Object.entries(state.where).flatMap(([k, v]) => {
      const f = table.fields.find((x) => x.name === k);
      const held = f ? v.filter((x) => f.values.some((y) => y !== null && String(y) === x)) : [];
      return held.length ? [[k, held]] : [];
    }),
  );
  return { ...state, where, measure: table.fields.some((f) => f.name === state.measure) ? state.measure : null };
}

/**
 * Every view of a board, for what the reader has chosen. A view ignores the filter on its own column: the list you
 * picked from stays whole, with the pick marked, while everything else narrows to it.
 */
export function buildBoard(spec: BoardSpec, table: Table, wanted: BoardState = startState(spec), only?: string[]): BoardData {
  const state = settle(wanted, table);
  const field = (name?: string): Field | undefined => table.fields.find((f) => f.name === name);
  const views = spec.views?.length ? spec.views : proposeViews(table);
  const days = daysOf(state.range);

  const isTrend = (v: ViewSpec): boolean => (v.chart === undefined || v.chart === "auto" || v.chart === "line" || v.chart === "area") && (field(v.by)?.kind === "date" || field(v.by)?.order !== undefined) && !v.split;
  const mainAt = views.findIndex((v) => isTrend(v) && !v.title);
  const tile = state.measure ? views.find((v) => v.chart === "stat" && v.measure === state.measure) : undefined;

  const run = (view: ViewSpec, skip: string | null): { chart: ChartData | null; problems: Problem[] } => {
    const compares = state.compare && days > 0 && !view.split && !["combo", "histogram", "scatter"].includes(view.chart ?? "");
    // Two periods line up day by day, or in whole weeks.
    const grain = compares && isTrend(view) && field(view.by)?.kind === "date" && !view.grain && days % 7 !== 0 && field(view.by)?.grain === "day" ? { grain: "day" as const } : {};
    const { range: _, compare: __, where: ___, ...rest } = spec;
    const made = build({ ...rest, ...(state.range ? { range: state.range } : {}), ...(compares ? { compare: "previous-period" as const } : {}), where: Object.fromEntries(Object.entries(state.where).filter(([k]) => k !== skip)), views: [{ ...view, ...grain }] }, table);
    return { chart: made.charts[0] ?? null, problems: made.problems.filter((p) => p.level === "error" && p.code !== "no-rows") };
  };

  const date = table.fields.find((f) => f.kind === "date" && f.distinct > 1);
  const beside = (view: ViewSpec, chart: ChartData, by: string): Pick<BoardPart, "columns" | "trends"> => {
    const measure = view.measure ? { measure: view.measure } : {};
    const others = views.filter((v, i) => v.chart === "stat" && v.measure && v.measure !== view.measure && views.findIndex((o) => o.chart === "stat" && o.measure === v.measure) === i).slice(0, 2);
    return {
      columns: others.flatMap((v) => {
        // Only names with a row of their own can be looked up. What was added together here was added up differently there.
        const d = run({ chart: "table", measure: v.measure!, ...(v.agg ? { agg: v.agg } : {}), by, limit: 50 }, by).chart;
        return d ? [{ label: d.measure, format: d.format, total: d.total, values: chart.labels.map((l) => d.series[0]!.values[d.labels.indexOf(l)] ?? null) }] : [];
      }),
      trends: chart.labels.map((l, i) => {
        if (!date || i >= 12 || !field(by)!.values.some((v) => String(v) === l)) return null;
        const { compare: _, range: __, where: ___, ...rest } = spec;
        const line = build({ ...rest, ...(state.range ? { range: state.range } : {}), where: { ...Object.fromEntries(Object.entries(state.where).filter(([k]) => k !== by)), [by]: l }, views: [{ chart: "line", ...measure, ...(view.agg ? { agg: view.agg } : {}), by: date.name }] }, table).charts[0];
        return line ? line.series[0]!.values.slice(0, line.partial ? -1 : undefined) : null;
      }),
    };
  };

  const parts = views.map((given, i): BoardPart => {
    const main = i === mainAt;
    let view = given;
    if (main && tile) {
      const { agg: _, ...base } = given;
      // A fill says how much there is in total, which a rate does not have.
      const adds = ["sum", "rows"].includes(tile.agg ?? defaultAgg(field(tile.measure) ?? null));
      view = { ...base, measure: tile.measure!, ...(tile.agg ? { agg: tile.agg } : {}), chart: adds ? (given.chart ?? "area") : "line" };
    }
    const filter = isName(field(view.by)) && !view.split && ["bar", "donut", "map", "table"].includes(view.chart ?? "") ? view.by! : null;
    const made = run(view, filter);
    const [what, by] = [field(view.measure)?.label ?? "Rows", field(view.by)?.label.toLowerCase()];
    return { view, title: made.chart?.title ?? view.title ?? (by ? `${what} by ${by}` : what), ...made, filter, picked: filter ? (state.where[filter] ?? []) : [], main, ...(made.chart?.chart === "table" && filter ? beside(view, made.chart, filter) : { columns: [], trends: [] }) };
  });

  const used = only ?? [...new Set(views.flatMap((v) => [v.by, v.split]).filter((n): n is string => isName(field(n))))];
  const filters = used.flatMap((name): BoardFilter[] => {
    const f = field(name);
    if (!f) return [];
    const options = [...new Set(f.values.filter((v) => v !== null).map(String))].sort((a, b) => (f.order ? f.order.indexOf(a) - f.order.indexOf(b) : a.localeCompare(b, "en", { numeric: true })));
    return [{ name, label: f.label, options, picked: state.where[name] ?? [] }];
  });

  const dates = table.fields.find((f) => f.kind === "date" && f.distinct > 0)?.values.filter((v): v is string => typeof v === "string") ?? [];
  const main = parts[mainAt];
  const moved = main?.chart ? say(main.chart, state, () => {
    const by = used.find((n) => isName(field(n)) && (state.where[n]?.length ?? 0) !== 1);
    return by ? run({ chart: "bar", ...(main.view.measure ? { measure: main.view.measure } : {}), ...(main.view.agg ? { agg: main.view.agg } : {}), by, limit: 50 }, null).chart : null;
  }) : null;
  const order = Object.fromEntries(
    used.map((name) => {
      const n = new Map<string, number>();
      for (const v of field(name)?.values ?? []) if (v !== null) n.set(String(v), (n.get(String(v)) ?? 0) + 1);
      return [name, [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([v]) => v)];
    }),
  );
  return { parts, filters, order, finding: moved, days: dates.length ? { from: dates.reduce((m, d) => (d < m ? d : m)), to: dates.reduce((m, d) => (d > m ? d : m)) } : null, rowsRead: table.size };
}

/** "Gift Box revenue is up 29.4%, mostly from subscriptions". */
function say(d: ChartData, state: BoardState, groups: () => ChartData | null): string {
  const chosen = Object.values(state.where).filter((v) => v.length === 1).map((v) => v[0]!);
  const lower = /^[A-Z]{2}/.test(d.measure) ? d.measure : d.measure.charAt(0).toLowerCase() + d.measure.slice(1);
  const name = chosen.length === 1 ? `${chosen[0]} ${lower}` : d.measure;
  const ratio = d.change?.ratio;
  if (ratio === undefined || ratio === null) return name;
  const are = /[^s]s$/i.test(d.measure) ? "are" : "is";
  if (Math.abs(ratio) < 0.02) return `${name} ${are} holding steady`;
  const head = `${name} ${are} ${ratio > 0 ? "up" : "down"} ${percent(ratio)}`;
  if (d.agg !== "sum" && d.agg !== "rows") return head;
  const by = groups();
  const gaps = (by?.changes ?? []).map((c, i) => ({ name: by!.labels[i]!, by: c ? c.now - c.before : 0 })).filter((g) => g.name !== BLANK && !/^Other \(\d+\)$/.test(g.name)).sort((a, b) => (ratio > 0 ? b.by - a.by : a.by - b.by));
  const whole = d.change!.now - d.change!.before;
  const part = gaps[0] ? gaps[0].by / whole : 0;
  return gaps.length < 2 || part < 0.3 ? head : `${head}, ${part > 0.5 ? "mostly from" : "led by"} ${gaps[0]!.name}`;
}

/** The choices that differ from where the board starts, as the end of a web address. */
export function toQuery(state: BoardState, spec: BoardSpec): string {
  const start = startState(spec);
  const q = new URLSearchParams();
  const range = (r: BoardState["range"]): string => (!r ? "all" : typeof r === "string" ? r : `${r.from}..${r.to}`);
  if (range(state.range) !== range(start.range)) q.set("range", range(state.range));
  if (state.compare !== start.compare) q.set("compare", state.compare ? "1" : "0");
  if (state.measure) q.set("measure", state.measure);
  for (const k of new Set([...Object.keys(start.where), ...Object.keys(state.where)])) {
    const [a, b] = [start.where[k] ?? [], state.where[k] ?? []];
    if (a.length === b.length && a.every((v) => b.includes(v))) continue;
    for (const v of b.length ? b : [""]) q.append(`where.${k}`, v);
  }
  return q.toString();
}

/** The other way. Anything malformed is passed over: an address is typed, cut short and shared. */
export function fromQuery(query: string, spec: BoardSpec): BoardState {
  const q = new URLSearchParams(query);
  const state = startState(spec);
  const range = q.get("range") ?? "";
  const two = /^(\d{4}-\d\d-\d\d)\.\.(\d{4}-\d\d-\d\d)$/.exec(range);
  const isDay = (d: string): boolean => !Number.isNaN(Date.parse(d)) && addDays(d, 0) === d;
  if (range === "all") state.range = null;
  else if (/^last-[1-9]\d{0,3}-days$/.test(range)) state.range = range;
  else if (two && isDay(two[1]!) && isDay(two[2]!) && two[1]! <= two[2]!) state.range = { from: two[1]!, to: two[2]! };
  if (q.has("compare")) state.compare = q.get("compare") === "1";
  state.measure = q.get("measure");
  for (const key of new Set(q.keys())) if (key.startsWith("where.")) state.where[key.slice(6)] = q.getAll(key).filter(Boolean);
  return state;
}

/** Whether an address parameter is a board's, so a page's own are left alone. */
export const isBoardParam = (key: string): boolean => ["range", "compare", "measure"].includes(key) || key.startsWith("where.");

/** A view's numbers as CSV, for a spreadsheet. */
export function toCsv(d: ChartData): string {
  // A cell that starts like a formula would be run by the spreadsheet that opens it.
  const cell = (v: string | number | null): string => {
    if (v === null) return "";
    if (typeof v === "number") return String(v);
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const rows: (string | number | null)[][] =
    d.chart === "scatter"
      ? [[d.against!.label, d.measure], ...d.points]
      : [[d.grain ?? d.by ?? "", ...d.series.map((s) => s.name)], ...d.labels.map((l, i) => [d.dates?.[i] ?? l, ...d.series.map((s) => s.values[i] ?? null)])];
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
