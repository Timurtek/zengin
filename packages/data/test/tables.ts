import type { BoardSpec, ViewSpec } from "../src/index.js";

/**
 * Thirty tables people really export. Each starts as clean rows, which go to SQLite, and is then written out the
 * awkward way the reader has to cope with. The expected numbers never pass through the code under test.
 */
export type Clean = Record<string, string | number | null>;
export interface Case {
  name: string;
  clean: Clean[];
  head: string[];
  body: string[];
  /** Lines above the header. */
  above?: string[];
  spec?: Omit<BoardSpec, "views">;
  view: ViewSpec;
  /** Over table `t`: the label and the value of every bar or point, in order. */
  sql?: string;
  /** The label SQL gives, as the chart writes it. */
  label?: (k: string) => string;
  chart?: string;
  /** Notice codes that must be raised. */
  says?: string[];
  kinds?: Record<string, string>;
  /** The refusal expected instead of a chart. */
  refused?: string;
}

/** Seeded, so every run sees the same numbers. */
function random(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 48271) % 2147483647) - 1) / 2147483646;
}
const pick = <T,>(r: () => number, from: readonly T[]): T => from[Math.floor(r() * from.length)]!;
const cents = (r: () => number, top: number): number => Math.round(r() * top * 100) / 100;
const day = (n: number, from = "2026-01-05"): string => new Date(Date.parse(from) + n * 86_400_000).toISOString().slice(0, 10);
const REGIONS = ["North", "South", "East", "West"] as const;
const us = (n: number, d = 2): string => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const de = (n: number): string => n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const q = (s: string): string => `"${s.replace(/"/g, '""')}"`;
const short = (d: string): string => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }).format(new Date(d));
const month = (d: string): string => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", year: "numeric" }).format(new Date(`${d.slice(0, 7)}-01`));

const sales = (seed: number, n = 40): Clean[] => {
  const r = random(seed);
  return Array.from({ length: n }, (_, i) => ({ date: day(i % 20), region: pick(r, REGIONS), revenue: cents(r, 4000), orders: 1 + Math.floor(r() * 30) }));
};
const byRegion = "SELECT region k, SUM(revenue) v FROM t GROUP BY 1 ORDER BY 2 DESC, 1";
const byDay = "SELECT date k, SUM(revenue) v FROM t GROUP BY 1 ORDER BY 1";
const row = (r: Clean, ...cells: string[]): string => (cells.length ? cells : Object.values(r).map((v) => String(v ?? ""))).join(",");

const a = sales(1);
const zip = sales(2).map((r, i) => ({ ...r, zip: ["02134", "90210", "10001", "00501"][i % 4]! }));
const currency = sales(3).map((r, i) => ({ ...r, currency: i % 3 ? "USD" : "EUR" }));
const rates = sales(4).map((r) => ({ ...r, sessions: Number(r["orders"]) * 20 + 7 }));
const months = Array.from({ length: 14 }, (_, i) => ({ month: day(0, new Date(Date.UTC(2025, i, 1)).toISOString().slice(0, 10)), revenue: 1000 + i * 37.5 }));
const years = [2018, 2019, 2020, 2021, 2022, 2023].map((year, i) => ({ year, revenue: 100_000 + i * 12_345 }));
const balances = Array.from({ length: 12 }, (_, i) => ["Checking", "Savings"].map((account, j) => ({ date: day(i * 7), account, balance: 5000 + i * 210 - j * 1300 }))).flat();
const late = Array.from({ length: 30 }, (_, i) => ({ date: day(Math.floor(i / 3)), hour: [3, 15, 23][i % 3]!, amount: 10 + i }));
const wide = ["Alpha", "Beta", "Gamma"].flatMap((product, p) => ["2026-01-01", "2026-02-01", "2026-03-01", "2026-04-01"].map((date, m) => ({ product, date, value: 100 * (p + 1) + 7 * m })));
const many = Array.from({ length: 300 }, (_, i) => ({ sku: `Item ${String.fromCharCode(65 + (i % 25))}`, units: ((i * 37) % 50) + 1 }));
const na = ["NA", "FR", "NA", "US", "FR", "US", "NA"].map((country, i) => ({ country, revenue: i % 3 === 1 ? null : 50 + i }));
const totals = REGIONS.map((region, i) => ({ region, revenue: 1000.1 + i * 333.33, orders: 10 + i }));
const teams = ["East", "West"].flatMap((region) => ["Ann", "Bo", "Cy"].map((rep, i) => ({ region, rep, revenue: 100 + i * 50 + (region === "East" ? 7 : 0) })));
const weekdays = ["Wed", "Mon", "Sun", "Fri", "Tue", "Sat", "Thu"].map((weekday, i) => ({ weekday, visits: 100 + i * 11, n: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(weekday) }));
const refunds = REGIONS.map((region, i) => ({ region, profit: i % 2 ? -250.5 * i : 400.25 + i }));

