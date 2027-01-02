# Zengin for Claude Code

Two skills:

- **show-data**: say "show me this data" about a CSV or JSON table and get a chart or an interactive dashboard, as one HTML file in your project's brand. The charts are picked by fixed rules and the sums are done by code. Charts that would mislead are refused, with the reason.
- **zengin**: writes UI code against your design system and runs the Zengin check before calling it done.

```text
/plugin marketplace add Timurtek/zengin
/plugin install zengin@zengin
```

Then ask in your own words, or run `/zengin:show-data sales.csv`.

It runs `npx @zenginui/cli`, which needs Node 20 or later. Your data stays on your computer: the page is a local file, and it loads nothing but the fonts your brand asks Google for. A dashboard holds the rows of the columns it uses, so look at what you share.

`skills/zengin` is a copy of [the one in the repository](../../skills/zengin); a test keeps them the same.
