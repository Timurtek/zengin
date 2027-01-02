import { buildBoard, crowdingRest, DataError, formatValue, fromQuery, isBoardParam, mapData, percent, readTable, startState, toCsv, toQuery, type BoardData, type BoardFilter, type BoardPart, type BoardSpec, type BoardState, type Change, type ChartData, type Table as DataTable } from "@zenginui/data";
import { forwardRef, memo, useCallback, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { REMEASURE, SERIES_TONES, type ChartSeriesTone, type ChartTone } from "../../internal/chart.js";
import { cx } from "../../internal/cx.js";
import { save, takePicture, toPng, toSvg } from "../../internal/picture.js";
import { BarChart } from "../bar-chart/bar-chart.js";
import { BarList } from "../bar-list/bar-list.js";
import { Button } from "../button/button.js";
import { Checkbox } from "../checkbox/checkbox.js";
import { DonutChart } from "../donut-chart/donut-chart.js";
import { EmptyState } from "../empty-state/empty-state.js";
import { MapChart } from "../map-chart/map-chart.js";
import { LineChart } from "../line-chart/line-chart.js";
import { Menu } from "../menu/menu.js";
import { Popover } from "../popover/popover.js";
import { ScatterChart } from "../scatter-chart/scatter-chart.js";
import { Skeleton } from "../skeleton/skeleton.js";
import { Sparkline } from "../sparkline/sparkline.js";
import { Switch } from "../switch/switch.js";
import { TextField } from "../text-field/text-field.js";

export type BoardStatus = "ready" | "loading" | "error";

export interface BoardProps extends Omit<HTMLAttributes<HTMLDivElement>, "title" | "children"> {
  title: ReactNode;
  /** A line above the title: whose numbers these are. */
  eyebrow?: ReactNode;
  /** The rows: objects, CSV text, or a table already read. Leave it out until the first load is done. Keep the same reference between renders. */
  data?: Record<string, unknown>[] | string | DataTable;
  /** What the columns mean and which views to show. Without one, the board proposes its own. Define it outside the component; a new `key` starts over with another. */
  spec?: BoardSpec;
  /** How the last load went. With `data` already here, `loading` and `error` keep showing it. */
  status?: BoardStatus;
  /** When the data was taken. Shown as an age, so old numbers look old. */
  updatedAt?: Date | number | string;
  /** Called by the Try again button. Without it, there is no button. */
  onRetry?: () => void;
  /** Where the rows come from, for the line at the bottom: "sales.csv". */
  source?: string;
  /** Measures for which a fall is good news: refunds, churn. Column names. */
  lowerIsBetter?: string[];
  /** Keep the reader's choices in the web address, so a link opens the same view. One board on a page can. */
  saveInUrl?: boolean;
  onStateChange?: (state: BoardState) => void;
}

const NO_SPEC: BoardSpec = {};
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
const upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const dayOf = (iso: string, year = false): string => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) }).format(new Date(iso));
/** A color for each name that no filter changes. Names past the fifth borrow one that is free. */
function tones(names: string[], order: string[] | undefined): Record<string, ChartTone | ChartSeriesTone> {
  const out: Record<string, ChartTone | ChartSeriesTone> = {};
  const free = new Set(SERIES_TONES);
  const late: string[] = [];
  for (const n of names) {
    const tone = isFolded(n) ? "neutral" : SERIES_TONES[order?.indexOf(n) ?? -1];
    if (!tone) late.push(n);
    else {
      out[n] = tone;
      free.delete(tone);
    }
  }
  for (const n of late) {
    const [tone = "neutral"] = free;
    out[n] = tone;
    free.delete(tone);
  }
  return out;
}

const isFolded = (name: string): boolean => /^Other \(\d+\)$/.test(name) || name === "(blank)";
const count = (n: number): string => n.toLocaleString("en-US");

/** The days a board shows, in words. */
function spanOf(range: BoardState["range"], data: BoardData | null): string {
  const shown = data?.parts.find((p) => p.chart?.range)?.chart?.range ?? (range && typeof range === "object" ? range : data?.days);
  if (!shown) return "All rows";
  return `${dayOf(shown.from, shown.from.slice(0, 4) !== shown.to.slice(0, 4))} to ${dayOf(shown.to, true)}`;
}

