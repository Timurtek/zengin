import { recommend } from "./choose.js";
import { compute, type ChartData } from "./compute.js";
import { checkShape, resolveView, type BoardSpec, type Chart, type Resolved, type ViewSpec } from "./spec.js";
import type { Problem, Table } from "./types.js";

export { buildBoard, fromQuery, isBoardParam, proposeViews, settle, startState, toCsv, toQuery, type BoardData, type BoardFilter, type BoardPart, type BoardState } from "./board.js";
export { recommend, type Suggestion } from "./choose.js";
export { compute, type Change, type ChartData, type Series } from "./compute.js";
export { areaOf, coordinates, placeCode, type Area } from "./places.js";
export { parseCsv } from "./csv.js";
export { readTable, type ReadOptions } from "./read.js";
export { crowdingRest, formatValue, headline, mapData, percent } from "./words.js";
export { AGGS, CHARTS, MAX_SERIES, type Agg, type BoardSpec, type Chart, type ViewSpec } from "./spec.js";
export { DataError, type Field, type FieldSpec, type Grain, type Kind, type Notice, type Problem, type Role, type Table, type ValueFormat } from "./types.js";

export interface Checked {
  ok: boolean;
  problems: Problem[];
  /** One per view in the spec, with "auto" settled; null where it was refused. */
  views: (Resolved | null)[];
}

/** Checks a spec against the table it is for. Nothing is drawn or added up until this passes. */
export function validate(spec: BoardSpec, table: Table): Checked {
  const shape = checkShape(spec, table);
  if (shape.length) return { ok: false, problems: shape, views: [] };
  const problems: Problem[] = [];
  const views = (spec.views?.length ? spec.views : [{}]).map((view, i) => {
    const at = `views[${i}]`;
    let chart = view.chart ?? "auto";
    let full: ViewSpec = view;
    if (chart === "auto") {
      const first = recommend(table, view, spec)[0];
      if (first) full = first.view;
      // With no chart that fits, the plainest one says what is wrong.
      chart = (first?.view.chart ?? (view.by ? "bar" : "stat")) as Chart;
    }
    const r = resolveView({ ...full, chart }, spec, table, at);
    problems.push(...r.problems);
    return r.view;
  });
  return { ok: !problems.some((p) => p.level === "error"), problems, views };
}

/** A spec and its table in, numbers ready to draw out. Throws nothing: look at `ok` and `problems`. */
export function build(spec: BoardSpec, table: Table): Checked & { charts: (ChartData | null)[] } {
  const checked = validate(spec, table);
  return { ...checked, charts: checked.views.map((v) => (v ? compute(v, table) : null)) };
}
