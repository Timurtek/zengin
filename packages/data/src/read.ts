import { areaOf } from "./places.js";
import { dayInZone, decimalEvidence, isCurrency, isMissing, isoDay, isSheetError, monthIndex, parseDay, parseNumber, slashed, weekdayIndex, type Day, type Decimal, type Num } from "./cells.js";
import { fromRows, parseCsv, type Raw } from "./csv.js";
import { add, round } from "./sum.js";
import { daysBetween, GRAINS, weekday } from "./time.js";
import { DataError, type Field, type FieldSpec, type Grain, type Kind, type Notice, type Role, type Table, type ValueFormat } from "./types.js";

/** Lower-case words of a column name: "orderID" and "Order ID" are both order, id. */
export const words = (name: string): string[] => name.replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase().split(/[^\p{L}\p{N}%$€£]+/u).filter(Boolean);
const list = (s: string): Set<string> => new Set(s.split(" "));

const ID = list("id ids uuid guid key zip zipcode postcode postal isbn sku ssn ein vat fips iban phone fax mobile ref reference invoice barcode upc ean gtin plu asin fnsku dpci tcin bbl hash token code");
const MONEY = list("revenue sales amount cost costs spend spent price profit income expense expenses fee fees tax budget gross net gmv mrr arr aov cpc cpm cpa arpu balance refund refunds discount payment payments paid salary");
/** Rates whatever else the name says: "Total Return on Advertising Spend (ROAS)" is not a total. */
const RATE = list("rate ratio percent percentage pct % ctr cvr cpc cpm cpa roas acos tacos roi aov");
/** Places on a map. Never added up, and never worth a tile. */
const PLACE = list("lat latitude lon lng longitude coordinate coordinates");
const AVERAGE = list("rate ratio percent percentage pct % price avg average mean median score rating cpc cpm cpa ctr cvr roas roi aov arpu age temperature temp speed share index nps csat margin duration latency per min max seconds secs ms wind humidity wos doh instock");
const SNAPSHOT = list("balance mrr arr inventory stock headcount subscribers followers employees population outstanding backlog open seats onhand available");
/** What moved a level: "churned_mrr" and "new subscribers" happened on a day, and those do add up. */
const MOVED = list("new churn churned lost gained won added removed expansion contraction upgrade upgraded downgrade downgraded reactivated reactivation cancelled canceled received shipped sold receipts");
const ADDITIVE = list("revenue sales amount cost costs spend spent orders order units quantity qty count counts clicks impressions visits sessions views pageviews conversions signups profit tax discount total hours minutes income expense expenses refunds refund fee fees leads downloads installs purchases budget gross net sold tickets calls gmv paid payments payment trips sum donations subtotal receipts shipments shipped received returns transfers picks picked packed lines cases pallets damaged passengers incidents accidents fatalities votes precipitation rainfall generation");
const NOT_MONEY = list("percent percentage pct % rate ratio share rating units inventory warehouse stock generation energy roas acos roi");
const YEAR = list("year yr fy years");
const DATEISH = list("date day time timestamp at on created updated week month datetime when period dt");

const any = (ws: string[], set: Set<string>): boolean => ws.some((w) => set.has(w));
const firstLines = (raw: Raw, rows: number[]): number[] => rows.slice(0, 5).map((r) => raw.lines[r]!);
const quote = (s: string): string => `"${s.length > 24 ? `${s.slice(0, 23)}…` : s}"`;
const SAMPLE_LABEL = (n: number, of: number): string => `${n} of ${of}`;

/** What a number may do, from its name. Null when the name does not say. */
function roleOf(ws: string[]): Role | null {
  const last = ws[ws.length - 1] ?? "";
  if (any(ws, RATE) || any(ws, PLACE)) return "average";
  // "Unit Retail" is a price, "Weeks of Supply" a cover, "processing time" a duration.
  if (ws[0] === "unit" && /^(retail|cost|price|value)$/.test(last)) return "average";
  if (/^(weeks|days|months)$/.test(ws[0] ?? "") && any(ws, list("supply cover inventory hand stock"))) return "average";
  if (last === "time") return "average";
  if (ws[0] === "total" || ws[0] === "sum" || last === "total") return "additive";
  if (any(ws, AVERAGE)) return "average";
  // A statement's "new balance" is still a balance.
  if (any(ws, SNAPSHOT) || (ws.includes("on") && ws.includes("hand"))) return any(ws, MOVED) && !ws.includes("balance") ? "additive" : "snapshot";
  return any(ws, ADDITIVE) ? "additive" : null;
}

const TOTAL = /^(grand |sub-?|running )?totals?\b|\b(sub-?)?totals?:?$|^(overall|sum)$/i;

