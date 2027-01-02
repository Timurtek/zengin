---
"@zenginui/cli": minor
"@zenginui/data": minor
"@zenginui/ui": patch
---

`zengin show` reads the exports of shops and warehouses: Amazon business, advertising, settlement and inventory reports, Walmart store weeks, Target weekly sales and pick logs. Item, store and account numbers are ids. Fiscal weeks such as 202648 are an order and not a number. Unit prices, ROAS, weeks of supply and durations are never added up, stock on hand is a level, and a "$" in a heading is the currency. A year and a month in two columns make a date. A board now leads with what came in, shows the closing stock and the one rate that goes with its numbers, and counts rows when no column is known to add up. A spec takes a `title`, `--agg count` counts rows, a few yearly totals are drawn as bars, and a page only carries notes about the columns it uses.
