import { build, buildBoard, coordinates, DataError, formatValue, proposeViews, readTable, recommend, startState, validate, type BoardData, type BoardSpec, type ChartData, type Field, type FieldSpec, type Notice, type Problem, type Table, type ViewSpec } from "@zenginui/data";
import { chartCssFor, LAYOUT } from "@zenginui/registry";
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
  /** Several views that filter each other, in one page. A spec with more than one view asks for the same. */
  board?: boolean;
  title?: string;
  lowerIsBetter: string[];
  out?: string;
  force?: boolean;
  brandCss?: string;
  noBrand?: boolean;
  dir?: string;
}

const MARK = '<meta name="generator" content="zengin show">';
/** Drawn so far. The rules already cover the others, so a spec that names one is judged, then told it has to wait. */
const DRAWN = ["stat", "line", "area", "bar", "combo", "histogram", "donut", "scatter", "map", "table"];

// A file may hold anything, and some of it would move the cursor or recolor the terminal.
const plain = (s: string): string => s.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, " ");
const count = (n: number, what: string): string => `${n.toLocaleString("en-US")} ${what}${n === 1 ? "" : "s"}`;

/** `zengin show <table>`: one chart, or a board with --board, as a page that opens anywhere. */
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

  if (typeof spec.title === "string") opts = { ...opts, title: opts.title ?? spec.title };

  let table = readTable(input, { fields: spec.fields });
  const unpriced = opts.currency ? table.notices.filter((n) => n.code === "currency-unknown").map((n) => n.column!) : [];
  if (opts.currency) {
    const fields: Record<string, FieldSpec> = { ...spec.fields, ...Object.fromEntries(unpriced.map((c) => [c, { ...spec.fields?.[c], kind: "money" as const, currency: opts.currency! }])) };
    if (!unpriced.length) throw new Error("--currency found no money column without one.");
    // A table turned on its side has no such columns until it has been read.
    if (!table.notices.some((n) => n.code === "unpivoted")) table = readTable(input, { fields });
  }

  // An export taken in the morning holds part of its last day.
  const date = table.fields.find((f) => f.kind === "date");
  if (!spec.asOf && date && table.notices.some((n) => n.code === "day-unfinished" && n.column === date.name)) spec = { ...spec, asOf: date.values.reduce<string>((m, v) => (typeof v === "string" && v > m ? v : m), "") };

  if (opts.board || (Array.isArray(spec.views) && spec.views.length > 1)) {
    if (flags) throw new Error("A board takes its charts from a spec, or picks its own. Leave out --measure, --by and the rest, or put them in --spec under \"views\".");
    return board(spec, table, source, opts, cwd);
  }
  if (opts.lowerIsBetter.length) throw new Error("--lower-is-better is for a board: add --board.");

  const result = build(spec, table);
  const chart = result.charts[0] ?? null;
  const missing = chart && !DRAWN.includes(chart.chart) ? `a ${chart.chart}` : result.views[0]?.log ? "a log scale" : null;
  const problems: Problem[] = missing ? [...result.problems, { code: "not-drawn-yet", level: "error", message: `The numbers are right, but Zengin cannot draw ${missing} yet.`, fix: `Drawn today: ${DRAWN.join(", ")}.` }] : result.problems;
  const ok = result.ok && !missing;
  const notices = [...table.notices, ...(chart?.notices ?? [])];
  const suggestions = recommend(table, {}, { ...spec, views: undefined }).filter((s) => DRAWN.includes(s.view.chart));

  // The page's reader sees one chart: a note about a column it does not use says nothing to them.
  const view = result.views[0];
  const drawn = new Set([view?.measure, view?.against, view?.by, view?.split].flatMap((f) => (f ? [f.name, ...(f.of ?? [])] : [])));
  const toldOnPage = notices.filter((n) => (n.level === "warn" || n.code === "total-rows" || n.code === "folded") && (!n.column || drawn.has(n.column)));

  let written: string | undefined;
  if (ok && chart && !(opts.json && !opts.out)) {
    const title = opts.title ?? chart.title;
    written = await write({ kind: "chart", chart, source: basename(source), ...(opts.title ? { title } : {}), notes: [...new Set([...problems.map((p) => p.message), ...toldOnPage.map((n) => n.message)])] }, title, source, opts, cwd);
  }

  if (opts.json) {
    const fields = table.fields.map(({ values: _, ...f }) => f);
    return { text: JSON.stringify({ ok, source: basename(source), rows: table.size, fields, notices, problems, chart: ok ? chart : null, suggestions, ...(written ? { written } : {}) }, null, 2), exitCode: ok ? 0 : 1 };
  }
  const lines = [`${basename(source)}: ${count(table.size, "row")}, ${count(table.fields.length, "column")}.`, ...table.fields.map((f) => `  ${f.name.padEnd(Math.min(24, Math.max(...table.fields.map((x) => x.name.length))))}  ${meaning(f)}`), ""];
  if (!ok) return { text: plain(lines.join("\n") + "\n" + refusal(problems) + noticeText(notices)), exitCode: 1 };
  const why = flags ? undefined : suggestions.find((s) => s.view.chart === chart!.chart)?.reasons[0];
  lines.push(`${chart!.title}, as ${/^a/.test(chart!.chart) ? "an" : "a"} ${chart!.chart}${why ? `: ${why.charAt(0).toLowerCase()}${why.slice(1)}` : ""}.`);
  if (chart!.total !== null) lines.push(`Total: ${formatValue(chart!.total, chart!.format)} from ${count(chart!.rowsUsed, "row")}.`);
  // The numbers themselves, so that nobody has to open the page, or run this again, to quote one.
  const only = chart!.series.length === 1 && !chart!.grain && chart!.chart !== "scatter" ? chart!.series[0]! : null;
  // Hundreds of dots, or dots that are all alike, have nothing to read out one by one.
  const alike = chart!.map?.spots && (chart!.labels.length > 100 || new Set(only?.values).size < 2);
  const whole = chart!.agg === "sum" || chart!.agg === "rows" ? chart!.total : null;
  if (alike) lines.push(`  ${count(chart!.labels.length, "place")}, one dot each.`);
  else if (only) for (const [i, l] of chart!.labels.slice(0, 12).entries()) lines.push(`  ${l}: ${formatValue(only.values[i] ?? null, chart!.format)}${whole && only.values[i] ? ` (${((only.values[i]! / whole) * 100).toFixed(1)}%)` : ""}`);
  if (only && !alike && chart!.labels.length > 12) lines.push(`  and ${chart!.labels.length - 12} more, in the page.`);
  const days = table.fields.find((f) => f.kind === "date" && f.distinct > 1)?.values.filter((v): v is string => typeof v === "string") ?? [];
  const [from, to] = chart!.range ? [chart!.range.from, chart!.range.to] : [days.reduce((m, d) => (d < m ? d : m), days[0] ?? ""), days.reduce((m, d) => (d > m ? d : m), "")];
  if (from && !opts.where.length) lines.push(`Dates: ${from} to ${to}.`);
  const others = suggestions.slice(0, 5).filter((s) => s.view.chart !== chart!.chart || s.view.by !== result.views[0]?.by?.name);
  if (!flags && others.length) lines.push("Also fits:", ...others.slice(0, 3).map((s) => `  --chart ${s.view.chart} --measure ${shell(s.view.measure)}${s.view.by ? ` --by ${shell(s.view.by)}` : ""}`).map((l) => l.replace(" --measure undefined", "")));
  const warned = problems.filter((p) => p.level === "warn").map((p): Notice => ({ code: p.code, level: "warn", message: p.message, ...(p.fix ? { fix: p.fix } : {}) }));
  return { text: plain(lines.join("\n") + noticeText([...warned, ...notices]) + `\nWrote ${written}`), exitCode: 0 };
}

