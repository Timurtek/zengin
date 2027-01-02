import type { Grain } from "./types.js";

/** Cells that mean "nothing recorded" in a column of numbers or dates. In a column of words, NA may be Namibia. */
export const isMissing = (s: string): boolean => /^(|-|–|—|n\/?a|nan|null|none|nil|undefined|#n\/a|\.|\?)$/i.test(s);
export const isSheetError = (s: string): boolean => /^#(div\/0!|ref!|value!|name\?|num!|null!|error!)$/i.test(s);

const SYMBOLS: Record<string, string> = { US$: "USD", A$: "AUD", AU$: "AUD", C$: "CAD", CA$: "CAD", NZ$: "NZD", HK$: "HKD", S$: "SGD", R$: "BRL", MX$: "MXN", $: "USD", "€": "EUR", "£": "GBP", "¥": "JPY", "₹": "INR", "₩": "KRW", "₺": "TRY", "₽": "RUB", "₪": "ILS", "₫": "VND", "฿": "THB", "₱": "PHP", "₦": "NGN", "₴": "UAH", zł: "PLN", kr: "SEK" };
const CODES = new Set("USD EUR GBP JPY CNY INR CAD AUD NZD CHF SEK NOK DKK PLN CZK HUF RON TRY RUB UAH ILS AED SAR QAR KWD EGP ZAR NGN KES BRL MXN ARS CLP COP PEN KRW TWD HKD SGD MYR THB IDR PHP VND PKR BDT AZN GEL KZT".split(" "));
export const isCurrency = (s: string): boolean => CODES.has(s);

export type Decimal = "." | ",";
export interface Num {
  value: number;
  decimals: number;
  /** "", "%" or a currency code. */
  unit: string;
  /** A bare $, which several countries use. */
  dollar?: boolean;
}

const SYMBOL = Object.keys(SYMBOLS).sort((a, b) => b.length - a.length).map((s) => s.replace(/\$/g, "\\$")).join("|");
const AFFIX = new RegExp(`^(${SYMBOL}|[A-Z]{3}(?![A-Z]))\\s*|\\s*(${SYMBOL}|[A-Z]{3})$`, "g");

/** The number in a cell with its unit, or null when the cell is not wholly a number. */
export function parseNumber(cell: string, decimal: Decimal = "."): Num | null {
  let s = cell.replace(/[\u2212\u2012\u2013]/g, "-").replace(/[\u00a0\u202f\u2009]/g, " ").trim();
  let sign = 1;
  if (/^\(.*\)$/.test(s)) {
    sign = -1;
    s = s.slice(1, -1).trim();
  }
  const strip = (): void => {
    if (/^-/.test(s)) {
      sign = -sign;
      s = s.slice(1).trim();
    } else if (/^\+/.test(s)) s = s.slice(1).trim();
  };
  strip();
  let unit = "";
  let dollar = false;
  let bad = false;
  s = s.replace(AFFIX, (_, a?: string, b?: string) => {
    const mark = (a ?? b)!;
    const code = SYMBOLS[mark] ?? (CODES.has(mark) ? mark : undefined);
    if (!code || (unit && unit !== code && mark !== "$")) bad = true;
    else if (!unit || unit === "USD") unit = code;
    if (mark === "$") dollar = !dollar;
    return "";
  });
  if (bad) return null;
  strip();
  if (/-$/.test(s)) {
    sign = -sign;
    s = s.slice(0, -1).trim();
  }
  if (/%$/.test(s)) {
    if (unit) return null;
    unit = "%";
    s = s.slice(0, -1).trim();
  }
  let times = 1;
  const big = /^(.*\d)\s*([kKMB])$/.exec(s);
  if (big) {
    times = { k: 1e3, K: 1e3, M: 1e6, B: 1e9 }[big[2]!]!;
    s = big[1]!;
  }
  if (/^\d+(\.\d+)?[eE][+-]?\d+$/.test(s)) return { value: sign * Number(s), decimals: 0, unit };
  const [group, point] = decimal === "." ? [",", "\\."] : ["\\.", ","];
  const whole = `(?:\\d+|\\d{1,3}(?:${group}\\d{3})+|\\d{1,3}(?:[ '’]\\d{3})+|\\d{1,2}(?:${group}\\d{2})+${group}\\d{3})`;
  const m = new RegExp(`^(${whole})?(?:${point}(\\d*))?$`).exec(s);
  if (!m || (!m[1] && !m[2])) return null;
  const digits = `${(m[1] ?? "0").replace(/\D/g, "")}.${m[2] || "0"}`;
  const decimals = m[2]?.length ?? 0;
  // Written out and read back, so 5.2% is 0.052 and not 0.052000000000000005.
  const value = unit === "%" ? Number(`${digits}e-2`) : Number(digits) * times;
  return { value: sign * value || 0, decimals: unit === "%" ? decimals + 2 : times > 1 ? 0 : decimals, unit, ...(dollar && unit === "USD" ? { dollar } : {}) };
}

/** Which character the numbers use for decimals, where a cell settles it: 1.234,56 or 1,234.56 or 0.5. */
export function decimalEvidence(cell: string): Decimal | null {
  const s = cell.replace(/[^\d.,]/g, "");
  const [dot, comma] = [s.lastIndexOf("."), s.lastIndexOf(",")];
  if (dot < 0 && comma < 0) return null;
  if (dot >= 0 && comma >= 0) return dot > comma ? "." : ",";
  const mark: Decimal = dot >= 0 ? "." : ",";
  const parts = s.split(mark);
  if (parts.length > 2) return mark === "." ? "," : ".";
  return parts[1]!.length === 3 && !/^0?$/.test(parts[0]!) && parts[0]!.length <= 3 ? null : mark;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const nameIndex = (list: string[], s: string): number => {
  const w = s.toLowerCase().replace(/\.$/, "");
  return w.length < 3 ? -1 : list.findIndex((n) => n === w || n.slice(0, 3) === w || (w === "sept" && n === "september") || (w.length > 3 && w.length < 6 && n.startsWith(w)));
};
export const monthIndex = (s: string): number => nameIndex(MONTHS, s);
export const weekdayIndex = (s: string): number => nameIndex(DAYS, s);

const pad = (n: number): string => String(n).padStart(2, "0");
export function isoDay(y: number, m: number, d: number): string | null {
  if (y < 100) y += y < 30 ? 2000 : 1900; // Where spreadsheets draw the line.
  if (y < 1000 || y > 2999) return null;
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
}

export interface Day {
  day: string;
  grain: Grain;
  /** Milliseconds, when the cell names an exact moment rather than a calendar day. */
  instant?: number;
}

const TIME = /[ T,]+(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*([AaPp]\.?[Mm]\.?)?\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2})?$/;

/** Slashed dates need to be told which number is the month; `slashed` says what a cell allows. */
export function slashed(cell: string): { first: number; second: number; dots: boolean } | null {
  const m = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})$/.exec(cell.replace(TIME, ""));
  return m ? { first: Number(m[1]), second: Number(m[3]), dots: m[2] === "." } : null;
}

