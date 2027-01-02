# create-zengin

## 0.3.0

### Minor Changes

- 74d9edc: `zengin agents` writes the design-system section of `AGENTS.md` from the project's own definitions: the components, the color tokens, and the check to run. Everything outside its markers is kept. New projects get it, with a `CLAUDE.md` that imports it, and `add`, `define --write` and `upgrade --write` keep it current.
- e13df2c: Two analytics templates: `marketing-report`, a report a client can read, with the team's notes, and `saas-metrics`, recurring revenue, customers, churn and trials. Both start on sample data, open a CSV in the browser, and take your own rows through one function. `@zenginui/data` no longer mistakes what moved a level for the level itself: `new_mrr` and `churned_mrr` are added up, where only the last day was counted. A board's table wraps a long heading instead of cutting off its last column, and it prints on two pages.

### Patch Changes

- 84679ea: A component that keeps parts of itself in files beside it, such as the map's outlines, arrives whole in a project. `npm create zengin` takes any name for a project, including one that is also a command, such as `report`.
- Updated dependencies [74d9edc]
- Updated dependencies [e13df2c]
- Updated dependencies [bf07841]
- Updated dependencies [72e809f]
- Updated dependencies [74d9edc]
- Updated dependencies [61b05be]
- Updated dependencies [713767b]
- Updated dependencies [a68f34b]
- Updated dependencies [edb3c1a]
  - @zenginui/cli@0.13.0

## 0.2.1

### Patch Changes

