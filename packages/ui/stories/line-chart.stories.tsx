import type { Meta, StoryObj } from "@storybook/react-vite";
import { LineChart } from "../src";
import { argTypesFor, classNameAllow, values } from "./manifest";

const DAYS = Array.from({ length: 30 }, (_, i) => `Aug ${i + 1}`);
const revenue = DAYS.map((_, i) => 12000 + i * 420 + Math.round(Math.sin(i / 3) * 1800));
const refunds = DAYS.map((_, i) => 900 + Math.round(Math.cos(i / 4) * 400) + (i % 7 === 0 ? 600 : 0));

const meta = {
  title: "LineChart",
  component: LineChart,
  tags: ["autodocs"],
  argTypes: argTypesFor("LineChart"),
  args: { series: [{ name: "Revenue", values: revenue }], labels: DAYS, height: 220, area: true, curve: "smooth", showGrid: true, showAxis: true, "aria-label": "Revenue, last 30 days" },
  parameters: { theme: "both", docs: { description: { component: `A line chart for values over an ordered axis. Series share one y axis; hovering shows every series' value at the nearest point. Colors come from the tone and series tokens; the arrow keys step through the values. ${classNameAllow("LineChart")}` } } },
  render: (args) => (
    <div style={{ width: "40rem", maxWidth: "100%" }}>
      <LineChart {...args} />
    </div>
  ),
} satisfies Meta<typeof LineChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Area: Story = {};

export const TwoSeries: Story = {
  args: { series: [{ name: "Revenue", values: revenue }, { name: "Refunds", values: refunds, tone: "danger" }], area: false },
};

/** The line breaks where a value is missing, and a value on its own is a dot. */
export const MissingValues: Story = {
  args: { series: [{ name: "Revenue", values: revenue.map((v, i) => (i === 9 || i === 10 || i === 12 ? null : v)) }] },
};

export const Curves: Story = {
  render: (args) => (
    <div style={{ display: "grid", gap: "var(--spacing-6)", width: "40rem", maxWidth: "100%" }}>
      {values("LineChart", "curve").map((curve) => (
        <LineChart key={curve} {...args} curve={curve as never} height={140} aria-label={`Revenue, ${curve}`} />
      ))}
    </div>
  ),
};

export const Bare: Story = { args: { showAxis: false, showGrid: false, height: 120 } };

/** Parts of a total over time. The panel lists them in the order they are stacked, with the total. */
export const Stacked: Story = {
  args: { stacked: true, labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"], series: [{ name: "Online store", values: [32, 38, 37, 40, 44, 49] }, { name: "Wholesale", values: [22, 26, 26, 27, 27, 28] }, { name: "Subscriptions", values: [14, 18, 21, 23, 25, 39] }], "aria-label": "Revenue by channel, in thousands" },
};

/** The same parts as shares of 100%: how the mix changes, whatever the total does. */
export const Share: Story = {
  args: { share: true, labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"], series: [{ name: "Online store", values: [32, 38, 37, 40, 44, 49] }, { name: "Wholesale", values: [22, 26, 26, 27, 27, 28] }, { name: "Subscriptions", values: [14, 18, 21, 23, 25, 39] }], "aria-label": "Revenue by channel, in thousands" },
};
