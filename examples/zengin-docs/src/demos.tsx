import { BarList, Board, DonutChart, LineChart, MapChart, ScatterChart } from "@zenginui/ui";
import type { ReactNode } from "react";

/**
 * The live charts in the documentation. A page names one on a line of its own, `{{line}}`. All of it is
 * sample data, and the pages say so.
 */

const USD = { currency: "USD" } as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];

const PRODUCTS = [
  { product: "Gift box", price: 42, often: 5 },
  { product: "House blend", price: 16, often: 11 },
  { product: "Decaf", price: 17, often: 4 },
  { product: "Mug", price: 14, often: 6 },
];
const CHANNELS = [
  { channel: "Online", part: 1 },
  { channel: "Wholesale", part: 0.6 },
  { channel: "Subscriptions", part: 0.45 },
];

/** Sixty days of orders, the same on every visit. */
const ROWS = Array.from({ length: 60 }, (_, day) => {
  const date = new Date(Date.UTC(2026, 10, 1 + day)).toISOString().slice(0, 10);
  const season = 1 + day / 110 + 0.18 * Math.sin((day * 2 * Math.PI) / 7);
  return PRODUCTS.flatMap((p, i) =>
    CHANNELS.map((c, j) => {
      const orders = Math.max(1, Math.round(p.often * c.part * season + 1.4 * Math.sin(day * (i + 2) + j * 3)));
      return { date, product: p.product, channel: c.channel, orders, revenue: orders * p.price };
    }),
  );
}).flat();

const SPEC = {
  fields: { revenue: { kind: "money", currency: "USD" } },
  range: "last-30-days",
  compare: "previous-period",
  views: [
    { chart: "stat", measure: "revenue" },
    { chart: "stat", measure: "orders" },
    { chart: "area", measure: "revenue", by: "date" },
    { chart: "bar", measure: "revenue", by: "product" },
    { chart: "donut", measure: "orders", by: "channel" },
  ],
} as const;

const DEMOS: Record<string, () => ReactNode> = {
  line: () => (
    <LineChart
      aria-label="Revenue by month"
      labels={MONTHS}
      series={[
        { name: "This year", values: [31200, 33800, 32900, 38400, 41200, 46800] },
        { name: "Last year", compare: true, values: [28100, 29400, 30200, 31800, 33500, 35100] },
      ]}
      format={USD}
      area
    />
  ),
  share: () => (
    <LineChart
      aria-label="Share of revenue by channel"
      share
      endLabels
      labels={["Q1", "Q2", "Q3", "Q4"]}
      series={[
        { name: "Online", values: [52, 58, 61, 66] },
        { name: "Wholesale", values: [40, 38, 34, 30] },
        { name: "Subscriptions", values: [8, 19, 33, 52] },
      ]}
    />
  ),
  list: () => (
    <BarList
      aria-label="Revenue by product"
      format={USD}
      beforeLabel="The period before"
      items={[
        { name: "Gift box", value: 18400, before: 13900 },
        { name: "House blend", value: 15200, before: 15900 },
        { name: "Mug", value: 8300, before: 7600 },
        { name: "Decaf", value: 6100, before: 5200 },
      ]}
    />
  ),
  donut: () => (
    <DonutChart
      aria-label="Customers by plan"
      label="Customers"
      parts={[
        { name: "Starter", value: 420 },
        { name: "Team", value: 260 },
        { name: "Business", value: 90 },
      ]}
    />
  ),
  scatter: () => (
    <ScatterChart
      aria-label="Orders against ad spend"
      xLabel="Spend"
      yLabel="Orders"
      xFormat={USD}
      points={Array.from({ length: 36 }, (_, i) => {
        const spend = 400 + ((i * 137) % 2600);
        return { x: spend, y: Math.round(spend / 24 + 18 * Math.sin(i * 5) + (i % 2 ? 14 : 0)), name: `Campaign ${i + 1}`, group: i % 2 ? "Search" : "Social" };
      })}
    />
  ),
  map: () => (
    <MapChart
      aria-label="Sales by state"
      area="us-states"
      label="Sales"
      format={USD}
      places={Object.entries({ CA: 61300, TX: 48200, NY: 39800, FL: 33100, IL: 21400, WA: 19800, CO: 15200, GA: 14900, MA: 14100, PA: 13800, NC: 12600, OH: 11200, AZ: 10400, MI: 9800, OR: 8900, MN: 7600, TN: 7100, VA: 9300, NJ: 12100, MO: 5200, WI: 6100, UT: 5600, NV: 4900, LA: 3900 }).map(([place, value]) => ({ place, value }))}
    />
  ),
  board: () => <Board title="Coffee sales" data={ROWS} spec={SPEC} />,
};

export default function Demo({ name }: { name: string }) {
  return <>{DEMOS[name]?.()}</>;
}
