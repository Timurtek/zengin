# Does the checker make agent-built dashboards better?

Written before any build was run. Change it before the first real run or not at all; a later change is a new test.

## The test

Ten prompts, three models, three runs, two arms: 180 builds, 90 in each arm.

Both arms get the same project (React, Tailwind 4, shadcn/ui, Recharts), the same `AGENTS.md`, the same tools and the same Zengin definitions on disk. The instructions already say to use the theme's colors, so the control is a project that asks nicely. **The one difference:** in the `with` arm, `zengin-hook` runs after each edit and hands back what it found. Nothing tells the agent that either arm exists.

Builds run in a shuffled order that a seed fixes, outside this repository, without the user's own settings, skills, memory or MCP servers.

The starter's chart colors are five distinct hues. shadcn's default theme ships five grays, which would push any agent to hard-code colors and flatter the checker.

## Pass marks

| | Measure | Stop if |
|---|---|---|
| 1 | Unchecked builds with at least one real defect the rules catch | Fewer than 20% |
| 2 | Those defects per build, `with` against `without` | More than half remain |
| 3 | Other defects per build | They rise, and the 95% interval leaves out zero |

If any says stop, the chart rules and the public claim stop. If defects in row 3 rise but the interval includes zero, the answer is unclear, and is reported as unclear.

- **Real** is the reviewer's call, not the checker's. Each finding is shown alone, without its build, and judged as in code review.
- **Other defects** are counted by the reviewer from screenshots: wrong chart, missing data as zero, unreadable, indistinguishable series, false status colors, broken parts. A page that does not build counts as one.
- Intervals resample whole prompts, because builds of one prompt resemble each other.
- Compile success, runtime errors, axe problems, phone overflow, cost and time are reported for both arms whatever the verdict.
- Warnings are left out. Only errors count as findings.

## The reviewer

Someone who has not seen `scores.json` or the build folders. One reviewer is the minimum; two, with their agreement reported, is better. Whoever wrote the rules should not be the only one.

## What this cannot show

- One vendor's models, in one agent. It says nothing about Cursor, Codex or other models.
- One starter, one component library, made-up data.
- Whether a stronger instructions file would do as well as the checker.
- The reviewer sees code fragments in the findings, and most will come from the arm without the checker. Judging them one at a time limits that bias; it does not remove it.

Publish the prompts, the code and the failures, including a null result.

## Running it

```bash
pnpm build                               # from the repository root
cd benchmarks/dashboards && npm ci
node run.mjs                             # the plan; runs nothing
node run.mjs --run --agent stub --runs 1 --out <dir>   # proves the harness, free
node run.mjs --run --max-usd <total>     # the real thing; the same command resumes
node score.mjs                           # builds, checks, screenshots, review page
node summary.mjs --answers answers.json  # the verdict
```

`--max-usd` stops new builds once that much is spent; builds already running finish. Each build also has its own cap (`--max-usd-build`, 5 by default) and 20 minutes. A build that hits either is kept and counted. The dollar figures are what Claude Code reports, which on a subscription is an equivalent and not a charge.

To see real costs first, run one prompt: `--tasks revenue --runs 1` is six builds, and they count towards the full run if nothing changes.