/** Rows that repeat the sum of other rows. Left out only when the numbers agree with the label. */
function dropTotals(raw: Raw, decimal: Decimal): void {
  const nums = raw.columns.map((_, c) => {
    const cells = raw.rows.map((r) => r[c]!);
    const filled = cells.filter((s) => !isMissing(s));
    const parsed = cells.map((s) => parseNumber(s, decimal)?.value ?? null);
    return filled.length && parsed.filter((v) => v !== null).length >= filled.length * 0.6 ? parsed : null;
  });
  const numeric = nums.flatMap((v, c) => (v ? [c] : []));
  const wordy = raw.columns.map((_, c) => c).filter((c) => !nums[c]);
  if (!numeric.length || !wordy.length) return;
  const labelled = raw.rows.map((r) => wordy.find((c) => TOTAL.test(r[c]!)) ?? -1);
  const blank = raw.rows.map((r) => wordy.every((c) => isMissing(r[c]!)));
  const suspects = raw.rows.flatMap((_, i) => (labelled[i]! >= 0 || blank[i] ? [i] : []));
  if (!suspects.length || suspects.length > raw.rows.length / 2) return;
  const parts = raw.rows.flatMap((_, i) => (labelled[i]! < 0 && !blank[i] ? [i] : []));
  const agrees = (row: number, of: number[]): boolean =>
    of.length > 1 &&
    numeric.some((c) => {
      const mine = nums[c]![row];
      const sum = add(of.map((i) => nums[c]![i] ?? 0));
      return mine != null && mine !== 0 && Math.abs(mine - sum) <= 0.006 * Math.sqrt(of.length) + Math.abs(sum) * 1e-9;
    });
  const out: number[] = [];
  const doubtful: number[] = [];
  for (const row of suspects) {
    const c = labelled[row]!;
    const name = c >= 0 ? raw.rows[row]![c]!.replace(/\b(sub-?)?totals?:?\b|:/gi, "").trim().toLowerCase() : "";
    // "East total" sums the rows that say East somewhere; its own row may also repeat the group in another column.
    const group = name && name !== "grand" && name !== "running" ? parts.filter((i) => wordy.some((w) => raw.rows[i]![w]!.toLowerCase() === name)) : [];
    const sharing = c >= 0 ? wordy.filter((w) => w !== c && !isMissing(raw.rows[row]![w]!)) : [];
    const shared = sharing.length ? parts.filter((i) => sharing.every((w) => raw.rows[i]![w] === raw.rows[row]![w])) : [];
    if (agrees(row, parts) || agrees(row, group) || agrees(row, shared)) out.push(row);
    else if (c >= 0) doubtful.push(row);
  }
  if (out.length) raw.notices.push({ code: "total-rows", level: "info", message: `Left out ${out.length} total row${out.length > 1 ? "s" : ""}: ${out.length > 1 ? "they repeat" : "it repeats"} the sum of the rows above.`, lines: firstLines(raw, out) });
  if (doubtful.length) raw.notices.push({ code: "total-row-kept", level: "warn", message: `${doubtful.length} row${doubtful.length > 1 ? "s are" : " is"} labelled as a total but does not equal the sum of the others, so it is counted like any row.`, fix: "Delete the row if it is a total.", lines: firstLines(raw, doubtful) });
  const gone = new Set(out);
  raw.lines = raw.lines.filter((_, i) => !gone.has(i));
  raw.rows = raw.rows.filter((_, i) => !gone.has(i));
}

/** A column per month or year becomes a row per month or year. */
function unpivot(raw: Raw, decimal: Decimal): void {
  const isPeriod = (h: string): boolean => /^(19|20)\d\d$/.test(h) || monthIndex(h) >= 0 || parseDay(h) !== null;
  const wide = raw.columns.flatMap((h, c) => (isPeriod(h) && raw.rows.every((r) => isMissing(r[c]!) || parseNumber(r[c]!, decimal)) ? [c] : []));
  if (wide.length < 3) return;
  const rest = raw.columns.map((_, c) => c).filter((c) => !wide.includes(c));
  // A number beside the periods, usually their total, would be counted once for every period.
  const keep = rest.filter((c) => !raw.rows.every((r) => isMissing(r[c]!) || parseNumber(r[c]!, decimal)) || any(words(raw.columns[c]!), ID));
  const free = (name: string): string => (keep.some((c) => raw.columns[c] === name) ? `${name} 2` : name);
  const dropped = rest.filter((c) => !keep.includes(c)).map((c) => raw.columns[c]!);
  const years = wide.every((c) => /^\d{4}$/.test(raw.columns[c]!));
  raw.notices.push({ code: "unpivoted", level: "info", message: `The ${wide.length} columns ${quote(raw.columns[wide[0]!]!)} to ${quote(raw.columns[wide[wide.length - 1]!]!)} are periods, so each became a row, in "${years ? "year" : "period"}" and "value".${dropped.length ? ` Left out ${dropped.map(quote).join(", ")}, which would repeat in every one.` : ""}` });
  raw.lines = raw.rows.flatMap((_, i) => wide.map(() => raw.lines[i]!));
  raw.rows = raw.rows.flatMap((r) => wide.map((c) => [...keep.map((k) => r[k]!), raw.columns[c]!, r[c]!]));
  raw.columns = [...keep.map((c) => raw.columns[c]!), free(years ? "year" : "period"), free("value")];
}

