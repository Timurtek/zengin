/** The sums behind the board study. Everything on screen comes from here, and everything here comes from the rows. */

export interface Row {
  date: string;
  product: string;
  channel: string;
  orders: number;
  revenue: number;
}

export type Metric = "revenue" | "orders" | "average";

export interface Sum {
  orders: number;
  revenue: number;
}

export function parseSales(csv: string): Row[] {
  const [, ...lines] = csv.trim().split(/\r?\n/);
  return lines.map((line) => {
    const [date, product, channel, orders, revenue] = line.split(",") as [string, string, string, string, string];
    return { date, product, channel, orders: Number(orders), revenue: Number(revenue) };
  });
}

const DAY = 86_400_000;
export function addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}

/** An average of averages is wrong, so the average order is always total revenue over total orders. */
export function read(s: Sum | undefined, metric: Metric): number | null {
  if (!s) return null;
  if (metric !== "average") return s[metric];
  return s.orders ? s.revenue / s.orders : null;
}

function total(rows: Row[]): Sum {
  return rows.reduce((t, r) => ({ orders: t.orders + r.orders, revenue: t.revenue + r.revenue }), { orders: 0, revenue: 0 });
}

function groupBy(rows: Row[], key: "date" | "product" | "channel"): Map<string, Row[]> {
  const out = new Map<string, Row[]>();
  for (const r of rows) out.set(r[key], [...(out.get(r[key]) ?? []), r]);
  return out;
}

export interface Line {
  name: string;
  now: Sum;
  /** The same period before, on the days that can be compared. */
  before: Sum;
  /** This period, on the days that can be compared. */
  matched: Sum;
  daily: (number | null)[];
}

export interface Board {
  dates: string[];
  rowsRead: number;
  now: Sum;
  matched: Sum;
  before: Sum;
  daily: (Sum | undefined)[];
  dailyBefore: (Sum | undefined)[];
  missing: string[];
  comparedDays: number;
  products: Line[];
  channels: Line[];
}

/**
 * The last `days` days against the same number before them. A day with no rows in either period, and today, which
 * is not over, are left out of the change on both sides: a hole in the data must not look like a fall in sales.
 */
export function buildBoard(all: Row[], opts: { days: number; today: string; product: string | null }): Board {
  const { days, today, product } = opts;
  const dates = Array.from({ length: days }, (_, i) => addDays(today, i - days + 1));
  const datesBefore = dates.map((d) => addDays(d, -days));
  const recorded = new Set(all.map((r) => r.date));
  const comparable = dates.map((d, i) => d !== today && recorded.has(d) && recorded.has(datesBefore[i]!));
  const [nowSet, beforeSet] = [new Set(dates), new Set(datesBefore)];
  const [nowOk, beforeOk] = [new Set(dates.filter((_, i) => comparable[i])), new Set(datesBefore.filter((_, i) => comparable[i]))];

  const inPeriod = all.filter((r) => nowSet.has(r.date));
  const beforePeriod = all.filter((r) => beforeSet.has(r.date));
  const picked = (rows: Row[]) => (product ? rows.filter((r) => r.product === product) : rows);
  const [cur, prev] = [picked(inPeriod), picked(beforePeriod)];

  const perDay = (rows: Row[], on: string[]): (Sum | undefined)[] => {
    const by = groupBy(rows, "date");
    return on.map((d) => (recorded.has(d) ? total(by.get(d) ?? []) : undefined));
  };
  const lines = (a: Row[], b: Row[], key: "product" | "channel"): Line[] => {
    const [now, was] = [groupBy(a, key), groupBy(b, key)];
    return [...new Set([...now.keys(), ...was.keys()])]
      .map((name) => {
        const mine = now.get(name) ?? [];
        return {
          name,
          now: total(mine),
          matched: total(mine.filter((r) => nowOk.has(r.date))),
          before: total((was.get(name) ?? []).filter((r) => beforeOk.has(r.date))),
          daily: perDay(mine, dates).map((s) => read(s, "revenue")),
        };
      })
      .sort((p, q) => q.now.revenue - p.now.revenue);
  };

  return {
    dates,
    rowsRead: cur.length,
    now: total(cur),
    matched: total(cur.filter((r) => nowOk.has(r.date))),
    before: total(prev.filter((r) => beforeOk.has(r.date))),
    daily: perDay(cur, dates),
    dailyBefore: perDay(prev, datesBefore),
    missing: dates.filter((d) => !recorded.has(d)),
    comparedDays: comparable.filter(Boolean).length,
    // The product list ignores the product filter: it is what the filter is chosen from.
    products: lines(inPeriod, beforePeriod, "product"),
    channels: lines(cur, prev, "channel"),
  };
}

export function change(now: number | null, before: number | null): number | null {
  return now === null || before === null || before === 0 ? null : (now - before) / before;
}
