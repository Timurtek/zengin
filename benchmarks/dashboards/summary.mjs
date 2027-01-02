#!/usr/bin/env node
/** Joins the scores to the reviewer's answers and applies the pass marks in PROTOCOL.md, which were set before any build. */
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { ARMS, TASKS, hash, parse } from "./lib.mjs";

const o = parse(process.argv.slice(2), { out: join(tmpdir(), "zengin-dashboards"), answers: "" });
const scores = JSON.parse(readFileSync(join(resolve(o.out), "scores.json"), "utf8"));
const answers = o.answers ? JSON.parse(readFileSync(o.answers, "utf8")) : null;
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const arm = (rows, a) => rows.filter((s) => s.arm === a);
const f = (n) => n.toFixed(2);
const pct = (n) => `${(100 * n).toFixed(0)}%`;

const line = (name, get, show = f) => console.log(name.padEnd(42), ...ARMS.map((a) => show(mean(arm(scores, a).map(get))).padStart(10)));
console.log("".padEnd(42), ...ARMS.map((a) => a.padStart(10)));
console.log("builds".padEnd(42), ...ARMS.map((a) => String(arm(scores, a).length).padStart(10)));
line("compiles (types and bundle)", (s) => +(s.typecheck && s.built), pct);
line("ran out of time or budget", (s) => +(s.outcome !== "success"), pct);
line("checker errors left, per build", (s) => s.findings.length);
line("runtime errors, per build", (s) => s.seen?.errors.length ?? 0);
line("axe problems, per build", (s) => s.seen?.axeNodes ?? 0);
line("wider than a phone", (s) => +(s.seen?.overflow ?? false), pct);
line("suppressions written, per build", (s) => s.suppressions);
line("edited the definitions", (s) => +(s.tampered.length > 0), pct);
line("cost, USD per build", (s) => s.usd);
line("minutes per build", (s) => s.seconds / 60);
const w = arm(scores, "with");
console.log(`\nChecker ran in ${w.filter((s) => s.hookRuns > 0).length} of ${w.length} "with" builds, objected in ${w.filter((s) => s.hookBlocks > 0).length}, failed in ${w.filter((s) => s.hookErrors > 0).length}.`);

if (!answers) { console.log("\nNo verdict: these are the checker's own counts. Review the builds, then pass --answers answers.json."); process.exit(0); }
const openPages = scores.filter((s) => s.seen && !answers.pages[s.blind]).length, openFindings = scores.flatMap((s) => s.findings).filter((x) => !answers.findings[x.id]).length;
if (openPages || openFindings) { console.log(`\nNo verdict: ${openPages} pages and ${openFindings} findings are not reviewed yet.`); process.exit(1); }

const real = (s) => s.findings.filter((x) => answers.findings[x.id] === "real").length;
// A page that never built could not be reviewed; it counts as one defect, so failing is not a way to look clean.
const other = (s) => (s.seen ? Object.values(answers.pages[s.blind]).reduce((a, b) => a + b, 0) : 1);
/** 95% interval for with minus without, resampling whole prompts: builds of one prompt are not independent. */
function interval(get) {
  const tasks = TASKS.map((t) => t.id).filter((t) => scores.some((s) => s.task === t));
  const diffs = Array.from({ length: 4000 }, (_, i) => {
    const rows = tasks.flatMap((_, k) => { const t = tasks[parseInt(hash(`${i}:${k}`).slice(0, 8), 16) % tasks.length]; return scores.filter((s) => s.task === t); });
    return mean(arm(rows, "with").map(get)) - mean(arm(rows, "without").map(get));
  }).sort((a, b) => a - b);
  return [diffs[100], diffs[3899]];
}
const share = mean(arm(scores, "without").map((s) => +(real(s) > 0)));
const [r0, r1] = ARMS.map((a) => mean(arm(scores, a).map(real))), [o0, o1] = ARMS.map((a) => mean(arm(scores, a).map(other)));
const all = scores.flatMap((s) => s.findings), wrong = all.filter((x) => answers.findings[x.id] === "false").length;
const ir = interval(real), io = interval(other);
console.log(`\nReviewed, blind to the arm
1. Unchecked builds with a real defect the rules catch: ${pct(share)} (pass: 20% or more)   ${share >= 0.2 ? "PASS" : "STOP"}
2. Those defects per build: ${f(r0)} without, ${f(r1)} with (pass: half or fewer)   ${r0 > 0 && r1 <= r0 / 2 ? "PASS" : "STOP"}   difference ${f(r1 - r0)}, 95% ${f(ir[0])} to ${f(ir[1])}
3. Other defects per build: ${f(o0)} without, ${f(o1)} with (pass: no rise)   ${o1 <= o0 ? "PASS" : io[0] > 0 ? "STOP" : "UNCLEAR"}   difference ${f(o1 - o0)}, 95% ${f(io[0])} to ${f(io[1])}
Findings judged false: ${wrong} of ${all.length}`);
