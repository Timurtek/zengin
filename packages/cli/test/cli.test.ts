import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_CHECK, findConfig, runCheck } from "../src/check.js";
import { renderGithub, renderJson, renderPretty } from "../src/format-cli.js";
import { AGENT_WIRING } from "@zenginui/engine";
import { admits, runDoctor } from "../src/doctor.js";
import { init, initFromClaudeDesign, initFromShadcn } from "../src/init.js";
import { historyPath, renderRollup, runReport, runRollup } from "../src/report.js";
import { refreshAgentsBlock, runAgents } from "../src/agents.js";
import { explain, helpFor, parseArgs } from "../src/index.js";
import { runFigma, type ScaffoldOptions } from "../src/scaffold.js";
import { figmaToHex, hexToFigma, type FigmaColor, type FigmaValue, type LocalVariables, type VariablesPayload } from "@zenginui/figma";

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, "..", "..", "engine", "test", "fixtures");
const project = join(fixtures, "project-css");
const expectedCount = JSON.parse(readFileSync(join(fixtures, "expected", "violations-css.json"), "utf8")).length as number;

const opts = (over: Partial<Parameters<typeof runCheck>[0]> = {}) => ({ ...DEFAULT_CHECK, cwd: project, ...over });

describe("zengin check", () => {
  it("checks the whole scope and matches the engine snapshot count", async () => {
    const r = await runCheck(opts());
    expect(r.violations).toHaveLength(expectedCount);
    expect(r.exitCode).toBe(1);
    expect(r.system).toEqual({ package: "@zenginui/ui", version: "1.2.0" });
  });

  it("accepts files and directories, relative to cwd", async () => {
    const one = await runCheck(opts({ paths: ["src/features/review/RejectButton.tsx"] }));
    expect(one.filesChecked).toBe(1);
    expect(one.violations.every((v) => v.file === "src/features/review/RejectButton.tsx")).toBe(true);

    const dir = await runCheck(opts({ paths: ["src/features"] }));
    expect(dir.filesChecked).toBeGreaterThan(1);

    await expect(runCheck(opts({ paths: ["src/nope.tsx"] }))).rejects.toThrow(/Path not found/);
  });

  it("still resolves className through stylesheets outside the selection", async () => {
    const r = await runCheck(opts({ paths: ["src/features/review/RejectButton.tsx"] }));
    expect(r.violations.some((v) => v.rule === "classname-policy" && v.found === "reject-button")).toBe(true);
  });

  it("filters by rule and severity and honours fail-on", async () => {
    const rules = await runCheck(opts({ rules: ["unknown-prop-value"] }));
    expect(rules.violations.every((v) => v.rule === "unknown-prop-value")).toBe(true);

    const never = await runCheck(opts({ failOn: "never" }));
    expect(never.exitCode).toBe(0);
    expect(never.violations).toHaveLength(expectedCount);

    const warnOnly = await runCheck(opts({ severity: "warn" }));
    expect(warnOnly.violations).toHaveLength(0);
    expect(warnOnly.exitCode).toBe(0);
  });

  it("finds the config walking up and fails clearly without one", () => {
    expect(findConfig(undefined, join(project, "src", "features"))).toBe(join(project, "zengin.config.yaml"));
    expect(() => findConfig(undefined, tmpdir())).toThrow(/zengin init/);
  });
});

describe("formats", () => {
  it("emits GitHub workflow commands with escaped fields", async () => {
    const r = await runCheck(opts({ paths: ["src/features/review/approve-bar.css"] }));
    const out = renderGithub(r);
    const lines = out.split("\n");
    expect(lines[0]).toMatch(/^::error file=src\/features\/review\/approve-bar\.css,line=\d+,endLine=\d+,col=\d+,endColumn=\d+,title=zengin color-literal::/);
    expect(lines[0]).not.toMatch(/\n/);
    expect(lines.at(-1)).toMatch(/1 files checked/);
  });

  it("emits JSON with the full violation shape", async () => {
    const r = await runCheck(opts({ paths: ["src/features/review/approve-bar.css"] }));
    const j = JSON.parse(renderJson(r));
    expect(j.exitCode).toBe(1);
    expect(j.violations[0]).toHaveProperty("fix.confidence");
    expect(j.summary.byRule).toHaveProperty("color-literal");
  });

  it("renders a readable pretty report", async () => {
    const r = await runCheck(opts({ paths: ["src/features/review/approve-bar.css"] }));
    const out = renderPretty(r, 200);
    expect(out).toContain("src/features/review/approve-bar.css");
    expect(out).toMatch(/error\s+color-literal/);
    expect(out).toContain("fix (exact)  var(--color-primary)");
    expect(out).toMatch(/1 file checked against @zenginui\/ui@1\.2\.0/);
  });
});

