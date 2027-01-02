---
"@zenginui/cli": minor
"@zenginui/data": minor
"@zenginui/ui": patch
---

`zengin show sales.csv --board` writes a whole dashboard as one page: key numbers, charts that filter each other, a choice of dates, pictures and print. A spec with several views makes one too, and `--title` and `--lower-is-better` are new. The page holds only the columns it uses, and the command names them. Emails and phone numbers are no longer charted unless asked for by name, and charts write plain numbers of 1,000 or more without decimals, as totals already were.
