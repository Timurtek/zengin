import { hydrateRoot } from "react-dom/client";
import { BoardPage } from "./board";

hydrateRoot(document.getElementById("chart")!, <BoardPage {...JSON.parse(document.getElementById("data")!.textContent!)} />);
