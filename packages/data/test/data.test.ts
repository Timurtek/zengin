import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { areaOf, build, crowdingRest, DataError, headline, proposeViews, readTable, recommend, validate, type BoardSpec } from "../src/index.js";
import { parseDay, parseNumber } from "../src/cells.js";
import { add } from "../src/sum.js";

const sales = readTable(readFileSync("../ui/stories/board/sales.csv", "utf8"), { fields: { revenue: { kind: "money", currency: "USD" }, average: { kind: "ratio", of: ["revenue", "orders"] } } });
const pct = (n: number | null | undefined): string => ((n ?? NaN) * 100).toFixed(1);

describe("shares of 100%", () => {
  const mix = readTable("month,source,kwh\n2025-01-01,Coal,80\n2025-01-01,Wind,20\n2025-02-01,Coal,90\n2025-02-01,Wind,60\n2025-03-01,Coal,50\n2025-03-01,Wind,150\n");

  it("keep the amounts, and say which part moved most", () => {
    const [view] = recommend(mix, { split: "source", share: true });
    expect(view!.view.chart).toBe("area");
    const d = build({ views: [view!.view] }, mix).charts[0]!;
    expect(d.share).toBe(true);
    expect(d.series.find((s) => s.name === "Wind")!.values).toEqual([20, 60, 150]);
    expect(d.total).toBe(450);
    expect(headline(d)).toMatch(/^(Wind grew from 20\.0% to 75\.0%|Coal fell from 80\.0% to 25\.0%) of kwh$/i);
  });
});

describe("the approved board", () => {
  // The same figures the board's own test holds, from a separate SQL query.
  it.each([
    [30, 126_519, 3_980, 31.79, 27, "29.4", "17.4", "69.6"],
    [90, 331_014, 11_050, 29.96, 87, "26.3", "25.4", "64.0"],
  ])("comes out the same from a spec over %i days", (days, revenue, orders, average, compared, up, ordersUp, subs) => {
    const spec: BoardSpec = { range: `last-${days}-days`, compare: "previous-period", asOf: "2026-12-30", views: [{ chart: "stat", measure: "revenue" }, { chart: "stat", measure: "orders" }, { chart: "stat", measure: "average" }, { measure: "revenue", by: "date" }, { measure: "revenue", by: "channel" }] };
    const r = build(spec, sales);
    expect(r.problems.filter((p) => p.level === "error")).toEqual([]);
    const [money, count, mean, line, bars] = r.charts.map((c) => c!);
    expect([Math.round(money!.total!), count!.total, Number(mean!.total!.toFixed(2)), money!.comparedDays]).toEqual([revenue, orders, average, compared]);
    expect([pct(money!.change!.ratio), pct(count!.change!.ratio)]).toEqual([up, ordersUp]);
    expect(pct(bars!.changes![bars!.labels.indexOf("Subscriptions")]!.ratio)).toBe(subs);
    expect(line!.chart).toBe("line");
    expect(line!.partial).toBe(true);
    expect(line!.series.map((s) => [s.values.length, s.compare ?? false])).toEqual([[days, false], [days, true]]);
    for (const c of [line, bars]) expect(add(c!.series[0]!.values.map((v) => v ?? 0))).toBeCloseTo(money!.total!, 4);
    expect(line!.notices.map((n) => n.code)).toContain("missing-periods");
  });
});

it("passes over weekends only in a table that never has one", () => {
  const days = Array.from({ length: 19 }, (_, i) => i + 5).filter((d) => ![10, 11, 17, 18].includes(d));
  const csv = (ds: number[]): string => "date,revenue\n" + ds.map((d) => `2026-01-${String(d).padStart(2, "0")},${d}`).join("\n");
  const chart = (ds: number[]) => build({}, readTable(csv(ds))).charts[0]!;
  expect(chart(days).labels).toHaveLength(15);
  expect(chart([...days, 10, 11]).series[0]!.values.filter((v) => v === null)).toHaveLength(2);
});