/** Days back a board opens on: the longest stretch with as long a stretch before it to compare with. Null shows every day. */
function openingRange(table: Table): string | null {
  const date = table.fields.find((f) => f.kind === "date" && f.distinct > 1);
  if (date?.grain !== "day") return null;
  const days = date.values.filter((v): v is string => typeof v === "string");
  const [from, to] = [days.reduce((m, d) => (d < m ? d : m)), days.reduce((m, d) => (d > m ? d : m))];
  const ages = [...new Set(days)].map((d) => (Date.parse(to) - Date.parse(d)) / 86_400_000);
  // Both stretches need rows on most days: a comparison with a nearly empty one says nothing.
  const full = (a: number, b: number): boolean => ages.filter((x) => x >= a && x < b).length * 2 >= b - a;
  const n = [90, 30, 7].find((d) => d * 2 <= (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1 && full(0, d) && full(d, 2 * d));
  return n ? `last-${n}-days` : null;
}

/** Only the columns the board shows, filters by or works its numbers out from: a page is sent to people, and a name or an email nobody charted has no place in it. */
function trim(table: Table, spec: BoardSpec): Table {
  const keep = new Set<string | undefined>([table.fields.find((f) => f.kind === "date" && f.distinct > 0)?.name, ...Object.keys(spec.where ?? {})]);
  for (const v of spec.views ?? []) for (const c of [v.measure, v.against, v.by, v.split]) keep.add(c);
  const at = spec.views?.some((v) => v.chart === "map" && !v.by) ? coordinates(table) : null;
  for (const f of [at?.lat, at?.lon, at?.name]) keep.add(f?.name);
  for (const f of table.fields) if (keep.has(f.name)) for (const c of [f.currencyField, ...(f.of ?? [])]) keep.add(c);
  return { ...table, lines: [], fields: table.fields.filter((f) => keep.has(f.name)), notices: table.notices.filter((n) => !n.column || keep.has(n.column)) };
}

async function board(given: BoardSpec, table: Table, source: string, opts: ShowOptions, cwd: string): Promise<{ text: string; exitCode: number }> {
  for (const c of opts.lowerIsBetter) if (!table.fields.some((f) => f.name === c)) throw new Error(`--lower-is-better ${c}: no such column. Columns: ${table.fields.map((f) => f.name).join(", ")}.`);
  // Nobody celebrates a rising ACOS. What was named wins; a cost is left alone, because spending more can be the plan.
  const falls = opts.lowerIsBetter.length ? opts.lowerIsBetter : table.fields.filter((f) => !f.values.some((v) => typeof v === "number" && v < 0) && /\b(t?acos|cpc|cpa|refunds?|returns|churn(ed)?|damaged|defects?|errors?|complaints|incidents|accidents|fatalities|bounce|lost)\b/i.test(f.name.replace(/_/g, " "))).map((f) => f.name);
  let spec: BoardSpec = given;
  const left: Problem[] = [];
  if (!spec.views?.length) {
    // Its own choice of views: one that would mislead is left out and named, instead of refusing them all.
    const held = Object.entries(given.where ?? {}).map(([c, v]) => [table.fields.find((f) => f.name === c), [v].flat().map(String)] as const);
    const rows = Array.from({ length: table.size }, (_, i) => i).filter((i) => held.every(([f, v]) => !f || v.includes(String(f.values[i]))));
    const views = proposeViews(table).filter((view) => {
      // One name left by the filter is nothing to compare.
      const by = view.chart === "stat" ? undefined : table.fields.find((f) => f.name === view.by);
      if (held.length && by && new Set(rows.map((i) => by.values[i])).size < 2) return false;
      const wrong = validate({ ...given, views: [view] }, table).problems.filter((p) => p.level === "error");
      left.push(...wrong);
      return !wrong.length;
    });
    const range = given.range === undefined ? openingRange(table) : null;
    if (views.length) spec = { ...given, ...(range ? { range, compare: "previous-period" as const } : {}), views };
  }
  const checked = validate(spec, table);
  const problems: Problem[] = [...checked.problems];
  checked.views.forEach((v, i) => {
    if (v?.log) problems.push({ code: "not-drawn-yet", level: "error", path: `views[${i}].scale`, message: "The numbers are right, but Zengin cannot draw a log scale yet.", fix: "Leave out the scale." });
  });
  const ok = spec.views?.length ? !problems.some((p) => p.level === "error") : false;
  const refused = ok || problems.some((p) => p.level === "error") ? problems : left;
  const small = trim(table, spec);
  const data: BoardData | null = ok ? buildBoard(spec, small) : null;
  const title = opts.title ?? titleOf(source);

  let written: string | undefined;
  if (data && !(opts.json && !opts.out)) {
    const { source: _, fields: __, ...rest } = spec;
    written = await write({ kind: "board", title, source: basename(source), table: small, spec: rest, lowerIsBetter: falls }, title, source, opts, cwd);
  }
  const held = small.fields.map((f) => f.name);
  if (opts.json) {
    const fields = table.fields.map(({ values: _, ...f }) => f);
    const views = data?.parts.map((p) => ({ title: p.title, chart: p.chart })) ?? [];
    return { text: JSON.stringify({ ok, source: basename(source), rows: table.size, fields, notices: table.notices, problems: ok ? [...problems, ...left] : refused, title, finding: data?.finding ?? null, views, filters: data?.filters.map((f) => f.name) ?? [], ...(written ? { written, columnsInPage: held } : {}) }, null, 2), exitCode: ok ? 0 : 1 };
  }
  const width = Math.min(24, Math.max(...table.fields.map((f) => f.name.length)));
  const lines = [`${basename(source)}: ${count(table.size, "row")}, ${count(table.fields.length, "column")}.`, ...table.fields.map((f) => `  ${f.name.padEnd(width)}  ${meaning(f)}`), ""];
  if (!data) return { text: plain(lines.join("\n") + "\n" + refusal(refused) + noticeText(table.notices)), exitCode: 1 };

  const shown = data.parts.find((p) => p.chart?.range)?.chart?.range;
  const state = startState(spec);
  lines.push(`${data.finding ?? title}.`, shown && state.range ? `Opens on ${shown.from} to ${shown.to}${state.compare ? ", against the same number of days before" : ""}. The reader can change the dates.` : "Opens on every row.");
  for (const p of data.parts) {
    const d = p.chart;
    const change = d?.change?.ratio;
    lines.push(`  ${d?.chart ?? p.view.chart ?? "chart"}: ${p.title}${d && d.total !== null && d.chart !== "scatter" ? `, ${formatValue(d.total, d.format)}` : ""}${typeof change === "number" ? ` (${change > 0 ? "+" : ""}${(change * 100).toFixed(1)}%)` : ""}`);
  }
  for (const p of left) lines.push(`Left out (${p.code}): ${p.message}`);
  lines.push(`The page holds ${count(small.size, "row")} of ${held.join(", ")}, so that its filters work. Whoever gets the file can read them.`);
  const warned = problems.map((p): Notice => ({ code: p.code, level: "warn", message: p.message, ...(p.fix ? { fix: p.fix } : {}) }));
  return { text: plain(lines.join("\n") + noticeText([...warned, ...table.notices]) + `\nWrote ${written}`), exitCode: 0 };
}

const nameOf = (source: string): string => basename(source).replace(/\.[^.]+$/, "");
const titleOf = (source: string): string => nameOf(source).replace(/[-_]+/g, " ").trim().replace(/^./, (c) => c.toUpperCase()) || "Board";

async function write(data: PageData, title: string, source: string, opts: ShowOptions, cwd: string): Promise<string> {
  const out = resolve(cwd, opts.out ?? `${nameOf(source)}.${data.kind}.html`);
  if (existsSync(out) && !opts.force && !readFileSync(out, "utf8").includes(MARK)) throw new Error(`${relative(cwd, out)} exists and was not written by zengin show. Choose another --out, or --force.`);
  const project = opts.dir ? resolve(cwd, opts.dir) : cwd;
  writeFileSync(out, await page(data, title, brandOf(project, opts), fontsOf(project, opts)));
  return (relative(cwd, out) || out).replace(/\\/g, "/");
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

const refusal = (problems: Problem[]): string => problems.filter((p, i) => p.level === "error" && problems.findIndex((q) => q.message === p.message) === i).map((p) => `Refused (${p.code})${p.path ? ` at ${p.path}` : ""}: ${p.message}${p.fix ? `\n  Fix: ${p.fix}` : ""}`).join("\n");

/** What was done to several columns alike, said once. */
const ALIKE: Record<string, (columns: string) => string> = {
  "role-guess": (c) => `Nothing in these names says whether they can be added up, so that is a guess: ${c}.`,
  "dollar-assumed": (c) => `"$" was read as US dollars in ${c}.`,
  "currency-unknown": (c) => `These look like money, but the table does not say which currency, so they are shown as plain numbers: ${c}.`,
};

function noticeText(given: Notice[]): string {
  const notices = given.flatMap((n, i): Notice[] => {
    if (given.findIndex((m) => m.message === n.message) !== i) return [];
    const alike = given.filter((m) => m.code === n.code);
    if (!ALIKE[n.code] || alike.length < 2) return [n];
    return given.findIndex((m) => m.code === n.code) === i ? [{ ...n, message: ALIKE[n.code]!(alike.map((m) => m.column).join(", ")) }] : [];
  });
  if (!notices.length) return "";
  return "\n\nWorth knowing:\n" + notices.map((n) => `  ${n.level === "warn" ? "!" : "-"} ${n.message}${n.lines?.length ? ` (line ${n.lines.join(", ")})` : ""}${n.fix ? `\n    ${n.fix}` : ""}`).join("\n");
}

/** The fonts link zengin theme and zengin brand keep in index.html. Google's only: the page may load no other. */
function fontsOf(project: string, opts: ShowOptions): string {
  const path = join(project, "index.html");
  if (opts.noBrand || opts.brandCss || !existsSync(path)) return "";
  const tag = (readFileSync(path, "utf8").match(/<link\b[^>]*>/g) ?? []).find((t) => t.includes('data-zengin="fonts"'));
  const href = /href="(https:\/\/fonts\.googleapis\.com\/[^"<>]*)"/.exec(tag ?? "")?.[1];
  return href ? `<link rel="stylesheet" href="${href}">\n` : "";
}

