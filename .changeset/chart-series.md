---
"@zenginui/ui": minor
"@zenginui/registry": minor
---

`LineChart` and `BarChart`: series you do not tone take `color.primary` and then four new tokens, `color.series-2` to `color.series-5`, instead of running into success, warning and danger. They are tested in every theme for color-blind separation, contrast and distance from the status colors. **Charts with two or more untoned series change color.**

Both charts are redrawn: slim rounded bars, fills that fade to the baseline, a dashed grid, the legend above the plot, a clearer readout, and lines and bars that draw in once (not with reduced motion). Smooth curves no longer overshoot the data. `BarChart` takes `stacked` for parts of a total, and `neutral` is now a quiet gray for the series you compare against.

Values may be `null`: a missing bar is not drawn and a line breaks, where both used to be a mistake or a zero. The plot is one tab stop with arrow keys, and every chart carries its values as a table, on screen with `showTable`. `ChartSeries["values"]` is now `(number | null)[]`.

`LineChart` reads real dates: `dates` places points at their true distance in time with calendar ticks, absent days are bridged with dots and missing ones are hatched. `compare` on a series draws it as the previous period, `partial` marks a period still running, `notes` and `peak` name what matters, and `endLabels` names lines where they end. **A line without a fill no longer starts at zero**, so small changes are visible; `baseline="zero"` brings it back. Sparklines use their full height too.

Charts are in server-rendered HTML before any script runs. `format` describes values as plain data (`"percent"`, `{ "currency": "USD" }`), so a chart can be written in JSON. Long value labels get the room they need, and a finger on a chart no longer stops the page from scrolling. A theme whose primary is too pale for a line sets `--color-chart-line`, as Brutal now does.
