import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { runShow } from "../src/show.js";

const read = (p: string): string => readFileSync(fileURLToPath(new URL(`../../../${p}`, import.meta.url)), "utf8");

describe("the Claude Code plugin", () => {
  it("carries the same design system skill as the repository", () => {
    expect(read("plugins/zengin/skills/zengin/SKILL.md")).toBe(read("skills/zengin/SKILL.md"));
  });

  it("names only options the command has, in a description that is not cut short", () => {
    const skill = read("plugins/zengin/skills/show-data/SKILL.md");
    const help = read("packages/cli/src/index.ts");
    for (const [option] of skill.matchAll(/--[a-z][a-z-]+/g)) expect(help, option).toContain(`"${option}"`.replace('"--help"', "--help"));
    expect(/^description: (.*)$/m.exec(skill)![1]!.length).toBeLessThan(1536);
  });

  it("shows a spec that works", async () => {
    const spec = JSON.parse(/```json\n([\s\S]*?)```/.exec(read("plugins/zengin/skills/show-data/SKILL.md"))![1]!) as Record<string, unknown>;
    const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const dir = mkdtempSync(join((await import("node:os")).tmpdir(), "zengin-plugin-"));
    try {
      writeFileSync(join(dir, "data.csv"), "date,product,revenue,orders,zip\n" + Array.from({ length: 200 }, (_, i) => `${new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)},${i % 2 ? "A" : "B"},${i}.50,${i},0210${i % 5}`).join("\n"));
      writeFileSync(join(dir, "board.json"), JSON.stringify(spec));
      const r = await runShow(undefined, { view: {}, where: [], lowerIsBetter: [], spec: "board.json", json: true }, dir);
      expect(JSON.parse(r.text)).toMatchObject({ ok: true, problems: [] });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