export interface ReadOptions {
  fields?: Record<string, FieldSpec>;
}

/** Reads a CSV, or rows already in memory, into typed columns. Whatever it was unsure about is in `notices`. */
export function readTable(input: string | readonly Record<string, unknown>[], options: ReadOptions = {}): Table {
  const raw = typeof input === "string" ? parseCsv(input) : fromRows(input);
  const specs = new Map(Object.entries(options.fields ?? {}));

  const votes = { ".": 0, ",": 0 };
  for (const r of raw.rows) for (const s of r) {
    const e = /\d/.test(s) && /^[^\p{L}]*$/u.test(s.replace(/^[A-Z]{3}\s|\s?[A-Z]{3}$/, "")) && !slashed(s) ? decimalEvidence(s) : null;
    if (e) votes[e]++;
  }
  const usual: Decimal = votes[","] > votes["."] || (votes[","] === votes["."] && raw.delimiter === ";") ? "," : ".";

  dropTotals(raw, usual);
  if (!specs.size || ![...specs.keys()].some((k) => raw.columns.includes(k))) unpivot(raw, usual);
  for (const [name, spec] of specs) checkSpec(name, spec, raw.columns, specs);

  const notices = raw.notices;
  const fields = raw.columns.map((name, c) => inferField(name, raw.rows.map((r) => r[c]!), raw, usual, specs.get(name) ?? {}, notices));
  // "STRSTATE" is one word nobody says aloud.
  for (const f of fields) if (!specs.get(f.name)?.label && /^\w{1,6}state$/i.test(f.name) && !/[a-z][A-Z]|_/.test(f.name) && areaOf(f) === "us-states") f.label = "State";
  linkCurrencies(fields, notices);
  for (const [name, spec] of specs) if (spec.kind === "ratio") declareRatio(name, spec, fields, raw.rows.length);
  findRatios(fields, notices);
  joinYearAndMonth(fields, notices);
  findRepeats(raw, fields, notices);
  return { fields, size: raw.rows.length, lines: raw.lines, notices };
}

const KINDS: Kind[] = ["date", "money", "count", "number", "rate", "ratio", "category", "id", "text"];
const ROLES: Role[] = ["additive", "snapshot", "average", "none"];
function checkSpec(name: string, spec: FieldSpec, columns: string[], specs: Map<string, FieldSpec>): void {
  const at = `fields.${name}`;
  if (typeof spec !== "object" || spec === null) throw new DataError("bad-field", `${at} must be an object, such as { "kind": "money" }.`);
  const unknown = Object.keys(spec).find((k) => !["kind", "role", "label", "currency", "timeZone", "dateOrder", "of"].includes(k));
  if (unknown) throw new DataError("bad-field", `${at} has an unknown setting "${unknown}".`, "Settings: kind, role, label, currency, timeZone, dateOrder, of.");
  if (spec.kind !== undefined && !KINDS.includes(spec.kind)) throw new DataError("bad-field", `${at}.kind is "${String(spec.kind)}".`, `One of: ${KINDS.join(", ")}.`);
  if (spec.role !== undefined && !ROLES.includes(spec.role)) throw new DataError("bad-field", `${at}.role is "${String(spec.role)}".`, `One of: ${ROLES.join(", ")}.`);
  if (spec.label !== undefined && typeof spec.label !== "string") throw new DataError("bad-field", `${at}.label must be text.`);
  if (spec.currency !== undefined && !isCurrency(spec.currency)) throw new DataError("bad-field", `${at}.currency is "${String(spec.currency)}".`, 'Use a three-letter code, such as "USD".');
  if (spec.dateOrder !== undefined && spec.dateOrder !== "month-first" && spec.dateOrder !== "day-first") throw new DataError("bad-field", `${at}.dateOrder must be "month-first" or "day-first".`);
  if (spec.timeZone !== undefined) {
    try {
      dayInZone(spec.timeZone);
    } catch {
      throw new DataError("bad-field", `${at}.timeZone is "${String(spec.timeZone)}", which is not a time zone.`, 'Use a name such as "America/Chicago".');
    }
  }
  if (spec.kind === "ratio") {
    if (!Array.isArray(spec.of) || spec.of.length !== 2) throw new DataError("bad-field", `${at} is a ratio and needs its two columns.`, '"of": ["revenue", "orders"]');
    const missing = spec.of.find((c) => !columns.includes(c) || specs.get(c)?.kind === "ratio");
    if (missing !== undefined) throw new DataError("unknown-column", `${at}.of names "${String(missing)}", which is not a column.`, `Columns: ${columns.join(", ")}.`);
  } else if (!columns.includes(name)) throw new DataError("unknown-column", `fields names "${name}", which is not a column.`, `Columns: ${columns.join(", ")}.`);
}

