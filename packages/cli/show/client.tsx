import { hydrateRoot } from "react-dom/client";
import { Page } from "./page";

hydrateRoot(document.getElementById("chart")!, <Page {...JSON.parse(document.getElementById("data")!.textContent!)} />);
