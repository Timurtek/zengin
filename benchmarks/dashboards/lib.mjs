import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, "..", "..");
export const STARTER = join(HERE, "starter");
export const TASKS = JSON.parse(readFileSync(join(HERE, "tasks.json"), "utf8"));
export const ARMS = ["without", "with"];
export const CLI = join(ROOT, "packages", "cli", "dist", "index.js");
export const HOOK = join(ROOT, "packages", "hook", "dist", "index.js");
export const SKIP = new Set(["node_modules", "dist", ".tmp", ".git", ".claude"]);

export function parse(argv, flags) {
  const out = { ...flags };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, "");
    if (!argv[i].startsWith("--") || !(key in flags)) throw new Error(`Unknown option ${argv[i]}. Options: ${Object.keys(flags).map((f) => "--" + f).join(" ")}`);
    if (typeof flags[key] === "boolean") out[key] = true;
    else {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${argv[i - 1]} needs a value`);
      out[key] = typeof flags[key] === "number" ? Number(v) : v;
      if (Number.isNaN(out[key])) throw new Error(`--${key} must be a number`);
    }
  }
  return out;
}

export function files(dir, base = dir) {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p, base) : [relative(base, p).replaceAll("\\", "/")];
  });
}
export const hash = (s) => createHash("sha256").update(s).digest("hex");

/** Same seed, same order: shuffled so that neither arm nor model runs in one block. */
export function shuffle(list, seed) {
  return list.map((x) => [hash(`${seed}:${JSON.stringify(x)}`), x]).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, x]) => x);
}
