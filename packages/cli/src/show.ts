import { build, DataError, formatValue, readTable, recommend, type BoardSpec, type ChartData, type Field, type FieldSpec, type Notice, type Problem, type Table, type ViewSpec } from "@zenginui/data";
import { LAYOUT } from "@zenginui/registry";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";

export interface ShowOptions {
  view: ViewSpec;
  range?: string;
  compare?: boolean;
  asOf?: string;
  where: string[];
  spec?: string;
  currency?: string;
  json?: boolean;
  out?: string;
  force?: boolean;
  brandCss?: string;
  noBrand?: boolean;
  dir?: string;
}

const MARK = '<meta name="generator" content="zengin show">';
/** Drawn so far. The rules already cover the others, so a spec that names one is judged, then told it has to wait. */
const DRAWN = ["stat", "line", "area", "bar", "table"];

// A file may hold anything, and some of it would move the cursor or recolor the terminal.
const plain = (s: string): string => s.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, " ");
const count = (n: number, what: string): string => `${n.toLocaleString("en-US")} ${what}${n === 1 ? "" : "s"}`;

/** `zengin show <table>`: one chart, as a page that opens anywhere. */
export async function runShow(file: string | undefined, opts: ShowOptions, cwd: string): Promise<{ text: string; exitCode: number }> {
  try {
    return await show(file, opts, cwd);
  } catch (e) {
    if (!(e instanceof DataError)) throw e;
    const problem: Problem = { code: e.code, level: "error", message: e.message, ...(e.fix ? { fix: e.fix } : {}) };
    return { text: opts.json ? JSON.stringify({ ok: false, problems: [problem] }, null, 2) : refusal([problem]), exitCode: 1 };
  }
}

async function show(file: string | undefined, opts: ShowOptions, cwd: string): Promise<{ text: string; exitCode: number }> {
  let spec: BoardSpec = {};
  let source = file ? resolve(cwd, file) : undefined;
  if (opts.spec) {
    const path = resolve(cwd, opts.spec);
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error(`${opts.spec} must hold a JSON object.`);
    spec = parsed as BoardSpec;
    if (!source && typeof spec.source === "string") source = resolve(dirname(path), spec.source);
  }
  if (!source) throw new Error("zengin show needs a table: zengin show sales.csv");
  if (!existsSync(source)) throw new Error(`No file at ${relative(cwd, source) || source}.`);
  const text = readFileSync(source, "utf8");
  if (text.includes("\u0000")) throw new Error(`${basename(source)} is not text. Save the sheet as CSV first.`);
  const input = /\.json$/i.test(source) ? jsonRows(text, basename(source)) : text;

  const flags = Object.keys(opts.view).length > 0;
  const where = Object.fromEntries(opts.where.map((w) => {
    const i = w.indexOf("=");
    if (i < 1) throw new Error(`--where takes column=value (got ${w}).`);
    return [w.slice(0, i), w.slice(i + 1)];
  }));
  spec = {
    ...spec,
    ...(opts.range ? { range: opts.range } : {}),
    ...(opts.compare ? { compare: "previous-period" as const } : {}),
    ...(opts.asOf ? { asOf: opts.asOf } : {}),
    ...(opts.where.length ? { where } : {}),
    ...(flags ? { views: [opts.view] } : {}),
  };

  let table = readTable(input, { fields: spec.fields });
  const unpriced = opts.currency ? table.notices.filter((n) => n.code === "currency-unknown").map((n) => n.column!) : [];
  if (opts.currency) {
    const fields: Record<string, FieldSpec> = { ...spec.fields, ...Object.fromEntries(unpriced.map((c) => [c, { ...spec.fields?.[c], kind: "money" as const, currency: opts.currency! }])) };
    if (!unpriced.length) throw new Error("--currency found no money column without one.");
    // A table turned on its side has no such columns until it has been read.
    if (!table.notices.some((n) => n.code === "unpivoted")) table = readTable(input, { fields });
  }

  const views = Array.isArray(spec.views) ? spec.views.length : 1;
  const result = build({ ...spec, ...(views > 1 ? { views: spec.views!.slice(0, 1) } : {}) }, table);
  const chart = result.charts[0] ?? null;
  const missing = chart && !DRAWN.includes(chart.chart) ? `a ${chart.chart}` : chart?.chart === "area" && chart.stacked ? "a stacked area" : result.views[0]?.log ? "a log scale" : null;
  const problems: Problem[] = missing ? [...result.problems, { code: "not-drawn-yet", level: "error", message: `The numbers are right, but Zengin cannot draw ${missing} yet.`, fix: `Drawn today: ${DRAWN.join(", ")}.` }] : result.problems;
  const ok = result.ok && !missing;
  const notices = [...table.notices, ...(chart?.notices ?? [])];
  const suggestions = recommend(table, {}, { ...spec, views: undefined }).filter((s) => DRAWN.includes(s.view.chart));

  const project = opts.dir ? resolve(cwd, opts.dir) : cwd;
  let written: string | undefined;
  if (ok && chart && !(opts.json && !opts.out)) {
    const out = resolve(cwd, opts.out ?? `${basename(source).replace(/\.[^.]+$/, "")}.chart.html`);
    if (existsSync(out) && !opts.force && !readFileSync(out, "utf8").includes(MARK)) throw new Error(`${relative(cwd, out)} exists and was not written by zengin show. Choose another --out, or --force.`);
    writeFileSync(out, await page(chart, basename(source), [...problems.map((p) => p.message), ...notices.filter((n) => n.level === "warn" || n.code === "total-rows" || n.code === "folded").map((n) => n.message)], brandOf(project, opts)));
    written = (relative(cwd, out) || out).replace(/\\/g, "/");
  }

  if (opts.json) {
    const fields = table.fields.map(({ values: _, ...f }) => f);
    return { text: JSON.stringify({ ok, source: basename(source), rows: table.size, fields, notices, problems, chart: ok ? chart : null, suggestions, ...(written ? { written } : {}) }, null, 2), exitCode: ok ? 0 : 1 };
  }
  const lines = [`${basename(source)}: ${count(table.size, "row")}, ${count(table.fields.length, "column")}.`, ...table.fields.map((f) => `  ${f.name.padEnd(Math.min(24, Math.max(...table.fields.map((x) => x.name.length))))}  ${meaning(f)}`), ""];
  if (!ok) return { text: plain(lines.join("\n") + "\n" + refusal(problems) + noticeText(notices)), exitCode: 1 };
  const why = flags ? undefined : suggestions.find((s) => s.view.chart === chart!.chart)?.reasons[0];
  lines.push(`${chart!.title}, as a ${chart!.chart}${why ? `: ${why.charAt(0).toLowerCase()}${why.slice(1)}` : ""}.`);
  if (chart!.total !== null) lines.push(`Total: ${formatValue(chart!.total, chart!.format)} from ${count(chart!.rowsUsed, "row")}.`);
  if (views > 1) lines.push(`The spec has ${views} views; this shows the first.`);
  const others = suggestions.slice(0, 5).filter((s) => s.view.chart !== chart!.chart || s.view.by !== result.views[0]?.by?.name);
  if (!flags && others.length) lines.push("Also fits:", ...others.slice(0, 3).map((s) => `  --chart ${s.view.chart} --measure ${shell(s.view.measure)}${s.view.by ? ` --by ${shell(s.view.by)}` : ""}`).map((l) => l.replace(" --measure undefined", "")));
  const warned = problems.filter((p) => p.level === "warn").map((p): Notice => ({ code: p.code, level: "warn", message: p.message, ...(p.fix ? { fix: p.fix } : {}) }));
  return { text: plain(lines.join("\n") + noticeText([...warned, ...notices]) + `\nWrote ${written}`), exitCode: 0 };
}

