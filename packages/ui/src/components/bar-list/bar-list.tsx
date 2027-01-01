import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { formatOrMissing, formats, isValue, type ValueFormat } from "../../internal/chart.js";
import { cx } from "../../internal/cx.js";

export interface BarListItem {
  name: string;
  /** `null` is a missing value: no bar, and "No data". */
  value: number | null;
  /** The same thing in the period before: a mark on the bar, and the change beside it. */
  before?: number | null;
  /** The part of `value` that `before` can fairly be held against, when they cover different days. The bar and the change then use it. */
  now?: number | null;
  /** False for a row that is not one name, such as "Other (6)": it stays plain when the others are buttons. */
  selectable?: boolean;
}

export interface BarListProps extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "onSelect"> {
  /** In the order they should read, usually largest first. */
  items: BarListItem[];
  format?: ValueFormat;
  formatValue?: (value: number) => string;
  /** Explains the mark: "The period before". Shown when an item has `before`. */
  beforeLabel?: ReactNode;
  /** Whether a rise is good news. Revenue: yes. Refunds: no. */
  higherIsBetter?: boolean;
  /** Makes each row a button, to filter the rest of the page by it. Called with null when the selected row is pressed again. */
  onSelect?: (name: string | null) => void;
  /** The selected row. */
  selected?: string | readonly string[] | null;
  "aria-label": string;
}

/** Names ranked by a value: products by revenue, pages by visits. Long names have room, which they do not under upright bars. */
export const BarList = forwardRef<HTMLDivElement, BarListProps>(function BarList({ items, format, formatValue, beforeLabel = "The period before", higherIsBetter = true, onSelect, selected = null, className, ...rest }, ref) {
  const { full } = formats(format, formatValue);
  const bar = (i: BarListItem): number | null | undefined => i.now ?? i.value;
  const all = [0, ...items.flatMap((i) => [bar(i), i.before]).filter(isValue)];
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const at = (v: number): number => ((v - low) / (high - low || 1)) * 100;
  const picks: readonly string[] = typeof selected === "string" ? [selected] : (selected ?? []);
  const compares = items.some((i) => isValue(i.before));
  return (
    <div ref={ref} role="group" className={cx("z-chart", "z-barlist", className)} data-compares={compares || undefined} {...rest}>
      {compares && (
        <p className="z-barlist__key">
          <span className="z-barlist__mark" /> {beforeLabel}
        </p>
      )}
      <ul className="z-barlist__rows">
        {items.map((item) => {
          const v = bar(item);
          const change = isValue(v) && isValue(item.before) && item.before !== 0 ? (v - item.before) / Math.abs(item.before) : null;
          const way = change === null || Math.abs(change) < 0.0005 ? "flat" : change > 0 ? "up" : "down";
          const row = (
            <>
              <span className="z-barlist__name" title={item.name}>{item.name}</span>
              <span className="z-barlist__value">{formatOrMissing(item.value, full)}</span>
              {compares && (
                <span className="z-barlist__change" data-way={way} data-good={way === "flat" ? undefined : String((way === "up") === higherIsBetter)}>
                  {change === null ? (
                    <span className="z-sr-only">no comparison</span>
                  ) : (
                    <>
                      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                        <path d={way === "flat" ? "M1 5h8" : way === "up" ? "M5 9V1.5M1.5 5 5 1.5 8.5 5" : "M5 1v7.5M1.5 5 5 8.5 8.5 5"} />
                      </svg>
                      {way !== "flat" && <span className="z-sr-only">{way} </span>}
                      {`${Math.abs(change * 100).toFixed(1)}%`}
                    </>
                  )}
                </span>
              )}
              <span className="z-barlist__track" data-tone="primary">
                {isValue(v) && <span className="z-barlist__fill" style={{ left: `${at(Math.min(v, 0))}%`, width: `${at(Math.max(v, 0)) - at(Math.min(v, 0))}%` }} />}
                {isValue(item.before) && <span className="z-barlist__mark" style={{ left: `${at(item.before)}%` }} />}
              </span>
            </>
          );
          return (
            <li key={item.name} data-dim={(picks.length > 0 && !picks.includes(item.name)) || undefined}>
              {onSelect && item.selectable !== false ? (
                <button type="button" className="z-barlist__row" aria-pressed={picks.includes(item.name)} onClick={() => onSelect(picks.length === 1 && picks[0] === item.name ? null : item.name)}>
                  {row}
                </button>
              ) : (
                <div className="z-barlist__row">{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
});
