#!/usr/bin/env node
import { dirname, relative, resolve } from "node:path";
import { FAMILY_NOTES, RULE_DOCS, RULE_IDS, type RuleId, type Severity, type TelemetryEventName } from "@zenginui/engine";
import { askConsent, blockedBy, consentPath, readConsent, shouldAsk, TELEMETRY_DOCS, track, versionOf, writeConsent } from "@zenginui/engine";
import { AUDIT_FILES, runAudit } from "./audit.js";
import { DEFAULT_CHECK, runCheck, type CheckOptions, type Format } from "./check.js";
import { renderGithub, renderJson, renderPretty } from "./format-cli.js";
import { runDefine } from "./define.js";
import { refreshAgentsBlock, runAgents } from "./agents.js";
import { runDoctor } from "./doctor.js";
import { init, initFromClaudeDesign, initFromPackage, initFromShadcn } from "./init.js";
import { historyPath, renderRollup, runReport, runRollup } from "./report.js";
import { runAdd, runBrand, runCreate, runFigma, runFonts, runIcons, runMock, runUpgrade, runRegistryBuild, runTheme, runTokens, type ScaffoldOptions } from "./scaffold.js";
import { runShow, type ShowOptions } from "./show.js";
import { mkdirSync, writeFileSync } from "node:fs";

