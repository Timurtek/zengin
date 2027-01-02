import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// The built command, as people run it: the page is bundled, and a handle left open would hang the process.
const BIN = fileURLToPath(new URL("../dist/index.js", import.meta.url));
let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "zengin-show-"))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const put = (name: string, text: string): void => writeFileSync(join(dir, name), text);
const read = (name: string): string => readFileSync(join(dir, name), "utf8");
function show(...args: string[]) {
  const r = spawnSync(process.execPath, [BIN, "show", ...args], { cwd: dir, encoding: "utf8", timeout: 15_000, env: { ...process.env, ZENGIN_TELEMETRY: "0", DO_NOT_TRACK: "1" } });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const SALES = "date,region,revenue,price\n" + Array.from({ length: 12 }, (_, i) => `2026-01-${String(i + 1).padStart(2, "0")},${i % 3 ? "North" : "South"},$${i + 1}.50,${i + 2}`).join("\n");

describe("zengin show", () => {
  it("writes a page that needs nothing else, with the total of the rows", () => {
    put("sales.csv", SALES);
    const r = show("sales.csv");
    expect([r.code, r.err]).toEqual([0, ""]);
    expect(r.out).toContain("Revenue by day, as a line");
    expect(r.out).toContain("Total: $84.00 from 12 rows.");
    const html = read("sales.chart.html");
    expect(html).toContain('<svg class="z-chart__svg"');
    expect(html).not.toMatch(/<(script|link|img)[^>]+(src|href)=/);
  });

  it.each([["donut", "z-donut__part", "--by", "region"], ["scatter", "z-scatter__dot", "--measure", "revenue", "--against", "price"], ["histogram", "z-chart__bar", "--measure", "price"]])("draws a %s", (chart, mark, ...flags) => {
    put("sales.csv", SALES);
    const r = show("sales.csv", "--chart", chart, ...flags, "--out", "c.html");
    expect([r.code, r.err]).toEqual([0, ""]);
    expect(read("c.html")).toContain(`class="${mark}`);
  });

  it("draws a line over bars only when both are in the same unit", () => {
    put("plan.csv", "month,revenue,target,visits\n2026-01,$10.00,$12.00,500\n2026-02,$20.00,$15.00,700\n2026-03,$30.00,$18.00,900");
    expect(show("plan.csv", "--chart", "combo", "--measure", "revenue", "--against", "target", "--by", "month", "--out", "c.html").code).toBe(0);
    expect(read("c.html")).toContain("z-chart__over");
    expect(show("plan.csv", "--chart", "combo", "--measure", "revenue", "--against", "visits", "--by", "month").out).toContain("Refused (two-scales)");
  });

  it("counts rows when asked for a count, and leaves notes about other columns off the page", () => {
    put("log.csv", "ticket_id,team,wobble,kind\n" + Array.from({ length: 30 }, (_, i) => `T${i},${i % 3 ? "East" : "West"},${i * 7},a`).join("\n"));
    const r = show("log.csv", "--agg", "count", "--by", "team", "--out", "c.html");
    expect([r.code, r.err]).toEqual([0, ""]);
    expect(r.out).toContain("wobble");
    expect(read("c.html")).toContain("30");
    expect(read("c.html")).not.toContain("wobble");
  });

  it("compares only finished days when a log stops in the morning", () => {
    const rows = Array.from({ length: 20 }, (_, d) => Array.from({ length: d === 19 ? 2 : 10 }, (_, h) => `2026-12-${String(d + 1).padStart(2, "0")} ${String(8 + h).padStart(2, "0")}:30:00,${h % 2 ? "East" : "West"},5`)).flat();
    put("picks.csv", `completed_at,site,units\n${rows.join("\n")}`);
    const r = show("picks.csv", "--board");
    expect([r.code, r.err]).toEqual([0, ""]);
    expect(r.out).toContain("stops at 09:30 on 2026-12-20");
    expect(r.out).not.toMatch(/Units are down/);
  });

  it("takes a board's heading from its spec, drops a split the filter leaves with one name, and says a refusal once", () => {
    const row = (i: number): string => `2026-01-${String((i % 28) + 1).padStart(2, "0")},${["USD", "EUR"][i % 2]},${["Amazon.com", "Amazon.de"][i % 2]},${["Acme", "Birch", "Cole"][i % 3]},${i + 1}.50`;
    put("pay.csv", "date,currency,marketplace,client,amount\n" + Array.from({ length: 84 }, (_, i) => row(i)).join("\n"));
    const refused = show("pay.csv", "--board");
    expect(refused.code).toBe(1);
    expect(refused.out.split("cannot share an axis").length).toBe(2);
    const r = show("pay.csv", "--board", "--where", "currency=USD");
    expect([r.code, r.err]).toEqual([0, ""]);
    expect(r.out).toContain("by client");
    expect(r.out).not.toContain("by marketplace");
    put("board.json", JSON.stringify({ source: "pay.csv", title: "January payouts", where: { currency: "USD" }, views: [{ chart: "stat", measure: "amount" }, { chart: "bar", measure: "amount", by: "client" }] }));
    expect(show("--spec", "board.json", "--out", "b.html").code).toBe(0);
    expect(read("b.html")).toContain("<title>January payouts");
  });

  it("refuses a misleading chart with exit 1, the reason and the fix, and writes nothing", () => {
    put("sales.csv", SALES);
    const r = show("sales.csv", "--measure", "price", "--agg", "sum", "--by", "region");
    expect(r.code).toBe(1);
    expect(r.out).toContain("Refused (sum-of-average) at views[0].agg");
    expect(r.out).toContain("Fix:");
    expect(existsSync(join(dir, "sales.chart.html"))).toBe(false);
  });

  it("says so when the numbers are fine but the chart cannot be drawn yet", () => {
    put("sales.csv", SALES);
    put("log.json", JSON.stringify({ views: [{ chart: "line", measure: "revenue", by: "date", scale: "log" }] }));
    expect(show("sales.csv", "--spec", "log.json")).toMatchObject({ code: 1, out: expect.stringContaining("not-drawn-yet") });
  });

  it("gives an agent everything as JSON and leaves the disk alone", () => {
    put("sales.csv", SALES);
    const r = show("sales.csv", "--by", "region", "--json");
    const j = JSON.parse(r.out);
    expect(j).toMatchObject({ ok: true, rows: 12, chart: { chart: "bar", labels: ["North", "South"], total: 84 } });
    expect(JSON.stringify(j.fields)).not.toContain("2026-01-01");
    expect(existsSync(join(dir, "sales.chart.html"))).toBe(false);
  });

  it("makes a board that carries only the columns it uses, and says which", () => {
    put("crm.csv", "date,region,email,revenue,cost\n" + Array.from({ length: 40 }, (_, i) => `2026-01-${String((i % 31) + 1).padStart(2, "0")},${i % 3 ? "North" : "South"},p${i}@example.com,$${i + 1}.00,$${i}.50`).join("\n"));
    const r = show("crm.csv", "--board", "--lower-is-better", "cost", "--title", "Sales <b>so far</b>");
    expect([r.code, r.err]).toEqual([0, ""]);
    expect(r.out).toMatch(/The page holds 40 rows of date, region, revenue, cost,/);
    const html = read("crm.board.html");
    expect(html).toContain("z-board__tile");
    expect(html).not.toContain("@example.com");
    expect(html).not.toContain("<b>so far");
    const j = JSON.parse(show("crm.csv", "--board", "--json").out);
    expect(j.views[0]).toMatchObject({ title: "Revenue" });
  });

  it("opens a board on the longest stretch it can compare, and adds up what is in it", () => {
    put("d.csv", "date,revenue\n" + Array.from({ length: 100 }, (_, i) => `${new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)},$${i < 70 ? 1 : 2}.00`).join("\n"));
    const j = JSON.parse(show("d.csv", "--board", "--json").out);
    expect(j.views[0].chart).toMatchObject({ total: 60, range: { from: "2026-03-12", to: "2026-04-10" }, change: { now: 60, before: 30 } });
  });

  it("draws every view of a spec, and refuses them together when one would mislead", () => {
    put("sales.csv", SALES);
    put("ok.json", JSON.stringify({ source: "sales.csv", views: [{ chart: "stat", measure: "revenue" }, { measure: "revenue", by: "date" }, { chart: "donut", measure: "revenue", by: "region" }] }));
    expect(show("--spec", "ok.json")).toMatchObject({ code: 0, out: expect.stringContaining("Wrote sales.board.html") });
    put("bad.json", JSON.stringify({ source: "sales.csv", views: [{ chart: "stat", measure: "revenue" }, { chart: "bar", measure: "price", agg: "sum", by: "region" }] }));
    expect(show("--spec", "bad.json", "--out", "bad.html")).toMatchObject({ code: 1, out: expect.stringContaining("Refused (sum-of-average) at views[1].agg") });
    expect(existsSync(join(dir, "bad.html"))).toBe(false);
    expect(show("sales.csv", "--board", "--by", "region").err).toContain("--spec");
  });

  it("prints each bar's number and the dates, so that nobody has to run it twice", () => {
    put("sales.csv", SALES);
    expect(show("sales.csv", "--by", "region").out).toMatch(/North: \$60\.00 \(71\.4%\)\n {2}South: \$24\.00 \(28\.6%\)\nDates: 2026-01-01 to 2026-01-12\./);
  });

  it("does not overwrite a file it did not write", () => {
    put("sales.csv", SALES);
    put("mine.html", "mine");
    expect(show("sales.csv", "--out", "mine.html")).toMatchObject({ code: 2, err: expect.stringContaining("not written by zengin show") });
    expect(read("mine.html")).toBe("mine");
    expect([show("sales.csv").code, show("sales.csv").code]).toEqual([0, 0]);
  });

  it("wears the project's brand, unless told not to", () => {
    put("sales.csv", SALES);
    mkdirSync(join(dir, "src/theme"), { recursive: true });
    put("src/theme/brand.css", ":root { --color-primary: #123456; }");
    show("sales.csv");
    expect(read("sales.chart.html")).toContain("#123456");
    // The fonts a brand names are linked from the project's own page.
    put("index.html", '<head><link rel="stylesheet" data-zengin="fonts" href="https://fonts.googleapis.com/css2?family=Inter&amp;display=swap"><link rel="stylesheet" href="https://example.com/x.css"></head>');
    show("sales.csv");
    expect(read("sales.chart.html")).toContain('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter&amp;display=swap">');
    expect(read("sales.chart.html")).not.toContain("example.com");
    show("sales.csv", "--no-brand");
    expect(read("sales.chart.html")).not.toContain("#123456");
  });

  it("keeps markup in a table as text", () => {
    const bad = "</script><script>alert(1)</script>";
    put("x.csv", `name,revenue\n${bad},5\nB,3`);
    expect(show("x.csv", "--by", "name").code).toBe(0);
    expect(read("x.chart.html")).not.toContain("<script>alert");
  });

  it("reads JSON rows, and the same settings from a spec", () => {
    put("rows.json", JSON.stringify([{ region: "A", revenue: 5 }, { region: "B", revenue: 7 }, { region: "A", revenue: 4 }]));
    put("chart.json", JSON.stringify({ source: "rows.json", fields: { revenue: { kind: "money", currency: "EUR" } }, views: [{ measure: "revenue", by: "region" }] }));
    expect(JSON.parse(show("--spec", "chart.json", "--json").out).chart).toMatchObject({ labels: ["A", "B"], format: { currency: "EUR" }, total: 16 });
  });
});
