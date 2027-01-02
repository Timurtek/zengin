import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTokens, parseBrandCss, type Token } from "@zenginui/engine";
import { describe, expect, it } from "vitest";

/**
 * WCAG contrast over the token pairs the components actually put together, in both themes. Found the
 * first time by Storybook's accessibility addon on the Button variant matrix; kept here so a token edit
 * cannot regress it silently.
 */

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const light = loadTokens(JSON.parse(readFileSync(join(root, "zengin", "tokens.json"), "utf8")));
const darkOverrides = loadTokens(JSON.parse(readFileSync(join(root, "zengin", "tokens.dark.json"), "utf8")));

function theme(overrides: Token[]): Map<string, string> {
  const m = new Map(light.map((t) => [t.name, t.value]));
  for (const t of overrides) m.set(t.name, t.value);
  return m;
}

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const TONES = ["primary", "danger", "success", "warning", "neutral"];
const AA = 4.5;

/** [foreground, background, what it is] */
function pairs(): [string, string, string][] {
  const out: [string, string, string][] = [
    ["color.text", "color.surface", "body text"],
    ["color.text-muted", "color.surface", "muted text"],
    ["color.text", "color.surface-raised", "text on raised"],
    ["color.text", "color.surface-sunken", "text on sunken"],
    ["color.text-muted", "color.surface-raised", "muted on raised"],
    ["color.danger", "color.surface", "field error text"],
  ];
  for (const tone of TONES) {
    out.push([`color.on-${tone}`, `color.${tone}`, `solid ${tone}`]);
    out.push([`color.${tone}.soft-foreground`, `color.${tone}.soft`, `soft ${tone}`]);
    if (tone !== "neutral") out.push([`color.${tone}`, `color.surface`, `ghost, link and outline ${tone}`]);
  }
  return out;
}

describe.each([
  ["light", theme([])],
  ["dark", theme(darkOverrides)],
])("%s theme meets WCAG AA on every component pairing", (_name, t) => {
  it.each(pairs())("%s on %s (%s)", (fg, bg, _what) => {
    const f = t.get(fg);
    const b = t.get(bg);
    expect(f, fg).toBeDefined();
    expect(b, bg).toBeDefined();
    expect(contrast(f!, b!), `${fg} on ${bg}: ${contrast(f!, b!).toFixed(2)}`).toBeGreaterThanOrEqual(AA);
  });
});

/**
 * The chart series colors, in every theme. Neighbors in the order must stay apart for protan and deutan readers
 * (Machado 2009, severity 1; OKLab distance x100 of 8) and for everyone else (15); each must show on the surface
 * (3:1) and keep its distance from the status colors, or a fourth region reads as an error again. The primary is
 * the theme's brand, so it is held to the distances but not to the contrast.
 */
const linear = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
const SIMULATE = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
};
function oklab([r, g, b]: number[]): number[] {
  const l = Math.cbrt(0.4122214708 * r! + 0.5363325363 * g! + 0.0514459929 * b!);
  const m = Math.cbrt(0.2119034982 * r! + 0.6806995451 * g! + 0.1073969566 * b!);
  const s = Math.cbrt(0.0883024619 * r! + 0.2817188376 * g! + 0.6299787005 * b!);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function distance(a: string, b: string, kind?: keyof typeof SIMULATE): number {
  const see = (hex: string): number[] => {
    const v = linear(hex);
    return oklab(kind ? SIMULATE[kind].map((row) => Math.min(1, Math.max(0, row[0]! * v[0]! + row[1]! * v[1]! + row[2]! * v[2]!))) : v);
  };
  const [x, y] = [see(a), see(b)];
  return 100 * Math.hypot(...x.map((v, i) => v - y[i]!));
}

const themesDir = join(root, "themes");
const themes = readdirSync(themesDir).filter((d) => existsSync(join(themesDir, d, "brand.css")));

describe.each(themes.flatMap((t) => [[t, "light"], [t, "dark"]] as const))("chart series in %s, %s", (name, mode) => {
  const brand = parseBrandCss(readFileSync(join(themesDir, name, "brand.css"), "utf8"));
  const base = theme(mode === "dark" ? darkOverrides : []);
  const color = (key: string): string => brand[mode][`--color-${key}`] ?? base.get(`color.${key}`)!;
  const series = ["primary", "series-2", "series-3", "series-4", "series-5"].map(color);

  it("keeps neighbors apart", () => {
    for (let i = 1; i < series.length; i++) {
      const [a, b] = [series[i - 1]!, series[i]!];
      expect(distance(a, b), `${a} ${b}`).toBeGreaterThanOrEqual(15);
      for (const kind of ["protan", "deutan"] as const) expect(distance(a, b, kind), `${a} ${b} ${kind}`).toBeGreaterThanOrEqual(8);
    }
  });

  it("shows on the surface and stays clear of the status colors", () => {
    for (const c of series.slice(1)) {
      expect(contrast(c, color("surface")), c).toBeGreaterThanOrEqual(3);
      for (const status of ["danger", "success", "warning"]) expect(distance(c, color(status)), `${c} ${status}`).toBeGreaterThanOrEqual(8);
    }
  });
});