function age(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return "less than a minute ago";
  const [n, unit] = minutes < 60 ? [minutes, "minute"] : minutes < 1440 ? [Math.floor(minutes / 60), "hour"] : [Math.floor(minutes / 1440), "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
}

function Delta({ change, good = true }: { change: Change | null | undefined; good?: boolean }) {
  if (!change || change.ratio === null) return null;
  const way = Math.abs(change.ratio) < 0.0005 ? "flat" : change.ratio > 0 ? "up" : "down";
  return (
    <span className="z-board__delta" data-good={way === "flat" ? undefined : String((way === "up") === good)}>
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
        <path d={way === "flat" ? "M1 5h8" : way === "up" ? "M5 9V1.5M1.5 5 5 1.5 8.5 5" : "M5 1v7.5M1.5 5 5 8.5 8.5 5"} />
      </svg>
      {way !== "flat" && <span className="z-sr-only">{way} </span>}
      {percent(change.ratio)}
    </span>
  );
}

function RangeControl({ state, days, onChange }: { state: BoardState; days: { from: string; to: string }; onChange: (range: BoardState["range"]) => void }) {
  const length = Math.round((Date.parse(days.to) - Date.parse(days.from)) / 86_400_000) + 1;
  const current = typeof state.range === "string" ? Number(/\d+/.exec(state.range)![0]) : null;
  const options = [...new Set([7, 30, 90, 365, ...(current ? [current] : [])])].filter((n) => n < length || n === current).sort((a, b) => a - b);
  const custom = state.range !== null && typeof state.range === "object" ? state.range : null;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(custom ?? days);
  const wrong = !draft.from || !draft.to || draft.from > draft.to;
  return (
    <div className="z-board__range" role="group" aria-label="Date range">
      {options.map((n) => (
        <button key={n} type="button" className="z-board__step" aria-pressed={current === n} onClick={() => onChange(`last-${n}-days`)}>
          {n === 365 ? "1 year" : `${n} days`}
        </button>
      ))}
      <button type="button" className="z-board__step" aria-pressed={state.range === null} onClick={() => onChange(null)}>All</button>
      <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setDraft(custom ?? days); }} size="sm">
        <Popover.Trigger asChild>
          <button type="button" className="z-board__step" data-active={custom !== null || undefined}>{custom ? `${dayOf(custom.from, custom.from.slice(0, 4) !== days.to.slice(0, 4))} to ${dayOf(custom.to, custom.to.slice(0, 4) !== days.to.slice(0, 4))}` : "Custom"}</button>
        </Popover.Trigger>
        <Popover.Content aria-label="Choose the days">
          <form className="z-board__days" onSubmit={(e) => { e.preventDefault(); if (wrong) return; onChange(draft); setOpen(false); }}>
            <TextField type="date" label="From" size="sm" value={draft.from} min={days.from} max={days.to} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
            <TextField type="date" label="To" size="sm" value={draft.to} min={days.from} max={days.to} error={draft.from > draft.to ? "This is before the first day." : undefined} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
            <Button type="submit" size="sm" tone="primary" disabled={wrong}>Show these days</Button>
          </form>
        </Popover.Content>
      </Popover>
    </div>
  );
}

function FilterControl({ filter: f, onChange }: { filter: BoardFilter; onChange: (values: string[]) => void }) {
  const [find, setFind] = useState("");
  const shown = find ? f.options.filter((o) => o.toLowerCase().includes(find.toLowerCase())) : f.options;
  return (
    <Popover size="sm" onOpenChange={() => setFind("")}>
      <Popover.Trigger asChild>
        <Button size="sm" variant="soft" tone={f.picked.length ? "primary" : "neutral"}>{f.label}: {f.picked.length === 0 ? "All" : f.picked.length === 1 ? f.picked[0] : `${f.picked.length} chosen`}</Button>
      </Popover.Trigger>
      <Popover.Content aria-label={`Filter by ${f.label.toLowerCase()}`}>
        <div className="z-board__filter">
          {f.options.length > 10 && <TextField size="sm" label={`Find in ${f.label.toLowerCase()}`} value={find} onChange={(e) => setFind(e.target.value)} />}
          <div className="z-board__options" role="group" aria-label={f.label}>
            {shown.slice(0, 200).map((o) => <Checkbox key={o} size="sm" label={o} checked={f.picked.includes(o)} onCheckedChange={(on) => onChange(on === true ? [...f.picked, o] : f.picked.filter((p) => p !== o))} />)}
            {shown.length === 0 && <p className="z-board__quiet">Nothing matches.</p>}
            {shown.length > 200 && <p className="z-board__quiet">{count(shown.length - 200)} more. Type to find one.</p>}
          </div>
          {f.picked.length > 0 && <Button size="sm" variant="ghost" onClick={() => onChange([])}>Show all</Button>}
        </div>
      </Popover.Content>
    </Popover>
  );
}

