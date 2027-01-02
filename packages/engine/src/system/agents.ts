import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ComponentManifest, ResolvedConfig, SystemDefinitions, Token } from "../types.js";

/**
 * The design-system section of AGENTS.md, the file coding agents read before they write anything.
 *
 * It is generated from the definitions and never written by hand: a wrong component name in an instructions
 * file is worse than no file, because the agent believes it. Short on purpose, since every session pays for
 * it: names here, contracts behind one command.
 */
const START = "<!-- zengin:start: written by `zengin agents`; edits between these markers are replaced -->";
const START_RE = /<!-- zengin:start\b[^>]*-->/;
const END = "<!-- zengin:end -->";

/** Past this many, names stop being a vocabulary and become a file to read. */
const MAX_COLORS = 60;

export function agentsBlock(config: Pick<ResolvedConfig, "system" | "scope">, defs: Pick<SystemDefinitions, "components" | "tokens">): string {
  const lines = [
    START,
    "## Design system",
    "",
    `UI here is built with \`${config.system.package}\`, and a deterministic check enforces it. Before you call UI work done, run:`,
    "",
    "```bash",
    "npx --no-install zengin check",
    "```",
    "",
    "Each violation comes with its fix. Apply it, and check again until it is clean. If the Zengin MCP server is connected, `zengin_check_code` does the same before a file is written.",
    "",
  ];

  const byModule = new Map<string, ComponentManifest[]>();
  for (const c of defs.components) byModule.set(c.export.from, [...(byModule.get(c.export.from) ?? []), c]);
  if (byModule.size) {
    lines.push("- **Components.** Use these before writing your own or adding a library:");
    for (const [from, list] of byModule) lines.push(`  - from \`${from}\`: ${list.map((c) => c.export.name).join(", ")}`);
    lines.push("- **Props.** Look them up, do not guess: `zengin_describe_system` with the component's name, or `components.json` in the definitions folder. `className` on these components is for placement only.");
  }

  const colors = defs.tokens.filter((t) => t.type === "color");
  if (defs.tokens.length) {
    lines.push("- **Tokens.** Colors, spacing, type and radii are CSS variables. Never write a hex, rgb or named color, chart series and SVG included.");
    if (colors.length) lines.push(`  - colors: ${colorNames(colors)}`);
  }
  if (config.scope.foundations.length) lines.push(`- **Brand.** Literal values live only in ${config.scope.foundations.map((f) => `\`${f}\``).join(", ")}.`);
  if (defs.components.some((c) => c.name === "LineChart" || c.name === "BarChart")) {
    lines.push("- **Charts.** Leave `tone` off unless a series means a status. Pass `null` for a missing value, never `0`.");
  }
  lines.push(END);
  return lines.join("\n") + "\n";
}

function colorNames(colors: Token[]): string {
  const names = colors.slice(0, MAX_COLORS).map((t) => `\`${t.cssVar}\``);
  const rest = colors.length - names.length;
  return names.join(", ") + (rest > 0 ? `, and ${rest} more in \`tokens.json\`` : "");
}

export interface AgentsResult {
  /** What happened to AGENTS.md. `absent`: nothing to refresh and `create` was off. */
  agents: "created" | "added" | "updated" | "unchanged" | "absent";
  /** What happened to CLAUDE.md. `unlinked`: it exists and does not point at AGENTS.md; it is the project's, so it is left alone. */
  claude: "created" | "linked" | "unlinked" | "skipped";
}

/**
 * Writes the block into AGENTS.md, keeping everything outside the markers, and a CLAUDE.md that imports it when
 * there is none. With `create: false` it only refreshes a block that is already there.
 */
export function writeAgentsFile(dir: string, config: Pick<ResolvedConfig, "system" | "scope">, defs: Pick<SystemDefinitions, "components" | "tokens">, opts: { create: boolean }): AgentsResult {
  const path = join(dir, "AGENTS.md");
  const exists = existsSync(path);
  const raw = exists ? readFileSync(path, "utf8") : "";
  const crlf = raw.includes("\r\n");
  const current = raw.replace(/\r\n/g, "\n");
  const block = agentsBlock(config, defs);

  const start = START_RE.exec(current)?.index ?? -1;
  const end = start < 0 ? -1 : current.indexOf(END, start);
  const hasBlock = start >= 0 && end >= 0;
  if (!hasBlock && !opts.create) return { agents: "absent", claude: "skipped" };

  const next = hasBlock
    ? current.slice(0, start) + block.trimEnd() + current.slice(end + END.length)
    : current.trim()
      ? `${current.trimEnd()}\n\n${block}`
      : `# Working in this project\n\n${block}`;
  const agents = next === current ? "unchanged" : hasBlock ? "updated" : exists ? "added" : "created";
  if (agents !== "unchanged") writeFileSync(path, crlf ? next.replace(/\n/g, "\r\n") : next);
  if (!opts.create) return { agents, claude: "skipped" };

  // Claude Code reads CLAUDE.md, which can import the file the other agents read.
  const claudePath = join(dir, "CLAUDE.md");
  if (!existsSync(claudePath)) {
    writeFileSync(claudePath, "@AGENTS.md\n");
    return { agents, claude: "created" };
  }
  return { agents, claude: readFileSync(claudePath, "utf8").includes("AGENTS.md") ? "linked" : "unlinked" };
}
