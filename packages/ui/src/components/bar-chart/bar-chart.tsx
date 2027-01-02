import { forwardRef, useRef, useState, type HTMLAttributes } from "react";
import { asPercent, axisLabelIndexes, axisWidth, barPath, ChartTable, describeSeries, extent, followed, formatOrMissing, formats, isValue, linePath, plotProps, READOUT_WIDE, readoutAbove, readoutLeft, segments, shares, toneSeries, useWidth, WHOLE, withShare, yAt, type ChartTone, type Frame, type Series, type ValueFormat } from "../../internal/chart.js";
import { cx } from "../../internal/cx.js";
import { place, useGlide } from "../../internal/glide.js";
import { mergeRefs } from "../../internal/refs.js";

export interface BarChartProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** One or more series of equal length; several draw grouped bars per label. `null` draws no bar and reads "No data". */
  series: Series[];
  /** One label per bar group, shown under the bars. */
  labels?: string[];
  /** Pixel height of the drawing. Width follows the container. */
  height?: number;
  /** Stack the series in one bar per label, for parts of a total. */
  stacked?: boolean;
  /** Stack the series so that every bar fills 100%: how the mix changes, whatever the total does. Amounts stay in the panel and the table. */
  share?: boolean;
  /** Bars touch, for neighboring ranges of one number: a histogram. */
  joined?: boolean;
  showGrid?: boolean;
  showAxis?: boolean;
  /** Show the values as a table under the chart. Assistive tech gets the table either way. */
  showTable?: boolean;
  /** How values read, as plain data: `"percent"`, `{ currency: "USD" }`. */
  format?: ValueFormat;
  /** Formats values with a function, when no named `format` fits. */
  formatValue?: (value: number) => string;
  /** When the bars are periods, the first day of each: lets them share a cursor with charts that take dates. */
  dates?: string[];
  /** Share one cursor between charts of the same period: give each the same `cursor` and `onCursorChange`. It is one of `dates`, or of `labels`. */
  cursor?: string | null;
  onCursorChange?: (at: string | null) => void;
  "aria-label": string;
}

const FRAME_PAD = { top: 12, right: 8, bottom: 30 };
/** Past this a bar reads as a block, not a mark. */
const MAX_BAR = 28;

