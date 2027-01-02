import type { Meta, StoryObj } from "@storybook/react-vite";
import { MapChart } from "../src";
import { argTypesFor, classNameAllow } from "./manifest";

const sales: Record<string, number> = { CA: 48210, TX: 39180, FL: 27640, NY: 25980, IL: 14200, PA: 13870, OH: 12100, GA: 11950, NC: 11020, MI: 9400, WA: 9120, AZ: 8800, TN: 7600, CO: 7350, VA: 7100, MA: 6900, MO: 5200, IN: 5100, WI: 4700, MN: 4600, OR: 4100, SC: 3900, AL: 3500, LA: 3300, KY: 3100, OK: 2900, UT: 2800, NV: 2700, AR: 2100, KS: 1900, IA: 1800, MS: 1500, NE: 1200, ID: 1100, NM: 980, ME: 620, MT: 540, HI: 500, SD: 410, ND: 360, AK: 280, WY: 190 };
const cities: [string, number, number, number][] = [["Dallas", 32.78, -96.8, 9200], ["Atlanta", 33.75, -84.39, 7800], ["Chicago", 41.88, -87.63, 7100], ["Phoenix", 33.45, -112.07, 5200], ["Seattle", 47.61, -122.33, 3900], ["Newark", 40.74, -74.17, 6400], ["Denver", 39.74, -104.99, 2900], ["Miami", 25.76, -80.19, 3600], ["Anchorage", 61.22, -149.9, 800], ["Honolulu", 21.31, -157.86, 1100]];

const meta = {
  title: "MapChart",
  component: MapChart,
  tags: ["autodocs"],
  argTypes: argTypesFor("MapChart"),
  args: { places: Object.entries(sales).map(([place, value]) => ({ place, value })), label: "Sales", format: { currency: "USD" }, "aria-label": "Sales by state, last 30 days" },
  parameters: { theme: "both", docs: { description: { component: `Where it happens: one color, deeper where there is more, or a dot for each place. To compare sizes exactly, put a BarList beside it. ${classNameAllow("MapChart")}` } } },
} satisfies Meta<typeof MapChart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Selected: Story = { args: { selected: "Texas", onSelect: () => {} } };
/** Each warehouse by latitude and longitude. The area of a dot is its value. */
export const Spots: Story = { args: { spots: cities.map(([name, lat, lon, value]) => ({ name, lat, lon, value })), label: "Parcels", format: "number", "aria-label": "Parcels by warehouse" } };
export const World: Story = { args: { area: "world", places: [["US", 920], ["Germany", 410], ["GB", 380], ["France", 290], ["Japan", 260], ["Brazil", 180], ["IN", 170], ["Australia", 150], ["CA", 140], ["Mexico", 90], ["ZA", 40], ["Singapore", 35]].map(([place, value]) => ({ place: String(place), value: Number(value) })), label: "Orders", format: "number", "aria-label": "Orders by country" } };
export const Empty: Story = { args: { places: [] } };
