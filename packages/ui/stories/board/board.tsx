import { useMemo, useState, type ReactNode } from "react";
import { LineChart, Sparkline, type ChartValueFormat } from "../../src";
import { dayLabel, dayTime, formats } from "../../src/internal/chart";
import { buildBoard, change, read, type Line, type Metric, type Row } from "./data";

/**
 * Step 1 of the table-to-board plan: one board, on real rows, to settle how Zengin boards look before any of it
 * becomes a component. The line chart and sparklines are the library's; the frame around them is a study.
 */

const METRICS: { id: Metric; label: string; format: ChartValueFormat }[] = [
  { id: "revenue", label: "Revenue", format: { currency: "USD" } },
  { id: "orders", label: "Orders", format: "number" },
  { id: "average", label: "Average order", format: { currency: "USD" } },
];
const money = formats({ currency: "USD" }).full;
const count = formats("number").full;
const percent = (n: number): string => `${Math.abs(n * 100).toFixed(1)}%`;

function Delta({ value }: { value: number | null }) {
  if (value === null) return <span className="bd-delta">No comparison</span>;
  const way = Math.abs(value) < 0.0005 ? "flat" : value > 0 ? "up" : "down";
  return (
    <span className="bd-delta" data-way={way}>
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
        {way === "flat" ? <path d="M1 5h8" /> : <path d={way === "up" ? "M5 9V1.5M1.5 5 5 1.5 8.5 5" : "M5 1v7.5M1.5 5 5 8.5 8.5 5"} />}
      </svg>
      <span className="z-sr-only">{way === "up" ? "up " : way === "down" ? "down " : ""}</span>
      {percent(value)}
    </span>
  );
}

/** What the chart shows, in words: the direction, and the channel that explains most of it. */
function finding(metric: Metric, moved: number | null, channels: Line[], product: string | null): string {
  const what = `${product ? `${product} ` : ""}${metric === "average" ? "average order" : metric}`;
  const name = what.charAt(0).toUpperCase() + what.slice(1);
  const are = metric === "orders" ? "are" : "is";
  if (moved === null) return name;
  if (Math.abs(moved) < 0.02) return `${name} ${are} holding steady`;
  const head = `${name} ${are} ${moved > 0 ? "up" : "down"} ${percent(moved)}`;
  if (metric === "average") return head;
  const gaps = channels.map((c) => ({ name: c.name, by: c.matched[metric] - c.before[metric] })).sort((a, b) => (moved > 0 ? b.by - a.by : a.by - b.by));
  const whole = gaps.reduce((n, g) => n + g.by, 0);
  const lead = gaps[0];
  if (!lead || whole === 0 || lead.by / whole < 0.3) return head;
  return `${head}, ${lead.by / whole > 0.5 ? "mostly from" : "led by"} ${lead.name.toLowerCase()}`;
}

function Section({ title, aside, children, area }: { title: string; aside?: ReactNode; children: ReactNode; area: string }) {
  return (
    <section className="bd-section" data-area={area}>
      <header className="bd-head">
        <h2>{title}</h2>
        {aside && <p>{aside}</p>}
      </header>
      {children}
    </section>
  );
}

export interface RevenueBoardProps {
  rows: Row[];
  /** The day the file was written, which is not over yet. */
  today: string;
  notes?: { at: string; label: string }[];
}

