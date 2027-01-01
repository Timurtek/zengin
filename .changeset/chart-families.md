---
"@zenginui/ui": minor
"@zenginui/registry": minor
"@zenginui/data": minor
"@zenginui/cli": minor
---

The rest of the chart families. New components: `DonutChart`, `ScatterChart` and `BarList`. `LineChart` stacks with `stacked`; `BarChart` takes a series as a line over the bars with `line`, and touches its bars for a histogram with `joined`. `zengin show` draws them all, adds `combo` and `histogram`, and refuses a combo whose two measures are in different units.
