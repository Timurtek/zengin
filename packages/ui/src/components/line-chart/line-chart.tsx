import { forwardRef, useId, useMemo, useRef, useState, type HTMLAttributes, type PointerEvent } from "react";
import { areaPath, asPercent, axisLabelIndexes, bandPath, axisWidth, ChartTable, dayLabel, dayTime, describeSeries, extent, followed, formatOrMissing, formats, indexBefore, isValue, lineAt, linePath, pile, plotProps, READOUT_WIDE, readoutAbove, readoutLeft, shares, spread, timeTicks, toneSeries, useWidth, WHOLE, withShare, xAt, yAt, type ChartTone, type Frame, type Series, type ValueFormat } from "../../internal/chart.js";
import { cx } from "../../internal/cx.js";
import { place, useGlide } from "../../internal/glide.js";
import { mergeRefs } from "../../internal/refs.js";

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
  /** Stack the series as bands, for parts of a total. Values must add up, and none may be negative. */
  stacked?: boolean;
  /** Stack the series so that every point fills 100%: how the mix changes, whatever the total does. Amounts stay in the panel and the table. */
  share?: boolean;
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
  /** Share one cursor between charts of the same period: give each the same `cursor` and `onCursorChange`. It is one of `dates`, or of `labels`. */
  cursor?: string | null;
  onCursorChange?: (at: string | null) => void;
  /** What the chart shows, for assistive tech. Required. */
  "aria-label": string;
}

const textWidth = (s: string): number => s.length * 6.6;
const PILL = 21;
/** Rolling through more dates than this would be a blur, and a lot of elements. */
const ROLL_MAX = 120;

/**
 * A line chart for values over an ordered axis: revenue by day, signups by week. Series share one y axis.
 * Hovering, or the arrow keys, shows every series' value at a point. Colors come from the tone and series tokens.
 */
