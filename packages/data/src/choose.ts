import { resolveView, type BoardSpec, type Chart, type ViewSpec } from "./spec.js";
import { areaOf, coordinates } from "./places.js";
import { GRAINS, startOf } from "./time.js";
import type { Field, Table } from "./types.js";

export interface Suggestion {
  view: ViewSpec & { chart: Chart };
  /** 0 to 1. Fixed rules, so the same table always ranks the same way. */
  score: number;
  reasons: string[];
}

/** Nothing in its name said what it is: adding it up is a guess. */
export const isGuess = (table: Table, f: Field): boolean => table.notices.some((n) => n.code === "role-guess" && n.column === f.name);

/** How likely a table is to be about this number: what came in, before what was taken off it. */
export const headlineOf = (f: Field): number => {
  const s = f.name.replace(/[_-]/g, " ");
  return (/revenue|sales|amount|income|total|gmv|value|gross/i.test(s) ? 8 : 0) - (/\b(tax|fees?|discount|refunds?|costs?|waived|unpaid|budget|damaged|returns)\b/i.test(s) ? 10 : 0);
};

/** Which number the table is most likely about: money that adds up, then counts, then levels, then rates. */
function mainMeasure(table: Table): Field | null {
  const weight = (f: Field): number => {
    if (f.role === "none" || f.distinct === 0) return 0;
    const base = f.role === "additive" ? 30 : f.role === "snapshot" ? 20 : f.of ? 15 : 10;
    return base + headlineOf(f) + (isGuess(table, f) ? -12 : 0) + (f.kind === "money" ? 5 : 0);
  };
  return table.fields.reduce<Field | null>((best, f) => (weight(f) > (best ? weight(best) : 0) ? f : best), null);
}

/** Emails and phone numbers: a way to reach a person. Charted only when asked for by name. */
export const isContact = (f: Field): boolean => {
  const words = f.values.filter((v): v is string => typeof v === "string");
  const like = words.filter((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || (/^\+?[\d\s().-]{9,20}$/.test(v) && !/^\d{4}-\d\d/.test(v))).length;
  return f.kind === "category" && words.length > 0 && like * 2 > words.length;
};

/** How well a column of words divides the rows: a handful of groups reads best. */
export const groups = (f: Field): number => (isContact(f) || f.kind !== "category" || f.distinct < 2 || f.distinct > 50 ? 0 : f.distinct <= 7 ? 1 : f.distinct <= 12 ? 0.9 : f.distinct <= 25 ? 0.7 : 0.4);

/**
 * Charts that fit, best first, each with its reasons. Anything given is kept and only the rest is chosen.
 * Every suggestion has already passed the validator.
 */
export function recommend(table: Table, want: ViewSpec = {}, spec: BoardSpec = {}): Suggestion[] {
  const field = (name?: string): Field | undefined => table.fields.find((f) => f.name === name);
  const measure = want.measure !== undefined ? field(want.measure) : want.agg === "rows" ? undefined : (mainMeasure(table) ?? undefined);
  const date = table.fields.find((f) => f.kind === "date" && f.distinct > 1);
  const best = [...table.fields].map((f, i) => ({ f, i, g: groups(f) })).filter((x) => x.g > 0).sort((a, b) => b.g - a.g || a.i - b.i)[0]?.f;
  const bys: (Field | undefined)[] = want.by !== undefined ? [field(want.by)] : want.split !== undefined ? [date ?? best] : [date, best, table.fields.find((f) => f !== best && areaOf(f) !== null)];
  const found: Suggestion[] = [];
  const put = (chart: Chart, score: number, reasons: string[], by?: Field, more: ViewSpec = {}): void => {
    const view = { ...want, ...(measure ? { measure: measure.name } : {}), ...(by ? { by: by.name } : {}), ...more, chart };
    if (!resolveView(view, spec, table).problems.some((p) => p.level === "error")) found.push({ view, score, reasons });
  };
  const what = measure ? measure.label.toLowerCase() : "rows";

  for (const by of bys) {
    if (!by) continue;
    const given = want.by !== undefined ? 0.02 : 0;
    if (by.kind === "date") {
      // Four yearly totals are four things to compare; a curve through them invents what lies between.
      const step = want.grain && by.grain && GRAINS.indexOf(want.grain) >= GRAINS.indexOf(by.grain) ? want.grain : by.grain;
      const points = new Set(by.values.flatMap((v) => (typeof v === "string" ? [step ? startOf(v, step, by.weekStart) : v] : []))).size;
      if (points <= 6 && !want.split) put("bar", 0.97 + given, [`Only ${points} periods: bars compare them one by one`], by);
      if (want.share) put("area", 0.96 + given, ["Shares of 100% over time show how the mix changes"], by);
      put("line", 0.95 + given, [`${by.label} is a date, and a line shows change over time`], by);
      if (!want.split) put("area", 0.85 + given, ["A fill suits one amount that adds up"], by);
      if (points > 6 || want.split) put("bar", points <= 12 ? 0.8 : 0.45, [points <= 12 ? "Few enough periods to compare one by one" : "Many bars read worse than a line"], by);
    } else if (by.order || (by.role !== "none" && by.distinct > 7)) {
      put("line", 0.88 + given, [`${by.label} has an order of its own`], by);
      put("bar", 0.9 + given, [`Bars compare ${what} at each ${by.label.toLowerCase()}`], by);
    } else {
      // Past a dozen places the pattern across them says more than a list that ends in "Other".
      if (!want.split && areaOf(by)) put("map", (by.distinct > 12 ? 0.7 : 0.45) + given, [`${by.label} holds places, and a map shows where there is more`], by);
      put("bar", 0.9 * (groups(by) || 0.5) + given, [`${by.label} is a set of names, and bars compare them from largest to smallest`, ...(by.distinct > 10 ? [`The smallest of its ${by.distinct} values become "Other"`] : [])], by);
      if (by.distinct <= 5 && !want.split) put("donut", 0.5, ["Few parts of one whole; bars compare them more exactly"], by);
    }
    put("table", 0.3, ["Exact values"], by);
  }
  const numbers = table.fields.filter((f) => f.role !== "none" && f.distinct > 4);
  const other = want.against !== undefined ? field(want.against) : numbers.find((f) => f !== measure);
  if (measure && other && want.by === undefined && table.size >= 8) put("scatter", want.against !== undefined ? 0.99 : 0.35, [`Each row has both ${what} and ${other.label.toLowerCase()}`], undefined, { against: other.name });
  if (want.by === undefined && want.split === undefined && coordinates(table)) put("map", 0.42, ["Each row has a latitude and a longitude"]);
  if (measure && want.by === undefined && want.split === undefined && want.agg === undefined && table.size >= 20 && measure.distinct > 8) put("histogram", 0.25, [`Shows whether ${what} is mostly small, mostly large or even`]);
  if (want.by === undefined) put("stat", date || best ? 0.4 : 0.9, [date || best ? "One number, when the total is the point" : "There is nothing to break the number down by"]);
  return found.sort((a, b) => b.score - a.score);
}
