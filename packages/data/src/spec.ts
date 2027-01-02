import { GRAINS, addDays, daysBetween, periods, startOf } from "./time.js";
import { areaFor, areaOf, coordinates, inStates, placeCode, spotsOf, spread } from "./places.js";
import type { Field, FieldSpec, Grain, Problem, Table, ValueFormat } from "./types.js";

export const CHARTS = ["stat", "line", "area", "bar", "combo", "histogram", "donut", "scatter", "map", "table"] as const;
export type Chart = (typeof CHARTS)[number];
export const AGGS = ["sum", "average", "ratio", "latest", "min", "max", "rows", "distinct"] as const;
export type Agg = (typeof AGGS)[number];

/** One view, as a person or an agent writes it. Only names and fixed choices: no code, no formulas, no markup. */
export interface ViewSpec {
  chart?: Chart | "auto";
  /** The column to measure. Left out, rows are counted. */
  measure?: string;
  /** A second measure: the other axis of a scatter, or the line over the bars of a combo. */
  against?: string;
  by?: string;
  split?: string;
  agg?: Agg;
  grain?: Grain;
  /** How many categories to show before the rest become "Other". */
  limit?: number;
  stacked?: boolean;
  /** Stacked, with every bar or point filling 100%: how the mix changes, whatever the total does. */
  share?: boolean;
  baseline?: "zero" | "data";
  scale?: "linear" | "log";
  /** What a period with no rows is: a gap in the record, or a real zero. */
  missing?: "gap" | "zero";
  title?: string;
}

export interface BoardSpec {
  source?: string;
  /** The heading of the page. */
  title?: string;
  fields?: Record<string, FieldSpec>;
  /** "last-30-days", or two days. Left out, everything. */
  range?: string | { from: string; to: string };
  compare?: "previous-period";
  /** The day the data was taken, which is not over yet. */
  asOf?: string;
  where?: Record<string, string | readonly string[]>;
  /** Read-only, so that a spec written `as const` fits. */
  views?: readonly ViewSpec[];
}

export interface Resolved {
  chart: Chart;
  measure: Field | null;
  against: Field | null;
  agg: Agg;
  by: Field | null;
  split: Field | null;
  grain: Grain | null;
  limit: number;
  stacked: boolean;
  share: boolean;
  missing: "gap" | "zero";
  log: boolean;
  format: ValueFormat;
  title?: string;
  /** Rows in the range that pass the filters, and the same for the period before. */
  rows: number[];
  before: number[] | null;
  range: { from: string; to: string; days: number } | null;
  date: Field | null;
  asOf: string | null;
}

/** More lines than this and the colors, tested to five, run out. */
export const MAX_SERIES = 5;

const closest = (word: string, options: readonly string[]): string | undefined => {
  const plain = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const distance = (a: string, b: string): number => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const up = [i];
      for (let j = 1; j <= b.length; j++) up[j] = Math.min(row[j]! + 1, up[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = up;
    }
    return row[b.length]!;
  };
  const ranked = options.map((o) => ({ o, d: distance(plain(word), plain(o)) })).sort((a, b) => a.d - b.d);
  return ranked[0] && ranked[0].d <= Math.max(1, Math.floor(word.length / 3)) ? ranked[0].o : undefined;
};
const offer = (word: unknown, options: readonly string[]): string => {
  const near = typeof word === "string" ? closest(word, options) : undefined;
  return near ? `Did you mean "${near}"?` : `One of: ${options.join(", ")}.`;
};

const VIEW_KEYS: Record<keyof ViewSpec, readonly string[] | "column" | "number" | "boolean" | "text"> = {
  chart: ["auto", ...CHARTS], measure: "column", against: "column", by: "column", split: "column", agg: AGGS, grain: GRAINS, limit: "number", stacked: "boolean", share: "boolean", baseline: ["zero", "data"], scale: ["linear", "log"], missing: ["gap", "zero"], title: "text",
};
const BOARD_KEYS: (keyof BoardSpec)[] = ["source", "title", "fields", "range", "compare", "asOf", "where", "views"];
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && addDays(v, 0) === v;