describe("choosing", () => {
  const table = readTable("date,region,plan,revenue,orders\n" + Array.from({ length: 30 }, (_, i) => `2026-01-${String(i + 1).padStart(2, "0")},${"NSEW"[i % 4]},${i % 2 ? "Pro" : "Free"},${i * 10.5},${i}`).join("\n"));
  it("leads with money over time, says why, and every suggestion passes the validator", () => {
    const all = recommend(table);
    expect(all[0]).toMatchObject({ view: { chart: "line", measure: "revenue", by: "date" } });
    expect(new Set(all.map((s) => s.view.chart))).toEqual(new Set(["line", "area", "bar", "donut", "scatter", "table", "stat", "histogram"]));
    for (const s of all) {
      expect(s.reasons.length).toBeGreaterThan(0);
      expect(validate({ views: [s.view] }, table).ok).toBe(true);
    }
  });
  it("keeps what it is given", () => {
    expect(recommend(table, { by: "region" })[0]!.view).toMatchObject({ chart: "bar", measure: "revenue", by: "region" });
    expect(recommend(table, { split: "plan" })[0]!.view).toMatchObject({ chart: "line", by: "date", split: "plan" });
    expect(recommend(table, { measure: "orders" })[0]!.view.measure).toBe("orders");
  });
  it("counts rows when there is nothing to add up", () => {
    const t = readTable("ticket id,status\n" + Array.from({ length: 9 }, (_, i) => `T${i},${i % 3 ? "open" : "closed"}`).join("\n"));
    const r = build({}, t);
    expect(r.charts[0]).toMatchObject({ chart: "bar", measure: "Rows", labels: ["open", "closed"], series: [{ values: [6, 3] }], total: 9 });
  });
});

describe("refusing", () => {
  const table = readTable("date,region,revenue,rate,profit\n" + Array.from({ length: 24 }, (_, i) => `2026-01-${String(i + 1).padStart(2, "0")},R${i % 8},${i + 0.5},0.${10 + i},${i - 9}`).join("\n"));
  const codes = (spec: BoardSpec): string[] => validate(spec, table).problems.map((p) => p.code);
  it.each<[string, BoardSpec]>([
    ["share-needs-split", { views: [{ chart: "bar", measure: "revenue", by: "date", share: true }] }],
    ["share-chart", { views: [{ chart: "line", measure: "revenue", by: "date", split: "region", share: true }] }],
    ["stack-not-additive", { views: [{ chart: "bar", measure: "rate", by: "date", split: "region", stacked: true }] }],
    ["slice-not-additive", { views: [{ chart: "donut", measure: "rate", by: "region" }] }],
    ["negative-part", { views: [{ chart: "donut", measure: "profit", by: "region" }] }],
    ["baseline-not-zero", { views: [{ chart: "bar", measure: "revenue", by: "region", baseline: "data" }] }],
    ["log-from-zero", { views: [{ chart: "area", measure: "revenue", by: "date", scale: "log" }] }],
    ["compare-grain", { range: "last-10-days", compare: "previous-period", views: [{ chart: "line", measure: "revenue", by: "date", grain: "month" }] }],
    ["compare-needs-range", { compare: "previous-period" }],
    ["by-number", { views: [{ chart: "bar", measure: "revenue", by: "rate" }] }],
    ["two-scales", { fields: {}, views: [{ chart: "combo", measure: "revenue", against: "rate", by: "date" }] }],
    ["needs-two-measures", { views: [{ chart: "combo", measure: "revenue", by: "date" }] }],
    ["histogram-groups", { views: [{ chart: "histogram", measure: "revenue", by: "region" }] }],
    ["needs-by", { views: [{ chart: "bar", measure: "revenue" }] }],
  ])("%s", (code, spec) => expect(codes(spec)).toContain(code));

  it("names what was probably meant, and where", () => {
    expect(validate({ views: [{ measure: "revenu", by: "Region" }] }, table).problems).toEqual([
      { code: "unknown-column", level: "error", path: "views[0].measure", message: 'There is no column "revenu".', fix: 'Did you mean "revenue"?' },
      { code: "unknown-column", level: "error", path: "views[0].by", message: 'There is no column "Region".', fix: 'Did you mean "region"?' },
    ]);
  });
  it.each<[string, unknown]>([["bad-spec", []], ["unknown-setting", { html: "<b>" }], ["unknown-setting", { views: [{ constructor: 1 }] }], ["bad-value", { views: [{ chart: "pie" }] }], ["bad-value", { views: [{ limit: 1e9 }] }], ["bad-range", { range: "last-0-days" }], ["bad-range", { range: { from: "2026-02-30", to: "2026-03-01" } }], ["unknown-column", { where: { __proto__x: "1" } }], ["unknown-value", { where: { region: "Mars" } }]])("%s for a malformed spec %#", (code, spec) => {
    expect(codes(spec as BoardSpec)).toContain(code);
  });
  it("folds a sixth series into Other and keeps the total whole", () => {
    const c = build({ views: [{ measure: "revenue", by: "date", split: "region" }] }, table).charts[0]!;
    expect(c.series.map((s) => s.name)[4]).toBe("Other (4)");
    expect(add(c.series.flatMap((s) => s.values.map((v) => v ?? 0)))).toBeCloseTo(c.total!, 6);
  });
});