describe("arguments", () => {
  it("parses commands, positionals and options", () => {
    const p = parseArgs(["check", "src/a.tsx", "--changed", "origin/main", "--rule", "color-literal", "--format=github", "--fail-on", "warn"], "/x");
    expect(p.command).toBe("check");
    expect(p.check).toMatchObject({ paths: ["src/a.tsx"], changed: "origin/main", rules: ["color-literal"], format: "github", failOn: "warn" });

    expect(parseArgs(["src/a.tsx"], "/x")).toMatchObject({ command: "check", check: { paths: ["src/a.tsx"] } });
    expect(parseArgs(["--changed", "--staged"], "/x").check).toMatchObject({ changed: "HEAD", staged: true });
    expect(parseArgs(["explain", "unknown-prop"], "/x")).toMatchObject({ command: "explain", positional: ["unknown-prop"] });
    expect(() => parseArgs(["--format", "xml"], "/x")).toThrow(/--format/);
    expect(() => parseArgs(["--rule", "nope"], "/x")).toThrow(/Unknown rule/);
  });

  it("explains rules", () => {
    expect(explain("classname-policy")).toMatch(/^classname-policy \(contract\)/);
    expect(explain(undefined)).toContain("zengin-allow");
  });
});

describe("zengin init", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "zengin-init-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("writes a template and refuses to overwrite", () => {
    const path = init(dir);
    expect(existsSync(path)).toBe(true);
    expect(readFileSync(path, "utf8")).toContain("system:");
    expect(() => init(dir)).toThrow(/already exists/);
  });

  it("derives definitions from a shadcn project with --from shadcn, then checks it", async () => {
    const shadcn = mkdtempSync(join(tmpdir(), "zengin-shadcn-"));
    try {
      cpSync(join(fixtures, "..", "..", "..", "adapter-shadcn", "test", "fixtures", "tw3"), shadcn, { recursive: true });
      const report = initFromShadcn(shadcn, false);
      expect(report).toMatch(/Wrote zengin\/tokens\.json, zengin\/components\.json, zengin\.config\.yaml, zengin\/tokens\.dark\.json/);
      expect(report).toMatch(/Components: 5 from components\/ui/);
      expect(() => initFromShadcn(shadcn, false)).toThrow(/--force/);
      const r = await runCheck({ ...DEFAULT_CHECK, cwd: shadcn });
      expect(r.summary.byRule).toEqual({ "unknown-prop-value": 1, "component-substitution": 1, "color-literal": 1 });
    } finally {
      rmSync(shadcn, { recursive: true, force: true });
    }
  });

  it("derives definitions from a Claude Design export with --from claude-design, then checks it", async () => {
    const parsed = parseArgs(["init", "--from", "claude-design", "--dir", "export", "--force"], "/x");
    expect(parsed.init).toEqual({ from: "claude-design", dir: "export", force: true, tokens: [] });

    const exported = mkdtempSync(join(tmpdir(), "zengin-claude-design-"));
    try {
      cpSync(join(fixtures, "..", "..", "..", "adapter-css", "test", "fixtures", "claude-design"), exported, { recursive: true });
      const report = initFromClaudeDesign(exported, false);
      expect(report).toMatch(/^Wrote .*zengin[\\/]tokens\.json.*zengin[\\/]components\.json.*zengin\.config\.yaml/);
      expect(existsSync(join(exported, "zengin.config.yaml"))).toBe(true);
      expect(existsSync(join(exported, "zengin", "components.json"))).toBe(true);
      expect(() => initFromClaudeDesign(exported, false)).toThrow(/Refusing to overwrite.*--force/);
      expect(initFromClaudeDesign(exported, true)).toMatch(/^Wrote /);
      const r = await runCheck({ ...DEFAULT_CHECK, cwd: exported });
      expect(r.system.package).toBeTruthy();
    } finally {
      rmSync(exported, { recursive: true, force: true });
    }
  });

  it("runs `zengin init --from claude-design --dir` through the built command", () => {
    const bin = join(here, "..", "dist", "index.js");
    const run = (dir: string, ...extra: string[]) => spawnSync(process.execPath, [bin, "init", "--from", "claude-design", "--dir", dir, ...extra], { encoding: "utf8" });
    const exported = mkdtempSync(join(tmpdir(), "zengin-claude-design-bin-"));
    const empty = mkdtempSync(join(tmpdir(), "zengin-claude-design-bin-empty-"));
    try {
      cpSync(join(fixtures, "..", "..", "..", "adapter-css", "test", "fixtures", "claude-design"), exported, { recursive: true });
      const first = run(exported);
      expect(first.status).toBe(0);
      expect(first.stdout).toMatch(/^Wrote .*zengin\.config\.yaml/);
      expect(existsSync(join(exported, "zengin", "tokens.json"))).toBe(true);
      const again = run(exported);
      expect(again.status).not.toBe(0);
      expect(again.stderr).toMatch(/Refusing to overwrite.*--force/);
      expect(run(exported, "--force").status).toBe(0);
      const missing = run(empty);
      expect(missing.status).not.toBe(0);
      expect(missing.stderr).toMatch(/No _ds_manifest\.json/);
    } finally {
      rmSync(exported, { recursive: true, force: true });
      rmSync(empty, { recursive: true, force: true });
    }
  });

  it("through the built command, refuses a missing stylesheet and a link out of the export", () => {
    const bin = join(here, "..", "dist", "index.js");
    const run = (dir: string, ...extra: string[]) => spawnSync(process.execPath, [bin, "init", "--from", "claude-design", "--dir", dir, ...extra], { encoding: "utf8" });
    const source = join(fixtures, "..", "..", "..", "adapter-css", "test", "fixtures", "claude-design");
    const exported = mkdtempSync(join(tmpdir(), "zengin-claude-design-bin-bad-"));
    const outside = mkdtempSync(join(tmpdir(), "zengin-claude-design-bin-outside-"));
    try {
      cpSync(source, exported, { recursive: true });
      const manifest = JSON.parse(readFileSync(join(exported, "_ds_manifest.json"), "utf8")) as { globalCssPaths: string[] };
      writeFileSync(join(exported, "_ds_manifest.json"), JSON.stringify({ ...manifest, globalCssPaths: [...manifest.globalCssPaths, "tokens/missing.css"] }));
      const missing = run(exported);
      expect(missing.status).not.toBe(0);
      expect(missing.stderr).toMatch(/globalCssPaths\[2\] "tokens\/missing\.css" does not exist/);
      writeFileSync(join(exported, "_ds_manifest.json"), JSON.stringify(manifest));

      symlinkSync(outside, join(exported, "zengin"), "junction");
      for (const extra of [[], ["--force"]]) {
        const escaped = run(exported, ...extra);
        expect(escaped.status).not.toBe(0);
        expect(escaped.stderr).toMatch(/outside the export/);
      }
      expect(readdirSync(outside)).toEqual([]);
    } finally {
      rmSync(exported, { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it("says --from claude-design needs an export when there is no manifest", () => {
    const empty = mkdtempSync(join(tmpdir(), "zengin-claude-design-empty-"));
    try {
      expect(() => initFromClaudeDesign(empty, false)).toThrow(/No _ds_manifest\.json/);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

  it("rejects an unknown --from", () => {
    expect(() => parseArgs(["init", "--from", "mui"], "/x")).toThrow(/--from supports "shadcn"/);
    expect(parseArgs(["init", "--from", "shadcn", "--dir", "../app", "--force"], "/x").init).toEqual({ from: "shadcn", dir: "../app", force: true, tokens: [] });
    expect(parseArgs(["init", "--from", "package", "@dub/ui", "--tokens", "../../packages/tailwind-config/themes.css", "--tokens=a.css,b.css"], "/x").init.tokens).toEqual(["../../packages/tailwind-config/themes.css", "a.css", "b.css"]);
  });
});

describe("zengin report and rollup", () => {
  it("builds a snapshot for a project and rolls two snapshots up with deltas", async () => {
    const tailwind = await runReport({ cwd: project.replace("project-css", "project"), repo: "acme/tailwind", includeViolations: false });
    const css = await runReport({ cwd: project, repo: "acme/css", includeViolations: false });
    expect(tailwind.schema).toBe("zengin-report/1");
    expect(tailwind.summary.total).toBe(21);
    expect(tailwind.inventory.suppressions).toBe(2);
    expect(css.inventory.components["Button"]).toBeDefined();

    const dir = mkdtempSync(join(tmpdir(), "zengin-rollup-"));
    try {
      writeFileSync(join(dir, "a.json"), JSON.stringify(tailwind));
      writeFileSync(join(dir, "b.json"), JSON.stringify(css));
      const first = runRollup({ cwd: dir, snapshots: ["a.json", "b.json"] });
      expect(first.totals.repos).toBe(2);
      expect(first.totals.violations).toBe(tailwind.summary.total + css.summary.total);
      expect(first.system.versionsInUse).toEqual(["1.2.0"]);
      writeFileSync(join(dir, "prev.json"), renderRollup(first, "json"));

      const md = renderRollup(runRollup({ cwd: dir, snapshots: ["a.json", "b.json"], previous: "prev.json" }), "markdown");
      expect(md).toContain("| acme/tailwind |");
      expect(md).toContain("| 21 (0) |"); // delta against the identical previous rollup
      expect(md).toContain("acme/tailwind: 1 zengin-allow comment without a reason.");
      const html = renderRollup(first, "html");
      expect(html).toContain("<!doctype html>");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("files snapshots as a history and rolls a directory up with trends", async () => {
    const dir = mkdtempSync(join(tmpdir(), "zengin-history-"));
    try {
      const older = await runReport({ cwd: project, repo: "acme/css", includeViolations: false, at: "2026-09-01T06:00:00Z", commit: "aaaaaaa", ref: "main" });
      const newer = await runReport({ cwd: project, repo: "acme/css", includeViolations: false, at: "2026-09-08T06:00:00Z" });
      for (const s of [older, newer]) {
        const target = historyPath(join(dir, "reports"), s);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, JSON.stringify(s));
      }
      expect(historyPath("reports", older).replace(/\\/g, "/")).toBe("reports/acme-css/2026-09-01T06-00-00Z.json");
      expect(older.repo.commit).toBe("aaaaaaa");
      expect(older.generatedAt).toBe("2026-09-01T06:00:00.000Z");
      writeFileSync(join(dir, "reports", "latest.html"), "<!doctype html>"); // the rollup's own output beside the runs is ignored
      const r = runRollup({ cwd: dir, snapshots: ["reports"] });
      expect(r.history.repos["acme/css"]!.map((p) => p.at.slice(0, 10))).toEqual(["2026-09-01", "2026-09-08"]);
      expect(r.repos[0]!.delta).toEqual({ violations: 0, suppressions: 0, adoptionUses: 0 });
      expect(renderRollup(r, "html")).toContain("Over time");
      expect(() => runRollup({ cwd: dir, snapshots: ["reports/latest.html"] })).toThrow(/not a zengin report snapshot/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("parses the report and rollup options", () => {
    expect(parseArgs(["fonts", "geist", "--self-host"], "/x")).toMatchObject({ command: "fonts", positional: ["geist"], scaffold: { selfHost: true } });
    expect(parseArgs(["icons", "tabler"], "/x")).toMatchObject({ command: "icons", positional: ["tabler"] });
    expect(parseArgs(["create", "app", "--framework", "next"], "/x")).toMatchObject({ command: "create", scaffold: { framework: "next" } });
    expect(() => parseArgs(["create", "app", "--framework", "remix"], "/x")).toThrow(/vite or next/);
    expect(parseArgs(["upgrade", "button", "--write", "--force"], "/x")).toMatchObject({ command: "upgrade", positional: ["button"], scaffold: { write: true, force: true } });
    expect(parseArgs(["brand", "--name", "Acme", "--fonts", "plex"], "/x")).toMatchObject({ command: "brand", scaffold: { name: "Acme", fonts: "plex" } });
    expect(parseArgs(["report", "--into", "reports", "--at", "2026-09-01T00:00:00Z", "--commit", "abc", "--ref", "main"], "/x")).toMatchObject({ command: "report", report: { into: "reports", at: "2026-09-01T00:00:00Z", commit: "abc", ref: "main" } });
    expect(parseArgs(["report", "--repo", "acme/x", "--include-violations", "--out", "r.json"], "/x")).toMatchObject({ command: "report", report: { repo: "acme/x", includeViolations: true, out: "r.json" } });
    expect(parseArgs(["rollup", "a.json", "b.json", "--previous", "p.json", "--format", "html"], "/x")).toMatchObject({ command: "rollup", positional: ["a.json", "b.json"], rollup: { previous: "p.json", format: "html" } });
    expect(() => parseArgs(["rollup", "a.json", "--format", "github"], "/x")).toThrow(/markdown, json or html/);
    expect(parseArgs(["check", "--format", "github"], "/x").check.format).toBe("github");
  });

  it("rejects files that are not snapshots", () => {
    const dir = mkdtempSync(join(tmpdir(), "zengin-rollup-bad-"));
    try {
      writeFileSync(join(dir, "x.json"), "{}");
      expect(() => runRollup({ cwd: dir, snapshots: ["x.json"] })).toThrow(/not a zengin report snapshot/);
      expect(() => runRollup({ cwd: dir, snapshots: [] })).toThrow(/at least one snapshot/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("--changed and --staged against a real git repo", () => {
  let dir: string;
  const g = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "zengin-git-"));
    cpSync(join(fixtures, "system"), join(dir, "system"), { recursive: true });
    cpSync(project, join(dir, "project-css"), { recursive: true });
    g("init", "-q");
    g("config", "user.email", "t@example.com");
    g("config", "user.name", "t");
    g("add", "-A");
    g("commit", "-q", "-m", "base");
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("checks only files changed since the ref, including untracked ones", async () => {
    const proj = join(dir, "project-css");
    writeFileSync(join(proj, "src", "features", "review", "New.tsx"), `export const N = () => <div style={{ color: "#3B82F6" }} />;\n`);
    const r = await runCheck({ ...DEFAULT_CHECK, cwd: proj, changed: "HEAD" });
    expect(r.filesChecked).toBe(1);
    expect(r.violations.map((v) => v.file)).toEqual(["src/features/review/New.tsx"]);

    g("add", "-A");
    const staged = await runCheck({ ...DEFAULT_CHECK, cwd: proj, staged: true });
    expect(staged.filesChecked).toBe(1);

    g("commit", "-q", "-m", "add new");
    const clean = await runCheck({ ...DEFAULT_CHECK, cwd: proj, changed: "HEAD" });
    expect(clean.filesChecked).toBe(0);
    expect(clean.exitCode).toBe(0);

    const sinceBase = await runCheck({ ...DEFAULT_CHECK, cwd: proj, changed: "HEAD~1" });
    expect(sinceBase.filesChecked).toBe(1);
  });
});


describe("zengin doctor", () => {
  let dir = "";

  const write = (rel: string, content: unknown): void => {
    const p = join(dir, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, typeof content === "string" ? content : `${JSON.stringify(content, null, 2)}\n`);
  };
  const read = <T,>(rel: string): T => JSON.parse(readFileSync(join(dir, rel), "utf8")) as T;
  const ids = (fix = false): string[] => runDoctor({ cwd: dir, fix }).findings.filter((f) => f.level !== "ok").map((f) => f.id);

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "zengin-doctor-"));
    // A project shaped like one `create` writes, wired the way every project created before 0.4.0 was.
    write("zengin.config.yaml", `system:\n  package: "@/components/ui"\n  version: "0.1.0"\n  definitions: ./zengin\nscope:\n  include: ["src/**/*.{ts,tsx,css}"]\n  ownership: ["src/components/ui/**"]\n`);
    write("zengin/tokens.json", { color: { primary: { $type: "color", $value: "#2563eb" } } });
    write("zengin/components.json", [{ name: "Button", since: "0.1.0", export: { from: "@/components/ui", name: "Button" }, props: {} }]);
    write("package.json", { name: "app", devDependencies: { "@zenginui/cli": "^0.1.0" } });
    write(".mcp.json", { mcpServers: { zengin: { command: "zengin-mcp", env: { ZENGIN_CONFIG: "zengin.config.yaml" } }, other: { command: "node", args: ["x.mjs"] } } });
    write(".claude/settings.json", {
      hooks: { PostToolUse: [{ matcher: "Write|Edit|MultiEdit", hooks: [{ type: "command", command: "zengin-hook", timeout: 30 }] }] },
    });
    write("src/components/ui/button/button.tsx", "export const Button = () => null;\n");
    write("src/components/ui/button/button.css", ".z-button { color: var(--color-primary); }\n");
    write("src/components/ui/index.ts", 'export * from "./button/button";\n');
    write("src/styles/index.css", '@import "generated/tokens.css";\n@import "../components/ui/button/button.css";\n');
    write("src/styles/generated/tokens.css", ":root { --color-primary: #2563eb; }\n");
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("finds the wiring that silently does nothing, and the pin a project was born with", () => {
    const found = ids();
    // The two bare binaries are the fault that made this command necessary: they fail without saying so.
    expect(found).toContain("mcp-bare-binary");
    expect(found).toContain("hook-bare-binary");
    expect(found).toContain("pin-cli");
    expect(runDoctor({ cwd: dir }).exitCode).toBe(1);
  });

  it("--fix repairs what Zengin itself wrote, keeps what it did not, and reports the state after", () => {
    const result = runDoctor({ cwd: dir, fix: true });
    expect(result.fixed).toContain(".mcp.json");
    expect(result.fixed).toContain(".claude/settings.json");

    const mcp = read<{ mcpServers: Record<string, { command: string; args?: string[]; env?: Record<string, string> }> }>(".mcp.json");
    expect(mcp.mcpServers["zengin"]).toEqual({ command: "npx", args: ["--no-install", "zengin-mcp"], env: { ZENGIN_CONFIG: "zengin.config.yaml" } });
    expect(mcp.mcpServers["other"]).toEqual({ command: "node", args: ["x.mjs"] }); // someone else's server is not ours to touch
    expect(readFileSync(join(dir, ".claude/settings.json"), "utf8")).toContain("npx --no-install zengin-hook");

    // The report is a second look, so a repaired project does not read as broken, and --fix in CI passes.
    expect(result.findings.filter((f) => f.level === "error")).toHaveLength(0);
    expect(result.exitCode).toBe(0);
    expect(result.report).toContain("Repaired:");

    const after = ids();
    expect(after).not.toContain("mcp-bare-binary");
    expect(after).not.toContain("hook-bare-binary");
    expect(after).toContain("pin-cli"); // a dependency change needs an install, so it stays a person's call
  });

  it("names the drift that renders wrong: a stylesheet nothing imports, a component the manifest does not know", () => {
    write("src/components/ui/card/card.tsx", "export const Card = () => null;\n");
    write("src/components/ui/card/card.css", ".z-card { display: block; }\n");
    const found = ids();
    expect(found).toContain("stylesheet-imports");
    expect(found).toContain("barrel-exports");
    expect(found).toContain("undefined-components");

    runDoctor({ cwd: dir, fix: true });
    expect(readFileSync(join(dir, "src/styles/index.css"), "utf8")).toContain("card/card.css");
    expect(readFileSync(join(dir, "src/components/ui/index.ts"), "utf8")).toContain("./card/card");
    // `define` writes the manifest; doctor says so rather than guessing a contract for someone.
    expect(ids()).toContain("undefined-components");
  });

  it("catches a hook declared with a separate args array, which the schema has no field for", () => {
    // Found in Zengin's own examples by running this command on them: the hooks had never fired.
    write(".claude/settings.json", {
      hooks: { PostToolUse: [{ matcher: "Write|Edit|MultiEdit", hooks: [{ type: "command", command: "node", args: ["../../packages/hook/dist/index.js"] }] }] },
    });
    expect(ids()).toContain("hook-split-args");

    runDoctor({ cwd: dir, fix: true });
    const settings = read<{ hooks: { PostToolUse: { hooks: { command: string; args?: string[] }[] }[] } }>(".claude/settings.json");
    expect(settings.hooks.PostToolUse[0]!.hooks[0]!.command).toBe("node ../../packages/hook/dist/index.js");
    expect(settings.hooks.PostToolUse[0]!.hooks[0]!.args).toBeUndefined();
    expect(ids()).not.toContain("hook-split-args");
  });

  it("a stale generated stylesheet is a finding, because the tokens resolve to nothing without it", () => {
    // Age the generated file rather than post-date the source: that is the shape this drift actually has.
    const past = new Date(Date.now() - 60_000);
    utimesSync(join(dir, "src/styles/generated/tokens.css"), past, past);
    expect(ids()).toContain("tokens-css-stale");
    runDoctor({ cwd: dir, fix: true });
    expect(ids()).not.toContain("tokens-css-stale");
  });

  it("repairs the matcher, and labels what only a person can do", () => {
    // The matcher lives in a file Zengin writes, so it is inside the line --fix draws. It used to print a
    // `fix` line and change nothing, under a flag named --fix.
    write(".claude/settings.json", {
      hooks: { PostToolUse: [{ matcher: "Write|Edit|MultiEdit", hooks: [{ type: "command", command: AGENT_WIRING.hookCommand, timeout: 30 }] }] },
    });
    const before = runDoctor({ cwd: dir });
    expect(before.findings.map((f) => f.id)).toContain("hook-matcher");
    expect(before.report).toContain("fix  Matcher:");

    runDoctor({ cwd: dir, fix: true });
    const settings = read<{ hooks: { PostToolUse: { matcher: string }[] } }>(".claude/settings.json");
    expect(settings.hooks.PostToolUse[0]!.matcher).toBe(AGENT_WIRING.hookMatcher);
    expect(runDoctor({ cwd: dir }).findings.map((f) => f.id)).not.toContain("hook-matcher");
  });

  it("names what it checked, so a clean report is not read as a blank cheque", () => {
    const result = runDoctor({ cwd: dir });
    expect(result.checked).toContain("agent wiring");
    expect(result.checked).toContain("tokens the components read");
    expect(result.report).toContain("Checked:");
    expect(result.report).toContain("that is zengin check");
  });

  it("warns when the wiring sits below the repository root, where a session will not read it", () => {
    const outer = mkdtempSync(join(tmpdir(), "zengin-rooted-"));
    try {
      // The app is a subdirectory of a repository, which is the shape that hid this: every file valid, the
      // hook never firing, because sessions open one directory up.
      mkdirSync(join(outer, ".git"), { recursive: true });
      const app = join(outer, "app");
      cpSync(dir, app, { recursive: true });
      const ids = runDoctor({ cwd: app }).findings.map((f) => f.id);
      expect(ids).toContain("session-rootedness");
    } finally {
      rmSync(outer, { recursive: true, force: true });
    }
  });

  it("names the custom properties the components read and the definitions do not define", () => {
    // A component added from the registry can read a token family added after the project was created; this
    // is the project-level half of what token-reference reports per file.
    write("src/components/ui/button/button.css", ".z-button { letter-spacing: var(--tracking-wider); }\n");
    const finding = runDoctor({ cwd: dir }).findings.find((f) => f.id === "tokens-components-need");
    expect(finding?.title).toContain("--tracking-wider");

    // A property a dependency sets at runtime is defined nowhere on purpose. The allowance is derived from
    // the project's own dependencies, exactly as the engine derives it, so the dependency has to be there.
    write("package.json", { name: "app", dependencies: { "@radix-ui/react-popover": "^1.1.0" }, devDependencies: { "@zenginui/cli": "^0.1.0" } });
    write("src/components/ui/button/button.css", ".z-button { max-height: var(--radix-popover-content-available-height); }\n");
    expect(runDoctor({ cwd: dir }).findings.map((f) => f.id)).not.toContain("tokens-components-need");
  });

  it("judges only the version ranges npm writes, and answers nothing for the rest", () => {
    expect(admits("^0.1.0", "0.1.3")).toBe(true); // 0.x caret is minor-locked, which is why the hook pin was fine
    expect(admits("^0.1.0", "0.4.1")).toBe(false);
    expect(admits("^1.2.0", "1.9.9")).toBe(true);
    expect(admits("~0.4.0", "0.4.9")).toBe(true);
    expect(admits("~0.4.0", "0.5.0")).toBe(false);
    expect(admits("0.4.1", "0.4.1")).toBe(true);
    expect(admits("workspace:*", "0.4.1")).toBeUndefined();
    expect(admits("link:../cli", "0.4.1")).toBeUndefined();
    expect(admits(">=0.4.0 <1", "0.4.1")).toBeUndefined();
  });
});

describe("zengin figma with the project's brand", () => {
  const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  let dir: string;
  const opts = (extra: Partial<ScaffoldOptions> = {}): ScaffoldOptions => ({ write: false, ...extra }) as ScaffoldOptions;
  const payload = (file = "figma/variables.json") => JSON.parse(readFileSync(join(dir, file), "utf8")) as VariablesPayload;
  const hex = (p: VariablesPayload, name: string, mode: "light" | "dark") => {
    const id = p.variables.find((v) => v.name === name)!.id;
    return figmaToHex(p.variableModeValues.find((m) => m.variableId === id && m.modeId === `zengin-mode-${mode}`)!.value as FigmaColor);
  };

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "zengin-figma-brand-"));
    mkdirSync(join(dir, "zengin"));
    for (const f of ["tokens.json", "tokens.dark.json"]) cpSync(join(repo, "ui", "zengin", f), join(dir, "zengin", f));
    mkdirSync(join(dir, "src", "theme"), { recursive: true });
    cpSync(join(repo, "figma", "test", "fixtures", "brand.css"), join(dir, "src", "theme", "brand.css"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("parses --brand and --no-brand", () => {
    expect(parseArgs(["figma", "export", "--no-brand"], "/x").scaffold).toMatchObject({ noBrand: true });
    expect(parseArgs(["figma", "export", "--brand", "app/brand.css"], "/x").scaffold).toMatchObject({ brandCss: "app/brand.css" });
  });

  it("export layers src/theme/brand.css over the token files, and says so", () => {
    const out = runFigma("export", [], opts(), dir);
    expect(out).toContain("from the token files with src/theme/brand.css over them");
    expect(out).toContain("unmatched  --color-text-faint");
    const p = payload();
    expect([hex(p, "color/primary", "light"), hex(p, "color/primary", "dark")]).toEqual(["#1E6B3C", "#C8F542"]);
    expect([hex(p, "color/surface", "light"), hex(p, "color/surface", "dark")]).toEqual(["#F4F8F5", "#0D1A14"]);
  });

  it("--no-brand exports the system defaults; --brand names another file and fails when it is not there", () => {
    expect(runFigma("export", [], opts({ noBrand: true, out: "figma/bare.json" }), dir)).toContain("the token files alone (--no-brand)");
    expect([hex(payload("figma/bare.json"), "color/primary", "light"), hex(payload("figma/bare.json"), "color/primary", "dark")]).toEqual(["#2563EB", "#3B82F6"]);
    expect(() => runFigma("export", [], opts({ brandCss: "nope.css" }), dir)).toThrow(/No brand file at nope.css/);
  });

  it("import --write leaves the tokens the brand sets to brand.css and writes the rest", () => {
    runFigma("export", [], opts(), dir);
    const p = payload();
    const local: LocalVariables = { meta: { variableCollections: {}, variables: {} } };
    for (const c of p.variableCollections) local.meta.variableCollections[c.id] = { id: c.id, name: c.name, modes: p.variableModes.map((m) => ({ modeId: m.id, name: m.name })), defaultModeId: c.initialModeId };
    for (const v of p.variables) {
      const valuesByMode: Record<string, FigmaValue> = {};
      for (const mv of p.variableModeValues) if (mv.variableId === v.id) valuesByMode[mv.modeId] = mv.value as FigmaValue;
      local.meta.variables[v.id] = { id: v.id, name: v.name, resolvedType: v.resolvedType, variableCollectionId: v.variableCollectionId, valuesByMode };
    }
    const byName = (n: string) => Object.values(local.meta.variables).find((v) => v.name === n)!;
    byName("color/primary").valuesByMode["zengin-mode-light"] = hexToFigma("#2E7D4F")!;
    byName("color/danger").valuesByMode["zengin-mode-light"] = hexToFigma("#C0392B")!;
    writeFileSync(join(dir, "figma", "local.json"), JSON.stringify(local));
    const before = readFileSync(join(dir, "zengin", "tokens.json"), "utf8");

    const out = runFigma("import", ["figma/local.json"], opts({ write: true }), dir);
    expect(out).toContain("1 changed");
    expect(out).toContain("brand    color.primary.DEFAULT (light): #1e6b3c -> #2E7D4F");
    expect(out).toContain("1 change is to tokens src/theme/brand.css sets. Make it there");
    const after = JSON.parse(readFileSync(join(dir, "zengin", "tokens.json"), "utf8")) as { color: { primary: { DEFAULT: { $value: string } }; danger: { DEFAULT: { $value: string } } } };
    expect(after.color.primary.DEFAULT.$value).toBe((JSON.parse(before) as typeof after).color.primary.DEFAULT.$value);
    expect(after.color.danger.DEFAULT.$value).toBe("#C0392B");
  });

  it("--themes keeps its meaning and notes that the project's brand is not applied", () => {
    const themes = join(dir, "themes", "meadow");
    mkdirSync(themes, { recursive: true });
    writeFileSync(join(themes, "brand.css"), ':root { --color-primary: #0E7C6B; }\n[data-theme="dark"] { --color-primary: #5FD4BF; }\n');
    const out = runFigma("export", [], opts({ themes: "themes", out: "figma/themed.json" }), dir);
    expect(out).toContain('"Theme" (1 modes: meadow');
    expect(out).toContain("The project's brand (src/theme/brand.css) is not applied with --themes");
  });
});

describe("help for one command", () => {
  it("zengin init --help and zengin help init are init's usage and options; --version is the version", () => {
    expect(parseArgs(["init", "--help"], "/x")).toMatchObject({ command: "help", positional: ["init"] });
    expect(parseArgs(["help", "init"], "/x")).toMatchObject({ command: "help", positional: ["init"] });
    expect(parseArgs(["--help"], "/x")).toMatchObject({ command: "help", positional: [] });
    expect(parseArgs(["--version"], "/x").command).toBe("version");
    const init = helpFor("init");
    expect(init).toContain("zengin init --from package <name>");
    expect(init).toContain("Init options:");
    expect(init).toContain("--tokens <css>");
    expect(init).not.toContain("Rollup options:");
    expect(helpFor("add")).toContain("Create and add options:");
    expect(helpFor("nope")).toContain("zengin has no command \"nope\"");
  });
});

describe("zengin agents", () => {
  const fresh = (): string => {
    const dir = mkdtempSync(join(tmpdir(), "zengin-agents-"));
    mkdirSync(join(dir, "zengin"));
    writeFileSync(join(dir, "zengin", "tokens.json"), JSON.stringify({ color: { $type: "color", primary: { $value: "#112233" } } }));
    writeFileSync(join(dir, "zengin", "components.json"), JSON.stringify([{ name: "Button", export: { from: "acme", name: "Button" } }]));
    writeFileSync(join(dir, "zengin.config.yaml"), 'system:\n  package: "acme"\n  version: "1.0.0"\n  definitions: ./zengin\n  sources: ["acme"]\nscope:\n  include: ["src/**/*.tsx"]\n');
    return dir;
  };

  it("adds its section to a project's own AGENTS.md, keeps the rest, and is stable", () => {
    const dir = fresh();
    writeFileSync(join(dir, "AGENTS.md"), "# Ours\r\n\r\nUse tabs.\r\n");
    writeFileSync(join(dir, "CLAUDE.md"), "Be brief.\n");
    const out = runAgents(dir);
    expect(out).toContain("Added a design-system section");
    expect(out).toContain("@AGENTS.md"); // told, not edited: CLAUDE.md is theirs
    expect(readFileSync(join(dir, "CLAUDE.md"), "utf8")).toBe("Be brief.\n");
    const text = readFileSync(join(dir, "AGENTS.md"), "utf8");
    expect(text.startsWith("# Ours\r\n\r\nUse tabs.\r\n")).toBe(true);
    expect(text.replace(/\r\n/g, "")).not.toContain("\n");
    expect(text).toContain("from `acme`: Button");
    expect(runAgents(dir)).toContain("already up to date");
    rmSync(dir, { recursive: true, force: true });
  });

  it("refreshes a section when the components change, and never creates one unasked", () => {
    const dir = fresh();
    expect(refreshAgentsBlock(dir)).toBeUndefined();
    expect(existsSync(join(dir, "AGENTS.md"))).toBe(false);
    runAgents(dir);
    writeFileSync(join(dir, "AGENTS.md"), readFileSync(join(dir, "AGENTS.md"), "utf8") + "\nOur own note.\n");
    writeFileSync(join(dir, "zengin", "components.json"), JSON.stringify(["Button", "LineChart"].map((name) => ({ name, export: { from: "acme", name } }))));
    expect(refreshAgentsBlock(dir)).toContain("Updated");
    const text = readFileSync(join(dir, "AGENTS.md"), "utf8");
    expect(text).toContain("Button, LineChart");
    expect(text).toContain("Pass `null` for a missing value");
    expect(text).toContain("Our own note.");
    expect(text.match(/zengin:start/g)).toHaveLength(1);
    rmSync(dir, { recursive: true, force: true });
  });
});
