import { renderToString } from "react-dom/server.edge";
import { Page, type PageData } from "./page";

export const render = (data: PageData): string => renderToString(<Page {...data} />);