export const CASES: Case[] = [
  { name: "a plain file", clean: a, head: ["date,region,revenue,orders"], body: a.map((r) => row(r)), view: { measure: "revenue" }, chart: "line", sql: byDay, label: short, says: ["currency-unknown"], kinds: { date: "date", region: "category", orders: "count" } },
  { name: "ZIP codes that start with zero", clean: zip, head: ["date,region,revenue,orders,zip"], body: zip.map((r) => row(r)), view: { measure: "revenue", by: "zip" }, sql: "SELECT zip k, SUM(revenue) v FROM t GROUP BY 1 ORDER BY 2 DESC, 1", kinds: { zip: "id" } },
  { name: "adding up ZIP codes", clean: zip, head: ["date,region,revenue,orders,zip"], body: zip.map((r) => row(r)), view: { measure: "zip", by: "region", agg: "sum" }, refused: "sum-of-id" },
  { name: "01/02/2024, which could be either", clean: a.slice(0, 7).map((r, i) => ({ ...r, date: day(i, "2024-02-01") })), head: ["date,revenue"], body: a.slice(0, 7).map((r, i) => `02/0${i + 1}/2024,${r["revenue"]}`), view: { measure: "revenue" }, sql: byDay, label: short, says: ["ambiguous-date"] },
  { name: "the same dates, declared day first", clean: a.slice(0, 7).map((r, i) => ({ ...r, date: `2024-0${i + 1}-02` })), head: ["date,revenue"], body: a.slice(0, 7).map((r, i) => `02/0${i + 1}/2024,${r["revenue"]}`), spec: { fields: { date: { dateOrder: "day-first" } } }, view: { measure: "revenue", by: "date", grain: "month" }, sql: byDay, label: month },
  { name: "dates only one reading allows", clean: a, head: ["date,revenue"], body: a.map((r) => `${String(r["date"]).split("-").reverse().join("/")},${r["revenue"]}`), view: { measure: "revenue" }, sql: byDay, label: short },
  { name: "two currencies in one column", clean: [], head: ["region,revenue"], body: REGIONS.map((r, i) => `${r},${i % 2 ? "€" : "$"}${100 + i}`), view: { measure: "revenue", by: "region" }, refused: "mixed-currency", says: ["mixed-currency"] },
  { name: "a currency column with two currencies", clean: [], head: ["date,region,revenue,orders,currency"], body: currency.map((r) => row(r)), view: { measure: "revenue", by: "region" }, refused: "mixed-currency" },
  { name: "the same, filtered to one", clean: currency, head: ["date,region,revenue,orders,currency"], body: currency.map((r) => row(r)), spec: { where: { currency: "EUR" } }, view: { measure: "revenue", by: "region" }, sql: "SELECT region k, SUM(revenue) v FROM t WHERE currency='EUR' GROUP BY 1 ORDER BY 2 DESC, 1" },
  { name: "a totals row", clean: totals, head: ["region,revenue,orders"], body: [...totals.map((r) => row(r)), `Total,${totals.reduce((n, r) => n + r.revenue, 0).toFixed(2)},${totals.reduce((n, r) => n + r.orders, 0)}`], view: { measure: "revenue", by: "region" }, sql: byRegion, says: ["total-rows"] },
  { name: "subtotals and a grand total", clean: teams, head: ["region,rep,revenue"], body: [...["East", "West"].flatMap((g) => { const mine = teams.filter((t) => t.region === g); return [...mine.map((r) => row(r)), `${g} Total,,${mine.reduce((n, r) => n + r.revenue, 0)}`]; }), `Grand Total,,${teams.reduce((n, r) => n + r.revenue, 0)}`], view: { measure: "revenue", by: "region" }, sql: byRegion, says: ["total-rows"] },
  { name: "a product that is really called Total", clean: [{ region: "Total Gym", revenue: 50 }, { region: "Bench", revenue: 70 }, { region: "Mat", revenue: 20 }], head: ["region,revenue"], body: ["Total Gym,50", "Bench,70", "Mat,20"], view: { measure: "revenue", by: "region" }, sql: byRegion, says: ["total-row-kept"] },
  { name: "missing months", clean: months.filter((_, i) => i !== 4 && i !== 5), head: ["month,revenue"], body: months.filter((_, i) => i !== 4 && i !== 5).map((r) => `${r.month.slice(0, 7)},${r.revenue}`), view: { measure: "revenue" }, chart: "line", sql: "WITH RECURSIVE m(d) AS (SELECT '2025-01-01' UNION ALL SELECT date(d,'+1 month') FROM m WHERE d < '2026-02-01') SELECT d k, (SELECT SUM(revenue) FROM t WHERE month=d) v FROM m ORDER BY 1", label: month, says: ["missing-periods"] },
  { name: "a year column", clean: years, head: ["year,revenue"], body: years.map((r) => row(r)), view: { measure: "revenue" }, chart: "line", sql: "SELECT year k, revenue v FROM t ORDER BY 1", kinds: { year: "date" } },
  { name: "money with symbols, commas and brackets", clean: refunds, head: ["region,profit"], body: refunds.map((r) => `${r.region},${q(r.profit < 0 ? `($${us(-r.profit)})` : `$${us(r.profit)}`)}`), view: { measure: "profit", by: "region" }, sql: "SELECT region k, SUM(profit) v FROM t GROUP BY 1 ORDER BY 2 DESC", kinds: { profit: "money" }, says: ["dollar-assumed"] },
  { name: "a German export: semicolons and decimal commas", clean: a, head: ["Datum;region;revenue"], body: a.map((r) => `${String(r["date"]).split("-").reverse().join(".")};${r["region"]};${de(Number(r["revenue"]))} €`), view: { measure: "revenue", by: "region" }, sql: byRegion, kinds: { Datum: "date", revenue: "money" } },
  { name: "a conversion rate with its two parts", clean: rates, head: ["date,region,sessions,orders,conversion_rate"], body: rates.map((r) => `${r["date"]},${r["region"]},${r.sessions},${r["orders"]},${((Number(r["orders"]) / r.sessions) * 100).toFixed(2)}%`), view: { measure: "conversion_rate", by: "region" }, sql: "SELECT region k, SUM(orders)*1.0/SUM(sessions) v FROM t GROUP BY 1 ORDER BY 2 DESC", says: ["ratio-found"] },
  { name: "averaging that rate", clean: [], head: ["region,sessions,orders,conversion_rate"], body: rates.map((r) => `${r["region"]},${r.sessions},${r["orders"]},${((Number(r["orders"]) / r.sessions) * 100).toFixed(2)}%`), view: { measure: "conversion_rate", by: "region", agg: "average" }, refused: "average-of-ratio" },
  { name: "adding up a price", clean: [], head: ["region,price"], body: a.map((r) => `${r["region"]},${r["revenue"]}`), view: { measure: "price", by: "region", agg: "sum" }, refused: "sum-of-average" },
  { name: "a balance by month", clean: balances, head: ["date,account,balance"], body: balances.map((r) => row(r)), view: { measure: "balance", by: "date", grain: "month" }, sql: "SELECT substr(date,1,7)||'-01' k, SUM(balance) v FROM t WHERE date IN (SELECT MAX(date) FROM t GROUP BY substr(date,1,7)) GROUP BY 1 ORDER BY 1", label: month },
  { name: "adding balances over time", clean: [], head: ["date,account,balance"], body: balances.map((r) => row(r)), view: { measure: "balance", by: "account", agg: "sum" }, refused: "sum-over-time" },
  { name: "evening sales in another time zone", clean: late, head: ["created_at,amount"], body: late.map((r) => `${r.date}T${String(r.hour).padStart(2, "0")}:30:00Z,${r.amount}`), spec: { fields: { created_at: { timeZone: "America/Chicago" } } }, view: { measure: "amount", by: "created_at", grain: "day" }, sql: "SELECT date(date||' '||printf('%02d',hour)||':30:00','-6 hours') k, SUM(amount) v FROM t GROUP BY 1 ORDER BY 1", label: short },
  { name: "a month in every column", clean: wide, head: ["product,Jan 2026,Feb 2026,Mar 2026,Apr 2026,Total"], body: ["Alpha", "Beta", "Gamma"].map((p) => { const v = wide.filter((w) => w.product === p).map((w) => w.value); return [p, ...v, v.reduce((n, x) => n + x, 0)].join(","); }), view: { measure: "value", by: "period" }, sql: "SELECT date k, SUM(value) v FROM t GROUP BY 1 ORDER BY 1", label: month, says: ["unpivoted"] },
  { name: "25 products in ten bars", clean: many, head: ["sku name,units"], body: many.map((r) => row(r)), view: { measure: "units", by: "sku name" }, sql: "WITH s AS (SELECT sku k, SUM(units) v FROM t GROUP BY 1), r AS (SELECT k, v, ROW_NUMBER() OVER (ORDER BY v DESC, k) n FROM s) SELECT k, v FROM (SELECT k, v, n FROM r WHERE n<=9 UNION ALL SELECT 'Other (16)', SUM(v), 10 FROM r WHERE n>9) ORDER BY n", says: ["folded"] },
  { name: "NA is Namibia, n/a is nothing", clean: na, head: ["country,revenue"], body: na.map((r) => `${r.country},${r.revenue ?? "n/a"}`), view: { measure: "revenue", by: "country" }, sql: "SELECT country k, SUM(revenue) v FROM t GROUP BY 1 ORDER BY 2 DESC" },
  { name: "weekdays by name", clean: weekdays, head: ["weekday,visits"], body: weekdays.map((r) => `${r.weekday},${r.visits}`), view: { measure: "visits" }, sql: "SELECT weekday k, visits v FROM t ORDER BY n" },
  { name: "title lines, quotes and line breaks in cells", clean: totals, above: ["Quarterly report", q("Exported by finance, v2")], head: [`region,note,revenue`], body: totals.map((r) => `${r.region},${q(`says "ok",\nthen stops`)},${r.revenue}`), view: { measure: "revenue", by: "region" }, sql: byRegion, says: ["title-lines"] },
  { name: "spreadsheet day numbers", clean: a, head: ["date,revenue"], body: a.map((r) => `${Math.round((Date.parse(String(r["date"])) - Date.UTC(1899, 11, 30)) / 86_400_000)},${r["revenue"]}`), view: { measure: "revenue" }, sql: byDay, label: short, says: ["serial-dates"] },
  { name: "a few words among the numbers", clean: [], head: ["region,revenue"], body: a.map((r, i) => `${r["region"]},${i === 3 ? "pending" : r["revenue"]}`), view: { measure: "revenue", by: "region" }, refused: "not-a-number", says: ["mostly-numbers"] },
  { name: "a line between unordered names", clean: [], head: ["region,revenue"], body: a.map((r) => `${r["region"]},${r["revenue"]}`), view: { chart: "line", measure: "revenue", by: "region" }, refused: "unordered-line" },
];
