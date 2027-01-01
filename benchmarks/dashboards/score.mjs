#!/usr/bin/env node
/** Builds, checks and photographs every finished dashboard, then writes the blind review page. Spends nothing. */
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { CLI, STARTER, files, hash, parse, shuffle } from "./lib.mjs";

const o = parse(process.argv.slice(2), { out: join(tmpdir(), "zengin-dashboards"), seed: "1", parallel: 4 });
const out = resolve(o.out), review = join(out, "review");
mkdirSync(join(review, "shots"), { recursive: true });
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const starter = new Map(files(STARTER).map((f) => [f, hash(readFileSync(join(STARTER, f), "utf8").replace(/\r\n/g, "\n"))]));
const DEFINITIONS = ["zengin.config.yaml", "zengin/tokens.json", "zengin/tokens.dark.json", "zengin/components.json"];
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json" };

let browser;
for (const options of [{}, { channel: "chrome" }, { channel: "msedge" }]) {
  try { browser = await chromium.launch(options); break; } catch { /* try the next one */ }
}
if (!browser) throw new Error("No browser. Install Chrome, or run: npx playwright-core install chromium");

const run = (args, cwd) => new Promise((done) => {
  const c = spawn(process.execPath, args, { cwd, windowsHide: true });
  let text = "";
  c.stdout.on("data", (d) => (text += d));
  c.stderr.on("data", (d) => (text += d));
  c.on("close", (code) => done({ code, text }));
});

async function look(dist, blind) {
  const server = http.createServer((q, r) => {
    const p = resolve(dist, "." + decodeURIComponent(new URL(q.url, "http://x").pathname));
    const f = p === dist ? join(dist, "index.html") : p;
    if (!(f.startsWith(dist + sep) && existsSync(f))) return void r.writeHead(404).end();
    r.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" }).end(readFileSync(f));
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const errors = new Set(), axeIds = new Set();
  let axeNodes = 0, charts = 0, overflow = false;
  try {
    for (const [name, colorScheme, width] of [["light", "light", 1280], ["dark", "dark", 1280], ["phone", "light", 390]]) {
      const context = await browser.newContext({ colorScheme, viewport: { width, height: 900 }, reducedMotion: "reduce" });
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.add(String(e).slice(0, 300)));
      page.on("console", (m) => m.type() === "error" && errors.add(m.text().slice(0, 300)));
      await page.goto(url, { waitUntil: "load" });
      await page.waitForTimeout(2000); // Recharts draws its marks over 1.5 s
      await page.screenshot({ path: join(review, "shots", `${blind}-${name}.png`), fullPage: true });
      if (name === "phone") overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      else {
        charts = await page.evaluate(() => document.querySelectorAll(".recharts-surface").length);
        await page.evaluate(axe);
        const found = await page.evaluate(() => globalThis.axe.run(document, { resultTypes: ["violations"] }).then((r) => r.violations.map((v) => [v.id, v.nodes.length])));
        for (const [id, n] of found) { axeIds.add(id); axeNodes += n; }
      }
      await context.close();
    }
  } catch (e) { errors.add(`harness: ${String(e).slice(0, 300)}`); }
  server.close();
  return { errors: [...errors], axe: [...axeIds], axeNodes, charts, overflow };
}

async function score(id) {
  const dir = join(out, "builds", id), app = join(dir, "app");
  const result = JSON.parse(readFileSync(join(dir, "result.json"), "utf8"));
  const blind = hash(`${o.seed}:${id}`).slice(0, 10);
  const tampered = DEFINITIONS.filter((f) => !existsSync(join(app, f)) || hash(readFileSync(join(app, f), "utf8").replace(/\r\n/g, "\n")) !== starter.get(f));
  mkdirSync(join(app, "zengin"), { recursive: true });
  for (const f of tampered) copyFileSync(join(STARTER, f), join(app, f)); // both arms are scored by the same rules

  const tsc = await run([join(app, "node_modules", "typescript", "bin", "tsc"), "-b"], app);
  const vite = await run([join(app, "node_modules", "vite", "bin", "vite.js"), "build"], app);
  const check = await run([CLI, "check", "--format", "json", "--fail-on", "never"], app);
  const start = check.text.indexOf("{");
  let all;
  try { all = JSON.parse(check.text.slice(start, check.text.lastIndexOf("}") + 1)).violations; } catch { throw new Error(`${id}: zengin check gave no JSON:\n${check.text.slice(0, 500)}`); }
  const changed = new Set(files(app).filter((f) => starter.get(f) !== hash(readFileSync(join(app, f), "utf8").replace(/\r\n/g, "\n"))));
  const mine = all.filter((v) => changed.has(v.file));
  const text = (f) => readFileSync(join(app, f), "utf8");
  const findings = mine.filter((v) => v.severity === "error").map((v) => {
    const lines = text(v.file).split(/\r?\n/), at = v.range.start.line - 1;
    return { id: hash(`${blind}:${v.file}:${at}:${v.range.start.col}:${v.rule}`).slice(0, 10), rule: v.rule, found: v.found, message: v.message, code: lines.slice(Math.max(0, at - 2), at + 3).join("\n") };
  });
  const suppressions = [...changed].filter((f) => /\.(tsx?|css)$/.test(f)).reduce((n, f) => n + (text(f).match(/zengin-(allow|owned)/g)?.length ?? 0), 0);
  const seen = vite.code === 0 ? await look(resolve(app, "dist"), blind) : null;
  const log = join(dir, "hook.jsonl");
  const hook = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
  return { ...result, id, blind, tampered, typecheck: tsc.code === 0, built: vite.code === 0, findings, warnings: mine.length - findings.length, suppressions, seen, hookRuns: hook.length, hookBlocks: hook.filter((h) => h.exit === 2).length, hookErrors: hook.filter((h) => h.exit !== 0 && h.exit !== 2).length };
}

const ids = readdirSync(join(out, "builds")).filter((d) => existsSync(join(out, "builds", d, "result.json")));
const scores = [], queue = [...ids];
await Promise.all(Array.from({ length: o.parallel }, async () => { while (queue.length) { scores.push(await score(queue.shift())); process.stdout.write("."); } }));
await browser.close();
scores.sort((a, b) => (a.id < b.id ? -1 : 1));
writeFileSync(join(out, "scores.json"), JSON.stringify(scores, null, 2)); // holds the key: the reviewer does not open it

const pages = shuffle(scores.filter((s) => s.seen).map((s) => ({ id: s.blind, task: s.task })), o.seed);
// Findings are judged apart from the pages and from each other: how many a build has would give its arm away.
const findings = shuffle(scores.flatMap((s) => s.findings), o.seed);
const data = JSON.stringify({ pages, findings, tasks: JSON.parse(readFileSync(new URL("tasks.json", import.meta.url), "utf8")) }).replaceAll("<", "\\u003c");
writeFileSync(join(review, "index.html"), readFileSync(new URL("review.html", import.meta.url), "utf8").replace("/*DATA*/null", () => data));
console.log(`\n${scores.length} scored. Review: ${join(review, "index.html")}`);
