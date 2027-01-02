import { parseBrandCss } from "@zenginui/engine";
import { contrast, hexToOklch, hexToRgb, oklchToHex, pushForContrast, rgbToOklch } from "./color.js";

/** What chart colors have to get along with in one scheme. All hex. */
export interface ChartGround {
  primary: string;
  surface: string;
  /** Danger, success and warning: a series must never read as one of these. */
  status: string[];
}

/** The system's own values, for whatever a brand leaves alone. */
const SYSTEM: { light: ChartGround; dark: ChartGround } = {
  light: { primary: "#2563EB", surface: "#FFFFFF", status: ["#DC2626", "#15803D", "#B45309"] },
  dark: { primary: "#3B82F6", surface: "#0F172A", status: ["#EF4444", "#22C55E", "#F59E0B"] },
};

const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number): number => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** Machado 2009, severity 1: what a reader without red, or without green, cones sees. */
const SEEN = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
];

type Seen = [number, number, number][];

/** A color as three kinds of reader see it, in OKLab. */
function seen(hex: string): Seen {
  const rgb = hexToRgb(hex).map(toLinear);
  return SEEN.map((m) => {
    const through = m.map((row) => toGamma(Math.min(1, Math.max(0, row[0]! * rgb[0]! + row[1]! * rgb[1]! + row[2]! * rgb[2]!)))) as [number, number, number];
    const { l, c, h } = rgbToOklch(through);
    return [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
  });
}

const apart = (a: Seen, b: Seen, kind: number): number => 100 * Math.hypot(a[kind]![0] - b[kind]![0], a[kind]![1] - b[kind]![1], a[kind]![2] - b[kind]![2]);

/** How far apart two colors are, as a multiple of what neighbors need: 15 for everyone, 8 for color-blind readers. */
const room = (a: Seen, b: Seen): number => Math.min(apart(a, b, 0) / 15, apart(a, b, 1) / 8, apart(a, b, 2) / 8);

interface Option {
  hex: string;
  hue: number;
  at: Seen;
  /** What it costs to leave the brand's own character. */
  cost: number;
}

const turn = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

/** Every color that could be a series here: seen on the surface, and not mistaken for a status. */
function options(g: ChartGround, dark: boolean): Option[] {
  const p = hexToOklch(g.primary);
  const status = g.status.map(seen);
  // The brand's own strength of color: a quiet brand gets quiet charts. A gray one still needs hues to tell apart.
  const chroma = Math.min(0.19, Math.max(0.085, p.c));
  const middle = dark ? Math.min(0.76, Math.max(0.68, p.l)) : Math.min(0.6, Math.max(0.54, p.l));
  const [danger, success] = [hexToOklch(g.status[0]!), hexToOklch(g.status[1]!)];
  const out: Option[] = [];
  for (let hue = 0; hue < 360; hue += 10) {
    for (const step of [-0.2, -0.12, -0.06, 0, 0.06, 0.12, 0.18]) {
      const hex = oklchToHex({ l: middle + step, c: chroma, h: (p.h + hue) % 360 });
      if (contrast(hex, g.surface) < 3.05) continue;
      const at = seen(hex);
      if (status.some((s) => apart(at, s, 0) < 9)) continue;
      const { l, c, h } = hexToOklch(hex);
      // A dark yellow is a brown, and a deep red still says something is wrong, as a plain green says it went well.
      const mud = h > 45 && h < 125 ? Math.max(0, (dark ? 0.78 : 0.72) - l) * 3 : 0;
      const alarm = c > 0.07 && turn(h, danger.h) < 24 ? 0.7 : c > 0.11 && turn(h, success.h) < 18 ? 1 : 0;
      out.push({ hex, hue: (p.h + hue) % 360, at, cost: (Math.abs(step) * 8) ** 2 * 0.35 + (1 - c / chroma) * 0.8 + mud + alarm });
    }
  }
  return out;
}

/** The four options that stay furthest apart, in order. `like` asks for the same hues as the other scheme, so a series keeps its name. */
function pick(g: ChartGround, dark: boolean, like?: number[]): Option[] {
  const all = options(g, dark);
  const first = seen(g.primary);
  let best: { chosen: Option[]; score: number; worst: number }[] = [{ chosen: [], score: 0, worst: 3 }];
  for (let slot = 0; slot < 4; slot++) {
    const next: typeof best = [];
    for (const path of best) {
      const before = path.chosen[slot - 1]?.at ?? first;
      for (const o of all) {
        if (like && turn(o.hue, like[slot]!) > 25) continue;
        const beside = room(o.at, before);
        if (beside < 1.02) continue;
        // Colors that are not neighbors can still meet: in a donut, a scatter, or when a group is missing.
        const others = Math.min(...[first, ...path.chosen.map((c) => c.at)].map((c) => room(o.at, c)));
        if (others < 0.45) continue;
        const worst = Math.min(path.worst, others);
        next.push({ chosen: [...path.chosen, o], worst, score: path.score + Math.min(beside, 1.8) * 0.5 + Math.min(others, 1.4) - o.cost });
      }
    }
    best = next.sort((a, b) => b.score + b.worst - (a.score + a.worst)).slice(0, 150);
  }
  return best[0]?.chosen ?? [];
}

/**
 * Series 2 to 5 for a brand, in both schemes; series 1 is its primary. Neighbors stay apart for everyone, red-green
 * color blindness included; each shows on the surface at 3:1 and keeps clear of danger, success and warning. The
 * same brand always gives the same colors. Null when no four colors pass, so the system's stay.
 */
export function chartColors(light: Partial<ChartGround> = {}, dark: Partial<ChartGround> = {}): { light: Record<string, string>; dark: Record<string, string> } | null {
  const [l, d] = [{ ...SYSTEM.light, ...light }, { ...SYSTEM.dark, ...dark }];
  const day = pick(l, false);
  let night = pick(d, true, day.map((o) => o.hue));
  if (night.length < 4) night = pick(d, true);
  if (day.length < 4 || night.length < 4) return null;
  const name = (o: Option[]): Record<string, string> => Object.fromEntries(o.map((c, i) => [`--color-series-${i + 2}`, c.hex]));
  const out = { light: name(day), dark: name(night) };
  // A primary too pale to be a line keeps its fills and hands the lines to a darker step of itself.
  const thin = (g: ChartGround): boolean => contrast(g.primary, g.surface) < 3;
  if (thin(l) || thin(d)) {
    out.light["--color-chart-line"] = thin(l) ? pushForContrast(hexToOklch(l.primary), l.surface, 3, "darker") : "var(--color-primary)";
    out.dark["--color-chart-line"] = thin(d) ? pushForContrast(hexToOklch(d.primary), d.surface, 3, "lighter") : "var(--color-primary)";
  }
  return out;
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * The chart colors a brand file is missing, as CSS to put after it. Null when the file picks its own, sets no
 * primary that can be read, or leaves no room for four.
 */
export function chartCssFor(css: string): string | null {
  const brand = parseBrandCss(css);
  const read = (vars: Record<string, string>, name: string): string | undefined => {
    let v = vars[name]?.trim();
    for (let i = 0; i < 5 && v; i++) {
      const to = /^var\(\s*(--[\w-]+)\s*\)$/.exec(v)?.[1];
      if (!to) break;
      v = vars[to]?.trim();
    }
    return v && HEX.test(v) ? v.toUpperCase() : undefined;
  };
  if ([brand.light, brand.dark].some((b) => Object.keys(b).some((k) => /^--color-series-\d/.test(k)))) return null;
  // A scheme the brand does not write is the light one's values, as in the browser, for all but the system's dark colors.
  const ground = (vars: Record<string, string>, system: ChartGround): ChartGround => ({
    primary: read(vars, "--color-primary") ?? system.primary,
    surface: read(vars, "--color-surface") ?? system.surface,
    status: ["--color-danger", "--color-success", "--color-warning"].map((k, i) => read(vars, k) ?? system.status[i]!),
  });
  if (!read(brand.light, "--color-primary") && !read(brand.dark, "--color-primary")) return null;
  const colors = chartColors(ground(brand.light, SYSTEM.light), ground(brand.dark, SYSTEM.dark));
  if (!colors) return null;
  const own = [brand.light, brand.dark].some((b) => "--color-chart-line" in b);
  const block = (vars: Record<string, string>, pad: string): string => Object.entries(vars).filter(([k]) => !own || k !== "--color-chart-line").map(([k, v]) => `${pad}${k}: ${v};`).join("\n");
  return `/* Chart colors worked out from this brand by \`zengin brand --charts\`. Series 1 is the primary. Edit freely. */
:root,
[data-theme="light"] {
${block(colors.light, "  ")}
}

[data-theme="dark"] {
${block(colors.dark, "  ")}
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
${block(colors.dark, "    ")}
  }
}
`;
}
