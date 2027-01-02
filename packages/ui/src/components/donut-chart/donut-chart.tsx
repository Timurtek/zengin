import { forwardRef, useState, type HTMLAttributes, type PointerEvent, type ReactNode } from "react";
import { ChartTable, formats, isValue, plotProps, toneSeries, type ChartSeriesTone, type ChartTone, type ValueFormat } from "../../internal/chart.js";
import { cx } from "../../internal/cx.js";

export interface DonutChartPart {
  name: string;
  /** Zero or more. A negative value is not a part of a whole, and is left out. */
  value: number;
  tone?: ChartTone | ChartSeriesTone;
  /** False for a part that is not one name, such as "Other (6)". */
  selectable?: boolean;
}

export interface DonutChartProps extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "onSelect"> {
  /** The parts of one whole, largest first. Five at most read well: fold the rest into one part, toned `neutral`. */
  parts: DonutChartPart[];
  /** What the whole is, in the middle: "Revenue". Its total is added for you. */
  label?: ReactNode;
  /** Width and height of the ring, in pixels. */
  size?: number;
  /** Show the values as a table under the chart. Assistive tech gets the table either way. */
  showTable?: boolean;
  format?: ValueFormat;
  formatValue?: (value: number) => string;
  /** Makes the parts buttons, to filter the rest of the page by them. Called with null when the selected one is pressed again. */
  onSelect?: (name: string | null) => void;
  /** The selected part. */
  selected?: string | readonly string[] | null;
  "aria-label": string;
}

const RADIUS = 40;
const RING = 2 * Math.PI * RADIUS;
const share = (n: number): string => `${(n * 100).toFixed(1)}%`;

/**
 * Parts of one whole: revenue by channel, seats by plan. Pointing at a part, or the arrow keys, puts it in the middle.
 * For comparing sizes closely, or more than five parts, a BarList reads better.
 */
export const DonutChart = forwardRef<HTMLDivElement, DonutChartProps>(function DonutChart({ parts, label, size = 200, showTable = false, format, formatValue, onSelect, selected = null, className, ...rest }, ref) {
  const [active, setActive] = useState<number | null>(null);
  const { full } = formats(format, formatValue);
  const kept = parts.filter((p) => isValue(p.value) && p.value >= 0);
  const toned = toneSeries(kept.map((p) => ({ name: p.name, values: [p.value], ...(p.tone ? { tone: p.tone } : {}) })));
  const total = kept.reduce((n, p) => n + p.value, 0);
  const at = active !== null && active < kept.length ? active : null;
  const picks: readonly string[] = typeof selected === "string" ? [selected] : (selected ?? []);
  const chosen = picks.length === 1 ? kept.findIndex((p) => p.name === picks[0]) : -1;
  const shown = at ?? (chosen >= 0 ? chosen : null);
  const quiet = (i: number): boolean => (shown !== null ? shown !== i : picks.length > 0 && !picks.includes(kept[i]!.name));
  const press = (i: number | null): void => {
    const p = i === null ? undefined : kept[i];
    if (p && p.selectable !== false) onSelect?.(picks.length === 1 && picks[0] === p.name ? null : p.name);
  };
  const values = [{ name: "Value", values: kept.map((p) => p.value) }];
  const names = kept.map((p) => p.name);
  const gap = kept.filter((p) => p.value > 0).length > 1 ? 1.1 : 0;

  const onRing = (e: PointerEvent<SVGSVGElement>): void => {
    const box = e.currentTarget.getBoundingClientRect();
    const [dx, dy] = [e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2];
    const far = (Math.hypot(dx, dy) / box.width) * 100;
    if (far < 28 || far > 50 || total === 0) return setActive(null);
    let left = (((Math.atan2(dy, dx) * 180) / Math.PI + 450) % 360) / 360 * total;
    setActive(kept.findIndex((p) => (left -= p.value) < 0));
  };

  let start = 0;
  return (
    <div ref={ref} role="group" className={cx("z-chart", "z-donut", className)} data-kind="donut" {...rest}>
      <p className="z-sr-only">{total > 0 ? kept.map((p) => `${p.name}: ${full(p.value)}, ${share(p.value / total)}`).join(". ") : "No data"}</p>
      <div className="z-chart__plot z-donut__ring" style={{ width: size, height: size }} {...plotProps({ label: rest["aria-label"], series: values, labels: names, count: kept.length, active: at, setActive, format: full })}>
        <svg className="z-chart__svg" viewBox="0 0 100 100" aria-hidden="true" onPointerMove={onRing} onPointerDown={onRing} onClick={onSelect && (() => press(at))} data-pick={(onSelect && at !== null && kept[at]!.selectable !== false) || undefined} onPointerLeave={() => setActive(null)}>
          <circle className="z-donut__track" cx="50" cy="50" r={RADIUS} />
          {total > 0 &&
            toned.map((p, i) => {
              const long = (kept[i]!.value / total) * RING;
              const from = start;
              start += long;
              return long > 0 && <circle key={p.name} className="z-donut__part" data-tone={p.tone} data-on={shown === i || undefined} data-dim={quiet(i) || undefined} cx="50" cy="50" r={RADIUS} strokeDasharray={`${Math.max(0.4, long - gap).toFixed(3)} ${RING.toFixed(3)}`} strokeDashoffset={(-from - gap / 2).toFixed(3)} />;
            })}
        </svg>
        <div className="z-donut__middle" aria-hidden="true">
          <strong>{total > 0 ? full(shown === null ? total : kept[shown]!.value) : "No data"}</strong>
          <span>{shown === null ? label : `${kept[shown]!.name}, ${share(kept[shown]!.value / (total || 1))}`}</span>
        </div>
      </div>
      <ul className="z-donut__legend" aria-hidden={onSelect ? undefined : true}>
        {toned.map((p, i) => {
          const row = (
            <>
              <span className="z-donut__key" data-tone={p.tone}><span className="z-chart__swatch" /></span>
              <span className="z-donut__name">{p.name}</span>
              <strong>{full(kept[i]!.value)}</strong>
              <span className="z-donut__share">{total > 0 ? share(kept[i]!.value / total) : ""}</span>
            </>
          );
          return (
            <li key={p.name} data-dim={quiet(i) || undefined} onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)}>
              {onSelect && kept[i]!.selectable !== false ? (
                <button type="button" className="z-donut__row" aria-pressed={picks.includes(p.name)} onClick={() => press(i)}>{row}</button>
              ) : (
                <div className="z-donut__row">{row}</div>
              )}
            </li>
          );
        })}
      </ul>
      <ChartTable caption={rest["aria-label"]} series={values} labels={names} count={kept.length} format={full} visible={showTable} />
    </div>
  );
});
