import { forwardRef, useMemo, useState, type HTMLAttributes, type KeyboardEvent, type PointerEvent } from "react";
import { ChartTable, formats, isValue, plotProps, readoutAbove, readoutLeft, useWidth, type ValueFormat } from "../../internal/chart.js";
import { cx } from "../../internal/cx.js";
import { mergeRefs } from "../../internal/refs.js";
import { onUsSheet, onWorldSheet } from "./project.js";
import { US_STATES, WORLD, type Shape } from "./shapes.js";

export interface MapChartPlace {
  /** A state or a country, by its two-letter code or its English name: "TX", "Texas", "DE", "Germany". */
  place: string;
  /** What to call it, where that is not the place's own name. Also what `onSelect` is given. */
  name?: string;
  /** Null for a place with nothing recorded. */
  value: number | null;
}

export interface MapChartSpot {
  lat: number;
  lon: number;
  name?: string;
  /** Sizes the dot, by area. Left out, every dot is the same. */
  value?: number;
}

export interface MapChartProps extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "onSelect"> {
  area?: "us-states" | "world";
  /** One value for each state or country, shown as the depth of one color. */
  places?: MapChartPlace[];
  /** Places by latitude and longitude, such as stores: one dot each. */
  spots?: MapChartSpot[];
  /** What the values are: "Sales". */
  label: string;
  /** Show the values as a table under the map. Assistive tech gets the first hundred either way. */
  showTable?: boolean;
  format?: ValueFormat;
  formatValue?: (value: number) => string;
  /** Lets a place filter the rest of the page, by a click or Enter. Called with null when the selected one is picked again. */
  onSelect?: (name: string | null) => void;
  /** The selected place, by the name `onSelect` gives. */
  selected?: string | readonly string[] | null;
  "aria-label": string;
}

const SHEET = { "us-states": { shapes: US_STATES, height: 610 }, world: { shapes: WORLD, height: 480 } } as const;
const WIDE = 975;
/** How near the pointer has to be to pick up a dot, in pixels. */
const REACH = 24;

/** How deep the color of the smallest amount is, of 1: still apart from a place with no data. */
const PALE = 0.2;

/**
 * The depth of a value's color. It follows the value, so two places that are nearly equal look it; the root keeps one
 * very large place from leaving the rest alike. Amounts start at zero, and values all far from zero near the lowest.
 */
export function depths(values: number[]): { from: number; to: number; of: (v: number) => number; at: (share: number) => number } {
  const [low, to] = values.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [Infinity, -Infinity]);
  const from = low >= 0 && low <= to / 2 ? 0 : low;
  return { from, to, of: (v) => (to === from ? 1 : Math.round((PALE + (1 - PALE) * Math.sqrt((v - from) / (to - from))) * 100) / 100), at: (share) => { const v = from + (to - from) * share * share; return to - from >= 10 ? Math.round(v) : v; } };
}

/**
 * Where it happens: sales by state, orders by country, or a dot for each store. A map shows the pattern across places;
 * to compare their sizes exactly, put a BarList beside it.
 */
