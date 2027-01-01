import type { Grain } from "./types.js";

const DAY = 86_400_000;
export const GRAINS: Grain[] = ["day", "week", "month", "quarter", "year"];
const at = (day: string): number => Date.parse(`${day}T00:00:00Z`);
const iso = (t: number): string => new Date(t).toISOString().slice(0, 10);

export const addDays = (day: string, n: number): string => iso(at(day) + n * DAY);
export const daysBetween = (a: string, b: string): number => Math.round((at(b) - at(a)) / DAY);
export const weekday = (day: string): number => new Date(at(day)).getUTCDay();

/** The first day of the period a day falls in. Weeks start on Monday unless the data's own do not. */
export function startOf(day: string, grain: Grain, weekStart = 1): string {
  if (grain === "day") return day;
  if (grain === "week") return addDays(day, -((weekday(day) - weekStart + 7) % 7));
  const [y, m] = [day.slice(0, 4), Number(day.slice(5, 7))];
  if (grain === "year") return `${y}-01-01`;
  return `${y}-${String(grain === "month" ? m : Math.floor((m - 1) / 3) * 3 + 1).padStart(2, "0")}-01`;
}

export function next(start: string, grain: Grain): string {
  if (grain === "day") return addDays(start, 1);
  if (grain === "week") return addDays(start, 7);
  const months = grain === "month" ? 1 : grain === "quarter" ? 3 : 12;
  return iso(Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1 + months, 1));
}

/** Every period from one to the other, both included. */
export function periods(from: string, to: string, grain: Grain): string[] {
  const out: string[] = [];
  for (let p = from; p <= to; p = next(p, grain)) out.push(p);
  return out;
}

const text = (day: string, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o }).format(at(day));
export function periodLabel(start: string, grain: Grain): string {
  if (grain === "year") return start.slice(0, 4);
  if (grain === "quarter") return `Q${Math.floor((Number(start.slice(5, 7)) - 1) / 3) + 1} ${start.slice(0, 4)}`;
  if (grain === "month") return text(start, { month: "short", year: "numeric" });
  return text(start, { month: "short", day: "numeric", year: "numeric" });
}
