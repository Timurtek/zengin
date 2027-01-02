import { DataError, type Notice } from "./types.js";

export interface Raw {
  columns: string[];
  rows: string[][];
  lines: number[];
  delimiter: string;
  notices: Notice[];
}

/** Every record with the line it starts on. Quotes may hold delimiters, quotes and line breaks. */
function records(text: string, delimiter: string): { cells: string[]; line: number }[] {
  const out: { cells: string[]; line: number }[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  const push = (): void => {
    cells.push(cell);
    if (cells.some((c) => c.trim() !== "")) out.push({ cells, line: start });
    cells = [];
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === "\n") line++;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (c === delimiter) {
      cells.push(cell);
      cell = "";
    } else if (c === "\n") {
      push();
      start = line;
    } else if (c !== "\r") cell += c;
  }
  if (quoted) throw new DataError("open-quote", `A quote opened on line ${start} is never closed.`, "Close the quote, or export the file again.");
  if (cell !== "" || cells.length) push();
  return out;
}

/** The delimiter that splits the most rows into the same number of cells, more than one. */
function sniff(text: string): string {
  const head = text.slice(0, 20_000).split(/\r?\n/).filter((l) => l.trim()).slice(0, 30);
  let best = { d: ",", score: 0 };
  for (const d of [",", ";", "\t", "|"]) {
    const counts = new Map<number, number>();
    for (const l of head) {
      const n = l.replace(/"(?:[^"]|"")*"/g, "").split(d).length;
      if (n > 1) counts.set(n, (counts.get(n) ?? 0) + 1);
    }
    for (const [n, rows] of counts) {
      const score = rows * 100 + n;
      if (score > best.score) best = { d, score };
    }
  }
  return best.d;
}

export function parseCsv(input: string): Raw {
  const text = input.replace(/^\uFEFF/, "");
  const delimiter = sniff(text);
  const all = records(text, delimiter);
  const notices: Notice[] = [];
  if (!all.length) throw new DataError("empty", "The file is empty.");

  // Exports often start with a title or two. They have one cell where the table has several.
  const wide = Math.max(...all.slice(0, 30).map((r) => r.cells.length));
  let top = 0;
  while (wide > 1 && top < 10 && top < all.length - 2 && all[top]!.cells.filter((c) => c.trim()).length === 1 && all[top + 1]) top++;
  if (top) notices.push({ code: "title-lines", level: "info", message: `Skipped ${top} title line${top > 1 ? "s" : ""} above the header.`, lines: all.slice(0, Math.min(top, 5)).map((r) => r.line) });

  const [header, ...body] = all.slice(top);
  if (!body.length) throw new DataError("no-rows", "The file has a header and no rows.");
  const columns = names(Array.from({ length: Math.max(header!.cells.length, 1) }, (_, i) => header!.cells[i] ?? ""), notices);
  const long = body.filter((r) => r.cells.slice(columns.length).some((c) => c.trim()));
  if (long.length) {
    throw new DataError("uneven-rows", `Line ${long[0]!.line} has ${long[0]!.cells.length} cells and the header has ${columns.length}. ${long.length} row${long.length > 1 ? "s do" : " does"} this, so the values cannot be matched to their columns.`, "Put quotes around values that contain the delimiter.");
  }
  const short = body.filter((r) => r.cells.length < columns.length);
  if (short.length) notices.push({ code: "short-rows", level: "warn", message: `${short.length} row${short.length > 1 ? "s have" : " has"} fewer cells than the header; the missing ones are read as empty.`, lines: short.slice(0, 5).map((r) => r.line) });
  return { columns, rows: body.map((r) => columns.map((_, i) => (r.cells[i] ?? "").trim())), lines: body.map((r) => r.line), delimiter, notices };
}

function names(header: string[], notices: Notice[]): string[] {
  const seen = new Set<string>();
  return header.map((h, i) => {
    const base = h.trim().replace(/\s+/g, " ") || `column ${i + 1}`;
    let name = base;
    for (let n = 2; seen.has(name); n++) name = `${base} ${n}`;
    if (name !== h.trim() && (!h.trim() || name !== base)) notices.push({ code: h.trim() ? "repeated-header" : "no-header", level: "warn", column: name, message: h.trim() ? `Two columns are called "${base}"; the later one is now "${name}".` : `Column ${i + 1} has no header; it is now "${name}".` });
    seen.add(name);
    return name;
  });
}

/** Rows already in memory, from an API or a database driver. */
export function fromRows(rows: readonly Record<string, unknown>[]): Raw {
  if (!rows.length) throw new DataError("no-rows", "There are no rows.");
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v: unknown): string => {
    if (v === null || v === undefined) return "";
    if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString();
    if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
    return typeof v === "object" ? JSON.stringify(v) : String(v).trim();
  };
  return { columns, rows: rows.map((r) => columns.map((c) => cell(Object.hasOwn(r, c) ? r[c] : undefined))), lines: rows.map((_, i) => i + 2), delimiter: "", notices: [] };
}
