/**
 * Invented numbers, so the report is whole before your own data is connected. They end yesterday, whenever that is.
 * Delete this file once `load` in data.ts reads your own.
 */
import type { Row } from "./data";

/** The same numbers on every load: mulberry32, with a fixed seed. */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAYS = 400;
const DAY = 86_400_000;

interface Campaign {
  campaign: string;
  channel: string;
  /** Spend on an ordinary day. */
  spend: number;
  costPerClick: number;
  clicksPerView: number;
  salesPerClick: number;
  orderValue: number;
  /** How much the spend grows over the whole time: 0.5 is half as much again. */
  growth: number;
}

const CAMPAIGNS: Campaign[] = [
  { campaign: "Brand search", channel: "Paid search", spend: 90, costPerClick: 0.6, clicksPerView: 0.11, salesPerClick: 0.052, orderValue: 104, growth: 0.2 },
  { campaign: "Tents and shelters", channel: "Paid search", spend: 240, costPerClick: 1.4, clicksPerView: 0.041, salesPerClick: 0.024, orderValue: 212, growth: 0.5 },
  { campaign: "Trail footwear", channel: "Paid search", spend: 180, costPerClick: 1.1, clicksPerView: 0.038, salesPerClick: 0.027, orderValue: 128, growth: 0.3 },
  { campaign: "Season lookbook", channel: "Paid social", spend: 210, costPerClick: 0.9, clicksPerView: 0.014, salesPerClick: 0.013, orderValue: 118, growth: 0.1 },
  { campaign: "Cart reminders", channel: "Paid social", spend: 70, costPerClick: 0.7, clicksPerView: 0.021, salesPerClick: 0.041, orderValue: 109, growth: 0.4 },
  { campaign: "Field stories", channel: "Video", spend: 160, costPerClick: 1.2, clicksPerView: 0.006, salesPerClick: 0.011, orderValue: 133, growth: 0.9 },
  { campaign: "Weekly letter", channel: "Email", spend: 22, costPerClick: 0.12, clicksPerView: 0.034, salesPerClick: 0.016, orderValue: 96, growth: 0.3 },
];

export function sampleRows(today = new Date()): Row[] {
  const next = random(4127);
  const wobble = (by: number): number => 1 + (next() - 0.5) * 2 * by;
  const midnight = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Array.from({ length: DAYS }, (_, i) => i).flatMap((i) => {
    const day = new Date(midnight - (DAYS - i) * DAY);
    const weekend = [0, 6].includes(day.getUTCDay()) ? 1.25 : 1;
    const wave = 1 + 0.12 * Math.sin(i / 19);
    return CAMPAIGNS.map((c): Row => {
      const spend = c.spend * (1 + (c.growth * i) / DAYS) * wobble(0.14);
      const clicks = Math.round((spend / c.costPerClick) * wobble(0.12));
      const conversions = Math.round(clicks * c.salesPerClick * weekend * wave * wobble(0.3));
      return {
        date: day.toISOString().slice(0, 10),
        channel: c.channel,
        campaign: c.campaign,
        spend: Math.round(spend * 100) / 100,
        impressions: Math.round((clicks / c.clicksPerView) * wobble(0.1)),
        clicks,
        conversions,
        revenue: Math.round(conversions * c.orderValue * wobble(0.12) * 100) / 100,
      };
    });
  });
}
