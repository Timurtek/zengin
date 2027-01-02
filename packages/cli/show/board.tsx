import { Board } from "@zenginui/ui";
import type { BoardSpec, Table } from "@zenginui/data";

/** Views that filter each other, which takes the rows of the columns they use. */
export interface BoardPage {
  title: string;
  source: string;
  table: Table;
  spec: BoardSpec;
  lowerIsBetter: string[];
}

export function BoardPage({ title, source, table, spec, lowerIsBetter }: BoardPage) {
  return <Board className="zs-board" title={title} data={table} spec={spec} source={source} lowerIsBetter={lowerIsBetter} />;
}
