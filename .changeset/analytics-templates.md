---
"@zenginui/registry": minor
"@zenginui/cli": minor
"create-zengin": minor
"@zenginui/data": patch
"@zenginui/ui": patch
---

Two analytics templates: `marketing-report`, a report a client can read, with the team's notes, and `saas-metrics`, recurring revenue, customers, churn and trials. Both start on sample data, open a CSV in the browser, and take your own rows through one function. `@zenginui/data` no longer mistakes what moved a level for the level itself: `new_mrr` and `churned_mrr` are added up, where only the last day was counted. A board's table wraps a long heading instead of cutting off its last column, and it prints on two pages.
