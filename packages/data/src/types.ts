/** What a column is. `ratio` is worked out from two other columns and never averaged. */
export type Kind = "date" | "money" | "count" | "number" | "rate" | "ratio" | "category" | "id" | "text";

/**
 * How a column may be combined. `additive`: sums mean something. `snapshot`: adds up across groups, never over time
 * (a balance, a headcount). `average`: a rate, a price, a score. `none`: an id or words.
 */
export type Role = "additive" | "snapshot" | "average" | "none";

export type Grain = "day" | "week" | "month" | "quarter" | "year";

/** Plain data, the same shape the chart components take. */
export type ValueFormat = "number" | "percent" | { currency: string };

/** What a person or an agent may declare about a column. A declaration always wins over a guess. */
export interface FieldSpec {
  kind?: Kind;
  role?: Role;
  label?: string;
  /** ISO code: "USD". */
  currency?: string;
  /** For timestamps: the zone whose calendar days count, "America/Chicago". */
  timeZone?: string;
  /** How to read 01/02/2024. */
  dateOrder?: "month-first" | "day-first";
  /** For a ratio: the two columns it is the quotient of, ["revenue", "orders"]. */
  of?: [string, string];
}

export interface Notice {
  code: string;
  level: "info" | "warn";
  message: string;
  column?: string;
  fix?: string;
  /** Line numbers in the source, the header being line 1. At most five. */
  lines?: number[];
}

export interface Problem {
  code: string;
  level: "error" | "warn";
  message: string;
  fix?: string;
  /** Where in the spec: "views[0].agg". */
  path?: string;
}

export interface Field {
  name: string;
  label: string;
  kind: Kind;
  role: Role;
  /** One per row: a number, a day as "2026-12-04", words, or null where nothing was recorded. */
  values: (number | string | null)[];
  format: ValueFormat;
  /** Most decimals seen, so a sum is not shown with digits no row had. */
  decimals: number;
  distinct: number;
  /** Dates: the finest period the column tells apart. */
  grain?: Grain;
  /** Weekly dates: the weekday a period starts on, 0 for Sunday. */
  weekStart?: number;
  /** Words with an order of their own: months, weekdays. */
  order?: string[];
  /** The column that says which currency each row is in. */
  currencyField?: string;
  of?: [string, string];
  /** What the quotient is multiplied by: 100 for a rate stored as 5.2. */
  scale?: number;
}

export interface Table {
  fields: Field[];
  size: number;
  /** Each row's line in the source. */
  lines: number[];
  notices: Notice[];
}

/** The table, or the spec, cannot be used at all. */
export class DataError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly fix?: string,
  ) {
    super(message);
    this.name = "DataError";
  }
}
