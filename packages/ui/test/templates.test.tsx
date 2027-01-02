/** The two analytics templates: their sample data holds together, and the board shows its sums. */
import { buildBoard, readTable, startState } from "@zenginui/data";
import { describe, expect, it } from "vitest";
import { COLUMNS as MARKETING_COLUMNS, spec as marketing } from "../../../examples/marketing-report/src/data";
import { sampleRows as campaigns } from "../../../examples/marketing-report/src/sample";
import { COLUMNS as SAAS_COLUMNS, spec as saas } from "../../../examples/saas-metrics/src/data";
import { sampleRows as plans } from "../../../examples/saas-metrics/src/sample";

const today = new Date(2026, 11, 31);
const sum = (ns: number[]): number => ns.reduce((a, b) => a + b, 0);
const board = (rows: Record<string, unknown>[], spec: typeof saas) => buildBoard(spec, readTable(rows, { fields: spec.fields! }), startState(spec));
const tile = (b: ReturnType<typeof board>, measure: string) => b.parts.find((p) => p.view.chart === "stat" && p.view.measure === measure)!.chart!.total;

describe.each([
  ["marketing-report", campaigns, marketing, MARKETING_COLUMNS],
  ["saas-metrics", plans, saas, SAAS_COLUMNS],
] as const)("%s", (_, sample, spec, columns) => {
  const rows = sample(today);

  it("is the same on every load, and ends yesterday", () => {
    expect(sample(today)).toEqual(rows);
    expect(rows.at(-1)!.date).toBe("2026-12-30");
  });
  it("draws every view, with nothing left for the reader to puzzle over", () => {
    const table = readTable(rows, { fields: spec.fields! });
    expect(table.notices.filter((n) => n.level === "warn")).toEqual([]);
    const b = buildBoard(spec, table, startState(spec));
    expect(b.parts.flatMap((p) => p.problems)).toEqual([]);
    expect(b.parts.every((p) => p.chart)).toBe(true);
    expect(new Set(b.parts.filter((p) => p.view.chart !== "stat").map((p) => p.title)).size).toBe(b.parts.filter((p) => p.view.chart !== "stat").length);
  });
  it("asks an opened file only for columns the sample has", () => {
    for (const c of columns) expect(Object.keys(rows[0]!)).toContain(c);
  });
});

it("works the marketing ratios out from totals", () => {
  const rows = campaigns(today).filter((r) => r.date >= "2026-12-01");
  const b = board(campaigns(today), marketing);
  const [revenue, spend, sales] = [sum(rows.map((r) => r.revenue)), sum(rows.map((r) => r.spend)), sum(rows.map((r) => r.conversions))];
  expect(tile(b, "revenue")).toBeCloseTo(revenue, 2);
  expect(tile(b, "return_on_spend")).toBeCloseTo(revenue / spend, 8);
  expect(tile(b, "cost_per_sale")).toBeCloseTo(spend / sales, 8);
});

it("adds up what was lost, and takes the last day of what there is", () => {
  const all = plans(today);
  const rows = all.filter((r) => r.date >= "2026-10-02");
  const on = (date: string) => all.filter((r) => r.date === date);
  const b = board(all, saas);
  expect(tile(b, "churned_mrr")).toBe(sum(rows.map((r) => r.churned_mrr)));
  expect(tile(b, "mrr")).toBe(sum(on("2026-12-30").map((r) => r.mrr)));
  // The day before the range, plus what was won, minus what was lost.
  expect(tile(b, "mrr")).toBe(sum(on("2026-10-01").map((r) => r.mrr)) + sum(rows.map((r) => r.new_mrr - r.churned_mrr)));
});
