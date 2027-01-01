---
"@zenginui/ui": minor
"@zenginui/data": minor
"@zenginui/registry": minor
---

`Board`, a live dashboard from a table: key numbers that choose the chart, a date range, a comparison, filters, click a name to filter the rest, and one cursor through every chart of time. It keeps the last good numbers while rows are loaded again and when that fails. It prints on white, and each view saves as PNG, SVG or CSV. `@zenginui/data` gains `buildBoard`, `toQuery`, `fromQuery` and `toCsv`. `LineChart` and `BarChart` take `cursor` and `onCursorChange`, `DonutChart` takes `onSelect`, and `selected` in `BarList` and `DonutChart` can be several names.
