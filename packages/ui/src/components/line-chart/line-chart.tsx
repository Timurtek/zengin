import { forwardRef, useId, useState, type HTMLAttributes, type MutableRefObject, type PointerEvent, type Ref } from "react";
import { areaPath, axisLabelIndexes, ChartTable, defaultFormat, describeSeries, extent, formatOrMissing, isValue, linePath, plotProps, segments, toneSeries, useWidth, xAt, yAt, type ChartTone, type Frame, type Series } from "../../internal/chart.js";
import { cx } from "../../internal/cx.js";

export type LineChartCurve = "linear" | "smooth";

export interface LineChartProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** One or more series of equal length; `null` leaves a gap. Untoned series take primary, then the series colors, in order. */
  series: Series[];
  /** One label per point, shown on the x axis (first, last, and a few between) and in the hover readout. */
  labels?: string[];
  /** Pixel height of the drawing. Width follows the container. */
  height?: number;
  /** Fill under each line. A `neutral` series stays a bare line: it is there to compare against. */
  area?: boolean;
  curve?: LineChartCurve;
  showGrid?: boolean;
  showAxis?: boolean;
  /** Show the values as a table under the chart. Assistive tech gets the table either way. */
  showTable?: boolean;
  /** Formats values on the axis and in the readout. Default abbreviates thousands. */
  formatValue?: (value: number) => string;
  /** What the chart shows, for assistive tech. Required. */
  "aria-label": string;
}

const FRAME_PAD = { top: 12, right: 8, bottom: 30, left: 44 };

/**
 * A line chart for values over an ordered axis: revenue by day, signups by week. Series share one y axis.
 * Hovering, or the arrow keys, shows every series' value at a point. Colors come from the tone and series tokens.
 */
export const LineChart = forwardRef<HTMLDivElement, LineChartProps>(function LineChart(
  { series, labels, height = 240, area = false, curve = "smooth", showGrid = true, showAxis = true, showTable = false, formatValue = defaultFormat, className, ...rest },
  ref,
) {
  const [box, width] = useWidth<HTMLDivElement>();
  const gradient = useId();
  const [hover, setHover] = useState<number | null>(null);
  const count = Math.max(0, ...series.map((s) => s.values.length));
  const { min, max, ticks } = extent(series);
  const frame: Frame = { width, height, ...(showAxis ? FRAME_PAD : { top: 4, right: 4, bottom: 4, left: 4 }) };
  const toned = toneSeries(series);
  const label = rest["aria-label"];
  const baseline = yAt(frame, Math.max(min, 0), min, max);

  const onMove = (e: PointerEvent<SVGSVGElement>): void => {
    if (count < 2 || width === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const inner = width - frame.left - frame.right;
    const i = Math.round(((x - frame.left) / inner) * (count - 1));
    setHover(Math.min(count - 1, Math.max(0, i)));
  };

  const labelIndexes = axisLabelIndexes(count, Math.floor((width - frame.left - frame.right) / 88));

  return (
    <div ref={mergeRefs(ref, box)} role="group" className={cx("z-chart", className)} data-kind="line" {...rest}>
      <p className="z-sr-only">{describeSeries(series, formatValue)}</p>
      {toned.length > 1 && (
        <ul className="z-chart__legend">
          {toned.map((s) => (
            <li key={s.name} data-tone={s.tone}>
              <span className="z-chart__swatch" />
              <span>{s.name}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="z-chart__stage">
      <div className="z-chart__plot" {...plotProps({ label, series, labels, count, active: hover, setActive: setHover, format: formatValue })}>
      {width > 0 && (
        <svg className="z-chart__svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          {area && (
            <defs>
              {toned.map((s, k) => (
                <linearGradient key={s.name} id={`${gradient}-${k}`} data-tone={s.tone} x1="0" x2="0" y1={Math.min(baseline - 1, yAt(frame, Math.max(0, ...s.values.filter(isValue)), min, max))} y2={baseline} gradientUnits="userSpaceOnUse">
                  <stop className="z-chart__fade" data-at="top" offset="0" />
                  <stop className="z-chart__fade" data-at="bottom" offset="1" />
                </linearGradient>
              ))}
            </defs>
          )}
          {showGrid &&
            ticks.map((t) => (
              <line key={t} className="z-chart__grid" x1={frame.left} x2={width - frame.right} y1={yAt(frame, t, min, max)} y2={yAt(frame, t, min, max)} />
            ))}
          {showAxis &&
            ticks.map((t) => (
              <text key={`y${t}`} className="z-chart__tick" x={frame.left - 8} y={yAt(frame, t, min, max)} textAnchor="end" dominantBaseline="middle">
                {formatValue(t)}
              </text>
            ))}
          {showAxis &&
            labels &&
            labelIndexes.map((i) => (
              <text key={`x${i}`} className="z-chart__tick" x={xAt(frame, i, count)} y={height - 8} textAnchor={i === 0 ? "start" : i === count - 1 ? "end" : "middle"}>
                {labels[i]}
              </text>
            ))}
          {toned.map((s, k) => {
            const runs = segments(s.values, (v, i) => [xAt(frame, i, count), yAt(frame, v, min, max)]);
            return (
              <g key={s.name} className="z-chart__draw">
                {runs.map((points, r) =>
                  // A value with a gap on both sides has no line to belong to, so it is drawn as a dot.
                  points.length === 1 ? (
                    <circle key={r} data-tone={s.tone} cx={points[0]![0]} cy={points[0]![1]} r={3} />
                  ) : (
                    <g key={r} data-tone={s.tone}>
                      {area && s.tone !== "neutral" && <path className="z-chart__area" fill={`url(#${gradient}-${k})`} d={areaPath(points, baseline, curve === "smooth")} />}
                      <path className="z-chart__line" d={linePath(points, curve === "smooth")} />
                    </g>
                  ),
                )}
              </g>
            );
          })}
          {hover !== null && count > 0 && (
            <g className="z-chart__cursor">
              <line x1={xAt(frame, hover, count)} x2={xAt(frame, hover, count)} y1={frame.top} y2={height - frame.bottom} />
              {toned.map((s) => isValue(s.values[hover]) && <circle key={s.name} data-tone={s.tone} cx={xAt(frame, hover, count)} cy={yAt(frame, s.values[hover]!, min, max)} r={4} />)}
            </g>
          )}
        </svg>
      )}
      </div>
      {hover !== null && count > 0 && width > 0 && (
        <div className="z-chart__readout" style={{ left: `${(xAt(frame, hover, count) / width) * 100}%` }} data-side={hover >= count / 2 ? "left" : "right"}>
          {labels?.[hover] && <span className="z-chart__readout-label">{labels[hover]}</span>}
          {toned.map((s) => (
            <span key={s.name} className="z-chart__readout-row" data-tone={s.tone}>
              <span className="z-chart__swatch" />
              <span>{s.name}</span>
              <strong>{formatOrMissing(s.values[hover], formatValue)}</strong>
            </span>
          ))}
        </div>
      )}
      </div>
      <ChartTable caption={label} series={series} labels={labels} count={count} format={formatValue} visible={showTable} />
    </div>
  );
});

function mergeRefs<T>(...refs: (Ref<T> | undefined)[]): (el: T | null) => void {
  return (el) => {
    for (const r of refs) {
      if (!r) continue;
      if (typeof r === "function") r(el);
      else (r as MutableRefObject<T | null>).current = el;
    }
  };
}

export type { ChartTone, Series };