export const MapChart = forwardRef<HTMLDivElement, MapChartProps>(function MapChart({ area = "us-states", places = [], spots, label, showTable = false, format, formatValue, onSelect, selected = null, className, ...rest }, ref) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const { full, axis } = formats(format, formatValue);
  const { shapes, height } = SHEET[area];

  const find = useMemo(() => new Map(shapes.flatMap((s) => [[s[0].toLowerCase(), s], [s[1].toLowerCase(), s]].filter(([k]) => k) as [string, Shape][])), [shapes]);
  const { items, lost } = useMemo(() => {
    if (spots) {
      const on = area === "world" ? onWorldSheet : onUsSheet;
      const all = spots.map((s) => ({ name: s.name ?? "", value: s.value ?? null, at: on(s.lat, s.lon), shape: null as Shape | null }));
      const kept = all.filter((s) => s.at !== null) as { name: string; value: number | null; at: [number, number]; shape: null }[];
      // The largest first, so that a small one is never covered. Equal dots run from west to east.
      return { items: kept.sort((a, b) => (b.value ?? 0) - (a.value ?? 0) || a.at[0] - b.at[0]), lost: all.filter((s) => s.at === null).map((s) => s.name) };
    }
    const all = places.map((p) => ({ p, shape: find.get(p.place.trim().toLowerCase()) ?? null }));
    return {
      items: all.filter((x) => x.shape).map(({ p, shape }) => ({ name: p.name ?? shape![1], value: p.value, at: [shape![2], shape![3]] as [number, number], shape })).sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity)),
      lost: all.filter((x) => !x.shape).map(({ p }) => `${p.name ?? p.place}${isValue(p.value) ? ` (${full(p.value)})` : ""}`),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `full` is made anew on every render from the format
  }, [area, places, spots, find, format]);

  const values = items.map((x) => x.value).filter(isValue);
  const depth = depths(values);
  const largest = Math.max(0, ...values);
  // Thousands of places need small dots, or they cover the map and each other.
  const most = Math.min(20, Math.max(4, 20 * Math.sqrt(50 / Math.max(1, items.length))));
  const size = (v: number | null): number => (v === null || largest === 0 ? Math.min(6, most * 0.75) : Math.max(1.5, most * Math.sqrt(Math.max(0, v) / largest)));
  const byCode = new Map(items.map((x, i) => [x.shape?.[1], i]));

  if (active !== null && active !== last) setLast(active);
  const shown = active ?? last;
  const at = shown !== null ? items[shown] : undefined;
  const picks: readonly string[] = typeof selected === "string" ? [selected] : (selected ?? []);
  const press = (i: number | null): void => {
    const x = i === null ? undefined : items[i];
    if (x) onSelect?.(picks.length === 1 && picks[0] === x.name ? null : x.name);
  };
  const scale = width / WIDE;
  const nearest = (e: PointerEvent<SVGSVGElement>): void => {
    if (!spots) return;
    const r = e.currentTarget.getBoundingClientRect();
    const [px, py] = [((e.clientX - r.left) / r.width) * WIDE, ((e.clientY - r.top) / r.height) * height];
    let [near, best] = [-1, (REACH / (r.width / WIDE)) ** 2];
    items.forEach((s, i) => {
      const d = (s.at[0] - px) ** 2 + (s.at[1] - py) ** 2;
      if (d < best) [near, best] = [i, d];
    });
    setActive(near < 0 ? null : near);
  };

  const names = items.map((x, i) => x.name || `Place ${i + 1}`);
  const series = [{ name: label, values: items.map((x) => x.value ?? (spots ? 1 : null)) }];
  const slider = plotProps({ label: rest["aria-label"], series, labels: names, count: items.length, active, setActive, format: full });
  const move = slider.onKeyDown;
  const title = (x: (typeof items)[number]): string => (x.shape && x.name.length <= 3 ? x.shape[1] : x.name);
  const outlines = (
    <g className="z-map__land">
      {shapes.map(([code, name, , , d]) => {
        const i = byCode.get(name);
        const x = i === undefined ? undefined : items[i]!;
        const off = picks.length > 0 && !(x && picks.includes(x.name));
        return <path key={name} className="z-map__place" d={d} data-code={code || undefined} data-step={(x && isValue(x.value)) || undefined} fillOpacity={x && isValue(x.value) ? depth.of(x.value) : undefined} data-dim={(!spots && x && off) || undefined} data-pick={(onSelect && x) || undefined} {...(x && !spots ? { onPointerEnter: () => setActive(i!), onPointerDown: () => setActive(i!), onClick: () => press(i!) } : spots ? {} : { onPointerEnter: () => setActive(null) })} />;
      })}
    </g>
  );

  return (
    <div ref={mergeRefs(ref, box)} role="group" className={cx("z-chart", "z-map", className)} data-kind="map" {...rest}>
      <p className="z-sr-only">{items.length ? (spots ? `${items.length} places` : `${items.length} places. Largest: ${items.slice(0, 3).map((x) => `${title(x)}, ${x.value === null ? "no data" : full(x.value)}`).join("; ")}`) : "No data"}</p>
      <div className="z-chart__stage">
        <div className="z-chart__plot" {...slider} onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
          if (e.key === "Enter" && onSelect && active !== null) { e.preventDefault(); press(active); } else move?.(e);
        }}>
          <svg className="z-chart__svg" viewBox={`0 0 ${WIDE} ${height}`} aria-hidden="true" onPointerMove={nearest} onPointerDown={nearest} onPointerLeave={() => setActive(null)}>
            {outlines}
            {spots && items.map((s, i) => <circle key={i} className="z-map__spot" data-tone="primary" data-many={items.length > 400 || undefined} cx={s.at[0].toFixed(1)} cy={s.at[1].toFixed(1)} r={size(s.value).toFixed(1)} />)}
            {!spots && area === "us-states" && width >= 480 && items.map((x) => isValue(x.value) && !SMALL.has(x.shape![0]) && <text key={x.name} className="z-map__code" x={x.at[0]} y={x.at[1]} textAnchor="middle" dominantBaseline="central">{x.shape![0]}</text>)}
            {at?.shape && <path className="z-map__ring" data-on={active !== null || undefined} d={at.shape[4]} />}
            {at && spots && <circle className="z-map__ring" data-on={active !== null || undefined} cx={at.at[0]} cy={at.at[1]} r={size(at.value) + 4} />}
          </svg>
        </div>
        {at && (
          <div className="z-chart__readout z-map__readout" data-on={active !== null || undefined} data-above={readoutAbove(at.at[0] * scale, width) || undefined} aria-hidden="true" style={{ transform: `translate(${readoutLeft(at.at[0] * scale, width)}px, ${Math.max(0, at.at[1] * scale - 84)}px)` }}>
            {title(at) && <span className="z-chart__readout-label">{title(at)}</span>}
            {(at.value !== null || !spots) && <span className="z-chart__readout-row"><span>{label}</span><strong>{at.value === null ? "No data" : full(at.value)}</strong></span>}
          </div>
        )}
      </div>
      {!spots && values.length > 0 && (
        <div className="z-map__legend" aria-hidden="true">
          <div className="z-map__scale">
            <svg viewBox="0 0 240 10" preserveAspectRatio="none">
              {Array.from({ length: 24 }, (_, i) => <rect key={i} className="z-map__place" data-step x={i * 10} y={0} width={10} height={10} fillOpacity={(PALE + ((1 - PALE) * i) / 23).toFixed(2)} />)}
            </svg>
            <span>{axis(depth.from)}</span>
            {depth.to > depth.from && <><span>{axis(depth.at(0.5))}</span><span>{axis(depth.to)}</span></>}
          </div>
          {items.filter((x) => isValue(x.value)).length < shapes.length && <span className="z-map__none"><svg viewBox="0 0 16 10"><rect className="z-map__place" width={16} height={10} /></svg>No data</span>}
        </div>
      )}
      {lost.length > 0 && <p className="z-map__lost">Not on this map: {spots ? `${lost.length} place${lost.length > 1 ? "s" : ""}` : `${lost.slice(0, 5).join(", ")}${lost.length > 5 ? ` and ${lost.length - 5} more` : ""}`}</p>}
      <ChartTable caption={rest["aria-label"]} series={series} labels={names.map((n, i) => title(items[i]!) || n)} count={showTable ? items.length : Math.min(100, items.length)} format={full} visible={showTable} />
    </div>
  );
});

/** States with no room for two letters. */
const SMALL = new Set(["CT", "DC", "DE", "HI", "MA", "MD", "NH", "NJ", "RI", "VT"]);
