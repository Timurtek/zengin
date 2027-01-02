/**
 * What the board shows, and where its numbers come from. To connect your own, change `load`: return one row per day,
 * plan and region, from your server, your billing system or an export. Then set SAMPLE to false.
 */
import type { BoardSpec } from "@zenginui/data";
import { sampleRows } from "./sample";

export interface Row extends Record<string, unknown> {
  /** "2026-12-30" */
  date: string;
  plan: string;
  region: string;
  /** Monthly recurring revenue at the end of that day. */
  mrr: number;
  /** Paying customers at the end of that day. */
  customers: number;
  /** Trials that ended that day. */
  trials: number;
  /** Of those trials, how many pay now. */
  new_customers: number;
  new_mrr: number;
  churned_mrr: number;
}

export const SAMPLE = true;
export const SOURCE = "the sample data";
export const COLUMNS = ["date", "plan", "region", "mrr", "customers", "trials", "new_customers", "new_mrr", "churned_mrr"];

export async function load(): Promise<Row[]> {
  // const res = await fetch("/api/metrics");
  // if (!res.ok) throw new Error(res.statusText);
  // return res.json();
  return sampleRows();
}

export const COMPANY = "Fernhill";

/**
 * What the columns mean and which views to draw. A snapshot is a level, like a balance: it adds up across plans, and
 * over time the board takes the last day instead of adding January to February.
 */
export const spec: BoardSpec = {
  fields: {
    mrr: { kind: "money", currency: "USD", role: "snapshot", label: "MRR" },
    customers: { kind: "count", role: "snapshot", label: "Customers" },
    trials: { kind: "count", label: "Trials" },
    new_customers: { kind: "count", label: "New customers" },
    new_mrr: { kind: "money", currency: "USD", label: "New MRR" },
    churned_mrr: { kind: "money", currency: "USD", label: "Churned MRR" },
    trials_to_paid: { kind: "ratio", of: ["new_customers", "trials"], label: "Trials that pay" },
  },
  range: "last-90-days",
  compare: "previous-period",
  views: [
    { chart: "stat", measure: "mrr" },
    { chart: "stat", measure: "customers" },
    { chart: "stat", measure: "churned_mrr" },
    { chart: "stat", measure: "trials_to_paid" },
    { chart: "line", measure: "mrr", by: "date" },
    { chart: "combo", measure: "new_mrr", against: "churned_mrr", by: "date", grain: "week", title: "MRR won and lost" },
    { chart: "table", measure: "mrr", by: "plan" },
    { chart: "area", measure: "mrr", by: "date", split: "plan", stacked: true, title: "MRR by plan over time" },
    { chart: "bar", measure: "mrr", by: "region" },
  ],
};

export const LOWER_IS_BETTER = ["churned_mrr"];
