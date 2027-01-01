import type { Meta, StoryObj } from "@storybook/react-vite";
import { ScatterChart } from "../src";
import { argTypesFor, classNameAllow } from "./manifest";

const points = Array.from({ length: 48 }, (_, i) => {
  const x = 200 + ((i * 397) % 4800);
  return { x, y: Math.round(x / 38 + ((i * 53) % 46) - 12 + 20), name: `Campaign ${i + 1}`, group: i % 3 ? "Search" : "Social" };
});

const meta = {
  title: "ScatterChart",
  component: ScatterChart,
  tags: ["autodocs"],
  argTypes: argTypesFor("ScatterChart"),
  args: { points: points.map(({ group: _, ...p }) => p), xLabel: "Spend", yLabel: "Orders", xFormat: { currency: "USD" }, yFormat: "number", height: 300, "aria-label": "Orders against spend, by campaign" },
  parameters: { theme: "both", docs: { description: { component: `Whether two measures move together, one point per row. The pointer picks up the nearest point; the arrow keys walk from left to right. ${classNameAllow("ScatterChart")}` } } },
} satisfies Meta<typeof ScatterChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Groups: Story = { args: { points } };
