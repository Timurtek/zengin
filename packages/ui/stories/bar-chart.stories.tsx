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
  parameters: { docs: { description: { component: `A bar chart for values by category. Several series draw grouped bars per label; hovering a group shows its values. Colors come from the tone and series tokens; the arrow keys step through the values. ${classNameAllow("BarChart")}` } } },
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
  args: { labels: ["Mon", "Tue", "Wed", "Thu", "Fri"], series: [{ name: "Signups", values: [42, null, 0, 38, 51] }], showTable: true, "aria-label": "Signups by day" },
};

export const Bare: Story = { args: { showAxis: false, showGrid: false, height: 120 } };