describe("combo and histogram", () => {
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
  const rows = Array.from({ length: 60 }, (_, i) => ({ region: `R${i % 4}`, spend: (i * 37) % 90 + 0.5, revenue: (i * 53) % 200 }));
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE t (region, spend REAL, revenue REAL)");
  for (const r of rows) db.prepare("INSERT INTO t VALUES (?,?,?)").run(r.region, r.spend, r.revenue);
  const table = readTable("region,spend,revenue\n" + rows.map((r) => `${r.region},$${r.spend},$${r.revenue}`).join("\n"));
  it("puts the second measure on the first one's order", () => {
    const want = db.prepare("SELECT region k, SUM(revenue) a, SUM(spend) b FROM t GROUP BY 1 ORDER BY 2 DESC").all() as { k: string; a: number; b: number }[];
    const c = build({ views: [{ chart: "combo", measure: "revenue", against: "spend", by: "region" }] }, table).charts[0]!;
    expect([c.labels, c.series[0]!.values, c.series[1]!.values]).toEqual([want.map((w) => w.k), want.map((w) => w.a), want.map((w) => w.b)]);
    expect(c.series[1]!.line).toBe(true);
  });
  it("counts every row once, in round ranges", () => {
    const c = build({ views: [{ chart: "histogram", measure: "revenue" }] }, table).charts[0]!;
    const want = db.prepare("SELECT CAST(revenue/50 AS INT) k, COUNT(*) v FROM t GROUP BY 1 ORDER BY 1").all() as { v: number }[];
    expect(c.labels[0]).toBe("$0 to $50");
    expect(c.series[0]!.values).toEqual(want.map((w) => w.v));
    expect(c.total).toBe(60);
  });
});

describe("cells", () => {
  it.each<[string, number | null]>([["$1,234.50", 1234.5], ["(1,234)", -1234], ["-$5", -5], ["$-5", -5], ["5-", -5], ["\u22125", -5], ["USD 12", 12], ["12 EUR", 12], ["1 234", 1234], ["12,34,567", 1234567], ["5.2%", 0.052], ["1.2M", 1200000], ["1e3", 1000], [".5", 0.5], ["1,23", null], ["12 kg", null], ["1.2.3", null], ["ABC 12", null], ["$5 €", null], ["--", null], ["", null]])("%s", (s, n) => expect(parseNumber(s)?.value ?? null).toBe(n));
  it.each<[string, string | null]>([["2026-02-28", "2026-02-28"], ["2026-02-30", null], ["Jan 5, 2026", "2026-01-05"], ["Monday, 5 January 2026", "2026-01-05"], ["5-Jan-26", "2026-01-05"], ["31.12.2025", null], ["1/5/2026 3:04 PM", "2026-01-05"], ["2026-Q3", "2026-07-01"], ["March 2026", "2026-03-01"], ["Marching 2026", null], ["2026-13", null]])("%s", (s, d) => expect(parseDay(s)?.day ?? null).toBe(d));
});

