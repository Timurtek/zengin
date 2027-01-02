/** Loads the rows once, and again when asked. The last good ones stay on screen while it does, and if it fails. */
import { DataError, readTable, type Table } from "@zenginui/data";
import { useCallback, useEffect, useRef, useState } from "react";
import { COLUMNS, load, SOURCE, spec } from "./data";

export interface Rows {
  data?: Record<string, unknown>[] | Table;
  status: "ready" | "loading" | "error";
  updatedAt?: number;
  source: string;
}

export function useRows() {
  const [rows, setRows] = useState<Rows>({ status: "loading", source: SOURCE });
  // Only the latest request may answer: a slow one must not replace what came after it.
  const turn = useRef(0);

  const refresh = useCallback(() => {
    const mine = ++turn.current;
    setRows((r) => ({ ...r, status: "loading" }));
    load().then(
      (data) => mine === turn.current && setRows({ data, status: "ready", updatedAt: Date.now(), source: SOURCE }),
      () => mine === turn.current && setRows((r) => ({ ...r, status: "error" })),
    );
  }, []);
  useEffect(refresh, [refresh]);

  /** Shows a file instead. It is read here, in the browser, and sent nowhere. Returns what is wrong with it, if anything. */
  const open = useCallback(async (file: File): Promise<string | null> => {
    try {
      const text = await file.text();
      const names = readTable(text).fields.map((f) => f.name);
      const missing = COLUMNS.filter((c) => !names.includes(c));
      if (missing.length) return `It has no ${missing.join(", ")}. The first line must name the columns: ${COLUMNS.join(", ")}.`;
      const data = readTable(text, { fields: spec.fields });
      turn.current++;
      setRows({ data, status: "ready", updatedAt: file.lastModified, source: file.name });
      return null;
    } catch (e) {
      return e instanceof DataError ? e.message : "It could not be read.";
    }
  }, []);

  return { rows, refresh, open, isFile: rows.source !== SOURCE };
}
