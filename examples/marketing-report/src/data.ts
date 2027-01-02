/**
 * What the report shows, and where its numbers come from. To connect your own, change `load`: return one row per day
 * and campaign, from your server, a warehouse or an export. Then set SAMPLE to false.
 */
import type { BoardSpec } from "@zenginui/data";
import { sampleRows } from "./sample";

export interface Row extends Record<string, unknown> {
  /** "2026-12-30" */
  date: string;
  channel: string;
  campaign: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  revenue: number;
}

export const SAMPLE = true;
export const SOURCE = "the sample data";
export const COLUMNS = ["date", "channel", "campaign", "spend", "clicks", "conversions", "revenue"];

export async function load(): Promise<Row[]> {
  // const res = await fetch("/api/marketing");
  // if (!res.ok) throw new Error(res.statusText);
  // return res.json();
  return sampleRows();
}

export const CLIENT = "Larkfield Outdoor";
export const AGENCY = "Harbor & Pine";

/** What the columns mean and which views to draw. A ratio is worked out from its two totals, never averaged. */
export const spec: BoardSpec = {
  fields: {
    spend: { kind: "money", currency: "USD", label: "Spend" },
    revenue: { kind: "money", currency: "USD", label: "Revenue" },
    conversions: { kind: "count", label: "Sales" },
    return_on_spend: { kind: "ratio", of: ["revenue", "spend"], label: "Revenue per $1", currency: "USD" },
    cost_per_sale: { kind: "ratio", of: ["spend", "conversions"], label: "Cost per sale", currency: "USD" },
  },
  range: "last-30-days",
  compare: "previous-period",
  views: [
    { chart: "stat", measure: "revenue" },
    { chart: "stat", measure: "spend" },
    { chart: "stat", measure: "return_on_spend" },
    { chart: "stat", measure: "cost_per_sale" },
    { chart: "area", measure: "revenue", by: "date" },
    { chart: "bar", measure: "revenue", by: "campaign" },
    { chart: "table", measure: "revenue", by: "channel" },
    { chart: "area", measure: "spend", by: "date", split: "channel", stacked: true, title: "Spend by channel" },
    { chart: "donut", measure: "conversions", by: "channel", title: "Share of sales" },
  ],
};

export const LOWER_IS_BETTER = ["cost_per_sale"];

/** What a person adds to the numbers. Keep it short, and say what happens next. */
export const NOTES: { title: string; points: string[] }[] = [
  { title: "What we did", points: ["Put more behind tents and shelters, ahead of the season.", "Cut two lookbook ads that people scrolled past.", "Moved the weekly letter to Thursday mornings."] },
  { title: "What comes next", points: ["Test a shorter cut of the field stories video.", "Split trail footwear into its own budget.", "Agree the spring offer with the shop team."] },
];
