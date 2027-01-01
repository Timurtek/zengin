---
"@zenginui/ui": minor
"@zenginui/registry": minor
---

`LineChart` and `BarChart`: series you do not tone take `color.primary` and then four new tokens, `color.series-2` to `color.series-5`, instead of running into success, warning and danger. They are tested in every theme for color-blind separation, contrast and distance from the status colors. **Charts with two or more untoned series change color.**

Values may be `null`: a missing bar is not drawn and a line breaks, where both used to be a mistake or a zero. The plot is one tab stop with arrow keys, and every chart carries its values as a table, on screen with `showTable`. `ChartSeries["values"]` is now `(number | null)[]`.
