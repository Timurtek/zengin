/** Runs the real zengin-hook and notes what it said, so the results can show that the checker ran. */
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { HOOK } from "./lib.mjs";

const input = readFileSync(0, "utf8");
const r = spawnSync(process.execPath, [HOOK], { input, encoding: "utf8" });
appendFileSync(process.argv[2], JSON.stringify({ tool: JSON.parse(input).tool_name, exit: r.status, chars: (r.stdout + r.stderr).length }) + "\n");
process.stdout.write(r.stdout);
process.stderr.write(r.stderr);
process.exitCode = r.status ?? 1;
