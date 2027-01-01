---
"@zenginui/ui": minor
"@zenginui/registry": minor
---

`LineChart` and `BarChart`: series you do not tone take `color.primary` and then four new tokens, `color.series-2` to `color.series-5`, instead of running into success, warning and danger. They are tested in every theme for color-blind separation, contrast and distance from the status colors. **Charts with two or more untoned series change color.**

Both charts are redrawn: slim rounded bars, fills that fade to the baseline, a dashed grid, the legend above the plot, a clearer readout, and lines and bars that draw in once (not with reduced motion). Smooth curves no longer overshoot the data. `BarChart` takes `stacked` for parts of a total, and `neutral` is now a quiet gray for the series you compare against.

Values may be `null`: a missing bar is not drawn and a line breaks, where both used to be a mistake or a zero. The plot is one tab stop with arrow keys, and every chart carries its values as a table, on screen with `showTable`. `ChartSeries["values"]` is now `(number | null)[]`.
