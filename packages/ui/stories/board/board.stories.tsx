import type { Meta, StoryObj } from "@storybook/react-vite";
import csv from "./sales.csv?raw";
import { RevenueBoard } from "./board";
import { parseSales } from "./data";
import "./board.css";

const meta = { title: "Studies/Revenue board", component: RevenueBoard, parameters: { layout: "fullscreen" } } satisfies Meta<typeof RevenueBoard>;
export default meta;

export const Overview: StoryObj<typeof meta> = {
  args: {
    rows: parseSales(csv),
    today: "2026-12-30",
    notes: [
      { at: "2026-11-27", label: "Black Friday" },
      { at: "2026-12-03", label: "Subscriber offer" },
    ],
  },
};
