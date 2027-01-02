import { describe, expect, it } from "vitest";
import { build, readTable, type ChartData } from "../src/index.js";
import { CASES, type Case, type Clean } from "./tables.js";

const { DatabaseSync } = process.getBuiltinModule("node:sqlite");

function query(rows: Clean[], sql: string): { k: string; v: number | null }[] {
  const db = new DatabaseSync(":memory:");
  const cols = Object.keys(rows[0]!);
  db.exec(`CREATE TABLE t (${cols.join(", ")})`);
  const put = db.prepare(`INSERT INTO t VALUES (${cols.map(() => "?").join(", ")})`);
  for (const r of rows) put.run(...cols.map((c) => r[c]!));
  const out = db.prepare(sql).all() as { k: string | number; v: number | null }[];
  db.close();
  return out.map((r) => ({ k: String(r.k), v: r.v }));
}

function run(c: Case, body = c.body) {
  const table = readTable([...(c.above ?? []), ...c.head, ...body].join("\n"), { fields: c.spec?.fields });
  return { table, ...build({ ...c.spec, views: [c.view] }, table) };
}

function shuffled<T>(list: readonly T[], seed: number): T[] {
  const out = [...list];
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 48271) % 2147483647;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

it("covers thirty tables", () => expect(CASES).toHaveLength(30));

describe.each(CASES)("$name", (c) => {
  it(c.refused ? `is refused: ${c.refused}` : "matches SQL", () => {
    const r = run(c);
    const codes = r.table.notices.map((n) => n.code).concat(r.charts.flatMap((x) => x?.notices.map((n) => n.code) ?? []));
    for (const code of c.says ?? []) expect(codes).toContain(code);
    for (const [name, kind] of Object.entries(c.kinds ?? {})) expect(r.table.fields.find((f) => f.name === name)?.kind, name).toBe(kind);
    if (c.refused) {
      expect(r.ok).toBe(false);
      const why = r.problems.find((p) => p.code === c.refused);
      expect(why, JSON.stringify(r.problems)).toBeDefined();
      expect(why!.fix).toBeTruthy();
      expect(r.charts).toEqual([null]);
      return;
    }
    expect(r.problems.filter((p) => p.level === "error")).toEqual([]);
    const chart = r.charts[0]!;
    if (c.chart) expect(chart.chart).toBe(c.chart);
    const want = query(c.clean, c.sql!);
    expect(chart.labels).toEqual(want.map((w) => (c.label ? c.label(w.k) : w.k)));
    want.forEach((w, i) => (w.v === null ? expect(chart.series[0]!.values[i], w.k).toBeNull() : expect(chart.series[0]!.values[i], w.k).toBeCloseTo(w.v, 6)));
  });

  it("does not depend on the order of the rows", () => {
    const plain = (x: (ChartData | null)[]) => x.map((d) => d && { ...d, notices: d.notices.map((n) => n.code) });
    const r = run(c);
    for (const seed of [11, 222, 3333]) {
      const s = run(c, shuffled(c.body, seed));
      expect(plain(s.charts)).toEqual(plain(r.charts));
      expect(s.problems.map((p) => p.code)).toEqual(r.problems.map((p) => p.code));
    }
  });
});