const HELP = `zengin: design-system conformance, enforceable.

Usage:
  zengin check [paths...] [options]   check files (default: everything in scope)
  zengin explain [rule]               what each rule checks
  zengin init                         write a zengin.config.yaml in the current directory
  zengin init --from shadcn           derive tokens, manifest and config from a shadcn/ui project
  zengin init --from package <name>   derive them from an installed package: its CSS variables and type declarations
  zengin init --from claude-design    derive them from a Claude Design export: _ds_manifest.json, its stylesheets and .d.ts files
  zengin define [names...]           teach the manifest the components this project owns, from their own types and CSS
  zengin doctor [--fix]               is this project's plumbing what this version expects: agent wiring, pins, generated files
  zengin agents                       write the design-system section of AGENTS.md from this project's own definitions, and keep the rest
  zengin report [--out file]          one repository's snapshot: violations plus inventory, as JSON, for the rollup
  zengin report --into <dir>          the same, filed as <dir>/<repo>/<time>.json so the directory is the history
  zengin rollup <snapshots|dirs...>   drift, adoption and trends across repositories, from report snapshots
  zengin audit <repo> --out <dir>     the Drift Audit: findings classed and ranked, a DRAFT report (md, pdf), written only to <dir>
  zengin create <dir>                 a new project on Zengin UI: components copied in, engine, MCP, hook, Storybook wired
  zengin add <items...>               components or templates from the registry into this project
  zengin upgrade [items...]           what changed upstream since the components were copied; --write takes it
  zengin theme [name]                 list the registry's themes, or swap this project's brand for one
  zengin fonts [name]                 list the registry's font pairings, or set this project's three font tokens to one
  zengin icons [set]                  list the registry's icon sets, or draw this project's icon vocabulary from one (react-icons)
  zengin brand --name <name>          a brand from a name, a logo or a color: tokens, favicon, wordmark, index.html
  zengin brand --charts               add chart colors to the brand file you have, worked out from its primary
  zengin tokens                       zengin/tokens*.json to src/styles/generated/tokens.css
  zengin mock <presets...>            typed, seeded mock data modules into src/mock (users, customers, invoices, ...)
  zengin show <table.csv>             one chart from a CSV or JSON table, or a whole board with --board, as a page that opens anywhere
  zengin figma export                 tokens to a Figma Variables payload (figma/variables.json)
  zengin figma import <local.json>    variables exported from Figma back into the token files, with a report
  zengin figma connect                Code Connect files from zengin/components.json
  zengin figma plugin                 the plugin that imports and exports variables in any Figma file
  zengin registry build --out <dir>   build the registry from a Zengin repository checkout
  zengin telemetry [on|off]           anonymous usage counts: off until you say yes; shows the choice without an argument

Init options:
  --from shadcn         read the theme CSS, Tailwind config and components/ui; write zengin/ and zengin.config.yaml
  --from package <name> read node_modules/<name>: tokens from its stylesheet (names kept), manifest from its .d.ts
  --tokens <css>        with --from package: the stylesheet(s) that hold the tokens, when the package's own do not
                        (default: the package's, else the project's :root sheets, else the package's dependencies')
  --from claude-design  read the export in --dir (default: here); contracts are cross-checked against _adherence.oxlintrc.json
  --dir <path>          project directory (default: cwd)
  --force               overwrite existing zengin/ definitions and config

Doctor options:
  --fix                 repair what can be repaired: the files Zengin itself writes
  --dir <path>          project directory (default: cwd)

Define options:
  --write               apply the plan (a report only, otherwise)
  --force               on an owns disagreement, take the stylesheet's answer over the manifest's
  --dir <path>          project directory (default: cwd)

Create and add options:
  --template <name>     blank | marketing | review | saas | chat | auth | docs | storefront | marketing-report | saas-metrics (create; default: blank)
  --theme <name>        apply a registry theme after the template (create)
  --name <name>         package name (create; default: the directory name)
  --registry <dir|url>  where items come from (default: $ZENGIN_REGISTRY or the public registry)
  --no-storybook        skip the Storybook config and stories (create)
  --framework <name>    vite (default) | next: the App Router under src/app, the template mounted client-side (create)
  --local <repo>        link the Zengin packages from a repository checkout instead of npm (create)
  --dir <path>          project directory (add, tokens; default: cwd)
  --force               overwrite files that already exist (add); take upstream over a conflict (upgrade)
  --install             add: run the project's package manager for the packages the items need
  --write               upgrade: apply the plan (a report only, otherwise)

Brand options:
  --name <name>         the product's name (required)
  --logo <file>         SVG, PNG, JPEG or WebP; an SVG also supplies the primary color
  --primary <hex>       the primary color; wins over the logo
  --font-display <f>    Google Fonts family for headlines
  --font-sans <f>       Google Fonts family for text
  --font-mono <f>       Google Fonts family for code
  --radius <r>          sharp | soft | round (default: soft, the system's own radii)
  --fonts <pairing>     a registry pairing instead of the three --font-* families

Fonts options:
  --self-host           download the woff2 files into public/fonts and write src/theme/fonts.css; no Google Fonts at runtime

Mock options:
  --schema <json>       your own entities instead of presets
  --count <n>           rows per entity
  --seed <n>            a different draw of the same data
  --out <dir>           where the modules go (default: src/mock)

Show options:
  --board               a board instead of one chart: key numbers, charts that filter each other, dates, print. A spec with several views makes one too
  --title <text>        the heading (default: what the chart says; for a board, the file's name)
  --lower-is-better <column>  on a board, a fall in this one is good news; repeatable
  --measure <column>    what to measure (default: the amount the table is most likely about)
  --by <column>         what to go by: a date, or a column of names
  --against <column>    a second measure: the other axis of a scatter, the line of a combo
  --split <column>      one line or bar for each value of this column, five at most
  --chart <name>        stat | line | area | bar | combo | histogram | donut | scatter | map | table (default: the one that fits)
  --agg <how>           sum | average | latest | min | max | rows | distinct (default: what the column allows)
  --grain <period>      day | week | month | quarter | year
  --stacked             with --split: one bar or area, in parts
  --share               with --split: each part as a share of 100%
  --limit <n>           names shown before the rest become Other (default: 10)
  --range <range>       last-30-days, or any number of days
  --compare             against the same number of days before; needs --range
  --as-of <day>         the day the data was taken, which is not over yet
  --where <col=value>   only these rows; repeatable
  --currency <code>     the currency of amounts that do not say, such as USD
  --spec <json>         all of this from a file, with what the columns mean under "fields"
  --brand <file>        the brand to wear (default: src/theme/brand.css when it exists); --no-brand for none
  --out <file>          where the page goes (default: <table>.chart.html, or <table>.board.html)
  --json                what was read, chosen and computed, as JSON; writes a page only with --out
  Exits 1 when the chart would mislead, with the reason and the fix.

Figma options:
  --collection <name>   the variable collection (default: Zengin)
  --brand <file>        export and import: the project's brand file (default: src/theme/brand.css, read when it exists)
  --no-brand            export and import: the token files alone, the system defaults without the brand
  --themes <dir>        export: also a Theme collection, a mode per <dir>/<name>/brand.css, the tokens aliased into it (the project's brand is not applied)
  --theme <name>        import: the Theme mode the aliased tokens are read from (default: that collection's default)
  --write               import: update zengin/tokens*.json (a report only, otherwise); never a token the brand file sets
  --map <json>          connect: Figma component URLs by component name
  --out <path>          export: the payload file; connect and plugin: the directory

Registry options:
  --root <path>         the Zengin repository (default: found above cwd)
  --out <dir>           where to write index.json and items/

Report options:
  --repo <name>         repository name in the snapshot (default: from the git remote, else the directory)
  --include-violations  keep the full violation list in the snapshot (counts only by default)
  --out <file>          write the snapshot here instead of stdout

Rollup options:
  --into <dir>          report: file the snapshot under <dir>/<repo>/<time>.json; rollup reads the directory
  --at <iso>            report: the snapshot's moment, with --commit and --ref, when backfilling from an older commit
  --previous <file>     a previous rollup JSON, for deltas; with a history directory the prior run is the default
  --format <fmt>        markdown | json | html (default: markdown)
  --out <file>          write the rollup here instead of stdout

Audit options:
  --out <dir>           the engagement's deliverables folder (required): findings.json, run.json, report.md, report.pdf
  --config <path>       zengin.config.yaml (default: the one at the repository root, written in prework)
  --cap <n>             findings queued for hand review, in rank order (default: 150)
  --repo <name>         repository name in the report (default: from the git remote, else the directory)

Check options:
  --config <path>       zengin.config.yaml (default: nearest one above cwd)
  --changed [ref]       only files changed since <ref> (default HEAD), plus uncommitted and untracked
  --staged              only files staged in git (pre-commit)
  --rule <id>           only this rule; repeatable. One of: ${RULE_IDS.join(", ")}
  --severity <level>    only this severity: error | warn | info
  --fail-on <level>     lowest severity that fails the run: error | warn | info | never (default: error)
  --format <fmt>        pretty | json | github (default: pretty; github emits PR annotations)
  --max <n>             violations shown in pretty output (default: 200)

Telemetry:
  Off by default. The first run at a terminal asks once (Enter is no). Never sent in CI or when
  DO_NOT_TRACK is set, and never a path, code, a name or an email. Every event: ${TELEMETRY_DOCS}

Exit codes: 0 clean or below --fail-on, 1 violations at or above --fail-on, 2 usage or configuration error.
`;

