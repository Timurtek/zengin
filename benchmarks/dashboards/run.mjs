#!/usr/bin/env node
/**
 * Builds the dashboards. Prints the plan and stops unless --run is given: a real run spends money.
 * Finished builds are kept, so the same command resumes. See PROTOCOL.md.
 */
import { spawn, execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { ARMS, CLI, HERE, HOOK, ROOT, SKIP, STARTER, TASKS, parse, shuffle } from "./lib.mjs";

const o = parse(process.argv.slice(2), {
  run: false, agent: "claude", models: "claude-haiku-5-5,claude-sonnet-5-6,claude-opus-5-6", tasks: "", runs: 3,
  parallel: 2, "max-usd": 0, "max-usd-build": 5, minutes: 20, out: join(tmpdir(), "zengin-dashboards"), seed: "1",
});
const out = resolve(o.out);
const models = o.agent === "stub" ? ["stub"] : o.models.split(",");
const tasks = o.tasks ? TASKS.filter((t) => o.tasks.split(",").includes(t.id)) : TASKS;
const cells = shuffle(tasks.flatMap((t) => models.flatMap((model) => ARMS.flatMap((arm) => Array.from({ length: o.runs }, (_, i) => ({ task: t.id, model, arm, n: i + 1 }))))), o.seed);
const idOf = (c) => `${c.task}.${c.model}.${c.n}.${c.arm}`;
const resultOf = (c) => join(out, "builds", idOf(c), "result.json");
const left = cells.filter((c) => !existsSync(resultOf(c)));

console.log(`${cells.length} builds: ${tasks.length} tasks x ${models.length} models x ${o.runs} runs x ${ARMS.length} arms. ${cells.length - left.length} done, ${left.length} to go.\nModels: ${models.join(", ")}\nOutput: ${out}`);
if (!o.run) {
  console.log("\nNothing was run. Add --run and --max-usd <total> to build.");
  process.exit(0);
}
if (o.agent !== "stub" && !(o["max-usd"] > 0)) throw new Error("A real run needs --max-usd <total>: no new build starts once that much is spent.");
for (const p of [CLI, HOOK]) if (!existsSync(p)) throw new Error(`${p} is missing. Run pnpm build first.`);
// Agents read instruction files from every folder above them, which would reach both arms from outside the test.
for (let d = out; ; d = dirname(d)) {
  for (const f of ["CLAUDE.md", "AGENTS.md"]) if (existsSync(join(d, f))) throw new Error(`${join(d, f)} would be read by every build. Choose another --out.`);
  if (dirname(d) === d) break;
}

const modules = join(out, "starter", "node_modules");
if (!existsSync(join(out, "starter", ".ready"))) {
  console.log("Installing the starter once...");
  cpSync(STARTER, join(out, "starter"), { recursive: true, filter: (p) => !SKIP.has(p.split(/[\\/]/).pop()) });
  execFileSync("npm", ["ci", "--no-audit", "--no-fund"], { cwd: join(out, "starter"), stdio: "inherit", shell: true });
  writeFileSync(join(out, "starter", ".ready"), "");
}
const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
const dirty = execFileSync("git", ["status", "--porcelain", "packages", "benchmarks"], { cwd: ROOT, encoding: "utf8" }).trim() !== "";
if (dirty && o.agent !== "stub") throw new Error("Commit packages/ and benchmarks/ first: a result has to name the code it came from.");

function exec(cmd, args, { cwd, input = "", env = {}, minutes }) {
  return new Promise((done) => {
    const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, windowsHide: true });
    let stdout = "", stderr = "", timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      // The agent's own children outlive it on Windows unless the tree goes.
      if (process.platform === "win32") spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
      else child.kill("SIGKILL");
    }, minutes * 60_000);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => { clearTimeout(timer); done({ code: -1, stdout, stderr: String(e), timedOut }); });
    child.on("close", (code) => { clearTimeout(timer); done({ code, stdout, stderr, timedOut }); });
    child.stdin.end(input);
  });
}