describe("anything at all", () => {
  it("either reads or says why, whatever the input", () => {
    let seed = 7;
    const r = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
    const bits = ["1", "0", ",", ",", "\n", "\n", '"', ";", "$", "€", "%", "-", ".", "/", "a", "Total", "2026-01-0", "NaN", "__proto__", "#REF!", " ", "(", ")", "é", "date", "rate", "\t", "=1+1"];
    for (let i = 0; i < 4000; i++) {
      const text = Array.from({ length: r(60) }, () => bits[r(bits.length)]).join("");
      try {
        const table = readTable(text);
        for (const c of build({}, table).charts) for (const s of c?.series ?? []) expect(s.values.every((v) => v === null || Number.isFinite(v)), text).toBe(true);
        recommend(table);
      } catch (e) {
        expect(e, text).toBeInstanceOf(DataError);
      }
    }
  });
  it("reads rows from memory, with the types a database gives", () => {
    const t = readTable([{ at: new Date("2026-01-05T10:00:00Z"), amount: 5.5, ok: true }, { at: new Date("2026-01-06T10:00:00Z"), amount: null }]);
    expect(t.fields.map((f) => [f.kind, f.values])).toEqual([["date", ["2026-01-05", "2026-01-06"]], ["number", [5.5, null]], ["category", ["true", null]]]);
  });
  it("takes 50,000 rows in a few seconds at most", () => {
    const csv = "date,region,revenue,orders,rate\n" + Array.from({ length: 50_000 }, (_, i) => `2026-0${1 + (i % 9)}-1${i % 10},R${i % 6},${(i % 977) + 0.25},${i % 13},${(i % 89) / 100}`).join("\n");
    const t0 = performance.now();
    expect(build({}, readTable(csv)).ok).toBe(true);
    const ms = performance.now() - t0;
    console.log(`50,000 rows: ${Math.round(ms)} ms`);
    expect(ms).toBeLessThan(5000);
  });
});

it("tells what moved a level from the level itself", () => {
  const role = (name: string) => readTable([{ day: "2026-01-01", [name]: 5 }, { day: "2026-01-02", [name]: 7 }]).fields.find((f) => f.name === name)!.role;
  for (const level of ["mrr", "subscribers", "balance", "new_balance", "open_tickets", "Inventory"]) expect(role(level), level).toBe("snapshot");
  for (const moved of ["new_mrr", "churned_mrr", "Expansion MRR", "lostSubscribers", "new_followers", "stock_added"]) expect(role(moved), moved).toBe("additive");
  expect(role("churn_rate")).toBe("average");
});

