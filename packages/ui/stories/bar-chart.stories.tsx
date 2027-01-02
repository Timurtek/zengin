import type { Meta, StoryObj } from "@storybook/react-vite";
import { BarChart } from "../src";
import { argTypesFor, classNameAllow } from "./manifest";

const PLANS = ["Free", "Starter", "Team", "Business", "Enterprise"];

const meta = {
  title: "BarChart",
  component: BarChart,
  tags: ["autodocs"],
  argTypes: argTypesFor("BarChart"),
  args: { series: [{ name: "Signups", values: [820, 410, 265, 96, 18] }], labels: PLANS, height: 220, showGrid: true, showAxis: true, "aria-label": "Signups by plan, this month" },
  parameters: { theme: "both", docs: { description: { component: `A bar chart for values by category. Several series draw grouped bars per label; hovering a group shows its values. Colors come from the tone and series tokens; the arrow keys step through the values. ${classNameAllow("BarChart")}` } } },
  render: (args) => (
    <div style={{ width: "40rem", maxWidth: "100%" }}>
      <BarChart {...args} />
    </div>
  ),
} satisfies Meta<typeof BarChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Grouped: Story = {
  args: {
    series: [
      { name: "This month", values: [820, 410, 265, 96, 18] },
      { name: "Last month", values: [760, 380, 240, 88, 15], tone: "neutral" },
    ],
  },
};

/** Series that only need telling apart take the series colors, never a status. Keep it to five. */
export const ManySeries: Story = {
  args: {
    labels: ["Q1", "Q2", "Q3"],
    series: ["Americas", "Europe", "Asia", "Africa", "Oceania"].map((name, i) => ({ name, values: [40 - i * 5, 44 - i * 6, 50 - i * 7] })),
    "aria-label": "Revenue by region, in thousands",
  },
};

/** `null` draws nothing and reads "No data"; zero keeps a hairline on the baseline. */
export const MissingValues: Story = {
  // Shown twice, in light and dark, so the table's name is on the page twice.
  parameters: { a11y: { config: { rules: [{ id: "landmark-unique", enabled: false }] } } },
  args: { labels: ["Mon", "Tue", "Wed", "Thu", "Fri"], series: [{ name: "Signups", values: [42, null, 0, 38, 51] }], showTable: true, "aria-label": "Signups by day" },
};

export const Bare: Story = { args: { showAxis: false, showGrid: false, height: 120 } };

/** A target or an average goes over the bars as a line, on the same axis. */
export const WithLine: Story = {
  args: { labels: ["Jan", "Feb", "Mar", "Apr", "May"], series: [{ name: "Revenue", values: [41, 48, 44, 52, 61] }, { name: "Target", values: [45, 46, 48, 50, 52], line: true }], "aria-label": "Revenue against target, in thousands" },
};

/** Neighboring ranges of one number touch. */
export const Histogram: Story = {
  args: { joined: true, labels: ["$0 to $20", "$20 to $40", "$40 to $60", "$60 to $80", "$80 to $100", "$100 to $120"], series: [{ name: "Orders", values: [14, 52, 88, 61, 23, 6] }], "aria-label": "Orders by size" },
};

/** Each bar fills 100%: how the mix differs, whatever the totals. The panel gives the amount and its share. */
export const Share: Story = {
  args: { share: true, labels: ["Jan", "Feb", "Mar", "Apr"], series: [{ name: "Online store", values: [32, 38, 37, 60] }, { name: "Wholesale", values: [20, 22, 30, 24] }, { name: "Subscriptions", values: [8, 14, 25, 41] }] },
};
