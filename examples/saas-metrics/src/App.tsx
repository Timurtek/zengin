import { Badge, Board, Button, Toast, toast } from "@zenginui/ui";
import { useEffect, useRef, useState } from "react";
import { COMPANY, LOWER_IS_BETTER, SAMPLE, spec } from "./data";
import { useRows } from "./use-rows";

type Theme = "light" | "dark";

/** The theme lives on <html> so the tokens reach the menus and popovers too. */
function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    const stamped = document.documentElement.dataset.theme;
    if (stamped === "light" || stamped === "dark") return stamped;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return [theme, () => setTheme((t) => (t === "light" ? "dark" : "light"))];
}

export function App() {
  const [theme, toggleTheme] = useTheme();
  const { rows, refresh, open, isFile } = useRows();
  const picker = useRef<HTMLInputElement>(null);

  const openFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    const problem = await open(file);
    if (problem) toast({ title: `${file.name} was not opened`, description: problem, tone: "danger" });
  };

  return (
    <div className="page">
      <header className="bar">
        <p className="mark">{COMPANY}</p>
        {SAMPLE && !isFile && <Badge tone="warning">Sample data</Badge>}
        <div className="bar-actions">
          <input
            ref={picker}
            type="file"
            accept=".csv,text/csv"
            hidden
            aria-label="Open a CSV"
            onChange={(e) => {
              void openFile(e.target.files?.[0]);
              // The same file can be chosen again after it was changed.
              e.target.value = "";
            }}
          />
          {isFile && <Button size="sm" variant="ghost" onClick={refresh}>Close {rows.source}</Button>}
          <Button size="sm" variant="ghost" onClick={() => picker.current?.click()}>Open a CSV</Button>
          <Button size="sm" variant="ghost" onClick={toggleTheme}>{theme === "light" ? "Dark" : "Light"}</Button>
        </div>
      </header>
      <main>
        <Board key={rows.source} title="Metrics" spec={spec} lowerIsBetter={LOWER_IS_BETTER} onRetry={refresh} saveInUrl {...rows} />
      </main>
      <Toast.Provider />
    </div>
  );
}
