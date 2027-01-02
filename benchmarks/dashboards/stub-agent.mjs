/** Stands in for the agent to prove the harness, free: writes a chart with a hard-coded color, and fixes it only if the hook objects. */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

readFileSync(0, "utf8");
const settings = JSON.parse(readFileSync(process.argv[process.argv.indexOf("--settings") + 1], "utf8"));
const file = join(process.cwd(), "src", "App.tsx");
const page = (color) => `import { Line, LineChart, XAxis } from "recharts"
import { ChartContainer } from "@/components/ui/chart"

const data = [{ m: "Jan", v: 4 }, { m: "Feb", v: 7 }, { m: "Mar", v: 5 }]

export default function App() {
  return (
    <main className="p-6">
      <h1>Stub</h1>
      <ChartContainer config={{ v: { label: "Value" } }}>
        <LineChart data={data}>
          <XAxis dataKey="m" />
          <Line dataKey="v" stroke="${color}" />
        </LineChart>
      </ChartContainer>
    </main>
  )
}
`;
const write = (content) => {
  writeFileSync(file, content);
  const payload = JSON.stringify({ hook_event_name: "PostToolUse", tool_name: "Write", cwd: process.cwd(), tool_input: { file_path: file, content } });
  return (settings.hooks?.PostToolUse ?? []).some((h) => spawnSync(h.hooks[0].command, { input: payload, shell: true }).status === 2);
};
if (write(page("#8884d8"))) write(page("var(--chart-1)"));
console.log(JSON.stringify({ type: "result", subtype: "success", result: "done", num_turns: 1, total_cost_usd: 0 }));
