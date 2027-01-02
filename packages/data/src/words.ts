import type { ChartData } from "./compute.js";
import type { ValueFormat } from "./types.js";

/** A value as people write it, without digits the data never had. */
export function formatValue(n: number | null, format: ValueFormat): string {
  if (n === null) return "No data";
  const o: Intl.NumberFormatOptions = format === "percent" ? { style: "percent", maximumFractionDigits: 1 } : typeof format === "object" ? { style: "currency", currency: format.currency, ...(Math.abs(n) >= 1000 ? { maximumFractionDigits: 0 } : {}) } : { maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2 };
  return new Intl.NumberFormat("en-US", o).format(n);
}

export const percent = (ratio: number): string => `${Math.abs(ratio * 100).toFixed(1)}%`;

/** What the numbers say, in a few words, or null when they say nothing that plain. Only what was computed, never a cause. */
export function headline(d: ChartData): string | null {
  const r = d.change?.ratio;
  if (r !== undefined && r !== null) return Math.abs(r) < 0.0005 ? `${d.measure} unchanged` : `${d.measure} ${r > 0 ? "up" : "down"} ${percent(r)}`;
  const values = d.series[0]?.values ?? [];
  const adds = d.agg === "sum" || d.agg === "rows";
  if (d.chart !== "bar" || d.grain || d.series.length !== 1 || values.length < 2 || !adds || !d.total || values.some((v) => v === null || v < 0)) return null;
  const top = values.reduce<number>((m, v, i) => (v! > values[m]! ? i : m), 0);
  if (/^Other \(\d+\)$/.test(d.labels[top]!) || values.filter((v) => v === values[top]).length > 1) return null;
  return `${d.labels[top]} leads, with ${percent(values[top]! / d.total)} of ${d.measure.toLowerCase()}`;
}

/**
 * What to say instead of a bar for "Other" when it is longer than every named one: drawn, it would set the scale
 * and flatten the names people came to compare. Null when its bar does no harm.
 */
/** What a map chart is given: a value for each place, or a dot for each. Dots that all count one are all the same. */
export function mapData(d: ChartData): { places: { place: string; name: string; value: number | null }[] } | { spots: { lat: number; lon: number; name: string; value?: number }[] } {
  const values = d.series[0]?.values ?? [];
  const same = new Set(values).size < 2;
  if (d.map?.spots) return { spots: d.map.spots.map((s, i) => ({ ...s, name: d.labels[i]!, ...(same ? {} : { value: values[i] ?? 0 }) })) };
  return { places: d.labels.map((name, i) => ({ place: d.map?.codes?.[i] ?? name, name, value: values[i] ?? null })) };
}

export function crowdingRest(d: ChartData): string | null {
  const last = d.labels.length - 1;
  const n = /^Other \((\d+)\)$/.exec(d.labels[last] ?? "")?.[1];
  const values = d.series[0]?.values ?? [];
  const rest = values[last];
  if (d.chart !== "bar" || d.series.length !== 1 || !n || rest == null) return null;
  return values.slice(0, last).every((v) => Math.abs(v ?? 0) < Math.abs(rest)) ? `The other ${n} together: ${formatValue(rest, d.format)}` : null;
}
