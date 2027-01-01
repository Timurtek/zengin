import type { BoardSpec } from "@zenginui/data";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Board } from "../src";
import { argTypesFor, classNameAllow } from "./manifest";

/** Invented sales: the same every time, with a quiet weekend and a good second month. */
const rows = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10)).flatMap((date, i) =>
  ["Espresso", "Filter", "Decaf"].flatMap((product, p) =>
    ["Web", "Shop"].map((channel, c) => {
      const orders = Math.round((9 - p * 2.5) * (c ? 0.6 : 1) * (1 + i / 120) * ((i + 6) % 7 > 4 ? 0.7 : 1) + 2 * Math.sin(i * 1.7 + p * 2 + c));
      return { date, product, channel, orders, revenue: orders * (18 + p * 6) };
    }),
  ),
);
const spec: BoardSpec = {
  fields: { revenue: { kind: "money", currency: "USD" } },
  range: "last-30-days",
  compare: "previous-period",
  views: [
    { chart: "stat", measure: "revenue" },
    { chart: "stat", measure: "orders" },
    { chart: "area", measure: "revenue", by: "date" },
    { chart: "bar", measure: "revenue", by: "product" },
    { chart: "table", measure: "revenue", by: "channel" },
  ],
};

const meta = {
  title: "Board",
  component: Board,
  tags: ["autodocs"],
  argTypes: argTypesFor("Board"),
  args: { title: "Sales", eyebrow: "Invented numbers", data: rows, spec, source: "the story" },
  parameters: { docs: { description: { component: `A live dashboard from a table. It is given rows and never fetches them. ${classNameAllow("Board")}` } } },
  render: (args) => (
    <div style={{ width: "min(1100px, 92vw)" }}>
      <Board {...args} />
    </div>
  ),
} satisfies Meta<typeof Board>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const FirstLoad: Story = { args: { data: undefined, status: "loading" } };
export const FirstLoadFailed: Story = { args: { data: undefined, status: "error", onRetry: () => {} } };
export const RefreshFailed: Story = { args: { status: "error", updatedAt: Date.now() - 47 * 60_000, onRetry: () => {} } };
export const NoRows: Story = { args: { data: [] } };
export const NothingMatches: Story = { args: { spec: { ...spec, range: { from: "2020-01-01", to: "2020-01-31" } } } };