/** A bar chart for values by category: signups by plan, revenue by region. Hovering a group, or the arrow keys, shows its values. */
export const BarChart = forwardRef<HTMLDivElement, BarChartProps>(function BarChart(
  { series: given, labels, height = 240, stacked: piled = false, share = false, joined = false, showGrid = true, showAxis = true, showTable = false, format, formatValue, dates, cursor: shared, onCursorChange, className, ...rest },
  ref,
) {
  const stacked = piled || share;
  // A line over the bars is an amount of its own, with no place on a scale of shares.
  const series = share ? given.filter((s) => !s.line) : given;
  const [box, width] = useWidth<HTMLDivElement>();
  const [hover, setOwn] = useState<number | null>(null);
  const setHover = (i: number | null): void => {
    setOwn(i);
    if (i !== hover) onCursorChange?.(i === null ? null : ((dates ?? labels)?.[i] ?? null));
  };
  const count = Math.max(0, ...series.map((s) => s.values.length));
  const over = series.filter((s) => s.line);
  const sums = (sign: 1 | -1) => Array.from({ length: count }, (_, i) => series.reduce((n, s) => n + (!s.line && isValue(s.values[i]) && s.values[i]! * sign > 0 ? s.values[i]! : 0), 0));
  const size = share ? READOUT_WIDE : undefined;
  const parts = share ? shares(series, count) : null;
  const { min, max, ticks } = share ? WHOLE : extent(stacked ? [{ name: "", values: sums(1) }, { name: "", values: sums(-1) }, ...over] : series);
  const { full, axis: amounts } = formats(format, formatValue);
  const axis = share ? asPercent.axis : amounts;
  const frame: Frame = { width, height, ...(showAxis ? { ...FRAME_PAD, left: axisWidth(ticks.map(axis)) } : { top: 4, right: 4, bottom: 4, left: 4 }) };
  const toned = toneSeries(series);
  const barred = toned.filter((s) => !s.line);
  const label = rest["aria-label"];
  const inner = width - frame.left - frame.right;
  const groupWidth = count > 0 ? inner / count : 0;
  const perGroup = stacked ? 1 : Math.max(1, barred.length);
  const between = perGroup > 1 ? Math.min(4, groupWidth * 0.04) : 0;
  const barWidth = Math.max(joined ? 1 : 2, joined && perGroup === 1 ? groupWidth - 1 : Math.min(MAX_BAR, (groupWidth * (perGroup > 1 ? 0.72 : 0.56) - between * (perGroup - 1)) / perGroup));
  const groupInset = (groupWidth - barWidth * perGroup - between * (perGroup - 1)) / 2;
  const radius = joined ? Math.min(3, barWidth / 3) : Math.min(6, barWidth / 3);
  const labelled = new Set(axisLabelIndexes(count, Math.floor(inner / Math.max(48, ...(labels ?? []).map((l) => l.length * 6.6 + 12)))));
  const baseline = yAt(frame, Math.max(min, 0), min, max);

  const own = hover !== null && hover < count ? hover : null;
  const active = own ?? followed(shared, dates ?? labels, Boolean(dates));
  // The bars last looked at stay named while the panel fades out.
  const [last, setLast] = useState<number | null>(null);
  if (active !== null && active !== last) setLast(active);
  const shown = active ?? (last !== null && last < count ? last : null);
  const band = useRef<SVGRectElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const middle = (i: number): number => frame.left + i * groupWidth + groupWidth / 2;
  useGlide(active === null ? null : { cursor: middle(active) - groupWidth / 2, panel: readoutLeft(middle(active), width, size) }, (now) => {
    place(band.current, now.cursor);
    place(panel.current, now.panel);
  });

  return (
    <div ref={mergeRefs(ref, box)} role="group" className={cx("z-chart", className)} data-kind="bar" {...rest}>
      <p className="z-sr-only">{describeSeries(series, full)}</p>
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
      <div className="z-chart__plot" {...plotProps({ label, series, labels, count, active: hover, setActive: setHover, format: full, parts })}>
        <svg className="z-chart__svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" onPointerLeave={() => setHover(null)}>
          {showGrid && ticks.map((t) => <line key={t} className="z-chart__grid" x1={frame.left} x2={width - frame.right} y1={yAt(frame, t, min, max)} y2={yAt(frame, t, min, max)} />)}
          {showAxis &&
            ticks.map((t) => (
              <text key={`y${t}`} className="z-chart__tick" x={frame.left - 8} y={yAt(frame, t, min, max)} textAnchor="end" dominantBaseline="middle">
                {axis(t)}
              </text>
            ))}
          {shown !== null && <rect ref={band} className="z-chart__band" data-on={active !== null || undefined} y={frame.top} width={groupWidth} height={Math.max(0, height - frame.top - frame.bottom)} rx={4} />}
          {Array.from({ length: count }, (_, i) => {
            const x0 = frame.left + i * groupWidth + groupInset;
            // Where the next piece of a stack starts, above and below zero.
            let above = 0;
            let below = 0;
            const last = barred.reduce((n, s, k) => (isValue(s.values[i]) && s.values[i] !== 0 ? k : n), -1);
            return (
              <g key={i} className="z-chart__group" data-dim={(active !== null && active !== i) || undefined} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
                <rect x={frame.left + i * groupWidth} y={frame.top} width={groupWidth} height={height - frame.top - frame.bottom} fill="transparent" />
                {barred.map((s, k) => {
                  const v = (parts?.[k] ?? s).values[i];
                  if (!isValue(v)) return null;
                  const from = !stacked ? Math.max(min, 0) : v < 0 ? below : above;
                  const to = stacked ? from + v : v;
                  if (v < 0) below = to;
                  else above = to;
                  const [y0, y1] = [stacked ? yAt(frame, from, min, max) : baseline, yAt(frame, to, min, max)];
                  // Zero is a value: it keeps a hairline on the baseline, so it never looks like missing data.
                  const seam = stacked && from !== 0 ? 2 : 0;
                  const h = Math.max(stacked ? 0 : 2, Math.abs(y0 - y1) - seam);
                  const top = y1 <= y0 ? Math.min(y1, y0 - seam - h) : y0 + seam;
                  return (
                    <g key={s.name} data-tone={s.tone}>
                      <path className="z-chart__bar" data-down={v < 0 || undefined} style={{ animationDelay: `${Math.min(i * 30, 360)}ms` }} d={barPath(x0 + (stacked ? 0 : k * (barWidth + between)), top, barWidth, h, stacked && k !== last ? 0 : radius, v >= 0)} />
                    </g>
                  );
                })}
                {showAxis && labels?.[i] && labelled.has(i) && (
                  <text className="z-chart__tick" x={Math.max(labels[i].length * 3.3, Math.min(width - labels[i].length * 3.3, frame.left + i * groupWidth + groupWidth / 2))} y={height - 8} textAnchor="middle">
                    {labels[i]}
                  </text>
                )}
              </g>
            );
          })}
          {toned.filter((s) => s.line).map((s) => (
            <g key={s.name} className="z-chart__over" data-tone={s.tone}>
              {segments(s.values, (v, i) => [middle(i), yAt(frame, v, min, max)]).map((run, r) => <path key={r} className="z-chart__line" data-kind="over" d={linePath(run, false)} />)}
              {s.values.map((v, i) => isValue(v) && <circle key={i} data-tone={s.tone} data-open="" cx={middle(i)} cy={yAt(frame, v, min, max)} r={active === i ? 4.5 : 3} />)}
            </g>
          ))}
        </svg>
      </div>
      {shown !== null && (
        <div ref={panel} className="z-chart__readout" data-wide={share || undefined} data-on={own !== null || undefined} data-above={readoutAbove(middle(shown), width, size) || undefined} aria-hidden="true">
          {labels?.[shown] && <span className="z-chart__readout-label">{labels[shown]}</span>}
          {toned.map((s, k) => (
            <span key={s.name} className="z-chart__readout-row" data-tone={s.tone}>
              <span className="z-chart__swatch" />
              <span>{s.name}</span>
              <strong>{withShare(formatOrMissing(s.values[shown], full), parts?.[k]?.values[shown])}</strong>
            </span>
          ))}
        </div>
      )}
      </div>
      <ChartTable caption={label} series={series} labels={labels} count={count} format={full} visible={showTable} />
    </div>
  );
});

export type { ChartTone, Series };
