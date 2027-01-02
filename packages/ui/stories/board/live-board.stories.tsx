import { readTable, type BoardSpec } from "@zenginui/data";
import { Board, Button, type BoardStatus } from "../../src";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState } from "react";
import csv from "./sales.csv?raw";

const spec: BoardSpec = {
  fields: { revenue: { kind: "money", currency: "USD" }, average: { kind: "ratio", of: ["revenue", "orders"], label: "Average order" } },
  range: "last-30-days",
  compare: "previous-period",
  asOf: "2026-12-30",
  views: [
    { chart: "stat", measure: "revenue" },
    { chart: "stat", measure: "orders" },
    { chart: "stat", measure: "average" },
    { chart: "area", measure: "revenue", by: "date" },
    { chart: "bar", measure: "revenue", by: "product" },
    { chart: "table", measure: "revenue", by: "channel" },
    { chart: "area", measure: "orders", by: "date", split: "channel", stacked: true, title: "Orders by channel" },
    { chart: "donut", measure: "orders", by: "channel", title: "Share of orders" },
  ],
};
const sales = readTable(csv, { fields: spec.fields });
const MINUTE = 60_000;

const meta: Meta<typeof Board> = {
  title: "Live board",
  component: Board,
  parameters: { layout: "fullscreen" },
  args: { title: "Sales", eyebrow: "Halden Coffee", data: sales, spec, source: "sales.csv", updatedAt: Date.now() - 2 * MINUTE },
  decorators: [(Story) => <div style={{ maxWidth: 1180, margin: "0 auto", padding: "var(--spacing-8) var(--spacing-6)" }}><Story /></div>],
};
export default meta;
type Story = StoryObj<typeof Board>;

export const Live: Story = {};

/** A pretend feed: a few new orders every five seconds, and a button that makes the next refresh fail. */
export const PretendFeed: Story = {
  render: function Feed(args) {
    const lines = useRef(csv.trim());
    const broken = useRef(false);
    const [{ data, at, status }, set] = useState<{ data: typeof sales; at: number; status: BoardStatus }>({ data: sales, at: Date.now(), status: "ready" });
    const [failing, setFailing] = useState(false);
    const refresh = (): void => {
      set((s) => ({ ...s, status: "loading" }));
      setTimeout(() => {
        if (broken.current) return set((s) => ({ ...s, status: "error" }));
        const orders = 1 + Math.floor(Math.random() * 6);
        lines.current += `\n2026-12-30,Espresso Blend,Online store,${orders},${(orders * 41.5).toFixed(2)}`;
        set({ data: readTable(lines.current, { fields: spec.fields }), at: Date.now(), status: "ready" });
      }, 700);
    };
    useEffect(() => {
      const timer = setInterval(refresh, 5000);
      return () => clearInterval(timer);
    }, []);
    return (
      <>
        <div style={{ marginBottom: "var(--spacing-6)" }}>
          <Button size="sm" variant="soft" onClick={() => { broken.current = !broken.current; setFailing(broken.current); }}>{failing ? "Mend the feed" : "Break the feed"}</Button>
        </div>
        <Board {...args} data={data} status={status} updatedAt={at} onRetry={refresh} />
      </>
    );
  },
};

/** Only rows, no description: the board works out what the columns mean and proposes the views. */
export const WithoutASpec: Story = { args: { spec: undefined, data: csv } };