describe("exports from shops and warehouses", () => {
  const table = (head: string, row: (i: number) => string, n = 24) => readTable(`${head}\n${Array.from({ length: n }, (_, i) => row(i)).join("\n")}`);
  const roles = (t: ReturnType<typeof readTable>) => Object.fromEntries(t.fields.map((f) => [f.name, f.role]));

  it("adds up no codes, weeks, prices, rates or places", () => {
    const t = table("WM Week,Item Nbr,storenum,Unit Retail,Weeks of Supply,Total Return on Advertising Spend (ROAS),latitude,processing_time,Store On Hand Qty,POS Qty", (i) => `2026${20 + (i % 6)},5530${i},${i + 1},$${i}.99,${i}.5,${i}.11,4${i % 9}.7,${i},${i * 3},${i * 2}`);
    expect(roles(t)).toEqual({ "WM Week": "none", "Item Nbr": "none", storenum: "none", "Unit Retail": "average", "Weeks of Supply": "average", "Total Return on Advertising Spend (ROAS)": "average", latitude: "average", processing_time: "average", "Store On Hand Qty": "snapshot", "POS Qty": "additive" });
    expect(t.fields[0]!.order).toEqual(["202620", "202621", "202622", "202623", "202624", "202625"]);
    expect(build({ views: [{ chart: "stat", measure: "Store On Hand Qty" }] }, t).problems[0]).toMatchObject({ code: "level-repeats" });
    expect(build({ where: { "WM Week": "202625" }, views: [{ chart: "stat", measure: "Store On Hand Qty" }] }, t).charts[0]!.total).toBe((5 + 11 + 17 + 23) * 3);
  });

  it("takes a currency from the heading, and dates from a year and a month", () => {
    const t = table("calendar_year,cal_month_num,Store Sales $", (i) => `${2025 + Math.floor(i / 12)},${(i % 12) + 1},${i}`);
    expect(t.fields.find((f) => f.name === "Store Sales $")).toMatchObject({ kind: "money", format: { currency: "USD" } });
    expect(t.fields[0]).toMatchObject({ name: "month", grain: "month", distinct: 24 });
    expect(t.fields[0]!.values[13]).toBe("2026-02-01");
  });

  it("compares a few yearly totals with bars, and draws many periods as a line", () => {
    const t = table("date,rain_total", (i) => `${2012 + (i % 4)}-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + i).padStart(2, "0")},${i}`);
    expect(recommend(t, { measure: "rain_total", by: "date", grain: "year" })[0]!.view.chart).toBe("bar");
    expect(recommend(t, { measure: "rain_total", by: "date", grain: "month" })[0]!.view.chart).toBe("line");
  });

  it("notices that an export taken in the morning holds part of its last day", () => {
    const log = (lastHour: number): string => `done_at,units\n${Array.from({ length: 40 }, (_, i) => `2026-12-${String(1 + Math.floor(i / 8)).padStart(2, "0")} ${String(i >= 32 ? Math.min(8 + (i % 8), lastHour) : 8 + (i % 8) * 2).padStart(2, "0")}:16:41,1`).join("\n")}`;
    const said = (text: string) => readTable(text).notices.find((n) => n.code === "day-unfinished")?.message;
    expect(said(log(9))).toContain("stops at 09:16 on 2026-12-05");
    expect(said(log(9).replace("2026-12-05 09", "2026-12-05 21"))).toBeUndefined();
  });

  it("gives no bar to an Other that would flatten every named one", () => {
    const t = table("airline,sales", (i) => `A${i},${50 - i}`, 40);
    const [many] = build({ views: [{ chart: "bar", measure: "sales", by: "airline" }] }, t).charts;
    expect(crowdingRest(many!)).toMatch(/^The other 31 together: /);
    const few = build({ views: [{ chart: "bar", measure: "sales", by: "airline" }] }, table("airline,sales", (i) => `A${i},${i < 9 ? 900 - i : 1}`, 20));
    expect(few.charts[0]!.labels.at(-1)).toBe("Other (11)");
    expect(crowdingRest(few.charts[0]!)).toBeNull();
  });

  it("puts 62 in the last century", () => expect(parseDay("7/1/62")!.day).toBe("1962-07-01"));

  it("counts the rows of a log before it trusts a number it does not know", () => {
    const t = table("unique_key,created_date,x_plane,agency,agency_name", (i) => `${9000 + i},2026-01-${String(i + 1).padStart(2, "0")},${i * 31},${i % 3},${["A", "B", "C"][i % 3]}`);
    expect(proposeViews(t).every((v) => v.measure === undefined)).toBe(true);
  });

  it("shows the stock there is, and the one rate that matters", () => {
    const t = table("Date,Location,Receipts,Spend,Sales,ACOS,Ending Warehouse Balance", (i) => `2026-01-${String(i + 1).padStart(2, "0")},${i % 2 ? "PHX7" : "ONT8"},${i},$${i + 1}.00,$${(i + 1) * 4}.00,25.00%,${500 + i}`);
    expect(proposeViews(t).filter((v) => v.chart === "stat").map((v) => v.measure)).toEqual(["Sales", "Spend", "Receipts", "Ending Warehouse Balance"]);
  });
});

describe("ways to reach a person", () => {
  const rows = (c: string, f: (i: number) => string) => `date,${c},region,revenue\n` + Array.from({ length: 12 }, (_, i) => `2026-01-${String(i + 1).padStart(2, "0")},${f(i)},${i % 2 ? "A" : "B"},$${i + 1}.00`).join("\n");
  it.each([["email", (i: number) => `p${i}@example.com`], ["phone", (i: number) => `+1 (555) 010-${1000 + i}`]])("are not charted on their own: %s", (c, f) => {
    const t = readTable(rows(c, f));
    expect(JSON.stringify([proposeViews(t), recommend(t)])).not.toContain(`"${c}"`);
    expect(proposeViews(t).some((v) => v.by === "region")).toBe(true);
  });
});

