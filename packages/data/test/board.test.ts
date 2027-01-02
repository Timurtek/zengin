import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildBoard, fromQuery, readTable, startState, toCsv, toQuery, type BoardSpec, type BoardState } from "../src/index.js";

const csv = readFileSync(fileURLToPath(new URL("../../ui/stories/board/sales.csv", import.meta.url)), "utf8");
const spec: BoardSpec = {
  fields: { revenue: { kind: "money", currency: "USD" }, average: { kind: "ratio", of: ["revenue", "orders"], label: "Average order" } },
  range: "last-30-days", compare: "previous-period", asOf: "2026-12-30",
  views: [
    { chart: "stat", measure: "revenue" }, { chart: "stat", measure: "orders" }, { chart: "stat", measure: "average" },
    { chart: "area", measure: "revenue", by: "date" }, { chart: "area", measure: "revenue", by: "date", split: "channel", stacked: true },
    { chart: "bar", measure: "revenue", by: "product" }, { chart: "donut", measure: "revenue", by: "channel" },
  ],
};
const table = readTable(csv, { fields: spec.fields });
const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
const db = new DatabaseSync(":memory:");
db.exec("CREATE TABLE t (date, product, channel, orders INT, revenue REAL)");
const put = db.prepare("INSERT INTO t VALUES (?,?,?,?,?)");
for (const line of csv.trim().split(/\r?\n/).slice(1)) { const c = line.split(","); put.run(c[0]!, c[1]!, c[2]!, Number(c[3]), Number(c[4])); }
const one = (sql: string): number => Number(Object.values(db.prepare(sql).get()!)[0]);
const at = (over: Partial<BoardState>) => buildBoard(spec, table, { ...startState(spec), ...over });
const DEC = "date BETWEEN '2026-12-01' AND '2026-12-30'";

