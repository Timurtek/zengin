import { forwardRef, useMemo, useState, type HTMLAttributes, type PointerEvent } from "react";
import { axisWidth, ChartTable, extent, formats, isValue, plotProps, readoutAbove, readoutLeft, toneSeries, useWidth, yAt, type Frame, type ValueFormat } from "../../internal/chart.js";
import { cx } from "../../internal/cx.js";
import { mergeRefs } from "../../internal/refs.js";

export interface ScatterChartPoint {
  x: number;
  y: number;
  /** What the point is, in the readout: a customer, a campaign. */
  name?: string;
  /** Points of one group share a color. Five groups at most. */
  group?: string;
}

export interface ScatterChartProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  points: ScatterChartPoint[];
  /** What each axis measures, written on the chart: "Spend", "Orders". */
  xLabel: string;
  yLabel: string;
  height?: number;
  /** How values read on each axis, as plain data: `"percent"`, `{ currency: "USD" }`. */
  xFormat?: ValueFormat;
  yFormat?: ValueFormat;
  /** Show the values as a table under the chart. Assistive tech gets the first hundred points either way. */
  showTable?: boolean;
  "aria-label": string;
}

/** How near the pointer has to be to pick up a point. */
const REACH = 36;

/** Whether two measures move together: spend against orders, price against rating. Each point is one row. */
export const ScatterChart = forwardRef<HTMLDivElement, ScatterChartProps>(function ScatterChart({ points, xLabel, yLabel, height = 300, xFormat, yFormat, showTable = false, className, ...rest }, ref) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const [last, setLast] = useState<number | null>(null);
  // Left to right, so the arrow keys walk across the chart.
  const kept = useMemo(() => points.filter((p) => isValue(p.x) && isValue(p.y)).sort((a, b) => a.x - b.x || a.y - b.y), [points]);
  const groups = toneSeries([...new Set(kept.map((p) => p.group ?? ""))].map((name) => ({ name, values: [] })));
  const [fx, fy] = [formats(xFormat), formats(yFormat)];
  const across = extent([{ name: "", values: kept.map((p) => p.x) }], false, true);
  const up = extent([{ name: "", values: kept.map((p) => p.y) }], false, true);
  const frame: Frame = { width, height, top: 28, right: 14, bottom: 46, left: axisWidth(up.ticks.map(fy.axis)) };
  const x = (v: number): number => frame.left + ((v - across.min) / (across.max - across.min)) * Math.max(1, width - frame.left - frame.right);
  const y = (v: number): number => yAt(frame, v, up.min, up.max);
  if (active !== null && active !== last) setLast(active);
  const shown = active ?? last;
  const at = shown !== null ? kept[shown] : undefined;
  const toneOf = (p: ScatterChartPoint) => groups.find((g) => g.name === (p.group ?? ""))!.tone;
  const names = kept.map((p, i) => p.name ?? `Point ${i + 1}`);
  const table = [{ name: xLabel, values: kept.map((p) => p.x) }, { name: yLabel, values: kept.map((p) => p.y) }];

  const onPoint = (e: PointerEvent<SVGSVGElement>): void => {
    const r = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - r.left, e.clientY - r.top];
    let [near, best] = [-1, REACH * REACH];
    for (let i = 0; i < kept.length; i++) {
      const d = (x(kept[i]!.x) - px) ** 2 + (y(kept[i]!.y) - py) ** 2;
      if (d < best) [near, best] = [i, d];
    }
    setActive(near < 0 ? null : near);
  };
  const dots = useMemo(
    () => kept.map((p, i) => <circle key={i} className="z-scatter__dot" data-tone={toneOf(p)} cx={x(p.x).toFixed(1)} cy={y(p.y).toFixed(1)} r={kept.length > 400 ? 2.5 : 4} />),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- everything a dot's place comes from is in these
    [kept, width, height, xFormat, yFormat],
  );
  const every = Math.max(1, Math.ceil(across.ticks.length / Math.max(2, Math.floor((width - frame.left) / 64))));
  const slider = plotProps({ label: rest["aria-label"], series: table, labels: names, count: kept.length, active, setActive, format: fy.full });
  if (kept.length) {
    const p = kept[active ?? kept.length - 1]!;
    slider["aria-valuetext"] = `${p.name ? `${p.name}: ` : ""}${xLabel} ${fx.full(p.x)}, ${yLabel} ${fy.full(p.y)}`;
  }

  return (
    <div ref={mergeRefs(ref, box)} role="group" className={cx("z-chart", className)} data-kind="scatter" {...rest}>
      <p className="z-sr-only">{kept.length ? `${kept.length} points. ${xLabel} from ${fx.full(Math.min(...across.ticks))} to ${fx.full(Math.max(...across.ticks))}, ${yLabel} from ${fy.full(Math.min(...up.ticks))} to ${fy.full(Math.max(...up.ticks))}` : "No data"}</p>
      {groups.length > 1 && (
        <ul className="z-chart__legend">
          {groups.map((g) => (
            <li key={g.name} data-tone={g.tone}>
              <span className="z-chart__swatch" />
              <span>{g.name || "Other"}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="z-chart__stage">
        <div className="z-chart__plot" {...slider}>
          <svg className="z-chart__svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" onPointerMove={onPoint} onPointerDown={onPoint} onPointerLeave={() => setActive(null)}>
            {up.ticks.map((t) => <line key={t} className="z-chart__grid" x1={frame.left} x2={width - frame.right} y1={y(t)} y2={y(t)} />)}
            {up.ticks.map((t) => <text key={`y${t}`} className="z-chart__tick" x={frame.left - 10} y={y(t)} textAnchor="end" dominantBaseline="middle">{fy.axis(t)}</text>)}
            {across.ticks.map((t, i) => i % every === 0 && <text key={`x${t}`} className="z-chart__tick" x={x(t)} y={height - 26} textAnchor={i === 0 ? "start" : i === across.ticks.length - 1 ? "end" : "middle"}>{fx.axis(t)}</text>)}
            <text className="z-chart__note" x={0} y={12}>{yLabel}</text>
            <text className="z-chart__note" x={width - frame.right} y={height - 6} textAnchor="end">{xLabel}</text>
            <g className="z-scatter__dots" data-many={kept.length > 400 || undefined} data-dim={active !== null || undefined}>{dots}</g>
            {at && (
              <g className="z-scatter__ring" data-on={active !== null || undefined} data-tone={toneOf(at)} style={{ transform: `translate(${x(at.x)}px, ${y(at.y)}px)` }}>
                <circle className="z-chart__halo" r={11} />
                <circle data-tone={toneOf(at)} r={5} />
              </g>
            )}
          </svg>
        </div>
        {at && (
          <div className="z-chart__readout z-scatter__readout" data-on={active !== null || undefined} data-above={readoutAbove(x(at.x), width) || undefined} aria-hidden="true" style={{ transform: `translateX(${readoutLeft(x(at.x), width)}px)` }}>
            {(at.name ?? at.group) && <span className="z-chart__readout-label">{at.name ?? at.group}</span>}
            <span className="z-chart__readout-row"><span>{xLabel}</span><strong>{fx.full(at.x)}</strong></span>
            <span className="z-chart__readout-row"><span>{yLabel}</span><strong>{fy.full(at.y)}</strong></span>
          </div>
        )}
      </div>
      <ChartTable caption={rest["aria-label"]} series={table} labels={names} count={showTable ? kept.length : Math.min(100, kept.length)} format={fy.full} visible={showTable} />
    </div>
  );
});