/** Whether the spec is well formed: known settings, known choices, known columns. Meaning is checked after. */
export function checkShape(spec: unknown, table: Table): Problem[] {
  const out: Problem[] = [];
  const bad = (code: string, path: string, message: string, fix?: string): void => void out.push({ code, level: "error", path, message, ...(fix ? { fix } : {}) });
  if (!isObject(spec)) return [{ code: "bad-spec", level: "error", message: "The spec must be an object." }];
  const names = table.fields.map((f) => f.name);
  for (const k of Object.keys(spec)) if (!(BOARD_KEYS as string[]).includes(k)) bad("unknown-setting", k, `"${k}" is not a setting.`, offer(k, BOARD_KEYS));
  const { range, compare, asOf, where, views } = spec as Record<string, unknown>;
  const days = typeof range === "string" ? /^last-(\d{1,4})-days$/.exec(range) : null;
  if (range !== undefined && !(days && Number(days[1]) > 0) && !(isObject(range) && isDay(range["from"]) && isDay(range["to"]) && range["from"] <= range["to"])) bad("bad-range", "range", "The range is not one this format has.", '"last-30-days", or { "from": "2026-01-01", "to": "2026-03-31" }.');
  if (compare !== undefined && compare !== "previous-period") bad("bad-value", "compare", "compare can only be \"previous-period\".");
  if (compare !== undefined && range === undefined) bad("compare-needs-range", "compare", "A comparison needs a range, to know how long the period before is.", '"range": "last-30-days"');
  if (asOf !== undefined && !isDay(asOf)) bad("bad-value", "asOf", "asOf must be a day, such as \"2026-12-30\".");
  if (where !== undefined) {
    if (!isObject(where)) bad("bad-value", "where", "where must be an object of columns and values.");
    else
      for (const [k, v] of Object.entries(where)) {
        const f = table.fields.find((x) => x.name === k);
        if (!f) bad("unknown-column", `where.${k}`, `There is no column "${k}".`, offer(k, names));
        else if (!(Array.isArray(v) ? v : [v]).every((x) => typeof x === "string" && f.values.some((y) => String(y) === x))) bad("unknown-value", `where.${k}`, `"${k}" never holds ${(Array.isArray(v) ? v : [v]).map((x) => JSON.stringify(x)).join(" or ")}.`, offer(Array.isArray(v) ? v[0] : v, [...new Set(f.values.filter((y) => y !== null).map(String))].sort().slice(0, 20)));
      }
  }
  if ((spec as BoardSpec).title !== undefined && typeof (spec as BoardSpec).title !== "string") bad("bad-value", "title", "title must be text.");
  if (views !== undefined && !Array.isArray(views)) bad("bad-value", "views", "views must be a list.");
  for (const [i, view] of (Array.isArray(views) ? views : []).entries()) {
    const at = `views[${i}]`;
    if (!isObject(view)) {
      bad("bad-value", at, "A view must be an object.");
      continue;
    }
    for (const [k, v] of Object.entries(view)) {
      const rule = Object.hasOwn(VIEW_KEYS, k) ? VIEW_KEYS[k as keyof ViewSpec] : undefined;
      if (!rule) bad("unknown-setting", `${at}.${k}`, `"${k}" is not a setting of a view.`, offer(k, Object.keys(VIEW_KEYS)));
      else if (rule === "column") {
        if (typeof v !== "string" || !names.includes(v)) bad("unknown-column", `${at}.${k}`, `There is no column ${JSON.stringify(v)}.`, offer(v, names));
      } else if (rule === "number") {
        if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 50) bad("bad-value", `${at}.${k}`, `${k} must be a whole number from 1 to 50.`);
      } else if (rule === "boolean") {
        if (typeof v !== "boolean") bad("bad-value", `${at}.${k}`, `${k} must be true or false.`);
      } else if (rule === "text") {
        if (typeof v !== "string") bad("bad-value", `${at}.${k}`, `${k} must be text.`);
      } else if (!rule.includes(v as string)) bad("bad-value", `${at}.${k}`, `${k} cannot be ${JSON.stringify(v)}.`, offer(v, rule));
    }
  }
  return out;
}