/** The executable itself: a prompt must never pass through a shell. */
function claudeCommand() {
  if (process.platform !== "win32") return ["claude", []];
  const shim = execFileSync("where", ["claude"], { encoding: "utf8" }).split(/\r?\n/);
  const exe = shim.find((p) => p.endsWith(".exe"));
  if (exe) return [exe, []];
  const pkg = join(dirname(shim[0]), "node_modules", "@anthropic-ai", "claude-code");
  const bin = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8")).bin;
  const target = join(pkg, typeof bin === "string" ? bin : bin.claude);
  return target.endsWith(".exe") ? [target, []] : [process.execPath, [target]];
}
const [command, prefix] = o.agent === "stub" ? [process.execPath, [join(HERE, "stub-agent.mjs")]] : claudeCommand();

let spent = cells.filter((c) => existsSync(resultOf(c))).reduce((n, c) => n + (JSON.parse(readFileSync(resultOf(c), "utf8")).usd ?? 0), 0);
let stopped = "";

async function build(c) {
  const dir = join(out, "builds", idOf(c)), app = join(dir, "app");
  rmSync(dir, { recursive: true, force: true }); // an unfinished attempt of this same build
  cpSync(STARTER, app, { recursive: true, filter: (p) => !SKIP.has(p.split(/[\\/]/).pop()) });
  symlinkSync(modules, join(app, "node_modules"), "junction");
  // The one difference between the arms. It sits outside the project, where the agent does not see it.
  const settings = join(dir, "settings.json"), log = join(dir, "hook.jsonl");
  const hook = { type: "command", command: `node "${join(HERE, "hook-log.mjs").replaceAll("\\", "/")}" "${log.replaceAll("\\", "/")}"`, timeout: 60 };
  writeFileSync(settings, JSON.stringify(c.arm === "with" ? { hooks: { PostToolUse: [{ matcher: "Write|Edit|MultiEdit|Bash", hooks: [hook] }] } } : {}));
  const args = ["-p", "--model", c.model, "--output-format", "json", "--permission-mode", "acceptEdits", "--setting-sources", "project", "--settings", settings,
    "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence", "--max-budget-usd", String(o["max-usd-build"]),
    "--allowedTools", "Bash(npm run build),Bash(npm run typecheck)", "--disallowedTools", "WebFetch,WebSearch,Agent"];
  const started = Date.now();
  const r = await exec(command, [...prefix, ...args], { cwd: app, input: TASKS.find((t) => t.id === c.task).prompt, minutes: o.minutes, env: { CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" } });
  let reply = {};
  try { reply = JSON.parse(r.stdout); } catch { /* kept below as text */ }
  const usd = reply.total_cost_usd ?? 0;
  spent += usd;
  writeFileSync(join(dir, "agent.txt"), r.stdout + "\n" + r.stderr);
  // No reply at all is the harness or the account failing, not the model: leave it unfinished, and stop.
  if (!r.timedOut && !("result" in reply || "subtype" in reply)) { stopped ||= `${idOf(c)}: the agent gave no result. See ${join(dir, "agent.txt")}`; return; }
  if (reply.is_error && reply.api_error_status) { stopped ||= `${idOf(c)}: ${String(reply.result).slice(0, 200)}`; return; }
  writeFileSync(resultOf(c), JSON.stringify({ ...c, usd, seconds: Math.round((Date.now() - started) / 1000), turns: reply.num_turns, usage: reply.usage, outcome: r.timedOut ? "timeout" : (reply.subtype ?? "success"), commit, agent: o.agent }, null, 2));
  console.log(`${idOf(c)}  ${r.timedOut ? "timeout" : "done"}  $${spent.toFixed(2)} spent`);
}

const queue = [...left];
await Promise.all(Array.from({ length: o.parallel }, async () => {
  while (queue.length && !stopped) {
    if (o.agent !== "stub" && spent >= o["max-usd"]) { stopped ||= `--max-usd ${o["max-usd"]} reached`; break; }
    await build(queue.shift());
  }
}));
if (stopped) { console.error(`\nStopped. ${stopped}\nRun the same command to resume.`); process.exitCode = 1; }
