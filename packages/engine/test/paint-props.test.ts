import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createEngine, loadConfigFile, resolveConfig, type Engine } from "../src/index.js";

describe("color literals in props that paint", () => {
  let dir: string;
  let engine: Engine;
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "zengin-paint-"));
    mkdirSync(join(dir, "zengin"), { recursive: true });
    writeFileSync(join(dir, "zengin", "tokens.json"), JSON.stringify({ color: { $type: "color", primary: { $value: "#8884d8" }, danger: { $value: "#ff0000" } } }));
    writeFileSync(join(dir, "zengin", "components.json"), "[]");
    writeFileSync(
      join(dir, "zengin.config.yaml"),
      `system:
  package: "acme"
  version: "1.0.0"
  definitions: ./zengin
  sources: ["acme"]
scope:
  include: ["src/**/*.tsx"]
classes:
  tailwind: false
`,
    );
    const { config, dir: root } = loadConfigFile(join(dir, "zengin.config.yaml"));
    engine = await createEngine(resolveConfig(config, root));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const check = (content: string) => engine.check([{ path: "src/A.tsx", content }]).filter((v) => v.rule === "color-literal");
  const found = (content: string) => check(content).map((v) => JSON.parse(v.found) as string);

  it("flags a chart library's stroke and an SVG fill, with a fix that can be pasted in", () => {
    const code = `export const A = ({ h }) => <><Line stroke="#8884d8" /><svg><rect height={h} fill={"red"} /><stop stopColor="#8884D8" /></svg></>;`;
    const v = check(code);
    expect(v.map((x) => x.found)).toEqual(['"#8884d8"', '"red"', '"#8884D8"']);
    expect(v[0]!.message).toContain("in the stroke prop of <Line>");
    expect(v[0]!.fix).toMatchObject({ replace: '"var(--color-primary)"', confidence: "exact" });
    // The range is the literal with its quotes, so replacing it leaves valid JSX.
    const { start, end } = v[0]!.range;
    expect(code.slice(start.col - 1, end.col - 1)).toBe('"#8884d8"');
  });

  it("follows an array of colors to the prop it reaches, and reports each entry once", () => {
    expect(
      found(`export const A = ({ rows }) => rows.map((r, i) => <><Cell fill={COLORS[i % COLORS.length]} /><Dot stroke={COLORS[i]} /></>);
const COLORS = ["#8884d8", "#82ca9d"] as const;`),
    ).toEqual(["#8884d8", "#82ca9d"]);
  });

  it("reads one key of a color map, not its neighbors", () => {
    expect(found(`const C = { up: "#00ff00", down: "#ff0000" }; export const A = () => <Line stroke={C.down} />;`)).toEqual(["#ff0000"]);
  });

  it("reads color keys in chart config and data, and nothing else there", () => {
    expect(
      found(`const config = { desktop: { label: "#123456", color: "#2563eb" } } satisfies ChartConfig;
const data = [{ name: "#abcdef", value: 4, fill: "#ff0000" }];
export const A = () => <ChartContainer config={config}><Pie data={data} /></ChartContainer>;`),
    ).toEqual(["#2563eb", "#ff0000"]);
  });

  it("covers both sides of a condition", () => {
    expect(found(`export const A = ({ up }) => <Line stroke={up ? "#00ff00" : "#ff0000"} />;`)).toEqual(["#00ff00", "#ff0000"]);
  });

  it("leaves alone what is not a color choice", () => {
    expect(
      found(`const COLORS = ["#8884d8"];
export const A = () => (
  <>
    <Badge color="green" />
    <Area fill="url(#fade)" stroke="var(--color-primary)" />
    <path fill="none" stroke="currentColor" />
    <Line stroke="hsl(var(--chart-1))" />
    <mask id="m"><rect fill="white" /><rect fill="#000" /></mask>
    <link rel="mask-icon" color="#8884d8" />
    <p title="#8884d8">{COLORS.length}</p>
    <List data={[{ name: "#8884d8" }]} />
  </>
);`),
    ).toEqual([]);
  });

  it("leaves artwork its own colors, and holds a drawing made from data to the tokens", () => {
    expect(
      found(`export const Logo = ({ size }) => <svg width={size} fill="#000"><path d="M0 0h4" fill="#4285F4" /><linearGradient><stop stopColor="#ff0000" /></linearGradient></svg>;
export const Shape = () => <path d="M0 0h4" fill="#4285F4" />;
export const Spin = () => <svg><motion.path d="M0 0h4" stroke="#4285F4" /></svg>;`),
    ).toEqual([]);
    expect(
      found(`export const Bars = ({ rows }) => <svg>{rows.map((r) => <rect x={4} height={r.h} fill="#4285F4" />)}<text x={4} fill="#666666" /></svg>;
export const Bar = ({ x }) => <motion.rect x={x} fill="#ff0000" />;
export const Chart = () => <AreaChart><defs><linearGradient><stop stopColor="#8884d8" /></linearGradient></defs></AreaChart>;`),
    ).toEqual(["#4285F4", "#666666", "#ff0000", "#8884d8"]);
  });

  it("does not guess when a name is declared twice", () => {
    expect(found(`function a() { const c = "#ff0000"; return c; } export function B() { const c = pick(); return <Line stroke={c} />; }`)).toEqual([]);
  });

  it("can be allowed with a reason, like any other violation", () => {
    expect(found(`export const A = ({ d }) => (
  <svg>
    {/* zengin-allow color-literal: the brand ring */}
    <path d={d} fill="#4285F4" />
  </svg>
);`)).toEqual([]);
  });
});