const shell = (s: string | undefined): string => (s && /[^\w.-]/.test(s) ? `"${s}"` : String(s));

function jsonRows(text: string, name: string): Record<string, unknown>[] {
  const v: unknown = JSON.parse(text);
  const rows = Array.isArray(v) ? v : typeof v === "object" && v !== null ? Object.values(v).find(Array.isArray) : undefined;
  if (!rows || !rows.every((r: unknown) => typeof r === "object" && r !== null && !Array.isArray(r))) throw new Error(`${name} must hold a list of objects, one per row.`);
  return rows as Record<string, unknown>[];
}

function meaning(f: Field): string {
  if (f.kind === "date") return `dates, by ${f.grain}`;
  if (f.of) return `a rate: ${f.of[0]} ÷ ${f.of[1]}`;
  if (f.kind === "id") return "an id, never added up";
  if (f.role === "none") return `${f.kind === "text" ? "text" : "names"}, ${f.distinct} different`;
  const how = { additive: "adds up", snapshot: "a level: adds up across groups, not over time", average: "never added up", none: "" }[f.role];
  return `${typeof f.format === "object" ? f.format.currency : f.format === "percent" ? "percent" : "number"}, ${how}`;
}

const refusal = (problems: Problem[]): string => problems.filter((p) => p.level === "error").map((p) => `Refused (${p.code})${p.path ? ` at ${p.path}` : ""}: ${p.message}${p.fix ? `\n  Fix: ${p.fix}` : ""}`).join("\n");

function noticeText(notices: Notice[]): string {
  if (!notices.length) return "";
  return "\n\nWorth knowing:\n" + notices.map((n) => `  ${n.level === "warn" ? "!" : "-"} ${n.message}${n.lines?.length ? ` (line ${n.lines.join(", ")})` : ""}${n.fix ? `\n    ${n.fix}` : ""}`).join("\n");
}

/** The project's own brand file, found where zengin brand and zengin theme write it. */
function brandOf(project: string, opts: ShowOptions): string {
  if (opts.noBrand) return "";
  const path = opts.brandCss ? resolve(project, opts.brandCss) : join(project, LAYOUT.brandCss);
  if (!existsSync(path)) {
    if (opts.brandCss) throw new Error(`No brand file at ${opts.brandCss}.`);
    return "";
  }
  return readFileSync(path, "utf8");
}

const escape = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const inStyle = (css: string): string => css.replace(/<\/(?=style)/gi, "<\\/");

async function page(chart: ChartData, source: string, notes: string[], brand: string): Promise<string> {
  const at = (f: string): URL => new URL(`./show/${f}`, import.meta.url);
  const { render } = (await import(at("server.js").href)) as { render(data: unknown): string };
  const data = { chart, source, notes: [...new Set(notes)] };
  // The page may load nothing but its own text, and fonts from Google when the brand asks for them.
  const policy = "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
${MARK}
<title>${escape(chart.title)}</title>
<style>${inStyle(readFileSync(at("page.css"), "utf8"))}</style>
<style>${inStyle(brand)}</style>
</head>
<body>
<main id="chart">${render(data)}</main>
<script type="application/json" id="data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script>${readFileSync(at("client.js"), "utf8").replace(/<\/(?=script)/gi, "<\\/")}</script>
</body>
</html>
`;
}
