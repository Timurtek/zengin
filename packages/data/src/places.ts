import type { Field, Table } from "./types.js";

export type Area = "us-states" | "world";

const STATES =
  "AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming";
/** Parts of the country that are not on a map of its states. They belong in a column of states all the same. */
const TERRITORIES = "PR Puerto Rico|VI U.S. Virgin Islands|GU Guam|AS American Samoa|MP Northern Mariana Islands";
/** What people write, where it is not the name the browser gives. */
const ALSO =
  "US USA|US U.S.|US U.S.A.|US United States of America|US America|GB UK|GB U.K.|GB Great Britain|GB Britain|GB England|CZ Czech Republic|TR Turkey|KR South Korea|KR Korea|KR Republic of Korea|RU Russian Federation|VN Viet Nam|CI Ivory Coast|CD Democratic Republic of the Congo|CG Congo|MM Burma|SZ Swaziland|MK Macedonia|BA Bosnia|PS Palestine|HK Hong Kong|MO Macau|AE UAE|TW Taiwan|NL Holland|NL The Netherlands|IR Iran|SY Syria|LA Laos|TZ Tanzania|BO Bolivia|VE Venezuela|MD Moldova";

const plain = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/&/g, "and").replace(/[’‘]/g, "'").trim().toLowerCase();
const pairs = (list: string): [string, string][] => list.split("|").map((s) => [s.slice(0, 2), s.slice(3)]);

interface Places {
  names: Map<string, string>;
  codes: Map<string, string>;
}
let known: Record<Area, Places> | undefined;
function places(): Record<Area, Places> {
  if (known) return known;
  const both = (list: [string, string][]): Places => ({ names: new Map(list.map(([c, n]) => [plain(n), c])), codes: new Map(list.map(([c]) => [c.toLowerCase(), c])) });
  const spoken = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
  const countries: [string, string][] = [];
  for (let i = 0; i < 676; i++) {
    const code = String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26));
    const name = spoken.of(code);
    // Codes that are not countries, and ones since replaced, such as UK for GB.
    if (name && !/^(EU|EZ|UN|QO|XA|XB|ZZ|UK|AN|BU|CS|DD|DY|FX|HV|NH|NT|RH|SU|TP|VD|YD|YU|ZR)$/.test(code)) countries.push([code, name]);
  }
  const world = both(countries);
  for (const [code, name] of pairs(ALSO)) world.names.set(plain(name), code);
  known = { "us-states": both([...pairs(STATES), ...pairs(TERRITORIES)]), world };
  return known;
}

/** The two-letter code of a place, by its code or its name in English. */
export function placeCode(area: Area, name: string): string | null {
  const p = places()[area];
  return p.names.get(plain(name)) ?? p.codes.get(plain(name)) ?? null;
}

/**
 * Whether a column holds US states or countries. Names speak for themselves; "CA", "IN" and "DE" are each both, so
 * codes count only under a heading that says which.
 */
export function areaOf(f: Field): Area | null {
  if (f.kind !== "category" || f.distinct < 2) return null;
  const all = [...new Set(f.values.filter((v): v is string => typeof v === "string"))];
  const heading = f.name.replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase();
  const says: Record<Area, boolean> = { "us-states": /state|province|\bst\b|region/.test(heading), world: /country|nation|market|region|territory/.test(heading) };
  for (const area of ["us-states", "world"] as const) {
    const { names, codes } = places()[area];
    const fits = all.filter((v) => names.has(plain(v)) || (says[area] && /^[A-Z]{2}$/i.test(v) && codes.has(plain(v)))).length;
    if (fits >= 2 && fits * 10 >= all.length * 8) return area;
  }
  return null;
}

export interface Coordinates {
  lat: Field;
  lon: Field;
  /** What a place is called. */
  name: Field | null;
}

/** The two columns that say where each row is. */
export function coordinates(table: Table): Coordinates | null {
  const find = (word: RegExp, most: number): Field | undefined =>
    table.fields.find((f) => word.test(f.name.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/_/g, " ")) && f.distinct > 1 && f.values.every((v) => v === null || (typeof v === "number" && Math.abs(v) <= most)));
  const lat = find(/\b(lat|latitude)\b/i, 90);
  const lon = find(/\b(lon|lng|long|longitude)\b/i, 180);
  if (!lat || !lon) return null;
  const name = table.fields.find((f) => (f.kind === "category" || f.kind === "text") && /city|town|(store|site|warehouse|location|airport|station|branch|place)[ _]?name|^(name|site|warehouse|location|airport|station|branch|place)$/i.test(f.name));
  return { lat, lon, name: name ?? null };
}

/** The fifty states, as boxes: the lower ones, Alaska, Hawaii. */
export const inStates = (lat: number, lon: number): boolean => (lat >= 24 && lat <= 49.6 && lon >= -125 && lon <= -66.5) || (lat >= 51 && lat <= 72 && lon >= -180 && lon <= -129) || (lat >= 18.5 && lat <= 22.5 && lon >= -161 && lon <= -154);

export interface Spot {
  lat: number;
  lon: number;
  name: string;
  rows: number[];
}

/** One spot for each place, however many rows it has. Rows without a place are left out. */
export function spotsOf(c: Coordinates, rows: readonly number[]): Spot[] {
  const out = new Map<string, Spot>();
  for (const i of rows) {
    const [lat, lon] = [c.lat.values[i], c.lon.values[i]];
    // 0, 0 is in the sea off Africa: it is what an empty place turns into.
    if (typeof lat !== "number" || typeof lon !== "number" || (lat === 0 && lon === 0)) continue;
    const key = `${lat},${lon}`;
    const s = out.get(key);
    if (s) s.rows.push(i);
    else out.set(key, { lat, lon, name: c.name?.values[i] != null ? String(c.name.values[i]) : "", rows: [i] });
  }
  return [...out.values()];
}

/** The map the spots belong on. A few outside the states, such as those in Puerto Rico, do not call for the whole world. */
export const areaFor = (spots: readonly Spot[]): Area => (spots.filter((s) => inStates(s.lat, s.lon)).length >= spots.length * 0.95 ? "us-states" : "world");

/** How far apart the middle nine tenths of the spots are, in degrees: less than about two is one city and its surroundings. */
export function spread(spots: readonly Spot[]): number {
  const wide = (v: number[]): number => {
    v.sort((a, b) => a - b);
    return v[Math.ceil(v.length * 0.95) - 1]! - v[Math.floor(v.length * 0.05)]!;
  };
  return spots.length ? Math.max(wide(spots.map((s) => s.lat)), wide(spots.map((s) => s.lon))) : 0;
}
