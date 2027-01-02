import type { Meta, StoryObj } from "@storybook/react-vite";
import { DonutChart } from "../src";
import { argTypesFor, classNameAllow } from "./manifest";

const meta = {
  title: "DonutChart",
  component: DonutChart,
  tags: ["autodocs"],
  argTypes: argTypesFor("DonutChart"),
  args: {
    parts: [{ name: "Online store", value: 48210 }, { name: "Subscriptions", value: 39180 }, { name: "Wholesale", value: 27640 }, { name: "Marketplaces", value: 9890 }],
    label: "Revenue",
    format: { currency: "USD" },
    size: 200,
    "aria-label": "Revenue by channel, last 30 days",
  },
  parameters: { theme: "both", docs: { description: { component: `Parts of one whole. Pointing at a part, or the arrow keys, puts it in the middle. Five parts at most; to compare sizes closely, use a BarList. ${classNameAllow("DonutChart")}` } } },
} satisfies Meta<typeof DonutChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
/** What did not fit is one quiet part, so the whole stays whole. */
export const WithOther: Story = { args: { parts: [...meta.args.parts, { name: "Other (6)", value: 5200, tone: "neutral" }] } };
export const Empty: Story = { args: { parts: [] } };
