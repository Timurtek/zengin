import { renderToString } from "react-dom/server.edge";
import { BoardPage } from "./board";
import { Page, type ChartPage } from "./page";

export const render = (data: ({ kind: "chart" } & ChartPage) | ({ kind: "board" } & BoardPage)): string => renderToString(data.kind === "board" ? <BoardPage {...data} /> : <Page {...data} />);
