import { forwardRef, useId, useState, type HTMLAttributes, type MutableRefObject, type PointerEvent, type Ref } from "react";
import { areaPath, axisLabelIndexes, axisWidth, ChartTable, dayLabel, dayTime, describeSeries, extent, formatOrMissing, formats, isValue, linePath, plotProps, readoutAbove, readoutLeft, spread, timeTicks, toneSeries, useWidth, xAt, yAt, type ChartTone, type Frame, type Series, type ValueFormat } from "../../internal/chart.js";
import { cx } from "../../internal/cx.js";

export type LineChartCurve = "linear" | "smooth";

export interface LineChartNote {
  /** The point it belongs to: one of `dates`, or of `labels`. */
  at: string;
  /** What happened, in two or three words: "Black Friday". The value is added for you. */
  label: string;
}

export interface LineChartProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** One or more series of equal length; `null` leaves a gap. Untoned series take primary, then the series colors, in order. */
  series: Series[];
  /** One label per point, shown on the x axis (the first and evenly spaced ones after it) and in the hover readout. */
  labels?: string[];
  /** One calendar day per point, as "2026-12-04". Points then sit at their true distance in time, with calendar ticks. */
  dates?: string[];
  /** Pixel height of the drawing. Width follows the container. */
  height?: number;
  /** Fill under each line. A `neutral` or `compare` series stays a bare line. */
  area?: boolean;
  curve?: LineChartCurve;
  /** Where the value axis starts. `auto` is zero under a fill, and close to the data for bare lines. */
  baseline?: "auto" | "zero";
  /** The last point covers a period that is still running: it is drawn open and dashed, and reads "so far". */
  partial?: boolean;
  /** Events worth naming on the chart. */
  notes?: LineChartNote[];
  /** Mark the highest value of the first series. Left out when a note already names that point. */
  peak?: boolean;
  /** Name each line at its end instead of in a legend, where there is room. */
  endLabels?: boolean;
  showGrid?: boolean;
  showAxis?: boolean;
  /** Show the values as a table under the chart. Assistive tech gets the table either way. */
  showTable?: boolean;
  /** How values read, as plain data: `"percent"`, `{ currency: "USD" }`. */
  format?: ValueFormat;
  /** Formats values on the axis and in the readout with a function, when no named `format` fits. */
  formatValue?: (value: number) => string;
  /** What the chart shows, for assistive tech. Required. */
  "aria-label": string;
}

const textWidth = (s: string): number => s.length * 6.6;

/**
 * A line chart for values over an ordered axis: revenue by day, signups by week. Series share one y axis.
 * Hovering, or the arrow keys, shows every series' value at a point. Colors come from the tone and series tokens.
 */
