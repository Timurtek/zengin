import { BarChart, BarList, DonutChart, LineChart, MapChart, ScatterChart } from "@zenginui/ui";
import { crowdingRest, formatValue, headline, mapData, percent, type Change, type ChartData } from "@zenginui/data";

/** One chart. Only grouped numbers: the rows themselves stay in the source file. */
export interface ChartPage {
  chart: ChartData;
  source: string;
  notes: string[];
  title?: string;
}

function Delta({ change }: { change: Change | null }) {
  if (!change || change.ratio === null) return <span className="zs-delta">No comparison</span>;
  const way = Math.abs(change.ratio) < 0.0005 ? "flat" : change.ratio > 0 ? "up" : "down";
  return (
    <span className="zs-delta" data-way={way}>
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
        {way === "flat" ? <path d="M1 5h8" /> : <path d={way === "up" ? "M5 9V1.5M1.5 5 5 1.5 8.5 5" : "M5 1v7.5M1.5 5 5 8.5 8.5 5"} />}
      </svg>
      <span className="z-sr-only">{way === "up" ? "up " : way === "down" ? "down " : ""}</span>
      {percent(change.ratio)}
    </span>
  );
}

const present = (v: (number | null)[]): number[] => v.filter((n): n is number => n !== null);

function Numbers({ d }: { d: ChartData }) {
  return (
    <div className="zs-scroll" tabIndex={0} role="region" aria-label="The numbers">
      <table>
        <thead>
          <tr>
            <th scope="col">{d.grain ? d.grain.charAt(0).toUpperCase() + d.grain.slice(1) : d.by}</th>
            {d.series.map((s) => <th scope="col" key={s.name}>{s.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {d.labels.map((l, i) => (
            <tr key={i}>
              <th scope="row">{l}</th>
              {d.series.map((s) => <td key={s.name}>{formatValue(s.values[i] ?? null, d.format)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Drawing({ d }: { d: ChartData }) {
  const common = { "aria-label": d.title, format: d.format, height: 320, series: d.series } as const;
  // Days sit at their true distance in time. Longer periods carry a name of their own, "Mar 2026" or "Q1 2026".
  const points = d.grain === "day" && d.dates ? { dates: d.dates } : { labels: d.labels };
  if (d.chart === "line" || d.chart === "area") return <LineChart {...common} {...points} area={d.chart === "area"} stacked={d.stacked} share={d.share} partial={d.partial} peak={d.series.filter((s) => !s.compare).length === 1} endLabels={d.series.length > 1} />;
  if (d.chart === "bar" && (d.grain || d.series.length > 1)) return <BarChart {...common} labels={d.labels} stacked={d.stacked} share={d.share} />;
  if (d.chart === "combo") return <BarChart {...common} labels={d.labels} />;
  if (d.chart === "histogram") return <BarChart {...common} labels={d.labels} joined />;
  if (d.chart === "donut") return <DonutChart aria-label={d.title} format={d.format} size={240} label={d.measure} parts={d.labels.map((name, i) => ({ name, value: d.series[0]!.values[i] ?? 0, ...(/^Other \(\d+\)$/.test(name) ? { tone: "neutral" as const } : {}) }))} />;
  if (d.chart === "scatter") return <ScatterChart aria-label={d.title} height={380} xLabel={d.against!.label} xFormat={d.against!.format} yLabel={d.measure} yFormat={d.format} points={d.points.map(([x, y]) => ({ x, y }))} />;
  if (d.map) return <MapChart aria-label={d.title} area={d.map.area} format={d.format} label={d.measure} {...mapData(d)} />;
  const rest = crowdingRest(d);
  if (rest) return <><Drawing d={{ ...d, labels: d.labels.slice(0, -1) }} /><p className="zs-rest">{rest}</p></>;
  if (d.chart === "bar") return <BarList aria-label={d.title} format={d.format} beforeLabel={`The period before. Bars and marks cover the ${d.comparedDays} days both periods have; the amounts cover every day.`} items={d.labels.map((name, i) => ({ name, value: d.series[0]!.values[i] ?? null, ...(d.changes?.[i] ? { now: d.changes[i].now, before: d.changes[i].before } : {}) }))} />;
  if (d.chart === "table") return <Numbers d={d} />;
  // The line behind a single number: no axes, but a day with no rows is still a hole in it.
  return present(d.series[0]?.values ?? []).length > 1 ? <LineChart {...common} {...points} aria-label={`${d.measure} by ${d.grain}`} height={96} showAxis={false} partial={d.partial} /> : null;
}

const day = (iso: string): string => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }).format(new Date(iso));

export function Page({ chart: d, source, notes, title: given }: ChartPage) {
  const title = given ?? headline(d);
  const about = [d.title, d.range ? `${day(d.range.from)} to ${day(d.range.to)}` : "", d.change ? "against the same number of days before" : ""].filter(Boolean).join(", ");
  return (
    <article className="zs">
      <header>
        <h1>{title ?? d.title}</h1>
        {(title || d.range) && <p>{about}</p>}
      </header>
      {d.total !== null && d.chart !== "scatter" && (
        <p className="zs-total">
          <strong>{formatValue(d.total, d.format)}{d.chart === "histogram" || (d.map?.spots && d.agg === "rows") ? " rows" : ""}</strong>
          {d.change && <Delta change={d.change} />}
        </p>
      )}
      <Drawing d={d} />
      {d.chart !== "table" && d.labels.length > 1 && (
        <details>
          <summary>The numbers</summary>
          <Numbers d={d} />
        </details>
      )}
      <footer>
        <p>From {d.rowsUsed.toLocaleString("en-US")} {d.rowsUsed === d.rowsRead ? "" : `of ${d.rowsRead.toLocaleString("en-US")} `}rows in {source}.{d.comparedDays !== null && ` Changes cover the ${d.comparedDays} complete days both periods have; totals cover them all.`}</p>
        {notes.map((n) => <p key={n}>{n}</p>)}
      </footer>
    </article>
  );
}