describe("a board", () => {
  it("narrows every view to a pick, except the one it was picked from", () => {
    const b = at({ where: { product: ["Gift Box"] } });
    expect(b.parts[0]!.chart!.total).toBeCloseTo(one(`SELECT SUM(revenue) FROM t WHERE ${DEC} AND product='Gift Box'`), 2);
    expect(b.parts[6]!.chart!.total).toBeCloseTo(one(`SELECT SUM(revenue) FROM t WHERE ${DEC} AND product='Gift Box'`), 2);
    expect(b.parts[5]!.chart!.labels).toHaveLength(one("SELECT COUNT(DISTINCT product) FROM t"));
    expect(b.parts[5]!.chart!.total).toBeCloseTo(one(`SELECT SUM(revenue) FROM t WHERE ${DEC}`), 2);
    expect(b.parts[5]!.picked).toEqual(["Gift Box"]);
  });
  it("applies two filters together, each view leaving out only its own", () => {
    const b = at({ where: { product: ["Gift Box"], channel: ["Wholesale", "Online store"] } });
    expect(b.parts[1]!.chart!.total).toBe(one(`SELECT SUM(orders) FROM t WHERE ${DEC} AND product='Gift Box' AND channel IN ('Wholesale','Online store')`));
    expect(b.parts[5]!.chart!.total).toBeCloseTo(one(`SELECT SUM(revenue) FROM t WHERE ${DEC} AND channel IN ('Wholesale','Online store')`), 2);
  });
  it("gives a table the tiles' other numbers and a line for each name", () => {
    const t = buildBoard({ ...spec, views: [...spec.views!.slice(0, 3), { chart: "table", measure: "revenue", by: "channel" }] }, table, { ...startState(spec), where: { product: ["Gift Box"] } }).parts[3]!;
    expect(t.columns.map((c) => c.label)).toEqual(["Orders", "Average order"]);
    t.chart!.labels.forEach((l, i) => {
      const where = `${DEC} AND product='Gift Box' AND channel='${l}'`;
      expect(t.columns[0]!.values[i]).toBe(one(`SELECT SUM(orders) FROM t WHERE ${where}`));
      expect(t.columns[1]!.values[i]).toBeCloseTo(one(`SELECT SUM(revenue)/SUM(orders) FROM t WHERE ${where}`), 6);
      expect(t.trends[i]!.reduce<number>((n, v) => n + (v ?? 0), 0)).toBeCloseTo(one(`SELECT SUM(revenue) FROM t WHERE ${where} AND date<>'2026-12-30'`), 2);
    });
  });
  it("says what moved, and what most of it came from", () => {
    expect(at({}).finding).toBe("Revenue is up 29.4%, mostly from Subscriptions");
    expect(at({ where: { product: ["Gift Box"] } }).finding).toMatch(/^Gift Box revenue is up 167\.\d%/);
    expect(at({ measure: "orders" }).finding).toMatch(/^Orders are up/);
    expect(at({ compare: false }).finding).toBe("Revenue");
  });
  it("shows the number of the chosen tile, and never fills under a rate", () => {
    const main = at({ measure: "average" }).parts[3]!;
    expect([main.main, main.chart!.chart, main.chart!.measure]).toEqual([true, "line", "Average order"]);
    expect(main.chart!.total).toBeCloseTo(one(`SELECT SUM(revenue)/SUM(orders) FROM t WHERE ${DEC}`), 6);
  });
  it.each([7, 30, 45, 84, 90])("draws every view for the last %i days, compared or not", (n) => {
    for (const compare of [true, false]) {
      const b = at({ range: `last-${n}-days`, compare });
      expect(b.parts.flatMap((p) => p.problems)).toEqual([]);
      expect(b.parts.every((p) => p.chart)).toBe(true);
    }
  });
  it("is empty, not broken, when nothing matches", () => {
    const b = at({ range: { from: "2020-01-01", to: "2020-01-31" } });
    expect(b.parts.every((p) => p.chart === null && p.problems.length === 0)).toBe(true);
    expect(b.finding).toBeNull();
  });
  it("lets go of a filter the table no longer holds", () => expect(at({ where: { product: ["Gone"], nowhere: ["x"] } }).parts[0]!.chart!.total).toBeCloseTo(one(`SELECT SUM(revenue) FROM t WHERE ${DEC}`), 2));
  it("proposes views for a table with no spec", () => {
    const b = buildBoard({}, readTable(csv));
    expect(b.parts.map((p) => p.view.chart)).toEqual(expect.arrayContaining(["stat", "area", "bar", "table"]));
    expect(b.parts.flatMap((p) => p.problems)).toEqual([]);
  });
});

describe("the address", () => {
  const start = startState(spec);
  it("is empty at the start, and comes back the same", () => {
    expect(toQuery(start, spec)).toBe("");
    for (const s of [{ range: null }, { range: { from: "2026-10-01", to: "2026-10-31" }, compare: false }, { where: { product: ["Gift Box", "Decaf"], channel: ["A & B=c"] }, measure: "orders" }] as Partial<BoardState>[]) expect(fromQuery(toQuery({ ...start, ...s }, spec), spec)).toEqual({ ...start, ...s });
  });
  it("can clear a filter the spec starts with", () => {
    const filtered = { ...spec, where: { channel: "Wholesale" } };
    const q = toQuery({ ...startState(filtered), where: {} }, filtered);
    expect(fromQuery(q, filtered).where["channel"]).toEqual([]);
  });
  it("passes over what makes no sense", () => expect(fromQuery("range=last-0-days&range2=x&measure", spec)).toEqual({ ...start, measure: "" }));
  it("keeps the start range for days that do not exist", () => expect(fromQuery("range=2026-02-31..2026-03-01", spec).range).toBe("last-30-days"));
});

it("writes CSV a spreadsheet will not run", () => {
  const t = readTable([{ who: "=1+1", n: 4 }, { who: 'a "b", c', n: 2 }]);
  const d = buildBoard({ views: [{ chart: "bar", measure: "n", by: "who" }] }, t).parts[0]!.chart!;
  expect(toCsv(d)).toBe("Who,N\r\n'=1+1,4\r\n\"a \"\"b\"\", c\",2\r\n");
});
