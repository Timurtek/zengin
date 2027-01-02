// The page `zengin show` writes, bundled when the CLI is built: nobody who runs the command installs React for it.
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const shared = { bundle: true, minify: true, jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, legalComments: "inline", logLevel: "error" };
await Promise.all([
  build({ ...shared, entryPoints: [at("show/server.tsx")], platform: "neutral", mainFields: ["module", "main"], conditions: ["import"], format: "esm", outfile: at("dist/show/server.js") }),
  // Apart, so that a page with one chart does not carry what a board needs.
  build({ ...shared, entryPoints: [at("show/client.tsx"), at("show/client-board.tsx")], platform: "browser", target: "es2020", format: "iife", outdir: at("dist/show") }),
]);
const ui = createRequire(import.meta.url).resolve("@zenginui/ui/package.json").replace(/package\.json$/, "dist/zengin.css");
writeFileSync(at("dist/show/page.css"), `${readFileSync(ui, "utf8")}\n${readFileSync(at("show/page.css"), "utf8")}`);
