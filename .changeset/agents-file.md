---
"@zenginui/engine": minor
"@zenginui/cli": minor
"@zenginui/registry": minor
"create-zengin": minor
---

`zengin agents` writes the design-system section of `AGENTS.md` from the project's own definitions: the components, the color tokens, and the check to run. Everything outside its markers is kept. New projects get it, with a `CLAUDE.md` that imports it, and `add`, `define --write` and `upgrade --write` keep it current.
