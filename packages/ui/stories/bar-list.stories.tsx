import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { BarList } from "../src";
import { argTypesFor, classNameAllow } from "./manifest";

const meta = {
  title: "BarList",
  component: BarList,
  tags: ["autodocs"],
  argTypes: argTypesFor("BarList"),
  args: {
    items: [{ name: "Gift Box", value: 30530 }, { name: "House Blend", value: 21979 }, { name: "Single Origin Ethiopia", value: 21216 }, { name: "Cold Brew Kit", value: 9396 }],
    format: { currency: "USD" },
    "aria-label": "Revenue by product",
  },
  parameters: { theme: "both", docs: { description: { component: `Names ranked by a value, with room for long ones. ${classNameAllow("BarList")}` } } },
  render: (args) => (
    <div style={{ width: "32rem", maxWidth: "100%" }}>
      <BarList {...args} />
    </div>
  ),
} satisfies Meta<typeof BarList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Compared: Story = { args: { items: [{ name: "Gift Box", value: 30530, before: 11410 }, { name: "House Blend", value: 21979, before: 21230 }, { name: "Cold Brew Kit", value: 9396, before: 9450 }] } };
/** Each row filters the page. */
export const Selectable: Story = {
  render: function Selectable(args) {
    const [selected, setSelected] = useState<string | null>("House Blend");
    return (
      <div style={{ width: "32rem", maxWidth: "100%" }}>
        <BarList {...args} selected={selected} onSelect={setSelected} />
      </div>
    );
  },
};