interface Parsed {
  command: "check" | "explain" | "init" | "define" | "doctor" | "report" | "rollup" | "audit" | "create" | "add" | "tokens" | "registry" | "theme" | "fonts" | "icons" | "upgrade" | "brand" | "figma" | "mock" | "telemetry" | "agents" | "show" | "help" | "version";
  positional: string[];
  check: CheckOptions;
  init: { from?: string; dir?: string; force: boolean; tokens: string[] };
  report: { repo?: string; includeViolations: boolean; out?: string; into?: string; at?: string; commit?: string; ref?: string };
  rollup: { previous?: string; format: "markdown" | "json" | "html"; out?: string };
  scaffold: ScaffoldOptions;
  doctor: { fix: boolean };
  audit: { cap?: number };
  show: ShowOptions;
}

export function parseArgs(argv: string[], cwd: string): Parsed {
  const check: CheckOptions = { ...DEFAULT_CHECK, cwd, paths: [] };
  const positional: string[] = [];
  let wantsHelp = false;
  let wantsVersion = false;
  let command: Parsed["command"] | undefined;
  const rules: RuleId[] = [];
  const initOpts: Parsed["init"] = { force: false, tokens: [] };
  const reportOpts: Parsed["report"] = { includeViolations: false };
  const rollupOpts: Parsed["rollup"] = { format: "markdown" };
  const scaffold: ScaffoldOptions = { storybook: true, force: false, list: false, write: false };
  const doctor: Parsed["doctor"] = { fix: false };
  const audit: Parsed["audit"] = {};
  const show: ShowOptions = { view: {}, where: [], lowerIsBetter: [] };
  let rawFormat: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    const value = (): string => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${a} needs a value`);
      return v;
    };
    if (command === "show" && a.startsWith("--") && showOption(show, a, value)) continue;
    if (!a.startsWith("-") && !command) {
      if (a === "check" || a === "explain" || a === "init" || a === "define" || a === "doctor" || a === "report" || a === "rollup" || a === "audit" || a === "create" || a === "add" || a === "tokens" || a === "registry" || a === "theme" || a === "fonts" || a === "icons" || a === "upgrade" || a === "brand" || a === "figma" || a === "mock" || a === "telemetry" || a === "agents" || a === "show" || a === "help") command = a;
      else {
        command = "check";
        positional.push(a);
      }
    } else if (!a.startsWith("-")) positional.push(a);
    else if (a === "-h" || a === "--help") wantsHelp = true;
    else if (a === "-v" || a === "--version") wantsVersion = true;
    else if (a === "--config" || a === "-c") check.config = value();
    else if (a.startsWith("--config=")) check.config = a.slice(9);
    else if (a === "--changed") check.changed = argv[i + 1] && !argv[i + 1]!.startsWith("-") ? argv[++i]! : "HEAD";
    else if (a.startsWith("--changed=")) check.changed = a.slice(10);
    else if (a === "--staged") check.staged = true;
    else if (a === "--rule") rules.push(asRule(value()));
    else if (a.startsWith("--rule=")) rules.push(asRule(a.slice(7)));
    else if (a === "--severity") check.severity = asSeverity(value());
    else if (a.startsWith("--severity=")) check.severity = asSeverity(a.slice(11));
    else if (a === "--fail-on") check.failOn = asFailOn(value());
    else if (a.startsWith("--fail-on=")) check.failOn = asFailOn(a.slice(10));
    else if (a === "--format") rawFormat = value();
    else if (a.startsWith("--format=")) rawFormat = a.slice(9);
    else if (a === "--max") check.max = asInt(value());
    else if (a.startsWith("--max=")) check.max = asInt(a.slice(6));
    else if (a === "--tokens") initOpts.tokens.push(...value().split(",").filter(Boolean));
    else if (a.startsWith("--tokens=")) initOpts.tokens.push(...a.slice(9).split(",").filter(Boolean));
    else if (a === "--cap") audit.cap = asInt(value(), "--cap");
    else if (a.startsWith("--cap=")) audit.cap = asInt(a.slice(6), "--cap");
    else if (a === "--from") initOpts.from = value();
    else if (a.startsWith("--from=")) initOpts.from = a.slice(7);
    else if (a === "--dir") initOpts.dir = scaffold.dir = value();
    else if (a.startsWith("--dir=")) initOpts.dir = scaffold.dir = a.slice(6);
    else if (a === "--force") initOpts.force = scaffold.force = true;
    else if (a === "--write") scaffold.write = true;
    else if (a === "--fix") doctor.fix = true;
    else if (a === "--install") scaffold.install = true;
    else if (a === "--schema") scaffold.schema = value();
    else if (a.startsWith("--schema=")) scaffold.schema = a.slice(9);
    else if (a === "--count") scaffold.count = asInt(value());
    else if (a.startsWith("--count=")) scaffold.count = asInt(a.slice(8));
    else if (a === "--seed") scaffold.seed = asInt(value());
    else if (a.startsWith("--seed=")) scaffold.seed = asInt(a.slice(7));
    else if (a === "--map") scaffold.map = value();
    else if (a.startsWith("--map=")) scaffold.map = a.slice(6);
    else if (a === "--brand") scaffold.brandCss = value();
    else if (a.startsWith("--brand=")) scaffold.brandCss = a.slice(8);
    else if (a === "--no-brand") scaffold.noBrand = true;
    else if (a === "--charts") scaffold.charts = true;
    else if (a === "--themes") scaffold.themes = value();
    else if (a.startsWith("--themes=")) scaffold.themes = a.slice(9);
    else if (a === "--collection") scaffold.collection = value();
    else if (a.startsWith("--collection=")) scaffold.collection = a.slice(13);
    else if (a === "--theme") scaffold.theme = value();
    else if (a.startsWith("--theme=")) scaffold.theme = a.slice(8);
    else if (a === "--list") scaffold.list = true;
    else if (a === "--logo") scaffold.logo = value();
    else if (a.startsWith("--logo=")) scaffold.logo = a.slice(7);
    else if (a === "--primary") scaffold.primary = value();
    else if (a.startsWith("--primary=")) scaffold.primary = a.slice(10);
    else if (a === "--fonts") scaffold.fonts = value();
    else if (a.startsWith("--fonts=")) scaffold.fonts = a.slice(8);
    else if (a === "--self-host") scaffold.selfHost = true;
    else if (a === "--font-display") scaffold.fontDisplay = value();
    else if (a.startsWith("--font-display=")) scaffold.fontDisplay = a.slice(15);
    else if (a === "--font-sans") scaffold.fontSans = value();
    else if (a.startsWith("--font-sans=")) scaffold.fontSans = a.slice(12);
    else if (a === "--font-mono") scaffold.fontMono = value();
    else if (a.startsWith("--font-mono=")) scaffold.fontMono = a.slice(12);
    else if (a === "--radius") scaffold.radius = asRadius(value());
    else if (a.startsWith("--radius=")) scaffold.radius = asRadius(a.slice(9));
    else if (a === "--template") scaffold.template = value();
    else if (a.startsWith("--template=")) scaffold.template = a.slice(11);
    else if (a === "--name") scaffold.name = value();
    else if (a.startsWith("--name=")) scaffold.name = a.slice(7);
    else if (a === "--registry") scaffold.registry = value();
    else if (a.startsWith("--registry=")) scaffold.registry = a.slice(11);
    else if (a === "--no-storybook") scaffold.storybook = false;
    else if (a === "--framework") scaffold.framework = asFramework(value());
    else if (a.startsWith("--framework=")) scaffold.framework = asFramework(a.slice(12));
    else if (a === "--local") scaffold.local = value();
    else if (a.startsWith("--local=")) scaffold.local = a.slice(8);
    else if (a === "--root") scaffold.root = value();
    else if (a.startsWith("--root=")) scaffold.root = a.slice(7);
    else if (a === "--repo") reportOpts.repo = value();
    else if (a.startsWith("--repo=")) reportOpts.repo = a.slice(7);
    else if (a === "--include-violations") reportOpts.includeViolations = true;
    else if (a === "--into") reportOpts.into = value();
    else if (a.startsWith("--into=")) reportOpts.into = a.slice(7);
    else if (a === "--at") reportOpts.at = value();
    else if (a.startsWith("--at=")) reportOpts.at = a.slice(5);
    else if (a === "--commit") reportOpts.commit = value();
    else if (a.startsWith("--commit=")) reportOpts.commit = a.slice(9);
    else if (a === "--ref") reportOpts.ref = value();
    else if (a.startsWith("--ref=")) reportOpts.ref = a.slice(6);
    else if (a === "--out") reportOpts.out = rollupOpts.out = scaffold.out = value();
    else if (a.startsWith("--out=")) reportOpts.out = rollupOpts.out = scaffold.out = a.slice(6);
    else if (a === "--previous") rollupOpts.previous = value();
    else if (a.startsWith("--previous=")) rollupOpts.previous = a.slice(11);
    else throw new Error(`Unknown option ${a}. Try zengin --help.`);
  }
  if (rules.length) check.rules = rules;
  check.paths = command === "check" || command === undefined ? positional : [];
  if (rawFormat !== undefined) {
    if (command === "rollup") {
      if (!["markdown", "json", "html"].includes(rawFormat)) throw new Error(`--format must be markdown, json or html for rollup (got ${rawFormat}).`);
      rollupOpts.format = rawFormat as Parsed["rollup"]["format"];
    } else {
      check.format = asFormat(rawFormat);
    }
  }
  // `zengin init --help` is help for init: the command it came with is the topic, as `zengin help init` names it
  if (wantsHelp) return { command: "help", positional: command && command !== "help" ? [command] : positional.slice(0, 1), check, init: initOpts, report: reportOpts, rollup: rollupOpts, scaffold, doctor, audit, show };
  if (wantsVersion) return { command: "version", positional, check, init: initOpts, report: reportOpts, rollup: rollupOpts, scaffold, doctor, audit, show };
  if (initOpts.from && !["shadcn", "package", "claude-design"].includes(initOpts.from)) throw new Error(`--from supports "shadcn", "claude-design" and "package <name>" (got ${initOpts.from}).`);
  return { command: command ?? "check", positional, check, init: initOpts, report: reportOpts, rollup: rollupOpts, scaffold, doctor, audit, show };
}

/** The options only `show` has. Its own table, so --range and --by mean nothing to the other commands. */
function showOption(show: ShowOptions, arg: string, next: () => string): boolean {
  const eq = arg.indexOf("=");
  const name = eq < 0 ? arg : arg.slice(0, eq);
  const value = (): string => (eq < 0 ? next() : arg.slice(eq + 1));
  const view = show.view as Record<string, unknown>;
  if (["--measure", "--against", "--by", "--split", "--chart", "--agg", "--grain"].includes(name)) {
    const given = value();
    // "count" is what people type for how many rows there are.
    view[name.slice(2)] = name === "--agg" && given === "count" ? "rows" : given;
  } else if (name === "--limit") view["limit"] = asInt(value(), "--limit");
  else if (name === "--stacked") view["stacked"] = true;
  else if (name === "--share") view["share"] = true;
  else if (name === "--range") show.range = value();
  else if (name === "--compare") show.compare = true;
  else if (name === "--as-of") show.asOf = value();
  else if (name === "--where") show.where.push(value());
  else if (name === "--currency") show.currency = value().toUpperCase();
  else if (name === "--spec") show.spec = value();
  else if (name === "--json") show.json = true;
  else if (name === "--board") show.board = true;
  else if (name === "--title") show.title = value();
  else if (name === "--lower-is-better") show.lowerIsBetter.push(value());
  else return false;
  return true;
}

function asRadius(s: string): "sharp" | "soft" | "round" {
  if (!["sharp", "soft", "round"].includes(s)) throw new Error(`--radius must be sharp, soft or round (got ${s}).`);
  return s as "sharp" | "soft" | "round";
}
function asRule(s: string): RuleId {
  if (!(RULE_IDS as readonly string[]).includes(s)) throw new Error(`Unknown rule "${s}". Rules: ${RULE_IDS.join(", ")}.`);
  return s as RuleId;
}
function asSeverity(s: string): Severity {
  if (!["error", "warn", "info"].includes(s)) throw new Error(`--severity must be error, warn or info (got ${s}).`);
  return s as Severity;
}
function asFailOn(s: string): Severity | "never" {
  if (!["error", "warn", "info", "never"].includes(s)) throw new Error(`--fail-on must be error, warn, info or never (got ${s}).`);
  return s as Severity | "never";
}
function asFormat(s: string): Format {
  if (!["pretty", "json", "github"].includes(s)) throw new Error(`--format must be pretty, json or github (got ${s}).`);
  return s as Format;
}
function asInt(s: string, flag = "--max"): number {
  const n = Number(s);
  if (!Number.isInteger(n) || n < 1) throw new Error(`${flag} must be a positive integer (got ${s}).`);
  return n;
}

export function explain(rule: string | undefined): string {
  const ids = rule ? [asRule(rule)] : RULE_IDS;
  const lines: string[] = [];
  for (const id of ids) {
    const d = RULE_DOCS[id];
    lines.push(`${id} (${d.family})`, `  ${d.description}`, "");
  }
  if (!rule) lines.push(FAMILY_NOTES);
  return lines.join("\n");
}

const VERSION = versionOf(import.meta.url);

/** One usage count, sent only when the person said yes (see docs/telemetry.md). */
function record(event: TelemetryEventName, counts: Record<string, number> = {}): Promise<boolean> {
  return track({ event, tool: "cli", version: VERSION, counts });
}

/** `zengin telemetry [on|off|status]`: change the choice, or show it and whether this environment may send at all. */
export function telemetry(arg: string | undefined, env: Record<string, string | undefined> = process.env): string {
  if (arg === "on" || arg === "off") writeConsent(arg === "on", env);
  else if (arg !== undefined && arg !== "status") throw new Error(`zengin telemetry takes on, off or status (got ${arg}).`);
  const consent = readConsent(env);
  const blocked = blockedBy(env);
  const choice = consent === undefined ? "not chosen yet, so off" : consent.enabled ? "on" : "off";
  return [
    `Anonymous usage counts: ${choice}.`,
    ...(blocked ? [`Nothing is sent here whatever the choice: ${blocked} is set.`] : []),
    `Stored in ${consentPath(env)}.`,
    `What is sent: ${TELEMETRY_DOCS}`,
    consent?.enabled ? "Turn off: zengin telemetry off" : "Turn on: zengin telemetry on",
  ].join("\n");
}

/** The one first-run question, at a terminal only; Enter is no, and either answer is stored so it is never asked again. */
async function askOnce(command: Parsed["command"]): Promise<void> {
  if (command === "help" || command === "version" || command === "telemetry") return;
  if (!shouldAsk(Boolean(process.stdin.isTTY && process.stdout.isTTY && process.stderr.isTTY))) return;
  const yes = await askConsent(process.stdin, process.stderr);
  try {
    writeConsent(yes);
    process.stderr.write(yes ? "Usage counts are on. zengin telemetry off turns them off.\n\n" : "Usage counts stay off. zengin telemetry on turns them on.\n\n");
  } catch (e) {
    process.stderr.write(`zengin: could not save the choice to ${consentPath()} (${e instanceof Error ? e.message : String(e)}). Nothing is sent; you will be asked again.\n\n`);
  }
}

/** Help for one command: its usage lines and its options section, with how to see the rest. */
export function helpFor(topic: string | undefined): string {
  if (!topic) return HELP;
  const lines = HELP.split("\n");
  const usage = lines.filter((l) => new RegExp(`^  zengin ${topic}( |$)`).test(l));
  if (!usage.length) return `zengin has no command "${topic}".\n\n${HELP}`;
  const heading = HELP_SECTION[topic] ?? `${topic.charAt(0).toUpperCase()}${topic.slice(1)} options:`;
  const start = lines.indexOf(heading);
  const section: string[] = [];
  if (start >= 0) for (let i = start; i < lines.length && lines[i] !== ""; i++) section.push(lines[i]!);
  return ["Usage:", ...usage, "", ...(section.length ? [...section, ""] : []), "Every command: zengin --help", ""].join("\n");
}

const projectDirOf = (parsed: Parsed): string => (parsed.init.dir ? resolve(process.cwd(), parsed.init.dir) : process.cwd());

/** The component list in AGENTS.md is only worth having while it is true, so the commands that change it rewrite it. */
function refreshAgents(parsed: Parsed): void {
  const line = refreshAgentsBlock(projectDirOf(parsed));
  if (line) process.stdout.write(line + "\n");
}

const HELP_SECTION: Record<string, string> = { create: "Create and add options:", add: "Create and add options:" };

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv.slice(2), process.cwd());
  await askOnce(parsed.command);
  switch (parsed.command) {
    case "help":
      process.stdout.write(helpFor(parsed.positional[0]));
      return;
    case "version":
      process.stdout.write(`${VERSION}\n`);
      return;
    case "telemetry":
      process.stdout.write(telemetry(parsed.positional[0]) + "\n");
      return;
    case "explain":
      process.stdout.write(explain(parsed.positional[0]) + "\n");
      return;
    case "init": {
      const dir = parsed.init.dir ? resolve(process.cwd(), parsed.init.dir) : process.cwd();
      if (parsed.init.from === "shadcn") {
        process.stdout.write(initFromShadcn(dir, parsed.init.force) + "\n");
      } else if (parsed.init.from === "claude-design") {
        process.stdout.write(initFromClaudeDesign(dir, parsed.init.force) + "\n");
      } else if (parsed.init.from === "package") {
        const pkgName = parsed.positional[0];
        if (!pkgName) throw new Error("zengin init --from package needs the package name, e.g. zengin init --from package @umami/react-zen");
        process.stdout.write(initFromPackage(dir, pkgName, parsed.init.force, parsed.init.tokens) + "\n");
      } else {
        const path = init(dir);
        process.stdout.write(`Wrote ${path}. Edit system.package to point at your design system, then run: zengin check\n`);
      }
      await record("init_completed");
      return;
    }
    case "agents": {
      process.stdout.write(runAgents(projectDirOf(parsed), parsed.check.config) + "\n");
      return;
    }
    case "doctor": {
      const result = runDoctor({
        cwd: parsed.init.dir ? resolve(process.cwd(), parsed.init.dir) : process.cwd(),
        ...(parsed.check.config ? { config: parsed.check.config } : {}),
        fix: parsed.doctor.fix,
      });
      process.stdout.write(result.report + "\n");
      process.exitCode = result.exitCode;
      await record("doctor_run", { findings_count: result.findings.filter((f) => f.level !== "ok").length, fixed_count: result.fixed.length });
      return;
    }
    case "define": {
      const result = runDefine({
        cwd: parsed.init.dir ? resolve(process.cwd(), parsed.init.dir) : process.cwd(),
        write: parsed.scaffold.write,
        force: parsed.scaffold.force,
        ...(parsed.positional.length ? { only: parsed.positional } : {}),
      });
      process.stdout.write(result.report + "\n");
      if (parsed.scaffold.write) refreshAgents(parsed);
      if (result.notFound.length) process.exitCode = 1;
      return;
    }
    case "create":
      process.stdout.write((await runCreate(parsed.positional[0], parsed.scaffold, process.cwd())) + "\n");
      await record("project_created");
      return;
    case "add":
      process.stdout.write((await runAdd(parsed.positional, parsed.scaffold, process.cwd())) + "\n");
      refreshAgents(parsed);
      await record("component_added", { items_count: parsed.positional.length });
      return;
    case "mock":
      process.stdout.write(runMock(parsed.positional, parsed.scaffold, process.cwd()) + "\n");
      return;
    case "show": {
      const { out, force, brandCss, noBrand, dir } = parsed.scaffold;
      const result = await runShow(parsed.positional[0], { ...parsed.show, out, force, brandCss, noBrand, dir }, process.cwd());
      process.stdout.write(result.text + "\n");
      process.exitCode = result.exitCode;
      return;
    }
    case "figma":
      process.stdout.write(runFigma(parsed.positional[0], parsed.positional.slice(1), parsed.scaffold, process.cwd()) + "\n");
      return;
    case "upgrade":
      process.stdout.write((await runUpgrade(parsed.positional, parsed.scaffold, process.cwd())) + "\n");
      if (parsed.scaffold.write) refreshAgents(parsed);
      return;
    case "icons":
      process.stdout.write((await runIcons(parsed.positional[0], parsed.scaffold, process.cwd())) + "\n");
      return;
    case "fonts":
      process.stdout.write((await runFonts(parsed.positional[0], parsed.scaffold, process.cwd())) + "\n");
      return;
    case "theme":
      process.stdout.write((await runTheme(parsed.positional[0], parsed.scaffold, process.cwd())) + "\n");
      return;
    case "brand":
      process.stdout.write((await runBrand(parsed.scaffold, process.cwd())) + "\n");
      await record("brand_generated");
      return;
    case "tokens":
      process.stdout.write(runTokens(parsed.scaffold, process.cwd()) + "\n");
      return;
    case "registry": {
      if (parsed.positional[0] !== "build") throw new Error("zengin registry supports: build --out <dir>");
      process.stdout.write(runRegistryBuild(parsed.scaffold, process.cwd()) + "\n");
      return;
    }
    case "report": {
      const snapshot = await runReport({ config: parsed.check.config, cwd: process.cwd(), repo: parsed.report.repo, includeViolations: parsed.report.includeViolations, at: parsed.report.at, commit: parsed.report.commit, ref: parsed.report.ref });
      if (parsed.report.into) {
        const target = historyPath(resolve(process.cwd(), parsed.report.into), snapshot);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, JSON.stringify(snapshot, null, 2) + "\n");
        process.stdout.write(`Wrote ${relative(process.cwd(), target).replace(/\\/g, "/")}: ${snapshot.summary.total} violations, ${snapshot.inventory.suppressions} suppressions, ${Object.keys(snapshot.inventory.components).length} components in use.\n`);
        return;
      }
      const text = JSON.stringify(snapshot, null, 2);
      if (parsed.report.out) {
        writeFileSync(resolve(process.cwd(), parsed.report.out), text + "\n");
        process.stdout.write(`Wrote ${parsed.report.out}: ${snapshot.summary.total} violations, ${snapshot.inventory.suppressions} suppressions, ${snapshot.inventory.ownedFiles} owned files, ${Object.keys(snapshot.inventory.components).length} components in use.\n`);
      } else {
        process.stdout.write(text + "\n");
      }
      return;
    }
    case "rollup": {
      const result = runRollup({ cwd: process.cwd(), snapshots: parsed.positional, previous: parsed.rollup.previous });
      const text = renderRollup(result, parsed.rollup.format);
      if (parsed.rollup.out) {
        mkdirSync(dirname(resolve(process.cwd(), parsed.rollup.out)), { recursive: true });
        writeFileSync(resolve(process.cwd(), parsed.rollup.out), text + (text.endsWith("\n") ? "" : "\n"));
        process.stdout.write(`Wrote ${parsed.rollup.out}: ${result.totals.repos} repositories, ${result.totals.violations} violations.\n`);
      } else {
        process.stdout.write(text + "\n");
      }
      await record("rollup_generated", { repo_count: result.totals.repos });
      return;
    }
    case "audit": {
      const repo = parsed.positional[0];
      if (!repo || !parsed.report.out) throw new Error("zengin audit needs the repository and the deliverables folder: zengin audit <repo> --out <workspace>/deliverables");
      const { run } = await runAudit({
        repo: resolve(process.cwd(), repo),
        out: resolve(process.cwd(), parsed.report.out),
        ...(parsed.check.config ? { config: resolve(process.cwd(), parsed.check.config) } : {}),
        ...(parsed.audit.cap ? { cap: parsed.audit.cap } : {}),
        ...(parsed.report.repo ? { name: parsed.report.repo } : {}),
      });
      const t = run.totals;
      process.stdout.write(
        `Wrote ${AUDIT_FILES.join(", ")} to ${parsed.report.out}: ${t.findings} findings in ${t.groups} groups, ${t.queued} queued for hand review (cap ${run.cap}), ${t.summarised} summarised, ${t.confirmed} confirmed, ${(run.durationMs / 1000).toFixed(1)}s. The report is a DRAFT: every class is a proposal until confirmed by hand.\n`,
      );
      return;
    }
    case "check": {
      const result = await runCheck(parsed.check);
      const out =
        parsed.check.format === "json" ? renderJson(result) : parsed.check.format === "github" ? renderGithub(result) : renderPretty(result, parsed.check.max);
      process.stdout.write(out + "\n");
      process.exitCode = result.exitCode;
      await record("check_run", { files_count: result.filesChecked, violations_count: result.violations.length });
    }
  }
}

main().catch((e: unknown) => {
  process.stderr.write(`zengin: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exitCode = 2;
});

function asFramework(v: string): "vite" | "next" {
  if (v !== "vite" && v !== "next") throw new Error(`--framework must be vite or next (got ${v}).`);
  return v;
}