export function RevenueBoard({ rows, today, notes = [] }: RevenueBoardProps) {
  const [days, setDays] = useState(30);
  const [metric, setMetric] = useState<Metric>("revenue");
  const [product, setProduct] = useState<string | null>(null);
  const b = useMemo(() => buildBoard(rows, { days, today, product }), [rows, days, today, product]);

  const shown = METRICS.find((m) => m.id === metric)!;
  const moved = change(read(b.matched, metric), read(b.before, metric));
  const top = Math.max(...b.products.flatMap((p) => [p.matched.revenue, p.before.revenue]));
  const before = `Previous ${days} days`;
  const day = (iso: string): string => dayLabel(dayTime(iso));

  return (
    <div className="bd">
      <header className="bd-top">
        <div>
          <p className="bd-org">Halden Coffee</p>
          <h1>Sales</h1>
        </div>
        <div className="bd-controls">
          {product && (
            <button type="button" className="bd-chip" onClick={() => setProduct(null)}>
              {product}
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="m2 2 6 6M8 2 2 8" /></svg>
              <span className="z-sr-only">, clear this filter</span>
            </button>
          )}
          <div className="bd-range" role="group" aria-label="Date range">
            {[30, 90].map((n) => (
              <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>
                {n} days
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="bd-tiles" role="group" aria-label="Choose what the chart shows">
        {METRICS.map((m) => {
          const f = formats(m.format).full;
          return (
            <button key={m.id} type="button" className="bd-tile" aria-pressed={metric === m.id} onClick={() => setMetric(m.id)}>
              <span className="bd-label">{m.label}</span>
              <span className="bd-value">{f(read(b.now, m.id) ?? 0)}</span>
              <span className="bd-sub">
                <Delta value={change(read(b.matched, m.id), read(b.before, m.id))} />
                <span className="bd-spark">
                  {/* Today is left out: an unfinished day would end every trend with a fall. */}
                  <Sparkline aria-label={`${m.label}, last ${days} days`} area={false} tone={metric === m.id ? "primary" : "neutral"} height={28} values={b.daily.slice(0, -1).map((s) => read(s, m.id)).filter((v): v is number => v !== null)} />
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <Section area="trend" title={finding(metric, moved, b.channels, product)} aside={`${shown.label} per day, ${day(b.dates[0]!)} to ${day(today)}, against the ${days} days before`}>
        <LineChart
          key={days}
          aria-label={`${shown.label} per day`}
          dates={b.dates}
          height={320}
          area={metric !== "average"}
          partial
          peak
          endLabels
          format={shown.format}
          notes={metric === "average" ? [] : notes}
          series={[
            { name: "This period", values: b.daily.map((s) => read(s, metric)) },
            { name: "Previous", values: b.dailyBefore.map((s) => read(s, metric)), compare: true },
          ]}
        />
      </Section>

      <Section area="products" title="Revenue by product" aside={<><i className="bd-mark" /> {before}</>}>
        <ul className="bd-bars">
          {b.products.map((p) => (
            <li key={p.name}>
              <button type="button" aria-pressed={product === p.name} data-dim={(product !== null && product !== p.name) || undefined} onClick={() => setProduct(product === p.name ? null : p.name)}>
                <span className="bd-bar-name">{p.name}</span>
                <span className="bd-bar-value">{money(p.now.revenue)}</span>
                <Delta value={change(p.matched.revenue, p.before.revenue)} />
                <span className="bd-track">
                  <span className="bd-fill" style={{ width: `${(p.matched.revenue / top) * 100}%` }} />
                  <span className="bd-mark" style={{ left: `${(p.before.revenue / top) * 100}%` }} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Section>

      <Section area="channels" title="Where the sales come from" aside={product ?? "All products"}>
        <div className="bd-scroll">
          <table className="bd-table">
            <thead>
              <tr>
                <th scope="col">Channel</th>
                <th scope="col" className="bd-wide">Trend</th>
                <th scope="col">Revenue</th>
                <th scope="col" className="bd-share">Share</th>
                <th scope="col" className="bd-wide">Orders</th>
                <th scope="col">Change</th>
              </tr>
            </thead>
            <tbody>
              {b.channels.map((c) => (
                <tr key={c.name}>
                  <th scope="row">{c.name}</th>
                  <td className="bd-wide bd-trend"><Sparkline aria-label={`${c.name} revenue`} height={40} values={c.daily.slice(0, -1).filter((v): v is number => v !== null)} /></td>
                  <td>{money(c.now.revenue)}</td>
                  <td className="bd-share">{percent(c.now.revenue / b.now.revenue)}</td>
                  <td className="bd-wide">{count(c.now.orders)}</td>
                  <td><Delta value={change(c.matched.revenue, c.before.revenue)} /></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td className="bd-wide" />
                <td>{money(b.now.revenue)}</td>
                <td className="bd-share">100%</td>
                <td className="bd-wide">{count(b.now.orders)}</td>
                <td><Delta value={change(b.matched.revenue, b.before.revenue)} /></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Section>

      <footer className="bd-foot">
        <p>
          From {count(b.rowsRead)} rows in sales.csv, written {day(today)} at 2:00 PM.
          {b.missing.length > 0 && ` No rows for ${b.missing.map(day).join(" and ")}.`}
        </p>
        <p>Changes, bars and their marks cover the {b.comparedDays} complete days both periods have. Totals also include today so far.</p>
      </footer>
    </div>
  );
}