/** The step between points that leaves a readable number of them, and never finer than the data. */
function pickGrain(date: Field, rows: number[], range: Resolved["range"]): Grain {
  const days = [...new Set(rows.map((i) => date.values[i]).filter((v): v is string => typeof v === "string"))].sort();
  const finest = date.grain ?? "day";
  if (!days.length) return finest;
  const [from, to] = range ? [range.from, range.to] : [days[0]!, days[days.length - 1]!];
  const span = daysBetween(from, to) + 1;
  let g = GRAINS.indexOf(span <= 100 ? "day" : span <= 400 ? "week" : span <= 2200 ? "month" : span <= 5500 ? "quarter" : "year");
  g = Math.max(g, GRAINS.indexOf(finest));
  // Sparse records: step up until at least half the periods hold something.
  for (; g < GRAINS.length - 1; g++) {
    const starts = new Set(days.map((d) => startOf(d, GRAINS[g]!, date.weekStart)));
    const all = periods(startOf(days[0]!, GRAINS[g]!, date.weekStart), startOf(days[days.length - 1]!, GRAINS[g]!, date.weekStart), GRAINS[g]!);
    if (starts.size * 2 >= all.length || starts.size < 4) break;
  }
  return GRAINS[g]!;
}

export const defaultAgg = (f: Field | null): Agg => (!f ? "rows" : f.of ? "ratio" : f.role === "additive" ? "sum" : f.role === "snapshot" ? "latest" : f.role === "average" ? "average" : "distinct");
const AGG_WORDS: Record<Agg, string> = { sum: "adding up", average: "averaging", ratio: "dividing", latest: "taking the latest of", min: "taking the lowest of", max: "taking the highest of", rows: "counting", distinct: "counting" };

