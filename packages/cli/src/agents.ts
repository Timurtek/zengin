import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { loadConfigFile, loadDefinitions, resolveConfig, writeAgentsFile } from "@zenginui/engine";

/** `zengin agents`: the design-system section of AGENTS.md, from the project's own definitions. */
export function runAgents(dir: string, configPath?: string): string {
  const path = configPath ? resolve(dir, configPath) : join(dir, "zengin.config.yaml");
  if (!existsSync(path)) throw new Error(`${dir} has no zengin.config.yaml. Run zengin agents where it is, or pass --dir or --config.`);
  const { config, dir: root } = loadConfigFile(path);
  const resolved = resolveConfig(config, root);
  const r = writeAgentsFile(configPath ? dirname(path) : dir, resolved, loadDefinitions(resolved.system.definitionsDir), { create: true });
  const lines = [
    {
      created: "Wrote AGENTS.md: the components, the tokens and the check, from this project's definitions.",
      added: "Added a design-system section to AGENTS.md. Everything already in it is unchanged.",
      updated: "Updated the design-system section of AGENTS.md. Everything outside its markers is unchanged.",
      unchanged: "AGENTS.md is already up to date.",
      absent: "",
    }[r.agents],
  ];
  if (r.claude === "created") lines.push("Wrote CLAUDE.md, which imports AGENTS.md for Claude Code.");
  if (r.claude === "unlinked") lines.push("CLAUDE.md does not mention AGENTS.md, so Claude Code will not read the section. Add this line to it: @AGENTS.md");
  return lines.join("\n");
}

/** After a command that changed the definitions: rewrite the section if the project has one. Never creates it, never fails the command. */
export function refreshAgentsBlock(dir: string): string | undefined {
  try {
    const path = join(dir, "zengin.config.yaml");
    if (!existsSync(path)) return undefined;
    const { config, dir: root } = loadConfigFile(path);
    const resolved = resolveConfig(config, root);
    return writeAgentsFile(dir, resolved, loadDefinitions(resolved.system.definitionsDir), { create: false }).agents === "updated" ? "Updated the design-system section of AGENTS.md." : undefined;
  } catch {
    return undefined;
  }
}
