# @zenginui/data

A table in, the numbers for an honest chart out. Fixed rules, no model, no dependencies and no interface code.

```ts
import { build, readTable, recommend } from "@zenginui/data";

const table = readTable(csvText, { fields: { revenue: { kind: "money", currency: "USD" } } });
table.fields;      // what each column means
table.notices;     // every doubt, with the line and the fix

recommend(table);  // charts that fit, best first, with reasons

const { ok, problems, charts } = build({ range: "last-30-days", views: [{ measure: "revenue", by: "date" }] }, table);
```

`readTable` takes CSV text or a list of objects, and throws a `DataError` with a `code` and a `fix` when it cannot read one. `build` does not throw: look at `ok` and `problems`.

## What a column means

A declared field always wins over a guess. A guess needs the name and the values to agree, and anything uncertain becomes a notice.

| Role | Adds up | Examples |
|---|---|---|
| `additive` | across everything | revenue, orders |
| `snapshot` | across groups, never over time | balance, stock |
| `average` | never | price, rate, score |
| `none` | not a number | ids, ZIP codes, names, dates |

A rate whose two parts are in the table is divided after adding up. Declare one with `{ "kind": "ratio", "of": ["revenue", "orders"] }`.

## The spec

Plain JSON: column names and fixed choices, with no code, formulas or markup.

```json
{
  "fields": { "revenue": { "kind": "money", "currency": "USD" } },
  "range": "last-30-days",
  "compare": "previous-period",
  "asOf": "2026-12-30",
  "where": { "channel": "Online store" },
  "views": [{ "chart": "bar", "measure": "revenue", "by": "product", "limit": 10 }]
}
```

`asOf` is the day the data was taken, which is not over yet, so it is left out of comparisons. A comparison covers only the days recorded in both periods.

`chart` is one of `stat`, `line`, `area`, `bar`, `combo`, `histogram`, `donut`, `scatter`, `map` or `table`; leave it out to get the one that fits. `split` draws one line or bar for each value of a column. With it, `"share": true` makes every point fill 100%, and only an area or a bar can do that:

```json
{ "chart": "area", "measure": "revenue", "by": "date", "split": "channel", "share": true }
```

A `map` goes `by` a column of US states or countries, as codes or English names. Leave `by` out when the table has latitude and longitude columns, and it draws a dot for each place. Places that are all in one area are refused, because their dots would cover each other.

## A board

```ts
const state = { ...startState(spec), where: { product: ["Gift Box"] } };
const { parts, filters, finding } = buildBoard(spec, table, state);
```

`buildBoard` works out every view for what a reader has chosen. Each view ignores the filter on its own column. `finding` is a title such as "Revenue is up 29.4%, mostly from Gift Box", made only from the sums. With no `views` in the spec it proposes some. `toQuery` and `fromQuery` keep the choices in a web address, and `toCsv` writes a view's numbers for a spreadsheet. `Board` in `@zenginui/ui` draws all of it.

## What it refuses

Adding up prices, rates or ids; averaging a rate whose parts are known; adding balances over time; two currencies in one total; bars or fills that do not start at zero, or on a log scale; stacks and slices of things that do not add up; a line between names with no order; a map of places that are all in one town. Each refusal has a `code`, a `path` into the spec and, where there is one, a `fix`.