export const LineChart = forwardRef<HTMLDivElement, LineChartProps>(function LineChart(
  { series: given, labels, dates, height = 240, area: filled = false, stacked: piled = false, share = false, curve = "smooth", baseline: from = "auto", partial = false, notes, peak = false, endLabels = false, showGrid = true, showAxis = true, showTable = false, format, formatValue, cursor: shared, onCursorChange, className, ...rest },
  ref,
) {
  const stacked = piled || share;
  const series = useMemo(() => (share ? given.filter((s) => !s.compare) : given), [given, share]);
  const [box, width] = useWidth<HTMLDivElement>();
  const id = useId();
  const [hover, setOwn] = useState<number | null>(null);
  const setHover = (i: number | null): void => {
    setOwn(i);
    if (i !== hover) onCursorChange?.(i === null ? null : ((dates ?? labels)?.[i] ?? null));
  };
  // The point last looked at stays in place while the cursor fades out.
  const [last, setLast] = useState<number | null>(null);
  const cursor = useRef<SVGRectElement>(null);
  const spot = useRef<SVGRectElement>(null);
  const pill = useRef<SVGGElement>(null);
  const roll = useRef<SVGGElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const dots = useRef<(SVGGElement | null)[]>([]);
  const count = Math.max(0, ...series.map((s) => s.values.length));
  const area = filled || stacked;
  // What is drawn: with `stacked`, each series' top edge. The readout and the table keep the values themselves.
  const size = share ? READOUT_WIDE : undefined;
  const parts = share ? shares(series, count) : null;
  const tops = stacked ? pile(parts ?? series, count) : series;
  const { min, max, ticks } = share ? WHOLE : extent(tops, false, from === "auto" && !area);
  const { full, axis: amounts } = formats(format, formatValue);
  const axis = share ? asPercent.axis : amounts;
  const toned = toneSeries(series);
  const label = rest["aria-label"];
  const tall = tops.map((s, k) => ({ ...s, tone: toned[k]!.tone }));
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
  const current = tall.filter((s) => !s.compare);
  for (let i = 0; i < count; i++) {
    if (current.length === 0 || current.some((s) => isValue(s.values[i]))) continue;
    const last = holes[holes.length - 1];
    if (last && last[1] === i - 1) last[1] = i;
    else holes.push([i, i]);
  }
  // More than one and a half usual steps between two dates means some are absent from the data.
  const steps = (times ?? []).slice(1).map((t, i) => t - times![i]!);
  const usual = [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? 0;

  const xs = Array.from({ length: count }, (_, i) => x(i));
  const onPoint = (e: PointerEvent<SVGSVGElement>): void => {
    if (count < 1) return;
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const left = indexBefore(xs, px);
    const near = left + 1 < count && xs[left + 1]! - px < px - xs[left]! ? left + 1 : left;
    setHover(near);
  };

  const xTicks = span > 0 && !labels ? timeTicks(times![0]!, times![count - 1]!, Math.floor(inner / 72)).map((t) => ({ x: timeX(t.time), label: t.label })) : labels ? axisLabelIndexes(count, Math.floor(inner / 88)).map((i) => ({ x: x(i), label: labels[i] ?? "" })) : [];

  const ends = named ? tall.map((s) => s.values.reduce<number>((n, v, i) => (isValue(v) ? i : n), -1)) : [];
  const endY = named ? spread(ends.map((i, k) => (i < 0 ? baseline : y(tall[k]!.values[i]! - (stacked && !toned[k]!.compare && isValue((parts ?? toned)[k]!.values[i]) ? (parts ?? toned)[k]!.values[i]! / 2 : 0)))), 16, frame.top, height - frame.bottom) : [];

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
  const showPeak = peak && !stacked && best >= 0 && !placed.some((n) => Math.abs(x(n.i) - x(best)) < 64);

  const own = hover !== null && hover < count ? hover : null;
  // Another chart's cursor shows here as a line and dots. Only the chart being read opens its panel.
  const active = own ?? followed(shared, dates ?? labels, Boolean(dates));
  if (active !== null && active !== last) setLast(active);
  const shown = active ?? (last !== null && last < count ? last : null);
  const short = names?.map((n) => n.replace(/^\w{3}, /, ""));
  const rolls = count <= ROLL_MAX;
  const pillWidth = Math.max(0, ...(short ?? []).map(textWidth)) + 16;
  const against = toned.find((s) => s.compare);
  const [is, was] = shown !== null && !stacked && current.length === 1 && against ? [current[0]!.values[shown], against.values[shown]] : [];
  const isOpen = shown === open && partial;

  // Each series as it is drawn: unbroken runs, the dotted steps over absent dates, and the last, unfinished step.
  const shapes = tall.map((s) => {
    const runs: [number, number][][] = [];
    const bridges: [number, number][][] = [];
    let run: [number, number][] = [];
    for (let i = 0; i < (s.compare ? count : open); i++) {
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
    const [tail, before] = [s.values[open], s.values[open - 1]];
    const end: [number, number] | null = !s.compare && open < count && isValue(tail) ? [x(open), y(tail)] : null;
    return { runs, bridges, end, step: end && isValue(before) ? ([[x(open - 1), y(before)], end] as [number, number][]) : null, at: lineAt(end ? [...runs, [end]] : runs, smooth) };
  });

  const on = active !== null;
  const atX = active === null ? 0 : xs[active]!;
  useGlide(on ? { cursor: atX, panel: readoutLeft(atX, width, size) } : null, (now) => {
    place(cursor.current, now.cursor);
    place(spot.current, now.cursor);
    place(panel.current, now.panel);
    shapes.forEach((shape, k) => place(dots.current[k], now.cursor, shape.at(now.cursor)));
    place(pill.current, Math.min(width - pillWidth, Math.max(0, now.cursor - pillWidth / 2)), height - 23);
    if (rolls && count > 1) {
      const i = Math.min(count - 2, indexBefore(xs, now.cursor));
      place(roll.current, 0, -PILL * Math.min(count - 1, Math.max(0, i + (now.cursor - xs[i]!) / (xs[i + 1]! - xs[i]! || 1))));
    } else place(roll.current, 0, 0);
  });

  const lineOf = (k: number, quiet = false) => {
    const { runs, bridges, step } = shapes[k]!;
    const s = toned[k]!;
    return (
      <>
        {runs.map((points, r) => points.length > 1 && <path key={r} className="z-chart__line" data-kind={s.compare ? "compare" : undefined} d={linePath(points, smooth)} />)}
        {!quiet && bridges.map((points, r) => <path key={`b${r}`} className="z-chart__line" data-kind="bridge" d={linePath(points, false)} />)}
        {step && <path className="z-chart__line" data-kind="partial" d={linePath(step, false)} />}
      </>
    );
  };
  // The comparison goes underneath: it is the background the current line is read against.
  const order = [...toned.keys()].sort((a, b) => Number(!!toned[b]!.compare) - Number(!!toned[a]!.compare));
  // Moving the cursor re-renders this component; the drawing itself does not change, so React can skip it.
  const drawing = useMemo(
    () =>
      order.map((k) => {
        const s = toned[k]!;
        const { runs, end, step } = shapes[k]!;
        const filled = area && (stacked || s.tone !== "neutral") && !s.compare;
        // A band rests on the top of the one below it.
        const under = stacked ? shapes[[...toned.keys()].filter((j) => j < k && !toned[j]!.compare).pop() ?? -1] : undefined;
        const fill = stacked ? undefined : `url(#${id}-${k})`;
        return (
          <g key={s.name} className="z-chart__draw" data-tone={s.tone}>
            {filled && runs.map((points, r) => points.length > 1 && <path key={r} className="z-chart__area" data-stacked={stacked || undefined} data-share={share || undefined} fill={fill} d={under?.runs[r] ? bandPath(points, under.runs[r], smooth) : areaPath(points, baseline, smooth)} />)}
            {filled && step && <path className="z-chart__area" data-kind="partial" data-stacked={stacked || undefined} data-share={share || undefined} fill={fill} d={under?.step ? bandPath(step, under.step, false) : areaPath(step, baseline, false)} />}
            <g className="z-chart__strokes" data-tone={s.tone}>{lineOf(k)}</g>
            {/* A value with a gap on both sides has no line to belong to, so it is drawn as a dot. */}
            {runs.map((points, r) => points.length === 1 && <circle key={`d${r}`} data-tone={s.tone} cx={points[0]![0]} cy={points[0]![1]} r={3} />)}
            {end && <circle data-tone={s.tone} data-open="" cx={end[0]} cy={end[1]} r={3.5} />}
          </g>
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- everything the drawing is made from comes down to these
    [series, labels, dates, width, height, area, stacked, share, curve, from, partial, showAxis, endLabels, notes, format, formatValue, id],
  );
  const spotWidth = Math.max(72, (inner / Math.max(1, count - 1)) * 2);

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
        <div className="z-chart__plot" {...plotProps({ label, series, labels: names, count, active, setActive: setHover, format: full, parts })}>
          <svg className="z-chart__svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" onPointerMove={onPoint} onPointerDown={onPoint} onPointerLeave={() => setHover(null)}>
            <defs>
              {area && !stacked &&
                toned.map((s, k) => (
                  <linearGradient key={s.name} id={`${id}-${k}`} data-tone={s.tone} x1="0" x2="0" y1={Math.min(baseline - 1, y(Math.max(0, ...s.values.filter(isValue))))} y2={baseline} gradientUnits="userSpaceOnUse">
                    <stop className="z-chart__fade" data-at="top" offset="0" />
                    <stop className="z-chart__fade" data-at="bottom" offset="1" />
                  </linearGradient>
                ))}
              {shown !== null && (
                <>
                  <linearGradient id={`${id}-soft`} gradientUnits="userSpaceOnUse" x1={-spotWidth / 2} x2={spotWidth / 2} y1="0" y2="0">
                    <stop offset="0" stopOpacity="0" />
                    <stop offset="0.3" />
                    <stop offset="0.7" />
                    <stop offset="1" stopOpacity="0" />
                  </linearGradient>
                  <mask className="z-chart__mask" id={`${id}-spot`} maskUnits="userSpaceOnUse" x="0" y="-12" width={width} height={height + 24}>
                    <rect ref={spot} x={-spotWidth / 2} y="-12" width={spotWidth} height={height + 24} fill={`url(#${id}-soft)`} />
                  </mask>
                  <linearGradient id={`${id}-hair`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={frame.top} y2={height - frame.bottom}>
                    <stop className="z-chart__hair" offset="0" stopOpacity="0" />
                    <stop className="z-chart__hair" offset="0.2" />
                    <stop className="z-chart__hair" offset="1" />
                  </linearGradient>
                </>
              )}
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
              xTicks.map((t) => (
                <text key={`x${t.x}`} className="z-chart__tick" data-under={(active !== null && Math.abs(t.x - atX) <= (pillWidth + textWidth(t.label)) / 2 + 6) || undefined} x={t.x} y={height - 8} textAnchor={t.x - frame.left < 12 ? "start" : width - frame.right - t.x < 12 ? "end" : "middle"}>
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
            {drawing}
            {shown !== null && (
              // The same lines again, seen only near the cursor: the rest of the chart steps back around it.
              <g className="z-chart__spot" data-on={on || undefined} mask={`url(#${id}-spot)`}>
                {order.map((k) => (
                  <g key={toned[k]!.name} data-tone={toned[k]!.tone}>{lineOf(k, true)}</g>
                ))}
              </g>
            )}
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
                <g className="z-chart__peak" data-under={active === best || undefined}>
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
            {shown !== null && (
              <g className="z-chart__cursor" data-on={on || undefined}>
                <rect ref={cursor} x={-0.5} y={frame.top} width={1} height={Math.max(0, height - frame.top - frame.bottom)} fill={`url(#${id}-hair)`} />
                {toned.map((s, k) => (
                  <g key={s.name} ref={(el) => void (dots.current[k] = el)} className="z-chart__dot" data-tone={s.tone} data-off={!isValue(s.values[shown]) || undefined}>
                    {!s.compare && <circle className="z-chart__halo" r={10} />}
                    <circle data-tone={s.tone} r={s.compare ? 3.5 : 4.5} />
                  </g>
                ))}
                {showAxis && short && (
                  <g ref={pill} className="z-chart__pill">
                    <rect width={pillWidth} height={PILL} rx={4} />
                    <svg width={pillWidth} height={PILL} overflow="hidden">
                      <g ref={roll}>
                        {(rolls ? short : [short[shown]!]).map((text, i) => (
                          <text key={i} x={pillWidth / 2} y={i * PILL + 14.5} textAnchor="middle">
                            {text}
                          </text>
                        ))}
                      </g>
                    </svg>
                  </g>
                )}
              </g>
            )}
          </svg>
        </div>
        {shown !== null && (
          <div ref={panel} className="z-chart__readout" data-wide={share || undefined} data-on={own !== null || undefined} data-above={readoutAbove(xs[shown]!, width, size) || undefined} aria-hidden="true">
            {names?.[shown] && (
              <span className="z-chart__readout-label">
                {names[shown]}
                {isOpen && <span className="z-chart__readout-tag">so far</span>}
              </span>
            )}
            {(stacked ? [...toned].reverse() : toned).map((s, k) => (
              <span key={s.name} className="z-chart__readout-row" data-tone={s.tone}>
                <span className="z-chart__swatch" />
                <span>{s.name}</span>
                <strong>{withShare(formatOrMissing(s.values[shown], full), parts?.[toned.length - 1 - k]?.values[shown])}</strong>
              </span>
            ))}
            {stacked && (
              <span className="z-chart__readout-row" data-rule="">
                <span>Total</span>
                <strong>{formatOrMissing(pile(series, count).filter((s) => !s.compare).pop()?.values[shown], full)}</strong>
              </span>
            )}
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

export type { ChartTone, Series };