/** The project's own brand file, found where zengin brand and zengin theme write it. */
function brandOf(project: string, opts: ShowOptions): string {
  if (opts.noBrand) return "";
  const path = opts.brandCss ? resolve(project, opts.brandCss) : join(project, LAYOUT.brandCss);
  if (!existsSync(path)) {
    if (opts.brandCss) throw new Error(`No brand file at ${opts.brandCss}.`);
    return "";
  }
  const css = readFileSync(path, "utf8");
  // A brand written before chart colors were part of one gets its own here, and not the system's.
  return `${css}\n${chartCssFor(css) ?? ""}`;
}

const escape = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const inStyle = (css: string): string => css.replace(/<\/(?=style)/gi, "<\\/");

/** What the page is given. The same shapes as in show/page.tsx and show/board.tsx, which are bundled apart from this. */
type PageData =
  | { kind: "chart"; chart: ChartData; source: string; notes: string[]; title?: string }
  | { kind: "board"; title: string; source: string; table: Table; spec: BoardSpec; lowerIsBetter: string[] };

async function page(data: PageData, title: string, brand: string, fonts: string): Promise<string> {
  const at = (f: string): URL => new URL(`./show/${f}`, import.meta.url);
  const { render } = (await import(at("server.js").href)) as { render(data: unknown): string };
  // The page may load nothing but its own text, and fonts from Google when the brand asks for them. A board draws its own saved pictures.
  const policy = "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; script-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
${MARK}
<title>${escape(title)}</title>
${fonts}<style>${inStyle(readFileSync(at("page.css"), "utf8"))}</style>
<style>${inStyle(brand)}</style>
</head>
<body>
<main id="chart">${render(data)}</main>
<script type="application/json" id="data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script>${readFileSync(at(data.kind === "board" ? "client-board.js" : "client.js"), "utf8").replace(/<\/(?=script)/gi, "<\\/")}</script>
</body>
</html>
`;
}