export const LineChart = forwardRef<HTMLDivElement, LineChartProps>(function LineChart(
  { series, labels, dates, height = 240, area = false, curve = "smooth", baseline: from = "auto", partial = false, notes, peak = false, endLabels = false, showGrid = true, showAxis = true, showTable = false, format, formatValue, className, ...rest },
  ref,
) {
  const [box, width] = useWidth<HTMLDivElement>();
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const count = Math.max(0, ...series.map((s) => s.values.length));
  const { min, max, ticks } = extent(series, false, from === "auto" && !area);
  const { full, axis } = formats(format, formatValue);
  const toned = toneSeries(series);
  const label = rest["aria-label"];
  const smooth = curve === "smooth";

  const times = dates?.map(dayTime);
  const names = labels ?? times?.map((t) => dayLabel(t, true));
  const named = endLabels && width >= 560;
  const noted = (notes ?? []).map((n) => ({ ...n, i: (dates ?? labels ?? []).indexOf(n.at) })).filter((n) => n.i >= 0);
  const frame: Frame = {
    width,
    height,
    ...(showAxis ? { top: noted.length ? 46 : 12, right: named ? Math.max(...toned.map((s) => textWidth(s.name))) + 18 : 10, bottom: 30, left: axisWidth(ticks.map(axis)) } : { top: 4, right: 4, bottom: 4, left: 4 }),
  };
  const inner = Math.max(1, width - frame.left - frame.right);
  const span = times && times.length > 1 ? times[times.length - 1]! - times[0]! : 0;
  const timeX = (t: number): number => frame.left + ((t - times![0]!) / span) * inner;
  const x = (i: number): number => (span > 0 ? timeX(times![i]!) : xAt(frame, i, count));
  const y = (v: number): number => yAt(frame, v, min, max);
  const baseline = y(Math.max(min, 0));
  const open = partial && count > 1 ? count - 1 : count;

  // Runs of points with nothing recorded in any current series, as [first, last].
  const holes: [number, number][] = [];
  const current = toned.filter((s) => !s.compare);
  for (let i = 0; i < count; i++) {
    if (current.length === 0 || current.some((s) => isValue(s.values[i]))) continue;
    const last = holes[holes.length - 1];
    if (last && last[1] === i - 1) last[1] = i;
    else holes.push([i, i]);
  }
  // More than one and a half usual steps between two dates means some are absent from the data.
  const steps = (times ?? []).slice(1).map((t, i) => t - times![i]!);
  const usual = [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? 0;

  const onPoint = (e: PointerEvent<SVGSVGElement>): void => {
    if (count < 1) return;
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let near = 0;
    for (let i = 1; i < count; i++) if (Math.abs(x(i) - px) < Math.abs(x(near) - px)) near = i;
    setHover(near);
  };

  const xTicks = span > 0 && !labels ? timeTicks(times![0]!, times![count - 1]!, Math.floor(inner / 72)).map((t) => ({ x: timeX(t.time), label: t.label })) : labels ? axisLabelIndexes(count, Math.floor(inner / 88)).map((i) => ({ x: x(i), label: labels[i] ?? "" })) : [];

  const ends = named ? toned.map((s) => s.values.reduce<number>((n, v, i) => (isValue(v) ? i : n), -1)) : [];
  const endY = named ? spread(ends.map((i, k) => (i < 0 ? baseline : y(toned[k]!.values[i]!))), 16, frame.top, height - frame.bottom) : [];

  // Notes sit above the plot, left to right: centered on their point, or starting at it when a neighbor is close.
  // One with no room at all is left out, since a mark without words says nothing.
  let taken = -Infinity;
  const placed = noted
    .sort((a, b) => a.i - b.i)
    .map((n) => {
      const value = current[0]?.values[n.i];
      const w = Math.max(textWidth(n.label), 48);
      const middle = Math.min(width - w / 2 - 2, Math.max(w / 2 + 2, x(n.i)));
      const centered = middle - w / 2 > taken + 12;
      const fits = centered || (x(n.i) > taken + 12 && x(n.i) + w <= width);
      const tx = centered ? middle : x(n.i) - 1;
      if (fits) taken = centered ? middle + w / 2 : tx + w;
      return { ...n, value, tx, anchor: centered ? ("middle" as const) : ("start" as const), fits };
    })
    .filter((n) => n.fits);

  const lead = current[0];
  const best = lead ? lead.values.slice(0, open).reduce<number>((n, v, i) => (isValue(v) && (n < 0 || v > lead.values[n]!) ? i : n), -1) : -1;
  const showPeak = peak && best >= 0 && !placed.some((n) => Math.abs(x(n.i) - x(best)) < 64);

  const active = hover !== null && hover < count ? hover : null;
  const pill = active !== null ? (names?.[active]?.replace(/^\w{3}, /, "") ?? "") : "";
  const pillWidth = textWidth(pill) + 16;
  const against = toned.find((s) => s.compare);
  const [is, was] = active !== null && current.length === 1 && against ? [current[0]!.values[active], against.values[active]] : [];
  const isOpen = active === open && partial;

  return (
    <div ref={mergeRefs(ref, box)} role="group" className={cx("z-chart", className)} data-kind="line" {...rest}>
      <p className="z-sr-only">{describeSeries(series, full)}</p>
      {toned.length > 1 && !named && (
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
        <div className="z-chart__plot" {...plotProps({ label, series, labels: names, count, active, setActive: setHover, format: full })}>
          <svg className="z-chart__svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" onPointerMove={onPoint} onPointerDown={onPoint} onPointerLeave={() => setHover(null)}>
            <defs>
              {area &&
                toned.map((s, k) => (
                  <linearGradient key={s.name} id={`${id}-${k}`} data-tone={s.tone} x1="0" x2="0" y1={Math.min(baseline - 1, y(Math.max(0, ...s.values.filter(isValue))))} y2={baseline} gradientUnits="userSpaceOnUse">
                    <stop className="z-chart__fade" data-at="top" offset="0" />
                    <stop className="z-chart__fade" data-at="bottom" offset="1" />
                  </linearGradient>
                ))}
              {holes.length > 0 && (
                <pattern id={`${id}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line className="z-chart__hatch" x1="0" x2="0" y1="0" y2="6" />
                </pattern>
              )}
            </defs>
            {showGrid && ticks.map((t) => <line key={t} className="z-chart__grid" data-zero={t === 0 || undefined} x1={frame.left} x2={width - frame.right} y1={y(t)} y2={y(t)} />)}
            {showAxis &&
              ticks.map((t) => (
                <text key={`y${t}`} className="z-chart__tick" x={frame.left - 10} y={y(t)} textAnchor="end" dominantBaseline="middle">
                  {axis(t)}
                </text>
              ))}
            {showAxis &&
              // The date under the cursor replaces the ones it would touch.
              xTicks.filter((t) => active === null || Math.abs(t.x - x(active)) > pillWidth / 2 + 24).map((t) => (
                <text key={`x${t.x}`} className="z-chart__tick" x={t.x} y={height - 8} textAnchor={t.x - frame.left < 12 ? "start" : width - frame.right - t.x < 12 ? "end" : "middle"}>
                  {t.label}
                </text>
              ))}
            {holes.map(([a, b]) => {
              const [x0, x1] = [x(Math.max(0, a - 1)), x(Math.min(count - 1, b + 1))];
              return (
                <g key={`h${a}`}>
                  <rect x={x0} y={frame.top} width={Math.max(0, x1 - x0)} height={height - frame.top - frame.bottom} fill={`url(#${id}-hatch)`} />
                  {x1 - x0 >= 60 && (
                    <text className="z-chart__note" data-quiet="" x={(x0 + x1) / 2} y={frame.top + 18} textAnchor="middle">
                      No data
                    </text>
                  )}
                </g>
              );
            })}
            {/* The comparison goes underneath: it is the background the current line is read against. */}
            {[...toned.keys()].sort((a, b) => Number(!!toned[b]!.compare) - Number(!!toned[a]!.compare)).map((k) => {
              const s = toned[k]!;
              const end = s.compare ? count : open;
              const runs: [number, number][][] = [];
              const bridges: [number, number][][] = [];
              let run: [number, number][] = [];
              for (let i = 0; i < end; i++) {
                const v = s.values[i];
                const jump = i > 0 && steps[i - 1]! > usual * 1.5;
                if ((!isValue(v) || jump) && run.length) {
                  if (isValue(v)) bridges.push([run[run.length - 1]!, [x(i), y(v)]]);
                  runs.push(run);
                  run = [];
                }
                if (isValue(v)) run.push([x(i), y(v)]);
              }
              if (run.length) runs.push(run);
              const tail = s.values[open];
              const before = s.values[open - 1];
              return (
                <g key={s.name} className="z-chart__draw" data-tone={s.tone}>
                  {runs.map((points, r) =>
                    // A value with a gap on both sides has no line to belong to, so it is drawn as a dot.
                    points.length === 1 ? (
                      <circle key={r} data-tone={s.tone} cx={points[0]![0]} cy={points[0]![1]} r={3} />
                    ) : (
                      <g key={r} data-tone={s.tone}>
                        {area && s.tone !== "neutral" && !s.compare && <path className="z-chart__area" fill={`url(#${id}-${k})`} d={areaPath(points, baseline, smooth)} />}
                        <path className="z-chart__line" data-kind={s.compare ? "compare" : undefined} d={linePath(points, smooth)} />
                      </g>
                    ),
                  )}
                  {bridges.map((points, r) => (
                    <path key={`b${r}`} className="z-chart__line" data-kind="bridge" d={linePath(points, false)} />
                  ))}
                  {!s.compare && open < count && isValue(tail) && (
                    <>
                      {area && s.tone !== "neutral" && isValue(before) && <path className="z-chart__area" data-kind="partial" fill={`url(#${id}-${k})`} d={areaPath([[x(open - 1), y(before)], [x(open), y(tail)]], baseline, false)} />}
                      {isValue(before) && <path className="z-chart__line" data-kind="partial" d={linePath([[x(open - 1), y(before)], [x(open), y(tail)]], false)} />}
                      <circle data-tone={s.tone} data-open="" cx={x(open)} cy={y(tail)} r={3.5} />
                    </>
                  )}
                </g>
              );
            })}
            <g className="z-chart__notes">
              {placed.map((n) => (
                <g key={n.at}>
                  {isValue(n.value) && <line className="z-chart__stem" x1={x(n.i)} x2={x(n.i)} y1={34} y2={y(n.value) - 7} />}
                  {isValue(n.value) && <circle data-tone={current[0]!.tone} data-open="" cx={x(n.i)} cy={y(n.value)} r={4} />}
                  <text className="z-chart__note" x={n.tx} y={12} textAnchor={n.anchor}>
                    {n.label}
                  </text>
                  <text className="z-chart__note" data-quiet="" x={n.tx} y={27} textAnchor={n.anchor}>
                    {formatOrMissing(n.value, full)}
                  </text>
                </g>
              ))}
              {showPeak && (
                <g>
                  <circle data-tone={lead!.tone} data-open="" cx={x(best)} cy={y(lead!.values[best]!)} r={4} />
                  <text className="z-chart__note" x={Math.min(width - frame.right - 24, Math.max(frame.left + 24, x(best)))} y={y(lead!.values[best]!) - 12} textAnchor="middle">
                    {full(lead!.values[best]!)}
                  </text>
                </g>
              )}
              {named &&
                toned.map((s, k) =>
                  ends[k]! < 0 ? null : (
                    <text key={s.name} className="z-chart__end" data-tone={s.tone} x={width - frame.right + 10} y={endY[k]} dominantBaseline="middle">
                      {s.name}
                    </text>
                  ),
                )}
            </g>
            {active !== null && (
              <g className="z-chart__cursor">
                <line x1={x(active)} x2={x(active)} y1={frame.top} y2={height - frame.bottom} />
                {toned.map((s) => isValue(s.values[active]) && <circle key={s.name} data-tone={s.tone} cx={x(active)} cy={y(s.values[active]!)} r={s.compare ? 3.5 : 4.5} />)}
                {showAxis && pill && (
                  <g className="z-chart__pill" transform={`translate(${Math.min(width - pillWidth, Math.max(0, x(active) - pillWidth / 2)).toFixed(1)} ${height - 23})`}>
                    <rect width={pillWidth} height={21} rx={4} />
                    <text x={pillWidth / 2} y={14.5} textAnchor="middle">
                      {pill}
                    </text>
                  </g>
                )}
              </g>
            )}
          </svg>
        </div>
        {active !== null && (
          <div className="z-chart__readout" data-above={readoutAbove(x(active), width) || undefined} style={{ left: readoutLeft(x(active), width) }}>
            {names?.[active] && (
              <span className="z-chart__readout-label">
                {names[active]}
                {isOpen && <span className="z-chart__readout-tag">so far</span>}
              </span>
            )}
            {toned.map((s) => (
              <span key={s.name} className="z-chart__readout-row" data-tone={s.tone}>
                <span className="z-chart__swatch" />
                <span>{s.name}</span>
                <strong>{formatOrMissing(s.values[active], full)}</strong>
              </span>
            ))}
            {/* A period still running is not compared with a whole one. */}
            {isValue(is) && isValue(was) && was !== 0 && !isOpen && (
              <span className="z-chart__readout-row" data-rule="">
                <span>Change</span>
                <strong>{`${is >= was ? "+" : "−"}${Math.abs(((is - was) / was) * 100).toFixed(1)}%`}</strong>
              </span>
            )}
          </div>
        )}
      </div>
      <ChartTable caption={label} series={series} labels={names} count={count} format={full} visible={showTable} />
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