export function parseDay(cell: string, order: "month-first" | "day-first" = "month-first"): Day | null {
  const time = TIME.exec(cell);
  const s = time ? cell.slice(0, time.index) : cell;
  const day = (d: string | null): Day | null => {
    if (!d) return null;
    if (!time) return { day: d, grain: "day" };
    const [hour, minute, zone] = [(Number(time[1]) % (time[4] ? 12 : 24)) + (/^p/i.test(time[4] ?? "") ? 12 : 0), Number(time[2]), time[5]];
    if (Number(time[1]) > 24 || minute > 59) return null;
    if (!zone) return { day: d, grain: "day" };
    const offset = /^[+-]/.test(zone) ? (zone[0] === "-" ? -1 : 1) * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(-2))) : 0;
    return { day: d, grain: "day", instant: Date.parse(`${d}T00:00:00Z`) + ((hour * 60 + minute - offset) * 60 + Number(time[3] ?? 0)) * 1000 };
  };
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) return day(isoDay(+m[1]!, +m[2]!, +m[3]!));
  const sl = slashed(s);
  if (sl) {
    const year = Number(/(\d+)$/.exec(s)![1]);
    return day(order === "month-first" ? isoDay(year, sl.first, sl.second) : isoDay(year, sl.second, sl.first));
  }
  const word = s.replace(/^(mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?|sun)(day)?,?\s+/i, "");
  if ((m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(word))) return day(monthIndex(m[1]!) < 0 ? null : isoDay(+m[3]!, monthIndex(m[1]!) + 1, +m[2]!));
  if ((m = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(\d{4}|\d{2})$/.exec(word))) return day(monthIndex(m[2]!) < 0 ? null : isoDay(+m[3]!, monthIndex(m[2]!) + 1, +m[1]!));
  if (time) return null;
  const month = (y: number, mo: number, grain: Grain = "month"): Day | null => {
    const d = mo >= 1 && mo <= 12 ? isoDay(y, mo, 1) : null;
    return d ? { day: d, grain } : null;
  };
  if ((m = /^(\d{4})[-/](\d{1,2})$/.exec(s))) return month(+m[1]!, +m[2]!);
  if ((m = /^(\d{1,2})\/(\d{4})$/.exec(s))) return month(+m[2]!, +m[1]!);
  if ((m = /^([A-Za-z]{3,9})\.?[\s,'-]+(\d{4}|\d{2})$/.exec(s))) return monthIndex(m[1]!) < 0 ? null : month(+m[2]!, monthIndex(m[1]!) + 1);
  if ((m = /^(\d{4})[\s-]*Q([1-4])$/i.exec(s))) return month(+m[1]!, +m[2]! * 3 - 2, "quarter");
  if ((m = /^Q([1-4])[\s-]*(\d{4})$/i.exec(s))) return month(+m[2]!, +m[1]! * 3 - 2, "quarter");
  return null;
}

/** The calendar day of a moment in a time zone. Cached by quarter hour, the finest step any zone is offset by. */
export function dayInZone(zone: string): (instant: number) => string {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
  const seen = new Map<number, string>();
  return (instant) => {
    const key = Math.floor(instant / 900_000);
    let day = seen.get(key);
    if (!day) {
      const p = Object.fromEntries(f.formatToParts(instant).map((x) => [x.type, x.value]));
      seen.set(key, (day = `${p["year"]}-${p["month"]}-${p["day"]}`));
    }
    return day;
  };
}