describe("maps", () => {
  const table = (head: string, rows: string[]) => readTable([head, ...rows].join("\n"));
  const problem = (t: ReturnType<typeof readTable>, view: NonNullable<BoardSpec["views"]>[number]) => build({ views: [view] }, t).problems.map((p) => p.code);
  const states = ["TX", "CA", "NY", "FL", "WA", "OR", "NV", "AZ", "UT", "CO", "NM", "OK", "KS", "NE"];
  const byState = table("Ship State,Revenue", states.flatMap((s, i) => [`${s},${i + 1}`, `${s},10`]));

  it("knows states and countries by name, and by code only under a heading that says which", () => {
    const area = (head: string, cells: string[]) => areaOf(table(`${head},n`, cells.map((c, i) => `${c},${i}`)).fields[0]!);
    expect(area("x", ["Texas", "Ohio", "New York"])).toBe("us-states");
    expect(area("ship_country", ["USA", "UK", "Germany", "Côte d'Ivoire", "South Korea"])).toBe("world");
    expect(area("State", ["CA", "DE", "IN"])).toBe("us-states");
    expect(area("Country", ["CA", "DE", "IN"])).toBe("world");
    expect(area("grade", ["CA", "DE", "IN"])).toBeNull();
    expect(area("Region", ["North", "South", "East"])).toBeNull();
  });
  it("shows every state with its whole amount and folds none", () => {
    const c = build({ views: [{ chart: "map", measure: "Revenue", by: "Ship State" }] }, byState).charts[0]!;
    expect(c.labels).toHaveLength(14);
    expect([c.labels[0], c.series[0]!.values[0], c.total]).toEqual(["NE", 24, 245]);
    expect(c.map).toMatchObject({ area: "us-states", spots: null });
    expect(recommend(byState)[0]!.view.chart).toBe("map");
    expect(proposeViews(byState).some((v) => v.chart === "map")).toBe(true);
  });
  it("adds up the rows of one place, and leaves out a row without one", () => {
    const t = table("city,latitude,longitude,orders", ["Austin,30.27,-97.74,5", "Austin,30.27,-97.74,7", "Seattle,47.61,-122.33,4", "Miami,25.76,-80.19,2", "Nowhere,0,0,9", "Unknown,,,3"]);
    const c = build({ views: [{ chart: "map", measure: "orders" }] }, t).charts[0]!;
    expect([c.labels, c.series[0]!.values, c.total, c.rowsUsed]).toEqual([["Austin", "Seattle", "Miami"], [12, 4, 2], 18, 4]);
    expect(c.notices.map((n) => n.code)).toContain("no-place");
  });
  it("refuses a map that would mislead", () => {
    const near = table("latitude,longitude", ["40.71,-74.00", "40.72,-73.99", "40.80,-73.95"]);
    expect(problem(near, { chart: "map" })).toContain("too-close");
    expect(problem(table("State,n", ["TX,1", "Texas,2", "Ohio,3"]), { chart: "map", by: "State" })).toContain("one-place-twice");
    expect(problem(table("Region,n", ["North,1", "South,2"]), { chart: "map", by: "Region" })).toContain("not-places");
    expect(problem(byState, { chart: "map" })).toContain("needs-places");
    expect(problem(table("lat,lon,price", ["30,-97,5", "47,-122,6", "40,-75,9"]), { chart: "map", measure: "price" })).toContain("dots-not-additive");
  });
});

it("never adds a level over days, even in the total of a chart that goes by day", () => {
  const stock = readTable("day,shop,stock\n2026-12-01,A,40\n2026-12-02,A,41\n2026-12-01,B,10\n2026-12-02,B,11\n");
  const [chart] = build({ views: [{ measure: "stock", by: "day", agg: "sum" }] }, stock).charts;
  expect(chart!.series[0]!.values).toEqual([50, 52]);
  expect(chart!.total).toBe(52);
});

it("takes a spec written `as const`", () => {
  const spec = { where: { shop: ["A"] }, views: [{ chart: "bar", measure: "n", by: "shop" }] } as const;
  expect(build(spec, readTable("shop,n\nA,1\nB,2\n")).charts[0]!.total).toBe(1);
});