type Pick = (column: string, name: string | null) => void;

function Rows({ part: p, compares, good, onPick }: { part: BoardPart; compares: boolean; good: boolean; onPick: Pick }) {
  const d = p.chart!;
  const main = d.series[0]!;
  const shares = (d.agg === "sum" || d.agg === "rows") && d.total !== null && d.total > 0 && main.values.every((v) => v === null || v >= 0);
  const trends = p.trends.some((t) => t !== null && t.length > 1);
  return (
    <div className="z-board__scroll" tabIndex={0} role="region" aria-label={d.title}>
      <table className="z-board__table">
        <thead>
          <tr>
            <th scope="col">{d.grain ? upper(d.grain) : d.by}</th>
            {trends && <th scope="col" className="z-board__wide z-board__trend">Trend</th>}
            {d.series.map((s) => <th scope="col" key={s.name}>{s.name}</th>)}
            {shares && d.series.length === 1 && <th scope="col" className="z-board__share">Share</th>}
            {p.columns.map((c, k) => <th scope="col" key={c.label} className={cx("z-board__wide", k > 0 && "z-board__extra")}>{c.label}</th>)}
            {compares && d.changes && <th scope="col">Change</th>}
          </tr>
        </thead>
        <tbody>
          {d.labels.map((l, i) => (
            <tr key={l} data-dim={(p.picked.length > 0 && !p.picked.includes(l)) || undefined}>
              <th scope="row">{p.filter && !isFolded(l) ? <button type="button" className="z-board__name" aria-pressed={p.picked.includes(l)} onClick={() => onPick(p.filter!, p.picked.length === 1 && p.picked[0] === l ? null : l)}>{l}</button> : l}</th>
              {trends && <td className="z-board__wide z-board__trend">{p.trends[i] && <Sparkline aria-label={`${l}, ${d.measure.toLowerCase()} over time`} height={40} values={p.trends[i]!.filter((v): v is number => v !== null)} />}</td>}
              {d.series.map((s) => <td key={s.name}>{formatValue(s.values[i] ?? null, d.format)}</td>)}
              {shares && d.series.length === 1 && <td className="z-board__share">{percent((main.values[i] ?? 0) / d.total!)}</td>}
              {p.columns.map((c, k) => <td key={c.label} className={cx("z-board__wide", k > 0 && "z-board__extra")}>{isFolded(l) && c.values[i] === null ? "" : formatValue(c.values[i] ?? null, c.format)}</td>)}
              {compares && d.changes && <td><Delta change={d.changes[i]} good={good} /></td>}
            </tr>
          ))}
        </tbody>
        {d.total !== null && d.series.length === 1 && !d.grain && (
          <tfoot>
            <tr>
              <th scope="row">{d.agg === "sum" || d.agg === "rows" ? "Total" : "Overall"}</th>
              {trends && <td className="z-board__wide" />}
              <td>{formatValue(d.total, d.format)}</td>
              {shares && <td className="z-board__share">100%</td>}
              {p.columns.map((c, k) => <td key={c.label} className={cx("z-board__wide", k > 0 && "z-board__extra")}>{formatValue(c.total, c.format)}</td>)}
              {compares && d.changes && <td><Delta change={d.change} good={good} /></td>}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

function Drawing({ part: p, good, printing, order, cursor, onCursor, onPick }: { part: BoardPart; good: boolean; printing: boolean; order: string[] | undefined; cursor: string | null; onCursor: (at: string | null) => void; onPick: Pick }) {
  const d = p.chart!;
  const tone = d.split || d.chart === "donut" ? tones(d.split ? d.series.map((s) => s.name) : d.labels, order) : {};
  const common = { "aria-label": d.title, format: d.format, series: d.split ? d.series.map((s) => ({ ...s, tone: tone[s.name]! })) : d.series, height: p.main ? (printing ? 190 : 320) : printing ? 210 : 260 } as const;
  const pick = p.filter ? { selected: p.picked, onSelect: (name: string | null) => onPick(p.filter!, name) } : {};
  // Days are named by the chart. Longer periods carry a name of their own, "Mar 2026" or "Q1 2026".
  // Weeks that are all in one year do not each need to say which.
  const labels = d.grain === "week" && new Set(d.dates?.map((x) => x.slice(0, 4))).size === 1 ? d.labels.map((l) => l.replace(/, \d{4}$/, "")) : d.labels;
  const time = { ...(d.grain === "day" ? {} : { labels }), ...(d.dates ? { dates: d.dates, cursor, onCursorChange: onCursor } : {}) };
  if (d.chart === "line" || d.chart === "area") return <LineChart {...common} {...time} area={d.chart === "area"} stacked={d.stacked} share={d.share} partial={d.partial} peak={d.series.filter((s) => !s.compare).length === 1} endLabels={d.series.length > 1} />;
  if (d.chart === "donut") return <DonutChart aria-label={d.title} format={d.format} label={d.measure} {...pick} parts={d.labels.map((name, i) => ({ name, value: d.series[0]!.values[i] ?? 0, tone: tone[name]!, ...(isFolded(name) ? { selectable: false } : {}) }))} />;
  if (d.chart === "scatter") return <ScatterChart aria-label={d.title} height={320} xLabel={d.against!.label} xFormat={d.against!.format} yLabel={d.measure} yFormat={d.format} points={d.points.map(([x, y]) => ({ x, y }))} />;
  if (d.map) return <MapChart aria-label={d.title} area={d.map.area} format={d.format} label={d.measure} {...pick} {...mapData(d)} />;
  const rest = d.grain ? null : crowdingRest(d);
  if (d.chart === "bar" && !d.grain && d.series.length === 1) return <><BarList aria-label={d.title} format={d.format} beforeLabel="The period before" higherIsBetter={good} {...pick} items={(rest ? d.labels.slice(0, -1) : d.labels).map((name, i) => ({ name, value: d.series[0]!.values[i] ?? null, ...(isFolded(name) ? { selectable: false } : {}), ...(d.changes?.[i] ? { now: d.changes[i]!.now, before: d.changes[i]!.before } : {}) }))} />{rest && <p className="z-board__hint">{rest}</p>}</>;
  return <BarChart {...common} labels={labels} {...(d.dates ? { dates: d.dates, cursor, onCursorChange: onCursor } : {})} stacked={d.stacked} share={d.share} joined={d.chart === "histogram"} />;
}

interface PanelProps {
  part: BoardPart;
  side: "left" | "right" | "whole";
  title: string;
  aside: string;
  /** What a saved picture says under itself. */
  caption: string;
  order: string[] | undefined;
  /** Lower charts, so the first row fits under the main one on a page. */
  printing: boolean;
  good: boolean;
  compares: boolean;
  cursor: string | null;
  onCursor: (at: string | null) => void;
  onPick: Pick;
  onClear?: () => void;
}

/** One view under its heading. Kept apart so that moving the shared cursor redraws only the charts it crosses. */
const Panel = memo(function Panel({ part, side, title, aside, caption, order, good, printing, compares, cursor, onCursor, onPick, onClear }: PanelProps) {
  const root = useRef<HTMLElement>(null);
  const [failed, setFailed] = useState(false);
  const d = part.chart;
  const name = (ending: string): string => `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "chart"}.${ending}`;
  const picture = (kind: "png" | "svg") => async (): Promise<void> => {
    setFailed(false);
    try {
      const taken = takePicture(root.current!, caption);
      save(kind === "svg" ? toSvg(taken) : await toPng(taken), name(kind));
    } catch {
      setFailed(true);
    }
  };
  return (
    <section ref={root} className="z-board__part" data-main={part.main || undefined} data-side={side}>
      <header className="z-board__head">
        <div>
          <h2>{title}</h2>
          {aside && <p {...(part.main ? {} : { "data-picture": "skip", className: "z-board__hint" })}>{aside}</p>}
        </div>
        {d && (
          <div data-picture="skip" className="z-board__tools">
            <Menu>
              <Menu.Trigger asChild>
                <button type="button" className="z-board__more" aria-label={`Save ${title}`}>
                  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v7.5M4.75 7 8 10.25 11.25 7M3 13h10" /></svg>
                </button>
              </Menu.Trigger>
              <Menu.Content align="end">
                <Menu.Item onSelect={picture("png")}>Picture (PNG)</Menu.Item>
                <Menu.Item onSelect={picture("svg")}>Drawing (SVG)</Menu.Item>
                <Menu.Item onSelect={() => save(new Blob(["\ufeff", toCsv(d)], { type: "text/csv" }), name("csv"))}>Numbers (CSV)</Menu.Item>
              </Menu.Content>
            </Menu>
          </div>
        )}
      </header>
      {failed && <p role="alert" data-picture="skip" className="z-board__quiet">The picture could not be made in this browser. The numbers can still be saved.</p>}
      {part.problems.length > 0 ? (
        <EmptyState size="sm" title="This view would mislead" description={`${part.problems[0]!.message}${part.problems[0]!.fix ? ` ${part.problems[0]!.fix}` : ""}`} />
      ) : !d ? (
        <div className="z-board__none" data-main={part.main || undefined}>
          <EmptyState size="sm" title="No rows here" description="Nothing matches these days and filters together." action={onClear && <Button size="sm" variant="soft" onClick={onClear}>Clear filters</Button>} />
        </div>
      ) : d.chart === "table" ? (
        <Rows part={part} compares={compares} good={good} onPick={onPick} />
      ) : (
        <Drawing part={part} good={good} printing={printing} order={order} cursor={cursor} onCursor={onCursor} onPick={onPick} />
      )}
    </section>
  );
});

/**
 * A live dashboard from a table: its key numbers, charts that filter each other, and one cursor through time. It is
 * given rows and never fetches them. While they are loaded again, or when that fails, the last good ones stay.
 */
export const Board = forwardRef<HTMLDivElement, BoardProps>(function Board(
  { title, eyebrow, data, spec = NO_SPEC, status = "ready", updatedAt, onRetry, source, lowerIsBetter, saveInUrl = false, onStateChange, className, ...rest },
  ref,
) {
  const id = useId();
  const [state, setState] = useState<BoardState>(() => startState(spec));
  const [cursor, setCursor] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [printing, setPrinting] = useState(false);

  useBeforePaint(() => {
    if (!saveInUrl) return;
    const read = (): void => setState(fromQuery(window.location.search, spec));
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [saveInUrl, spec]);

  useEffect(() => {
    if (updatedAt === undefined) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [updatedAt]);

  // Paper is white, and browsers leave backgrounds out: light text would vanish.
  useEffect(() => {
    const start = (): void => {
      flushSync(() => setPrinting(true));
      // The paper is narrower than the screen: the charts are laid out again for it, before the page is taken.
      flushSync(() => void window.dispatchEvent(new Event(REMEASURE)));
    };
    const end = (): void => setPrinting(false);
    window.addEventListener("beforeprint", start);
    window.addEventListener("afterprint", end);
    return () => {
      window.removeEventListener("beforeprint", start);
      window.removeEventListener("afterprint", end);
    };
  }, []);

  const latest = useRef(state);
  latest.current = state;
  const change = useCallback(
    (part: Partial<BoardState>): void => {
      const next = { ...latest.current, ...part };
      latest.current = next;
      setState(next);
      setCursor(null);
      onStateChange?.(next);
      if (!saveInUrl) return;
      // The page's own parameters stay as they are.
      const mine = new URLSearchParams(window.location.search);
      for (const k of [...mine.keys()]) if (isBoardParam(k)) mine.delete(k);
      const query = [mine.toString(), toQuery(next, spec)].filter(Boolean).join("&");
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
    },
    [onStateChange, saveInUrl, spec],
  );
  const pick = useCallback<Pick>((column, name) => change({ where: { ...latest.current.where, [column]: name === null ? [] : [name] } }), [change]);
  const clear = useCallback(() => change({ where: Object.fromEntries(Object.keys(latest.current.where).map((k) => [k, []])) }), [change]);

  const read = useMemo((): { table: DataTable | null; error: string | null } => {
    if (data === undefined) return { table: null, error: null };
    if (Array.isArray(data) && data.length === 0) return { table: null, error: null };
    if (typeof data === "object" && !Array.isArray(data)) return { table: data, error: null };
    try {
      return { table: readTable(data, spec.fields ? { fields: spec.fields } : {}), error: null };
    } catch (e) {
      if (!(e instanceof DataError)) throw e;
      return { table: null, error: e.message };
    }
  }, [data, spec]);
  const table = read.table;
  // The control that was pressed answers first; on a large table the numbers follow a moment later.
  const settled = useDeferredValue(state);
  const board = useMemo(() => (table ? buildBoard(spec, table, settled) : null), [table, spec, settled]);

  const frame = (body: ReactNode, controls?: ReactNode, under?: ReactNode): ReactNode => (
    <div ref={ref} className={cx("z-board", className)} aria-busy={status === "loading" || undefined} {...(printing ? { "data-theme": "light", "data-printing": "" } : {})} {...rest}>
      <header className="z-board__top">
        <div>
          {eyebrow && <p className="z-board__quiet">{eyebrow}</p>}
          <h1>{title}</h1>
          {under}
        </div>
        {controls}
      </header>
      {body}
    </div>
  );

  if (!board) {
    if (status === "error" || read.error) return frame(<div className="z-board__whole"><EmptyState tone="danger" title={read.error ? "The data could not be read" : "The data could not be loaded"} description={read.error ?? "Nothing has been loaded yet, so there is nothing to show."} action={onRetry && <Button onClick={onRetry} loading={status === "loading"}>Try again</Button>} /></div>);
    if (data !== undefined) return frame(<div className="z-board__whole"><EmptyState title="No rows yet" description="The numbers appear here with the first row." /></div>);
    const stats = Math.min(4, spec.views?.filter((v) => v.chart === "stat").length || 3);
    return frame(
      <div className="z-board__whole" role="status">
        <span className="z-sr-only">Loading the numbers</span>
        <div className="z-board__tiles" aria-hidden="true">{Array.from({ length: stats }, (_, i) => <div key={i} className="z-board__tile"><Skeleton width="40%" /><Skeleton variant="rect" height="2.25rem" width="60%" /><Skeleton width="80%" /></div>)}</div>
        <div className="z-board__part" data-main="" aria-hidden="true"><div className="z-board__head"><Skeleton width="45%" /></div><Skeleton variant="rect" height="340px" /></div>
      </div>,
    );
  }

  const tiles = board.parts.filter((p) => p.view.chart === "stat");
  const main = board.parts.find((p) => p.main);
  const views = board.parts.filter((p) => p.view.chart !== "stat");
  const chosen = board.filters.filter((f) => f.picked.length > 0);
  const filtered = chosen.map((f) => `${f.label}: ${f.picked.join(", ")}`).join("; ");
  const isGood = (measure?: string): boolean => !lowerIsBetter?.includes(measure ?? "");
  const compared = board.parts.find((p) => p.chart?.comparedDays !== null && p.chart?.comparedDays !== undefined)?.chart;
  const span = spanOf(state.range, board);
  const notices = [...new Map([...table!.notices.filter((n) => n.level === "warn"), ...views.flatMap((p) => p.chart?.notices ?? [])].map((n) => [n.message, n])).values()].slice(0, 4);
  const wide = (p: BoardPart): boolean => p.main;
  const sides: PanelProps["side"][] = [];
  views.forEach((p, i) => sides.push(wide(p) ? "whole" : sides[i - 1] === "left" ? "right" : !views[i + 1] || wide(views[i + 1]!) ? "whole" : "left"));
  const caption = [typeof title === "string" ? title : "", span, filtered].filter(Boolean).join(". ");
  const taken = updatedAt === undefined ? null : new Date(updatedAt).getTime();

  return frame(
    <>
      <p className="z-sr-only" role="status">{[filtered && `Filtered by ${filtered}`, board.finding, span].filter(Boolean).join(". ")}</p>
      {status === "error" && (
        <div className="z-board__stale" role="alert">
          <p><strong>The last refresh failed.</strong> These are the numbers from {taken !== null && now !== null ? age(taken, now) : "before it"}.</p>
          {onRetry && <Button size="sm" variant="soft" onClick={onRetry}>Try again</Button>}
        </div>
      )}
      {tiles.length > 0 && (
        <div className="z-board__tiles" role="group" aria-label={main ? "Key numbers. Choose what the chart shows" : "Key numbers"}>
          {tiles.map((p, i) => <Tile key={i} part={p} good={isGood(p.view.measure)} {...(main && p.view.measure ? { pressed: main.view.measure === p.view.measure, onPress: () => change({ measure: p.view.measure! }) } : {})} />)}
        </div>
      )}
      <div className="z-board__parts">
        {views.map((p, i) => {
          const d = p.chart;
          const title = p.main && board.finding ? board.finding : p.title;
          const aside = !d ? "" : p.main ? `${d.measure} by ${d.grain ?? d.by?.toLowerCase()}, ${span}${d.change ? ", against the period before" : ""}` : p.filter ? "Choose one to filter the board" : "";
          return <Panel key={i} part={p} side={sides[i]!} title={title} aside={aside} caption={caption} order={board.order[(d?.split ? p.view.split : p.view.by) ?? ""]} good={isGood(p.view.measure)} printing={printing} compares={state.compare} cursor={d?.dates ? cursor : null} onCursor={setCursor} onPick={pick} {...(chosen.length ? { onClear: clear } : {})} />;
        })}
      </div>
      <footer className="z-board__foot">
        <p>
          From {count(table!.size)} rows{source ? ` in ${source}` : ""}{taken !== null && now !== null ? `, updated ${printing ? new Date(taken).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : age(taken, now)}` : ""}.
          {compared && ` Changes cover the ${compared.comparedDays} complete days both periods have; totals cover them all.`}
        </p>
        {notices.map((n) => <p key={n.message}>{n.message}</p>)}
      </footer>
    </>,
    <div className="z-board__controls">
      {status === "loading" && <span className="z-board__quiet z-board__busy">Refreshing</span>}
      {board.filters.map((f) => <FilterControl key={f.name} filter={f} onChange={(v) => change({ where: { ...latest.current.where, [f.name]: v } })} />)}
      {chosen.length > 0 && <Button size="sm" variant="ghost" onClick={clear}>Clear</Button>}
      {board.days && <RangeControl state={state} days={board.days} onChange={(range) => change({ range })} />}
      {board.days && <Switch id={`${id}-compare`} size="sm" label="Compare" checked={state.compare && state.range !== null} disabled={state.range === null} onCheckedChange={(compare) => change({ compare })} />}
      <Button size="sm" variant="ghost" onClick={() => window.print()}>Print</Button>
    </div>,
    <p className="z-board__printed">{[span, filtered].filter(Boolean).join(". ")}</p>,
  );
});

function Tile({ part: { chart: d, title, problems }, good, pressed, onPress }: { part: BoardPart; good: boolean; pressed?: boolean; onPress?: () => void }) {
  const trend = d ? lastDone(d) : [];
  const body = (
    <>
      <span className="z-board__label">{title}</span>
      <span className="z-board__value">{d ? formatValue(d.total, d.format) : problems.length ? "Not shown" : "No data"}</span>
      <span className="z-board__sub">
        {d?.change ? <Delta change={d.change} good={good} /> : <span />}
        {trend.length > 1 && <span className="z-board__spark"><Sparkline aria-label={`${title} over time`} area={false} tone={pressed ? "primary" : "neutral"} height={28} values={trend} /></span>}
      </span>
    </>
  );
  return onPress ? <button type="button" className="z-board__tile" aria-pressed={pressed} onClick={onPress}>{body}</button> : <div className="z-board__tile">{body}</div>;
}

/** An unfinished period would end every small line with a fall. */
const lastDone = (d: ChartData): number[] => (d.series[0]?.values ?? []).slice(0, d.partial ? -1 : undefined).filter((v): v is number => v !== null);