- [#48](https://github.com/Timurtek/zengin/pull/48) [`34f9c94`](https://github.com/Timurtek/zengin/commit/34f9c94c2d817bb2bf3c3cca0096d1cc2dc58ac3) Thanks [@Timurtek](https://github.com/Timurtek)! - The MIT license text ships with the package. Every package already declared MIT; none carried the file.
- Updated dependencies [[`98c6aff`](https://github.com/Timurtek/zengin/commit/98c6afff19b4c968cb93ffa3ea514ebfc49e6434), [`34f9c94`](https://github.com/Timurtek/zengin/commit/34f9c94c2d817bb2bf3c3cca0096d1cc2dc58ac3), [`4ec0102`](https://github.com/Timurtek/zengin/commit/4ec0102b7b0449dfcec91f010c63efd2ab67bd27), [`102076b`](https://github.com/Timurtek/zengin/commit/102076b602fcc53d71afdb59423490e6128ed756)]:
  - @zenginui/cli@0.12.0

## 0.2.0

### Minor Changes

- [#39](https://github.com/Timurtek/zengin/pull/39) [`6ec5344`](https://github.com/Timurtek/zengin/commit/6ec5344cb7e5c9551f2bd563ffdc356507310900) Thanks [@Timurtek](https://github.com/Timurtek)! - Anonymous, opt-in usage counts. Off until you say yes: the first `zengin` run at a terminal asks once, and Enter is no. `zengin telemetry on | off` changes it. Never sent in CI, under `DO_NOT_TRACK`, or before you answer, and an event carries only its name, the tool, its version, a random id and whole-number counts: never a path, code, a name or an email. Every event is listed in [docs/telemetry.md](https://github.com/Timurtek/zengin/blob/main/docs/telemetry.md).

### Patch Changes

- Updated dependencies [[`6ec5344`](https://github.com/Timurtek/zengin/commit/6ec5344cb7e5c9551f2bd563ffdc356507310900)]:
  - @zenginui/cli@0.11.0

## 0.1.12

### Patch Changes

- Updated dependencies [[`aa22497`](https://github.com/Timurtek/zengin/commit/aa224970bd3ef4eeedd1d799af5a2d0948f0cc43)]:
  - @zenginui/cli@0.10.0

## 0.1.11

### Patch Changes

- Updated dependencies [[`b492f73`](https://github.com/Timurtek/zengin/commit/b492f7357b32b2f2276d1411b0f235ab1344ea88)]:
  - @zenginui/cli@0.9.0

## 0.1.10

### Patch Changes

- Updated dependencies [[`d5b87c8`](https://github.com/Timurtek/zengin/commit/d5b87c8cf863b6c25687e093d3786a367b44587c), [`6830972`](https://github.com/Timurtek/zengin/commit/68309720d188f2a3822500b4b89db558fb17d090)]:
  - @zenginui/cli@0.8.0

## 0.1.9

### Patch Changes

- Updated dependencies [[`4d14470`](https://github.com/Timurtek/zengin/commit/4d14470b9869a6ef64a5e352296b8fb94cc1d724)]:
  - @zenginui/cli@0.7.1

## 0.1.8

### Patch Changes

- Updated dependencies [[`f5d4f1c`](https://github.com/Timurtek/zengin/commit/f5d4f1cc31767f41c5ff04d47000328d43d1cec8), [`b01dc71`](https://github.com/Timurtek/zengin/commit/b01dc7148a5c2c300f54bb5ee6da5b6266afb0d9)]:
  - @zenginui/cli@0.7.0

## 0.1.7

### Patch Changes

- Updated dependencies [[`f6af9da`](https://github.com/Timurtek/zengin/commit/f6af9da9494417800e595c481dc5555e4b2b85f7)]:
  - @zenginui/cli@0.6.0

## 0.1.6

### Patch Changes

- Updated dependencies [[`89544b2`](https://github.com/Timurtek/zengin/commit/89544b2180ad802d4d27f2b547ba319b93d62d24)]:
  - @zenginui/cli@0.5.0

## 0.1.5

### Patch Changes

- Updated dependencies []:
  - @zenginui/cli@0.4.1

## 0.1.4

### Patch Changes

- [`fb3b596`](https://github.com/Timurtek/zengin/commit/fb3b596d806854c7de237480d06f0f362cde8c67) Thanks [@Timurtek](https://github.com/Timurtek)! - The rest of field test four.
  
  **`add` no longer throws a batch away for one typo.** `zengin add markdown tabs codeblock skeleton loader`
  added nothing, because one name in five was `codeblock` rather than `code-block`. The four valid items go in
  now and the one that is wrong is reported with the registry's own name for it: `did you mean code-block?`.
  The full list of items stays in the error too, because that is how someone finds a name the suggestion
  misses.
  
  **`add --install` runs the package manager** the project already uses, read from its lockfile. Without the
  flag it prints the command, and now also says what to expect until someone runs it: TypeScript will report
  the missing module and a second error inside the story that uses it, and both go away with the install. That
  second error read as a broken registry item to the session that found it.
  
  **`npm create zengin -- --help` answers the question that was asked.** It forwarded to the whole CLI, so
  someone who wanted to create a project got every command from `check` to `figma plugin`, with the create
  flags two screens down.
  
  **A monospace text control.** `TextField` and `TextArea` take `font="mono"`, for content that is code or
  data rather than prose: a JSON block, an API key, a path. There was no way to do this before, because the
  controls own their font through `size`, so a config-editing screen had to reach for a `className` and was
  correctly blocked. The manifest now says `font-family` is owned by the `size` and `font` props, so the
  violation names the prop that actually helps.
  
  **Letter-spacing tokens.** A `tracking` family, from `tighter` to `caps`, and every hardcoded value in the
  examples now names one. Uppercase micro-labels are common enough to deserve a token, and an agent reaching
  for `var(--tracking-wide)` will now find it.
  
  **Four components an operator app had to build by hand.** `DataTable` sorts, searches and pages over
  `Table`, sorting on the column's value rather than the text in the cell, so a formatted date or a badge
  sorts correctly; it tells the difference between having no rows and matching none. `StatTile` colours a
  change by what the metric means rather than by the sign of the number, because a fall in churn is good and a
  fall in revenue is not. `EmptyState` gives the three different nothings, not yet, no match, and all clear,
  somewhere to live. `Kbd` renders a key or a chord.
- Updated dependencies [[`983c4d0`](https://github.com/Timurtek/zengin/commit/983c4d0c4b7873ecfbd030fe2acb287a43acef63), [`fb3b596`](https://github.com/Timurtek/zengin/commit/fb3b596d806854c7de237480d06f0f362cde8c67), [`781d440`](https://github.com/Timurtek/zengin/commit/781d440e9530585f7c524848f8cfe7a1342b69e2), [`93aef4c`](https://github.com/Timurtek/zengin/commit/93aef4c2d739c9cd729f1c8136ac45b843da1b15)]:
  - @zenginui/cli@0.4.0

## 0.1.3

### Patch Changes

- Updated dependencies [[`1bb0588`](https://github.com/Timurtek/zengin/commit/1bb0588a2782b960d8576210643a18bfc4b45f99)]:
  - @zenginui/cli@0.3.0

## 0.1.2

### Patch Changes

- Updated dependencies [[`68deff9`](https://github.com/Timurtek/zengin/commit/68deff932336bf06a8c9d92655fd53683a9abceb)]:
  - @zenginui/cli@0.2.0

## 0.1.1

### Patch Changes

- Updated dependencies [[`f712538`](https://github.com/Timurtek/zengin/commit/f7125387b4fb21bb58b46c67b855962df0c48c1d)]:
  - @zenginui/cli@0.1.1
