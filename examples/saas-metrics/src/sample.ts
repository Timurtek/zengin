/**
 * Invented numbers, so the board is whole before your own data is connected. They end yesterday, whenever that is,
 * and they add up: each day's recurring revenue is the day before's, plus what was won, minus what was lost.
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

const PLANS = [
  { plan: "Starter", price: 29, customers: 900, trials: 13, paid: 0.3, leaves: 0.0017 },
  { plan: "Team", price: 99, customers: 420, trials: 6, paid: 0.27, leaves: 0.001 },
  { plan: "Business", price: 499, customers: 60, trials: 1.1, paid: 0.24, leaves: 0.0006 },
];
const REGIONS = [
  { region: "North America", share: 0.5 },
  { region: "Europe", share: 0.33 },
  { region: "Asia Pacific", share: 0.17 },
];

export function sampleRows(today = new Date()): Row[] {
  const next = random(8831);
  /** A whole number of people, whose average over many days is `mean`. */
  const people = (mean: number): number => {
    let [n, p] = [0, next()];
    for (const floor = Math.exp(-mean); p > floor; n++) p *= next();
    return n;
  };
  const groups = PLANS.flatMap((p) => REGIONS.map((r) => ({ ...p, ...r, now: Math.round(p.customers * r.share) })));
  const midnight = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Array.from({ length: DAYS }, (_, i) => i).flatMap((i) => {
    const day = new Date(midnight - (DAYS - i) * DAY);
    const week = [0, 6].includes(day.getUTCDay()) ? 0.45 : 1.2;
    return groups.map((g): Row => {
      const trials = people(g.trials * g.share * week * (1 + (0.6 * i) / DAYS));
      const won = Array.from({ length: trials }, () => next() < g.paid).filter(Boolean).length;
      const lost = Math.min(g.now, people(g.now * g.leaves));
      g.now += won - lost;
      return {
        date: day.toISOString().slice(0, 10),
        plan: g.plan,
        region: g.region,
        mrr: g.now * g.price,
        customers: g.now,
        trials,
        new_customers: won,
        new_mrr: won * g.price,
        churned_mrr: lost * g.price,
      };
    });
  });
}