/** Turns a well-formed view into something that can be computed, or says why it would mislead. */
export function resolveView(view: ViewSpec & { chart: Chart }, spec: BoardSpec, table: Table, at = "view"): { view: Resolved | null; problems: Problem[] } {
  const problems: Problem[] = [];
  const say = (level: Problem["level"], code: string, key: string, message: string, fix?: string): void => void problems.push({ code, level, message, path: key ? `${at}.${key}` : at, ...(fix ? { fix } : {}) });
  const field = (name?: string): Field | null => table.fields.find((f) => f.name === name) ?? null;
  const [measure, against, by, split] = [field(view.measure), field(view.against), field(view.by), field(view.split)];
  const chart = view.chart;

  const date = by?.kind === "date" ? by : split?.kind === "date" ? split : (table.fields.find((f) => f.kind === "date" && f.distinct > 0) ?? null);
  if (!date && (spec.range !== undefined || spec.asOf !== undefined)) say("error", "range-needs-date", "", "A range needs a column of dates, and this table has none.", "Leave out the range, or declare the date column in fields.");

  const keep = Object.entries(spec.where ?? {}).map(([k, v]) => ({ f: field(k)!, v: new Set(Array.isArray(v) ? v : [v]) }));
  const passes = (i: number): boolean => keep.every(({ f, v }) => v.has(String(f.values[i])));
  const all = Array.from({ length: table.size }, (_, i) => i);
  let range: Resolved["range"] = null;
  let rows = all.filter(passes);
  let before: number[] | null = null;
  if (spec.range !== undefined && date) {
    const last = date.values.reduce<string>((m, v) => (typeof v === "string" && v > m ? v : m), "");
    const end = typeof spec.range === "string" ? (spec.asOf ?? last) : spec.range.to;
    const days = typeof spec.range === "string" ? Number(/\d+/.exec(spec.range)![0]) : daysBetween(spec.range.from, spec.range.to) + 1;
    range = { from: addDays(end, 1 - days), to: end, days };
    const within = (a: string, b: string): number[] => rows.filter((i) => typeof date.values[i] === "string" && (date.values[i] as string) >= a && (date.values[i] as string) <= b);
    before = spec.compare ? within(addDays(range.from, -days), addDays(range.from, -1)) : null;
    rows = within(range.from, range.to);
  }
  if (!rows.length) say("error", "no-rows", "", "No rows are left after the range and the filters.");

  // What the measure allows.
  const unread = measure && table.notices.find((n) => n.column === measure.name && (n.code.startsWith("mixed") || n.code === "mostly-numbers"));
  // A column of amounts that could not be read was asked for as amounts: say so, do not count its values instead.
  const agg = view.agg ?? (unread && measure.role === "none" ? "sum" : defaultAgg(measure));
  const name = measure ? `"${measure.name}"` : "rows";
  const words = agg !== "rows" && agg !== "distinct";
  if (!measure && agg !== "rows") say("error", "no-measure", "agg", `${agg} needs a measure.`, "Name a column of numbers, or count rows.");
  if (measure && words && (measure.kind === "id" || measure.kind === "category" || measure.kind === "text" || measure.kind === "date")) {
    if (unread) say("error", unread.code === "mixed-currency" ? "mixed-currency" : "not-a-number", "measure", unread.message, unread.fix);
    else say("error", measure.kind === "id" ? "sum-of-id" : "not-a-number", "measure", measure.kind === "id" ? `${name} is an id; ${AGG_WORDS[agg]} ids means nothing.` : `${name} is not a number.`, '"agg": "distinct" counts how many different ones there are.');
  }
  const dated = measure && date && new Set(rows.map((i) => date.values[i])).size > 1;
  if (measure?.role === "average") {
    if (agg === "sum") say("error", "sum-of-average", "agg", `${name} is a rate, a price or a score, so adding it up means nothing.`, measure.of ? '"agg": "ratio"' : '"agg": "average", or chart the amounts it came from.');
    if (agg === "average" && measure.of) say("error", "average-of-ratio", "agg", `Averaging ${name} weighs a small row like a large one. ${measure.of[0]} and ${measure.of[1]} are both here.`, `Leave out agg: it is then ${measure.of[0]} ÷ ${measure.of[1]}.`);
    if (agg === "average" && !measure.of) say("warn", "average-of-rows", "agg", `This is the average of the rows in ${name}, each counted the same whatever its size.`, "If the table has the two amounts it came from, declare a ratio of them.");
  }
  if (agg === "ratio" && measure && !measure.of) say("error", "no-parts", "agg", `${name} is not known to be one column over another.`, `"fields": { "${measure.name}": { "kind": "ratio", "of": ["...", "..."] } }`);
  if ((agg === "min" || agg === "max" || agg === "latest") && measure?.kind === "ratio") say("error", "ratio-only", "agg", `${name} is worked out after grouping, so it can only be a ratio.`, "Leave out agg.");
  const weeks = agg === "latest" && !date ? table.fields.find((f) => f.order && f !== by && f !== split && new Set(rows.map((i) => f.values[i])).size > 1) : undefined;
  if (weeks) say("error", "level-repeats", "agg", `${name} is a level at a point in time, and the table repeats it for each "${weeks.name}". Adding those up counts the same thing many times.`, `Show one: "where": { "${weeks.name}": "${weeks.order![weeks.order!.length - 1]}" }, or "by": "${weeks.name}".`);
  else if (agg === "latest" && !date) say("warn", "no-date", "agg", `${name} is a level at a point in time and the table has no dates, so its rows are added up.`);

  const grain = date ? (view.grain ?? pickGrain(date, rows, range)) : null;
  if (view.grain && date?.grain && GRAINS.indexOf(view.grain) < GRAINS.indexOf(date.grain)) say("error", "finer-than-data", "grain", `The dates are by ${date.grain}, so there is nothing to show by ${view.grain}.`, `"grain": "${date.grain}"`);
  const mixesDays = by?.kind === "date" || split?.kind === "date" ? grain !== date?.grain : dated;
  if (measure?.role === "snapshot" && agg === "sum" && mixesDays) say("error", "sum-over-time", "agg", `${name} is a level, like a balance. Adding January's to February's counts the same thing twice.`, '"agg": "latest"');

  // Currencies.
  let format: ValueFormat = measure && agg !== "distinct" ? measure.format : "number";
  const moneyFields = measure?.of && agg === "ratio" ? measure.of.map((n) => field(n)) : [measure];
  for (const f of moneyFields) {
    if (!f?.currencyField || agg === "distinct") continue;
    const c = field(f.currencyField)!;
    const used = [...new Set([...rows, ...(before ?? [])].map((i) => c.values[i]).filter((v) => v !== null))].map((v) => String(v).toUpperCase()).sort();
    if (used.length > 1) say("error", "mixed-currency", "measure", `"${f.name}" is in ${used.join(" and ")}, which cannot share an axis or a total.`, `"where": { "${c.name}": "${used[0]}" }`);
    else if (used.length === 1 && (f === measure || f.name === measure?.of?.[0])) format = { currency: used[0]! };
  }

  // What the chart allows.
  const sums = agg === "sum" || agg === "rows" || (agg === "latest" && measure?.role === "snapshot");
  const needsBy = chart === "line" || chart === "area" || chart === "bar" || chart === "combo" || chart === "donut";
  if (needsBy && !by) say("error", "needs-by", "by", `A ${chart} needs a column to go by.`, '"chart": "stat" shows one number.');
  if (chart === "map") {
    const at = by ? null : coordinates(table);
    const area = by ? areaOf(by) : null;
    if (by && !area) say("error", "not-places", "by", `"${by.name}" does not hold US states or countries, so there is nowhere to put them on a map.`, '"chart": "bar"');
    if (by && area) {
      const seen = new Map<string, string>();
      for (const v of new Set(rows.map((i) => by.values[i]))) {
        const code = typeof v === "string" ? placeCode(area, v) : null;
        if (!code) continue;
        if (seen.has(code)) { say("error", "one-place-twice", "by", `"${by.name}" writes one place two ways, "${seen.get(code)}" and "${String(v)}", so neither would show its full amount.`, "Write each place one way."); break; }
        seen.set(code, String(v));
      }
    }
    if (!by && !at) say("error", "needs-places", "by", "A map needs a column of US states or countries, or a latitude and a longitude.", '"by": the column with the places.');
    if (at) {
      const spots = spotsOf(at, rows);
      if (!spots.length) say("error", "needs-places", "by", "No row has a place on the map.");
      else if (spread(spots) < (areaFor(spots) === "world" ? 8 : 2)) say("error", "too-close", "chart", "These places are all in one area, and on a map of the whole country they would sit on top of each other.", "Show them by a column of names, such as a district, as bars.");
      if (!sums) say("error", "dots-not-additive", "agg", `The size of a dot is an amount, and ${name} does not add up.`, "Count the rows, or use a measure that adds up.");
      if (measure && rows.some((i) => Number(measure.values[i]) < 0)) say("error", "negative-part", "measure", `${name} has negative values, and a dot cannot be smaller than nothing.`, '"chart": "bar"');
      const off = areaFor(spots) === "us-states" ? spots.filter((s) => !inStates(s.lat, s.lon)).length : 0;
      if (off) say("warn", "off-the-map", "", `${off} place${off > 1 ? "s are" : " is"} outside the fifty states and not on the map; the total counts ${off > 1 ? "them" : "it"}.`);
    }
    if (split) say("error", "map-and-split", "split", "A map shows one amount for each place, so it cannot be split as well.", "Leave out split, or use a view for each.");
  }
  if (chart === "scatter" && (!measure || !against || measure.role === "none" || against.role === "none")) say("error", "needs-two-measures", "against", "A scatter needs two columns of numbers: measure and against.");
  if (chart === "histogram" && (!measure || measure.role === "none" || measure.kind === "ratio")) say("error", "needs-numbers", "measure", "A histogram needs a column with a number on each row, to count how the rows spread.", "Name a column of numbers.");
  if (chart === "histogram" && (by || split)) say("error", "histogram-groups", by ? "by" : "split", "A histogram groups the rows by the size of the number itself.", "Leave out by and split.");
  if (chart === "combo") {
    const scale = (f: Field | null): string => (!f ? "rows" : typeof f.format === "object" ? f.format.currency : f.format);
    if (!measure || !against || against.role === "none") say("error", "needs-two-measures", "against", "A combo needs two columns of numbers: measure for the bars and against for the line.");
    else if (scale(measure) !== scale(against) || measure.currencyField !== against.currencyField) say("error", "two-scales", "against", `"${measure.name}" and "${against.name}" are in different units. With an axis each, where the line crosses the bars would mean nothing.`, "Use two views, one for each.");
    else if (split) say("error", "combo-and-split", "split", "A combo already shows two things, so it cannot be split as well.", "Leave out split.");
    else if (spec.compare) say("error", "compare-and-split", "against", "A view can show a second measure, or the period before, but not both.", "Use two views.");
  }
  if (by && by === split) say("error", "same-column", "split", `"${by.name}" cannot be both by and split.`);
  if ((chart === "line" || chart === "area") && by && by.kind !== "date" && !by.order && !isOrdered(by)) say("error", "unordered-line", "chart", `"${by.name}" has no order, so a line between its values shows a trend that is not there.`, '"chart": "bar"');
  for (const [key, f] of [["by", by], ["split", split]] as const) {
    if (f && f.kind !== "date" && f.role !== "none" && !isOrdered(f)) say("error", "by-number", key, `"${f.name}" holds ${f.distinct} different numbers, too many to group by.`, "Group by a column of names or dates.");
  }
  if ((chart === "bar" || chart === "area" || chart === "combo" || chart === "histogram") && view.baseline === "data") say("error", "baseline-not-zero", "baseline", `The length of a ${chart === "area" ? "fill" : "bar"} is its value, so it must start at zero.`, 'Leave out baseline, or use "chart": "line".');
  if ((chart === "bar" || chart === "area" || chart === "combo" || chart === "histogram") && view.scale === "log") say("error", "log-from-zero", "scale", `A log scale has no zero, so a ${chart === "area" ? "fill" : "bar"} on it has no true length.`, '"chart": "line"');
  const share = view.share === true;
  if (share && chart !== "bar" && chart !== "area") say("error", "share-chart", "share", `A ${chart} cannot show shares of 100%.`, '"chart": "area" over time, or "bar" for names.');
  else if (share && !split) say("error", "share-needs-split", "share", "Shares need a column to divide each total by.", '"split": the column whose parts add up to 100%.');
  const isStack = (view.stacked === true || share) && Boolean(split);
  if (isStack && !sums) say("error", "stack-not-additive", "stacked", `Stacking ${name} puts ${agg === "distinct" ? "counts that overlap" : "rates"} on top of each other, and the height would mean nothing.`, share ? "Leave out share." : '"stacked": false');
  if (chart === "donut" && !sums) say("error", "slice-not-additive", "chart", `Slices must add up to a whole, and ${name} does not.`, '"chart": "bar"');
  if ((chart === "donut" || isStack) && measure && rows.some((i) => Number(measure.values[i]) < 0)) say("error", "negative-part", chart === "donut" ? "chart" : "stacked", `${name} has negative values, which cannot be a part of a whole.`, chart === "donut" ? '"chart": "bar"' : share ? "Leave out share." : '"stacked": false');
  if (before && (chart === "line" || chart === "area") && grain !== "day" && !(grain === "week" && range!.days % 7 === 0)) say("error", "compare-grain", "grain", `Two periods of ${range!.days} days do not line up by ${grain}.`, '"grain": "day"');
  if (before && split) say("error", "compare-and-split", "split", "A view can show its groups, or the period before, but not both.", "Use two views.");
  if (spec.compare && before && !before.length) say("warn", "nothing-before", "", "There are no rows in the period before, so there is nothing to compare with.");
  if (view.limit && chart === "donut" && view.limit > MAX_SERIES) say("error", "too-many-slices", "limit", `A donut reads up to ${MAX_SERIES} slices.`, '"chart": "bar"');

  if (problems.some((p) => p.level === "error")) return { view: null, problems };
  // Day by day, adding up a level is the same as its latest value. The total under the chart is not: it would add the days.
  const shown: Agg = measure?.role === "snapshot" && agg === "sum" && dated ? "latest" : agg;
  const limit = view.limit ?? (chart === "donut" ? MAX_SERIES : chart === "table" ? 50 : 10);
  // Every place has room on a map: none becomes "Other".
  return {
    problems,
    view: { chart, measure, against, agg: shown, by, split, grain, limit: chart === "map" ? 100_000 : limit, stacked: isStack, share: share && isStack, missing: view.missing ?? "gap", log: view.scale === "log", format, ...(view.title ? { title: view.title } : {}), rows, before, range, date, asOf: spec.asOf ?? null },
  };
}

/** Few enough numbers to be steps: children per household, stars, hour of the day. */
export const isOrdered = (f: Field): boolean => Boolean(f.order) || (f.role !== "none" && f.decimals === 0 && f.distinct > 0 && f.distinct <= 31);