const label = (name: string): string => {
  const s = name.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_]+/g, " ").trim();
  return s === s.toUpperCase() ? s : s.charAt(0).toUpperCase() + s.slice(1);
};

function inferField(name: string, cells: string[], raw: Raw, usual: Decimal, spec: FieldSpec, notices: Notice[]): Field {
  const ws = words(name);
  const base = { name, label: spec.label ?? label(name), decimals: 0, format: "number" as ValueFormat };
  const filled = cells.flatMap((s, i) => (isMissing(s) || isSheetError(s) ? [] : [i]));
  const distinct = (v: readonly unknown[]): number => new Set(v.filter((x) => x !== null)).size;
  const note = (n: Notice): void => void notices.push({ column: name, ...n });
  const asWords = (kind: "category" | "id" | "text"): Field => {
    const values = cells.map((s) => (s === "" || /^null$/i.test(s) ? null : s));
    return { ...base, kind, role: "none", values, distinct: distinct(values) };
  };

  if (!filled.length) {
    note({ code: "empty-column", level: "info", message: `"${name}" has no values.` });
    return asWords("text");
  }
  const errors = cells.flatMap((s, i) => (isSheetError(s) ? [i] : []));
  if (errors.length) note({ code: "sheet-errors", level: "warn", message: `"${name}" holds ${errors.length} spreadsheet error${errors.length > 1 ? "s" : ""} such as ${cells[errors[0]!]!}; read as empty.`, lines: firstLines(raw, errors) });
  if (spec.kind === "category" || spec.kind === "id" || spec.kind === "text") return asWords(spec.kind);

  const wantsDate = spec.kind === "date";
  const wantsNumber = spec.kind !== undefined && !wantsDate;

  if (!wantsNumber) {
    const d = readDates(name, ws, cells, filled, raw, spec, note);
    if (d) return { ...base, kind: "date", role: "none", ...d, distinct: distinct(d.values) };
    if (wantsDate) throw new DataError("not-a-date", `"${name}" is declared a date and holds ${quote(cells[filled[0]!]!)}.`);
  }

  // Months and weekdays by name carry an order but no year.
  if (!wantsNumber) {
    for (const [index, of] of [[monthIndex, 12], [weekdayIndex, 7]] as const) {
      if (!filled.every((i) => index(cells[i]!) >= 0)) continue;
      const f = asWords("category");
      const order = [...new Set(f.values.filter((v): v is string => v !== null))].sort((a, b) => index(a) - index(b) || (a < b ? -1 : 1));
      if (order.length <= of) return { ...f, order };
    }
  }

  // "202648" in "WM Week" is a week, and each company counts its weeks from a day of its own: in order, but not a date.
  const period = wantsNumber ? null : periodPart(ws, cells, filled);
  if (period) {
    const f = asWords("category");
    return { ...f, order: [...new Set(f.values.filter((v): v is string => v !== null))].sort((a, b) => Number(a) - Number(b)) };
  }

  const evidence = new Set(filled.map((i) => decimalEvidence(cells[i]!)).filter((e) => e !== null));
  const own: Decimal = evidence.size === 1 ? [...evidence][0]! : usual;
  const nums = cells.map((s) => (isMissing(s) || isSheetError(s) ? null : parseNumber(s, own)));
  const good = filled.filter((i) => nums[i]);
  const bad = filled.filter((i) => !nums[i]);
  const isCode = filled.some((i) => /^0\d/.test(cells[i]!) || /^\d{16,}$/.test(cells[i]!));
  const last = ws[ws.length - 1] ?? "";
  const whole = good.every((i) => nums[i]!.decimals === 0 && nums[i]!.unit === "");
  const namedId = ID.has(last) || (ws.length > 1 && whole && /^(no|num|number|nr|nbr|#)$/.test(last)) || (whole && /^(store|item|order|account|acct|cust|customer|emp|route|dept|vendor|invoice)(num|nbr|no)$/.test(last)) || ws.some((w) => /^(zip|zipcode|postcode|postal|phone|uuid|guid|isbn|sku|iban)$/.test(w));

  if (!wantsNumber && (isCode || (namedId && whole) || (ID.has(last) && !good.length))) {
    if (isCode && good.length && !namedId) note({ code: "digits-kept", level: "info", message: `"${name}" is kept as text: its digits would change as numbers, as with a leading zero.` });
    return asWords("id");
  }

  const units = new Set(good.map((i) => nums[i]!.unit));
  const unreadable = !good.length || (bad.length > 0 && !wantsNumber) || units.size > 1;
  if (unreadable) {
    if (wantsNumber && units.size <= 1) throw new DataError("not-a-number", `"${name}" is declared ${spec.kind} and holds ${quote(cells[filled[0]!]!)}.`);
    if (units.size > 1 && good.length >= filled.length * 0.8) {
      const shown = [...units].map((u) => (u === "" ? "no unit" : u)).sort();
      const money = shown.filter(isCurrency).length > 1;
      if (wantsNumber) throw new DataError(money ? "mixed-currency" : "mixed-units", `"${name}" mixes ${shown.join(" and ")}, which cannot share one scale.`, "Put each in its own column.");
      note({ code: money ? "mixed-currency" : "mixed-units", level: "warn", message: `"${name}" mixes ${shown.join(" and ")}, so it is kept as text and cannot be charted.`, fix: money ? "Put the currency in a column of its own, or convert to one currency." : "Write every value the same way." });
    } else if (good.length >= filled.length * 0.8) {
      note({ code: "mostly-numbers", level: "warn", message: `"${name}" is kept as text: ${SAMPLE_LABEL(bad.length, filled.length)} values are not numbers, such as ${quote(cells[bad[0]!]!)}.`, fix: `Correct them, or declare the column: "fields": { "${name}": { "kind": "number" } }. They are then left out.`, lines: firstLines(raw, bad) });
    } else if (filled.filter((i) => parseDay(cells[i]!)).length >= filled.length * 0.8) {
      const off = filled.filter((i) => !parseDay(cells[i]!));
      if (off.length) note({ code: "mostly-dates", level: "warn", message: `"${name}" is kept as text: ${SAMPLE_LABEL(off.length, filled.length)} values are not dates, such as ${quote(cells[off[0]!]!)}.`, fix: "Correct them.", lines: firstLines(raw, off) });
    }
    const f = asWords("category");
    const letters = add(filled.map((i) => cells[i]!.length)) / filled.length;
    return { ...f, kind: f.distinct > 50 && f.distinct > filled.length * 0.5 && letters > 24 ? "text" : "category" };
  }
  if (bad.length) note({ code: "left-out", level: "warn", message: `${SAMPLE_LABEL(bad.length, filled.length)} values in "${name}" are not numbers, such as ${quote(cells[bad[0]!]!)}, and are left out.`, lines: firstLines(raw, bad) });
  if (evidence.size > 1) note({ code: "mixed-decimals", level: "warn", message: `"${name}" writes decimals with both a point and a comma; it was read with a ${own === "." ? "point" : "comma"}.`, fix: "Write every value the same way." });

  const unit = [...units][0]!;
  const values = nums.map((n) => n?.value ?? null);
  const decimals = Math.min(10, good.reduce((m, i) => Math.max(m, nums[i]!.decimals), 0));
  const currency = spec.currency ?? (isCurrency(unit) ? unit : unit === "" && !any(ws, RATE) ? inHeading(ws) : undefined);
  if (!spec.currency && unit === "" && currency === "USD" && ws.includes("$")) note({ code: "dollar-assumed", level: "info", message: `"$" in "${name}" was read as US dollars.`, fix: `If it is another dollar, declare it: "currency": "CAD".` });
  if (!spec.currency && good.some((i) => nums[i]!.dollar)) note({ code: "dollar-assumed", level: "info", message: `"$" in "${name}" was read as US dollars.`, fix: `If it is another dollar, declare it: "currency": "CAD".` });
  const named = unit === "%" ? "average" : roleOf(ws);
  const role = spec.role ?? (spec.kind === "rate" ? "average" : named ?? "additive");
  const kind: Kind = spec.kind ?? (unit === "%" || (role === "average" && !currency && any(ws, AVERAGE) && !any(ws, MONEY)) ? "rate" : currency ? "money" : whole && role !== "average" ? "count" : "number");
  const fraction = values.every((v) => v === null || (v >= -1 && v <= 1)) && decimals > 0;
  const format: ValueFormat = currency ? { currency } : unit === "%" || (kind === "rate" && fraction && ws.some((w) => /^(rate|percent|percentage|pct|%|ctr|cvr|share|margin)$/.test(w))) ? "percent" : "number";
  if (!spec.role && !spec.kind && named === null) note({ code: "role-guess", level: "warn", message: `Nothing in the name "${name}" says whether it can be added up. It is treated as something that can.`, fix: `If it is a rate, a price or a score: "fields": { "${name}": { "role": "average" } }.` });
  return { ...base, kind, role, values, format, decimals, distinct: distinct(values) };
}

/** "Store Sales $", "Revenue (EUR)". */
const inHeading = (ws: string[]): string | undefined => (ws.includes("$") || ws.includes("usd") ? "USD" : ws.includes("€") || ws.includes("eur") ? "EUR" : ws.includes("£") || ws.includes("gbp") ? "GBP" : undefined);

/** A month, a weekday or an hour by number, or a year and week in one: names in an order, and nothing to add up. */
function periodPart(ws: string[], cells: string[], filled: number[]): boolean {
  const at = /^(no|num|number|nr|nbr)$/.test(ws[ws.length - 1] ?? "") ? ws[ws.length - 2] : ws[ws.length - 1];
  const all = (ok: (n: number, s: string) => boolean): boolean => filled.every((i) => /^\d{1,6}$/.test(cells[i]!) && ok(Number(cells[i]), cells[i]!));
  if (/^(week|wk)$/.test(at ?? "") && all((_, s) => /^(19|20)\d\d(0[1-9]|[1-4]\d|5[0-3])$/.test(s))) return true;
  const most = { month: 12, mo: 12, week: 53, wk: 53, quarter: 4, qtr: 4, day: 31, weekday: 7, hour: 24 }[at ?? ""];
  return most !== undefined && all((n) => n <= most);
}

/** A year in one column and a month in another are one date, when the table has no finer one. */
function joinYearAndMonth(fields: Field[], notices: Notice[]): void {
  const at = fields.findIndex((f) => f.kind === "date" && f.grain === "year");
  const month = fields.find((f) => f.order && words(f.name).includes("month") && f.order.every((v) => /^\d{1,2}$/.test(v) || monthIndex(v) >= 0));
  if (at < 0 || !month || fields.some((f) => f.kind === "date" && f.grain !== "year")) return;
  const year = fields[at]!;
  const values = year.values.map((y, i) => {
    const m = month.values[i];
    if (y === null || m == null) return null;
    return `${String(y).slice(0, 4)}-${String(/^\d/.test(String(m)) ? Number(m) : monthIndex(String(m)) + 1).padStart(2, "0")}-01`;
  });
  if (values.some((v) => v?.endsWith("-00-01"))) return;
  const name = ["month", "year_month", "period_month"].find((n) => !fields.some((f) => f.name.toLowerCase() === n))!;
  fields.splice(at, 0, { name, label: "Month", kind: "date", role: "none", values, format: "number", decimals: 0, distinct: new Set(values.filter((v) => v !== null)).size, grain: "month" });
  notices.push({ code: "year-month", level: "info", column: name, message: `"${year.name}" and "${month.name}" together are a date, in "${name}".` });
}

/** The last day of an export taken that morning: its records stop hours before those of the days before it. */
function stopsEarly(cells: string[], values: (string | null)[]): { day: string; at: string } | null {
  const latest = new Map<string, number>();
  cells.forEach((s, i) => {
    const day = values[i];
    const t = /[T ](\d{1,2}):(\d\d)(?::\d\d(?:\.\d+)?)?\s*([ap]m)?$/i.exec(s);
    if (!day || !t) return;
    const hour = t[3] ? (Number(t[1]) % 12) + (/p/i.test(t[3]) ? 12 : 0) : Number(t[1]);
    latest.set(day, Math.max(latest.get(day) ?? 0, hour * 60 + Number(t[2])));
  });
  const ends = [...latest].sort(([a], [b]) => (a < b ? -1 : 1));
  const last = ends.pop();
  // Every other recent day must agree, or a quiet day would pass for an unfinished one.
  const before = ends.slice(-7);
  if (!last || before.length < 3 || !before.every(([, m]) => m - last[1] >= 180)) return null;
  return { day: last[0], at: `${String(Math.floor(last[1] / 60)).padStart(2, "0")}:${String(last[1] % 60).padStart(2, "0")}` };
}

function readDates(name: string, ws: string[], cells: string[], filled: number[], raw: Raw, spec: FieldSpec, note: (n: Notice) => void): Pick<Field, "values" | "grain" | "weekStart"> | null {
  const declared = spec.kind === "date";
  const first = cells[filled[0]!]!;
  let read: (s: string) => Day | null;

  if (/^(19|20)\d\d(0[1-9]|1[0-2])$/.test(first) && (declared || any(ws, list("month period ym yearmonth")))) {
    read = (s) => (/^(19|20)\d\d(0[1-9]|1[0-2])$/.test(s) ? { day: `${s.slice(0, 4)}-${s.slice(4)}-01`, grain: "month" } : null);
  } else if (/^\d{4}$/.test(first) && (declared || any(ws, YEAR))) {
    read = (s) => (/^(1[89]|2[01])\d\d$/.test(s) ? { day: `${s}-01-01`, grain: "year" } : null);
  } else if (/^\d{8}$/.test(first) && (declared || any(ws, DATEISH))) {
    read = (s) => {
      const d = /^(\d{4})(\d\d)(\d\d)$/.exec(s);
      const day = d && isoDay(+d[1]!, +d[2]!, +d[3]!);
      return day ? { day, grain: "day" } : null;
    };
  } else if (/^\d{5}(\.\d+)?$/.test(first) && (declared || any(ws, DATEISH))) {
    read = (s) => (/^[2-7]\d{4}(\.\d+)?$/.test(s) ? { day: new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86_400_000).toISOString().slice(0, 10), grain: "day" } : null);
  } else if (/^1\d{9}(\d{3})?$/.test(first) && (declared || any(ws, DATEISH))) {
    read = (s) => (/^1\d{9}(\d{3})?$/.test(s) ? { day: "", grain: "day", instant: Number(s) * (s.length === 10 ? 1000 : 1) } : null);
  } else {
    const marks = filled.map((i) => slashed(cells[i]!)).filter((m) => m !== null);
    let order: "month-first" | "day-first" = spec.dateOrder ?? "month-first";
    if (marks.length && !spec.dateOrder) {
      const [day, month] = [marks.some((m) => m.first > 12), marks.some((m) => m.second > 12)];
      if (day && month) {
        note({ code: "mixed-dates", level: "warn", message: `"${name}" has dates with the day first and dates with the month first, so it is kept as text.`, fix: "Write every date as 2024-02-01." });
        return null;
      }
      order = day || (!month && marks.every((m) => m.dots)) ? "day-first" : "month-first";
      if (!day && !month && marks.every((m) => !m.dots) && marks.some((m) => m.first !== m.second)) note({ code: "ambiguous-date", level: "warn", message: `"${name}" could have the day or the month first. ${quote(first)} was read month first.`, fix: `If the day comes first: "fields": { "${name}": { "dateOrder": "day-first" } }.` });
    }
    read = (s) => parseDay(s, order);
  }

  const hits = cells.map((s) => (isMissing(s) || isSheetError(s) ? null : read(s)));
  const bad = filled.filter((i) => !hits[i]);
  if (bad.length && (!declared || bad.length === filled.length)) return null;
  if (bad.length) note({ code: "left-out", level: "warn", message: `${SAMPLE_LABEL(bad.length, filled.length)} values in "${name}" are not dates, such as ${quote(cells[bad[0]!]!)}, and are left out.`, lines: firstLines(raw, bad) });
  if (/^\d{5}(\.\d+)?$/.test(first)) note({ code: "serial-dates", level: "info", message: `"${name}" holds spreadsheet day numbers; ${first} was read as ${hits[filled[0]!]!.day}.` });
  const instants = hits.some((h) => h?.instant !== undefined);
  if (instants && !spec.timeZone) note({ code: "no-time-zone", level: "warn", message: `"${name}" holds exact times with no time zone to count days in. Days are counted in UTC, which can move an evening sale to the next day.`, fix: `"fields": { "${name}": { "timeZone": "America/Chicago" } }` });
  const zoned = instants ? dayInZone(spec.timeZone ?? "UTC") : null;
  const values = hits.map((h) => (h ? (h.instant !== undefined ? zoned!(h.instant) : h.day) : null));

  const days = [...new Set(values.filter((v): v is string => v !== null))].sort();
  if (!instants) {
    const stop = stopsEarly(cells, values);
    if (stop) note({ code: "day-unfinished", level: "info", message: `"${name}" stops at ${stop.at} on ${stop.day}, hours before other days end, so that day counts as unfinished and is left out of comparisons.` });
  }
  let grain: Grain = hits.reduce<Grain>((g, h) => (h && GRAINS.indexOf(h.grain) < GRAINS.indexOf(g) ? h.grain : g), "year");
  if (grain === "day" && days.length > 2) {
    if (days.every((d) => d.endsWith("-01-01"))) grain = "year";
    else if (days.every((d) => d.endsWith("-01"))) grain = days.every((d) => /-(01|04|07|10)-/.test(d)) ? "quarter" : "month";
    else if (days.every((d) => daysBetween(days[0]!, d) % 7 === 0)) return { values, grain: "week", weekStart: weekday(days[0]!) };
  }
  return { values, grain };
}

/** A column of currency codes beside an amount says what each row's amount is in. */
function linkCurrencies(fields: Field[], notices: Notice[]): void {
  const codes = fields.filter((f) => f.kind === "category" && f.distinct > 0 && f.values.every((v) => v === null || isCurrency(String(v).toUpperCase())));
  for (const f of fields) {
    if (f.kind === "money" || !["count", "number", "rate"].includes(f.kind) || f.format === "percent" || !any(words(f.name), MONEY) || any(words(f.name), NOT_MONEY)) continue;
    const only = codes.length === 1 ? codes[0]! : null;
    if (only) {
      f.kind = "money";
      f.currencyField = only.name;
      const all = [...new Set(only.values.filter((v) => v !== null))];
      if (all.length === 1) f.format = { currency: String(all[0]).toUpperCase() };
    } else notices.push({ code: "currency-unknown", level: "info", column: f.name, message: `"${f.name}" looks like money, but the table does not say which currency, so it is shown as a plain number.`, fix: `"fields": { "${f.name}": { "kind": "money", "currency": "USD" } }` });
  }
}

const ratioFormat = (a: Field, b: Field): ValueFormat => (typeof a.format === "object" && typeof b.format !== "object" ? a.format : "number");

function declareRatio(name: string, spec: FieldSpec, fields: Field[], size: number): void {
  const [a, b] = spec.of!.map((n) => fields.find((f) => f.name === n)!) as [Field, Field];
  for (const part of [a, b]) if (part.role !== "additive") throw new DataError("bad-field", `fields.${name}.of names "${part.name}", which cannot be added up.`, "Both parts of a ratio must be amounts or counts.");
  const below = typeof a.format === typeof b.format && a.values.every((v, i) => v === null || b.values[i] === null || Math.abs(Number(v)) <= Math.abs(Number(b.values[i])));
  const field: Field = { name, label: spec.label ?? label(name), kind: "ratio", role: "average", values: Array<null>(size).fill(null), format: spec.currency ? { currency: spec.currency } : below ? "percent" : ratioFormat(a, b), decimals: 4, distinct: 0, of: spec.of!, scale: 1 };
  const i = fields.findIndex((f) => f.name === name);
  if (i >= 0) fields[i] = field;
  else fields.push(field);
}

/** A rate whose every row equals one column over another is that quotient, and is computed from the parts from here on. */
function findRatios(fields: Field[], notices: Notice[]): void {
  const parts = fields.filter((f) => f.role === "additive");
  for (const f of fields) {
    if (f.role !== "average" || f.of || f.distinct < 3) continue;
    const slack = 0.5 * 10 ** -f.decimals * 1.001 + 1e-12;
    const fits = (a: Field, b: Field, k: number): boolean => {
      let sharp = 0;
      let n = 0;
      for (let i = 0; i < f.values.length; i++) {
        const [v, x, y] = [f.values[i], a.values[i], b.values[i]] as (number | null)[];
        if (v == null || x == null || !y) continue;
        if (Math.abs(v - (k * x) / y) > slack) return false;
        n++;
        if (slack < Math.abs(v) * 0.05) sharp++;
      }
      return n >= 3 && sharp >= n / 2;
    };
    search: for (const a of parts) for (const b of parts) for (const k of [1, 100]) {
      if (a === b || !fits(a, b, k)) continue;
      f.of = [a.name, b.name];
      f.scale = k;
      if (k === 1 && f.format === "number") f.format = ratioFormat(a, b);
      notices.push({ code: "ratio-found", level: "info", column: f.name, message: `"${f.name}" is ${a.name} ÷ ${b.name} in every row, so totals are worked out from those two and never averaged.` });
      break search;
    }
  }
}

function findRepeats(raw: Raw, fields: Field[], notices: Notice[]): void {
  const ids = fields.filter((f) => f.kind === "id" && f.distinct > raw.rows.length * 0.8);
  if (!ids.length) return;
  const seen = new Set<string>();
  const again = raw.rows.flatMap((r, i) => {
    const key = JSON.stringify(r);
    return seen.size === seen.add(key).size ? [i] : [];
  });
  if (again.length) notices.push({ code: "repeated-rows", level: "warn", message: `${again.length} row${again.length > 1 ? "s repeat" : " repeats"} an earlier row exactly, "${ids[0]!.name}" included, and ${again.length > 1 ? "are" : "is"} counted again.`, fix: "Remove them if the file was joined twice.", lines: firstLines(raw, again) });
}

