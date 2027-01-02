/**
 * Zengin's own documentation. Prose, not mock rows: this is the one docs site in the repository whose
 * content is real, which is why it does not use the docs template's `zengin mock` seam. Everything here is
 * checked against the CLI it describes; when a command changes, this file changes with it.
 */

export interface Doc {
  slug: string;
  section: string;
  title: string;
  summary: string;
  body: string;
  isNew?: boolean;
}

export interface Heading {
  level: 2 | 3;
  text: string;
  id: string;
}

export const SECTIONS = ["Getting started", "The engine", "Where it runs", "Making it yours", "Charts and dashboards", "Reference"] as const;

export const DOCS: Doc[] = [
  // ---------------------------------------------------------------- Getting started
  {
    slug: "what-zengin-is",
    section: "Getting started",
    title: "What Zengin is",
    summary: "A design system you own, and an engine that keeps it yours.",
    body: `# What Zengin is

A design system is a set of rules nobody can enforce at the moment the code is written. Tokens live in a Figma file, component contracts live in a Storybook, and both are advisory. Code that ignores them is caught in review, days later, by a person reading a diff.

Coding agents made that worse twice over. They write far more code per hour than a review queue can absorb, and they are good at producing something that looks right: the correct color as a hex literal, the correct padding as an inline style, a raw \`div\` styled to pass for the system's own component. A screenshot review passes it. The system has quietly stopped existing in that file.

Zengin is two things that answer this together.

## Generate and own

\`zengin create\` gives you a project whose components are copied in as source, the way shadcn/ui made popular. You own every file and can change any of them. What Zengin adds is that each copied file records where it came from, so the system can tell later what you edited and what it changed underneath you.

## An engine that holds the line

The engine reads two files your project owns, \`tokens.json\` and \`components.json\`, and checks every edit against them. It is deterministic: rules against declarations, no model in the loop, the same answer in your editor that you get in CI. It runs inside an agent's tool loop, in an editor hook, in the terminal and on pull requests.

Everyone else serves context. Context is a request. Zengin serves constraints.

## What this is not

It is not a linter for code style, not a visual regression tool, and not a replacement for design review. It answers one question, exactly: does this code use the system it claims to use.

## Next

[Installation](#installation) if you are starting a project. [An existing project](#existing-project) if you already have a system and are not going to start over.`,
  },
  {
    slug: "installation",
    section: "Getting started",
    title: "Installation",
    summary: "One command, then the project owns its components.",
    body: `# Installation

\`\`\`bash
npm create zengin@latest acme -- --template saas
cd acme && npm install && npm run dev
\`\`\`

Node 20 or newer, React 18 or 19. Vite is the default; pass \`--framework next\` for the App Router.

## What you get

| Path | What it is |
| --- | --- |
| \`src/components/ui\` | The components, yours to edit. Each file records the version it was copied from. |
| \`zengin/\` | The definitions: \`tokens.json\` and \`components.json\`. The engine reads these. |
| \`src/theme/brand.css\` | The brand, as token overrides. The only file where a literal is allowed. |
| \`zengin.config.yaml\` | How strictly the definitions apply. |
| \`.mcp.json\` | The MCP server, so an agent can check its own work. |
| \`AGENTS.md\`, \`CLAUDE.md\` | What an agent reads first: the components, the tokens and the check, generated from \`zengin/\`. |
| \`stories/\` | Storybook, with a theme toolbar. |

The generator runs the engine on the result before it returns. A fresh project reports zero violations.

## The templates

\`--template\` takes one of: \`blank\`, \`marketing\`, \`review\`, \`saas\`, \`chat\`, \`auth\`, \`docs\`, \`storefront\`, \`marketing-report\`, \`saas-metrics\`. Each arrives on seeded mock data, so the screens have something in them on the first run.

\`\`\`bash
npm create zengin@latest acme -- --template docs --theme brutal
\`\`\`

## Inside the project

The CLI is a dev dependency, so every command is \`npx zengin <command>\`.

\`\`\`bash
npx zengin check                 # what is off the system
npx zengin add dialog tooltip    # more components
npx zengin theme meadow          # a different look, one file
\`\`\`

## Next

[Your first check](#first-check).`,
  },
  {
    slug: "first-check",
    section: "Getting started",
    title: "Your first check",
    summary: "Read a violation, and read the fix that comes with it.",
    body: `# Your first check

\`\`\`bash
npx zengin check
\`\`\`

A fresh project reports zero. To see the engine work, put something off the system into a file:

\`\`\`tsx
export function Actions() {
  return (
    <div style={{ display: "flex", gap: "14px" }}>
      <button style={{ background: "#2563EB", color: "#FFFFFF", padding: "8px 14px" }}>Save</button>
    </div>
  );
}
\`\`\`

## What comes back

\`\`\`
src/Actions.tsx
  3:41  error  spacing-literal  Arbitrary spacing value in inline style (gap).
                14px is not on the spacing scale.
         fix (nearest)  "var(--spacing-3)"
  4:20  error  color-literal    Color literal in inline style (background).
                The value matches color.primary in the default theme but will not
                follow theme changes.
         fix (exact)  "var(--color-primary)"
  4:7   error  component-substitution  Raw <button> styled as a system Button
                (background-color, color, padding). Use Button from @/components/ui.
\`\`\`

Three different rules, three different reasons.

## How to read one

Every violation carries four things: what rule it broke, what was found, why it is wrong in this system, and a fix with a confidence.

- **exact** means the engine knows the right answer. The literal equals a token's value.
- **nearest** means it found the closest thing on the scale and you should look. \`14px\` is not on the scale; \`var(--spacing-3)\` is 12px.
- **none** means the engine knows the code is wrong and cannot say what is right. The substitution rule usually lands here: replacing a hand-styled button with the real one is your call, not a mechanical edit.

That last distinction matters more than it looks. A tool that always proposes an edit teaches you to accept edits. The confidence is the engine telling you when to think.

## Narrowing it

\`\`\`bash
npx zengin check src/Actions.tsx     # one file or directory
npx zengin check --changed            # what git says changed
npx zengin check --staged             # what is about to be committed
\`\`\`

## Next

[The seven rules](#rules), or [Scope and ownership](#scope) for why some files are judged differently.`,
  },
  {
    slug: "existing-project",
    section: "Getting started",
    title: "An existing project",
    summary: "Derive the definitions from the system you already have.",
    body: `# An existing project

You do not have to start over, and you should not. \`zengin init\` reads the system a project already uses and writes the definitions from it.

The CLI is \`@zenginui/cli\`. Until it is one of the project's dependencies, name the package: the npm name \`zengin\` belongs to something else, so a bare \`npx zengin\` fails.

\`\`\`bash
npm install --save-dev @zenginui/cli   # then every command is npx zengin <command>
npx -p @zenginui/cli zengin init       # or once, without installing
\`\`\`

## From a shadcn/ui project

\`\`\`bash
npx zengin init --from shadcn
\`\`\`

It reads the theme variables in your global stylesheet, the radius and font overrides in the Tailwind config, and the variant functions in \`components/ui\`, and writes \`zengin/tokens.json\`, \`zengin/components.json\` and a config. It declares \`components/ui/**\` owned and the theme directory as foundation, and starts \`classname-policy\` at \`warn\`, because shadcn projects use \`className\` freely and a team should tighten that per component rather than be flooded on day one.

## From any installed design system

\`\`\`bash
npx zengin init --from package @your/design-system
\`\`\`

Tokens come from the package's stylesheet, with the variable names kept exactly as they are, so a fix reads \`var(--surface-base)\` and not some renamed equivalent. The component manifest comes from the package's type declarations: props, enum values, and the element whose attributes pass through. Types it cannot open, from another library, are recorded as passthrough rather than guessed at.

It reads the package the way a monorepo ships it:

- **Barrels and source.** The types entry is followed through \`export * from\`. A package whose types are its TypeScript source (\`"types": "./src/index.ts"\`, the usual shape of an internal package) is read as source, cva variants included.
- **Tokens wherever they live.** If the package's own stylesheets define none, the project's \`:root\` stylesheets are read, then stylesheets it imports by relative path, then the package's dependencies. Name them outright with \`--tokens path/to/theme.css\`.
- **Tailwind.** \`@theme\` blocks are listed in \`classes.css\`, so the utilities they define resolve. A Tailwind 3 project resolves classes through its \`tailwind.config\`, which the engine loads as Tailwind's build does. If the design system's own code styles with Tailwind's palette, the config allows the palette.
- **Scope.** \`scope.include\` comes from what the project already tells its tools: \`tsconfig.json\`'s \`include\`, Tailwind 3's \`content\`, Tailwind 4's \`@source\`.

The report says where each of these came from. It also warns when \`node_modules\` holds a copy of a package whose source sits in the same workspace, since a published build behind the source makes new props read as unknown.

## What to expect on the first run

A real codebase reports hundreds of violations on day one and that is the normal result, not a failure. The three field tests in the repository each did. Work in this order:

1. Set \`scope.foundations\` to the stylesheets that legitimately hold literals: your theme layer. Literals live there and nowhere else.
2. Set \`scope.ownership\` to the directories you have taken ownership of. Contract and substitution rules switch off there.
3. Turn the noisiest rule down to \`warn\` while you clear the rest, then bring it back to \`error\`.

## Components you wrote yourself

A project with its own components should also run [\`zengin define\`](#define), which reads them and writes their contracts into the manifest. Without it, the rest of your project is not held to your own components.

## Next

[Scope and ownership](#scope).`,
  },

  // ---------------------------------------------------------------- The engine
  {
    slug: "how-it-works",
    section: "The engine",
    title: "How it works",
    summary: "Definitions in, violations with fixes out. No model in the loop.",
    body: `# How it works

The engine takes two inputs and produces one output.

## The definitions

\`zengin/tokens.json\` is the W3C design-token format: names, values, types. \`zengin/components.json\` is a manifest, one entry per component, recording what it accepts and what it controls.

\`\`\`json
{
  "name": "Button",
  "export": { "from": "@/components/ui", "name": "Button" },
  "extends": "button",
  "replaces": ["button", "@headlessui/react#Button"],
  "props": {
    "variant": { "type": "enum", "values": ["solid", "soft", "ghost", "link"], "default": "solid" },
    "tone": { "type": "enum", "values": ["neutral", "primary", "danger"] }
  },
  "className": { "allow": ["margin", "width", "position"] },
  "owns": { "background-color": "tone", "padding": "size", "border-radius": null }
}
\`\`\`

\`owns\` is the interesting field. It says which CSS properties the component controls, and which prop controls each. That is what lets the engine reject \`className\` that fights the component instead of placing it.

## The pass

The engine parses your TSX and CSS, resolves class names through your own stylesheets (and Tailwind, if you use it), and checks every declaration it finds against those two files. It is a compiler pass, not a search: it knows that \`gap-3\` resolves to \`gap: 0.75rem\`, and judges the declaration rather than the string.

## Determinism, and why it is the point

The same input always produces the same violations. That is what makes the rest possible:

- An agent can call it mid-generation and fix its own output before a file is ever written.
- A hook can block a write with the violations as the reason.
- CI gives the same answer your editor gave, so nobody argues with the build.
- The counts can be tracked over time, because a change in the number means a change in the code.

A model reviewing your code would be slower, unreproducible, and wrong in ways nobody could classify. Speed matters here too: a hundred files in well under a second is what makes it usable on every keystroke.

## Next

[The seven rules](#rules).`,
  },
  {
    slug: "rules",
    section: "The engine",
    title: "The seven rules",
    summary: "Three families: the tokens, the contracts, and the system rebuilt by hand.",
    body: `# The seven rules

Seven rule kinds in three families. Each one answers a different way of leaving the system.

## Foundation: the tokens

**\`color-literal\`** finds a color literal where a token reference is required, in a class, an inline style, a prop that paints or CSS. Props that paint are \`stroke="#8884d8"\` on a chart, a \`COLORS\` array behind \`fill={COLORS[i]}\`, a color in a chart's \`config\` or \`data\`, and SVG drawn from data. Artwork, an SVG whose shapes are all written down, keeps its own colors. Hex, \`rgb()\`, \`oklch()\` and named colors all count. A literal that happens to equal a token's value is still a violation, because it will not follow a theme change. That is the whole point of the rule, and it is the one people argue with until the first rebrand.

The fix is matched against what the project paints: the brand's values where \`src/theme/brand.css\` sets them, the token files' elsewhere, light first and then dark. In a project whose brand makes primary \`#1E6B3C\`, that literal is \`color.primary\`, and its dark lime is \`color.primary\` too. The message says where the value it matched lives: the project's brand, the default theme, or dark.

**\`spacing-literal\`** finds an arbitrary length on margin, padding, gap or scroll offsets that is not on the spacing scale. Position offsets are coordinates, not spacing, and are left alone.

**\`token-reference\`** finds a utility class or \`var()\` reference to a token that does not exist, in a namespace your system defines tokens for. This catches the typo and the token that was renamed underneath a file.

## Contract: the components

**\`unknown-prop\`** finds a prop a system component does not declare. DOM attributes, \`aria-\`, \`data-\` and \`on*\` handlers pass through, because a component that extends an element accepts them.

**\`unknown-prop-value\`** finds an enum value the component does not accept, including one that exists in a newer version of the system than your project pins. A compound value like \`variant="ghost-danger"\` is decomposed into the props that actually express it.

**\`classname-policy\`** finds \`className\` or \`style\` on a system component setting a property the component owns. \`className\` is a placement API, for margin, width, flex and grid participation, position and display. It is not a styling API. Which properties count is per component, from the manifest's \`owns\`.

## Substitution: the system rebuilt by hand

**\`component-substitution\`** is the rule the others exist to support. It fires on an import from a package your system shadows, on a raw element styled with two or more properties a system component owns, and on a raw element styled with your system's own variant function.

This is the one that catches the expensive case: not someone using the system wrong, but someone not using it at all while producing something that looks identical. It is also the rule nobody can write by hand in a conventional linter, because it needs the manifest to know what a Button owns before it can recognise a \`div\` pretending to be one.

## Turning them up and down

\`\`\`yaml
rules:
  color-literal: { severity: error, allow: semantic }
  spacing-literal: error
  classname-policy: warn
  component-substitution:
    severity: error
    map: { "@headlessui/react#Dialog": Dialog }
\`\`\`

\`allow: semantic\` accepts palette utilities that name a semantic token and rejects raw ones. \`map\` teaches the substitution rule about an import your manifest does not already shadow. Any rule can be \`off\`, which is honest and visible, unlike a suppression scattered through the code.

## Next

[Scope and ownership](#scope).`,
  },
  {
    slug: "scope",
    section: "The engine",
    title: "Scope and ownership",
    summary: "Four kinds of file, judged differently, on purpose.",
    body: `# Scope and ownership

Not every file should be judged the same way. The engine sorts each one into four kinds.

\`\`\`yaml
scope:
  include: ["src/**/*.{ts,tsx,css}"]
  exclude: ["**/*.stories.tsx", "**/*.test.tsx"]
  foundations: ["src/theme/**"]
  ownership: ["src/components/ui/**"]
\`\`\`

## Consumer

Everything in scope that is not foundation or owned. All seven rules apply. This is most of your application.

## Foundation

Your theme layer: the files that define the tokens. Literals live here and nowhere else, so foundation rules do not run. This is not an escape hatch, it is where the values are supposed to be.

## Owned

A component you have taken ownership of. Contract and substitution rules switch off, because a forked component is yours to style and the manifest is no longer the authority on it.

Foundation rules stay on. Owning a component does not license a hardcoded color inside it, and this is deliberate: the tokens are the system's floor, and a component that hardcodes a hex will not follow a theme change no matter who owns it.

A file is owned if it matches an \`ownership\` path, or if it carries the pragma the generator writes:

\`\`\`ts
/* zengin-owned Button, forked from @zenginui/ui@0.2.0, sha 6669982b4711 */
\`\`\`

That pragma is what [\`zengin upgrade\`](#upgrade) reads later to tell your edit from the system's.

## Excluded

Stories and tests by default. They demonstrate misuse on purpose.

## The trap worth naming

Ownership silences the contract rules for the file itself, which is correct, and it used to leave the rest of your project unable to be held to that component. That is what [\`zengin define\`](#define) fixes: it reads the components you own and writes their contracts into the manifest, so a misspelled prop on your own component is caught like any other.

## Next

[Suppressions](#suppressions).`,
  },
  {
    slug: "suppressions",
    section: "The engine",
    title: "Suppressions",
    summary: "One line, one violation, and always a reason.",
    body: `# Suppressions

Sometimes the code is right and the rule does not know it. Say so on the line above:

\`\`\`tsx
// zengin-allow color-literal: hero gradient, approved in brand review
<div style={{ background: "linear-gradient(#FF5F3D, #D7472F)" }} />
\`\`\`

## The rules about the rule

One comment suppresses one violation on the next line. It names the rule. And it carries a reason after the colon.

**A comment with no reason suppresses nothing.** The violation still reports, and the engine tells you the comment was ignored. This is the single most opinionated decision in the tool and it is deliberate: a suppression without a reason is indistinguishable from giving up, and a codebase full of them is a system nobody believes in.

## When the rule is right and so is the code

\`component-substitution\` reports a raw element styled like a system component, and sometimes that is the point: a checkbox drawn inside a row that is itself a button, because a real Checkbox would nest one button inside another. The finding is fair, the code is correct, and the reason belongs next to it, where the next reader finds it:

\`\`\`tsx
{/* zengin-allow component-substitution: the row is the button; a Checkbox here would nest buttons */}
<span className={checkboxVariants({ size: "sm" })} aria-hidden />
\`\`\`

That is the expected answer, not a workaround: the engine cannot see that the element is presentational, and the comment says it once, with the reason, in the file.

## They are counted

Every suppression appears in the inventory, and the rollup tracks the total over time. A number that climbs steadily says the rules are wrong for this codebase, which is useful information about the rules rather than about the developers.

Suppressions without reasons are counted separately, which is how a team finds the ones that were never really decisions.

## When to turn a rule off instead

If you are writing the same suppression in twenty files, turn the rule down in the config or scope it to a path:

\`\`\`yaml
rules:
  color-literal: { severity: error, except: ["src/illustrations/**"] }
\`\`\`

One visible decision in one file beats twenty invisible ones scattered through the code.

## Next

[The MCP server](#mcp).`,
  },

  // ---------------------------------------------------------------- Where it runs
  {
    slug: "mcp",
    section: "Where it runs",
    title: "The MCP server",
    summary: "Four tools an agent calls before it commits to an answer.",
    body: `# The MCP server

The engine's most useful position is inside the agent's loop, before a file exists.

\`\`\`json
{
  "mcpServers": {
    "zengin": {
      "command": "zengin-mcp",
      "env": { "ZENGIN_CONFIG": "zengin.config.yaml" }
    }
  }
}
\`\`\`

\`zengin create\` writes this file for you, as \`.mcp.json\`, which is where Claude Code reads it.

## Other agents

It is a standard stdio server, so any agent that launches local MCP servers can run it. Without \`ZENGIN_CONFIG\` it finds the nearest \`zengin.config.yaml\` above the folder the agent was started in. Two more agents are tested:

\`\`\`bash
# Codex CLI: once, for every project you open with it
codex mcp add zengin -- npx -y @zenginui/mcp
\`\`\`

For Cursor, put the same \`mcpServers\` block in \`.cursor/mcp.json\` at the project root, then approve the server the first time Cursor asks.

## Over HTTP

For a client that takes a URL rather than launching a process, the same tools speak Streamable HTTP:

\`\`\`bash
npx -y @zenginui/mcp --http                   # http://127.0.0.1:3333/mcp
\`\`\`

It keeps nothing between requests, so it can run as several instances behind a load balancer, and \`GET /\` answers health checks. On your machine it accepts only local \`Host\` headers. Anywhere else it needs \`ZENGIN_MCP_TOKEN\` in the environment, which clients send as a bearer token, or \`--public\`, which serves without auth and leaves out \`zengin_get_violations\`, the one tool that returns the contents of your files. Hosted on a checkout of your repository, it checks against that checkout.

ChatGPT reaches servers over a public HTTPS URL or OpenAI's Secure MCP Tunnel, not a localhost URL, so either way can carry this server. Neither has been run against ChatGPT yet.

## The tools

**\`zengin_describe_system\`** returns the tokens and the component contracts. An agent calls it before it plans, so it writes against the real system instead of a guess.

**\`zengin_check_code\`** takes a snippet and returns violations with fixes, without touching disk. This is the one that changes behaviour: the agent checks what it is about to write, and corrects itself.

**\`zengin_get_violations\`** checks the files in scope, or only the ones that changed.

**\`zengin_explain_rules\`** returns what each rule means and how to suppress one, in the same words every other surface uses.

## Why this beats a context file

A rules document in the prompt is a request the model may or may not honour, and it competes with everything else for attention. A tool call returns a fact. The agent does not have to remember the spacing scale; it has to call a function that knows it.

## Next

[The editor hook](#hook).`,
  },
  {
    slug: "hook",
    section: "Where it runs",
    title: "The editor hook",
    summary: "Every write checked, and blocked with the reason.",
    body: `# The editor hook

The MCP server relies on the agent choosing to call it. The hook does not.

\`zengin create\` registers a Claude Code \`PostToolUse\` hook that runs after every file write. If the write introduced violations, the hook blocks it and returns them as the reason, which the agent then reads and fixes.

\`\`\`json
{
  "hooks": {
    "PostToolUse": [
      { "matcher": "Write|Edit", "hooks": [{ "type": "command", "command": "zengin-hook" }] }
    ]
  }
}
\`\`\`

## What it feels like

The agent writes a component with a hardcoded color. The write is refused with the violation and the fix. The agent rewrites it using the token. You never see the first version.

This is the difference between a tool that reports and a tool that holds a line. Reporting happens after the fact and competes for someone's attention. Blocking happens at the moment the mistake is made, when it is cheapest to fix and nobody has built on top of it yet.

## Next

[The CLI and CI](#cli-ci).`,
  },
  {
    slug: "cli-ci",
    section: "Where it runs",
    title: "The CLI and CI",
    summary: "The same answer in the terminal and on the pull request.",
    body: `# The CLI and CI

\`\`\`bash
npx zengin check                    # everything in scope
npx zengin check --changed          # what git says changed
npx zengin check --staged           # pre-commit
npx zengin check --format github    # annotations on the pull request
npx zengin check --format json      # for anything else
\`\`\`

## Pre-commit

\`\`\`bash
npx zengin check --staged --fail-on error
\`\`\`

Exit code 1 when anything at or above the threshold is found, so any hook runner will do.

## On a pull request

\`\`\`yaml
- run: npx zengin check --changed --format github
\`\`\`

The \`github\` format writes annotations, so a violation appears on the line in the diff rather than in a log nobody opens.

## Why --changed matters on adoption

A codebase adopting Zengin starts with a real backlog. Checking only what changed means the number that gates the build is the number the author is responsible for, and the backlog comes down on its own as files get touched. Gating the whole repository on day one gets the tool turned off in a week.

## Next

[The rollup](#rollup).`,
  },
  {
    slug: "rollup",
    section: "Where it runs",
    title: "The rollup",
    summary: "Whether the system is winning, across every repository that uses it.",
    body: `# The rollup

One repository's check answers whether that code is on the system. A design-system team needs the other question: is the system being adopted, everywhere, over time.

\`\`\`bash
# in each consuming repository, on every push to main
npx zengin report --into ../reports

# wherever the reports collect
npx zengin rollup ../reports --format html --out public/rollup/index.html
\`\`\`

## What a snapshot records

More than violations. Each report carries an inventory: which components are used and how often, which files are owned and what version they were forked from, how many suppressions there are and how many of those have no reason, and which components are used without a contract.

## What the rollup shows

Drift and adoption per repository, the deltas between runs, and the trend over time as a chart and a sparkline per repo. The directory of snapshots is the history, so nothing needs a database.

Zengin hosts its own at [zengin.timurtek.com/rollup](https://zengin.timurtek.com/rollup/), built from the example apps in the repository on every push.

## The number that matters

Not the violation count. The ratio of owned components that have drifted from their upstream version, and the suppression count without reasons. Those two say whether the system is a living thing or a folder people copy from.

## Next

[Themes and brand](#themes).`,
  },

  // ---------------------------------------------------------------- Making it yours
  {
    slug: "themes",
    section: "Making it yours",
    title: "Themes and brand",
    summary: "The whole look is one file of token overrides.",
    body: `# Themes and brand

\`\`\`bash
npx zengin theme            # what is available
npx zengin theme brutal     # swap the look
\`\`\`

Six themes ship: \`default\`, \`zengin\`, \`meadow\`, \`plex\`, \`spec-sheet\`, \`brutal\`. A theme is a file of token overrides and nothing else. No component CSS changes, because components never name a color.

## A brand from one color

\`\`\`bash
npx zengin brand --name Acme --primary "#D7472F"
npx zengin brand --name Acme --logo logo.svg
\`\`\`

It derives a full palette, checks every foreground and background pair against WCAG AA and adjusts until they pass, and writes the favicon and a wordmark. From an SVG logo it takes the primary color out of the file.

\`--radius sharp|soft|round\` sets the corner scale in the same pass.

The palette includes [colors for charts](#charts). For a brand made before those existed, \`npx zengin brand --charts\` adds them and changes nothing else.

## Why this works

Every component reads \`var(--color-primary)\`, never \`#D7472F\`. That indirection is what the \`color-literal\` rule exists to protect, and this is the payoff: the brand is one file, and changing it changes everything at once, with the engine telling you about any file that will not follow.

That last part is the one people underestimate. Without an engine, a rebrand is "change the tokens and hope". With one, a rebrand is "change the tokens, then read the list of every place that hardcoded the old value".

## Next

[Fonts and icons](#fonts-icons).`,
  },
  {
    slug: "fonts-icons",
    section: "Making it yours",
    title: "Fonts and icons",
    summary: "A typeface pairing and an icon set, each by name.",
    body: `# Fonts and icons

## Fonts

\`\`\`bash
npx zengin fonts                    # the pairings
npx zengin fonts fraunces           # set display, text and code faces
npx zengin fonts fraunces --self-host
\`\`\`

Ten curated pairings. Each sets three tokens, for headlines, body text and code, at the weights the components actually use, and rewrites the stylesheet link. \`--self-host\` downloads the woff2 files into \`public/fonts\` and writes the \`@font-face\` rules, so Google is not in your runtime.

## Icons

\`\`\`bash
npx zengin icons                    # the sets
npx zengin icons tabler
\`\`\`

Zengin UI exports \`Icon\`, a vocabulary of 63 named glyphs, and the components draw their own chevrons, checks and close buttons from it. \`zengin icons\` rewrites \`src/lib/icons.tsx\` so the same names are drawn by a different set: \`lucide\`, \`tabler\`, \`phosphor\`, \`heroicons\`, \`feather\`, \`radix\`, \`material\` or \`bootstrap\`.

**The names in your code never change.** \`<Icon.Search />\` is \`<Icon.Search />\` whichever set draws it. Every mapping is checked against the set's real exports when the registry is built, so a name that does not exist in a set is caught before you install it, not at runtime.

## Next

[Components you add](#add).`,
  },
  {
    slug: "figma",
    section: "Making it yours",
    title: "Figma",
    summary: "The system in a Figma file, generated from the same definitions, and back.",
    isNew: true,
    body: `# Figma

Zengin UI has a Figma file: [Zengin Design System on the Figma Community](https://www.figma.com/community/file/1690362604194768605). Duplicate it and you have the variables, six themes, the text styles and 39 components, each with the props the code has. The newest ones, such as \`Board\` and \`MapChart\`, are in the code and not in the file yet.

It is generated, not redrawn. That is the only way a design file stays true: the variables come from \`zengin/tokens.json\` and \`tokens.dark.json\`, and the components are built against \`zengin/components.json\`, the same files the engine checks code against.

## Variables

Two collections.

- **Zengin** holds every token, named like the token with slashes for dots: \`color.primary.soft\` is \`color/primary/soft\`. Its modes are Light and Dark, and each variable's code syntax is its CSS custom property, so Dev Mode shows \`var(--color-primary-soft)\`. Bind to this one.
- **Theme** holds what each registry theme overrides, one mode per theme: default, zengin, meadow, plex, spec-sheet, brutal. It is kept out of every picker; the Zengin tokens a theme changes point into it.

Set Theme and Zengin on a frame and everything inside re-themes: meadow in dark, brutal in light. Six themes in two schemes would need twelve modes in one collection, and a Professional plan allows ten; two collections need six.

## Your tokens, your file

\`\`\`bash
npx zengin figma export                       # figma/variables.json: the Zengin collection, in your brand
npx zengin figma export --no-brand            # the system's defaults, without src/theme/brand.css
npx zengin figma export --themes themes       # plus a Theme mode per themes/<name>/brand.css
npx zengin figma plugin                       # a plugin that imports that payload into any file
\`\`\`

Your brand comes with it. \`src/theme/brand.css\` overrides the token files in the browser, so \`export\` lays it over them the same way: the light block (\`:root, [data-theme="light"]\`) for Light, the \`[data-theme="dark"]\` block for Dark, and anything set only in the light block, fonts, radii, text sizes, in both, as the cascade has it. The \`prefers-color-scheme\` copy of the dark block is skipped. The output lists every token the brand overrode, its custom properties that name no token, and anything Figma cannot hold, \`color-mix()\` or \`calc()\`, where the token's default stands. \`--brand <file>\` reads another file; \`--themes\` leaves your brand out, because each theme is a brand of its own.

The REST endpoint for writing variables is Enterprise-only, which is why there is a plugin: in Figma, Plugins, Development, Import plugin from manifest. Import pastes the payload; Export produces what the next command reads.

## Back into code

\`\`\`bash
npx zengin figma import figma/local.json              # a report of what a designer changed
npx zengin figma import figma/local.json --write      # and the token files updated
npx zengin figma import figma/local.json --theme meadow
\`\`\`

The token files hold the system's defaults and \`brand.css\` holds your brand, so a change comes back to the file that owns it. A token your brand sets is compared with the brand's value, and a designer's change to it is reported as \`brand\`, to make in \`brand.css\`; \`--write\` never copies it into \`tokens.json\`. Everything else is written there.

Values come back in the token's own unit, a rem stays a rem. Aliases are followed into the Theme collection, its default mode unless \`--theme\` names another. A font holds its first family in Figma, the one a font picker can load; a changed family goes back in front of the stack's fallbacks.

## Code Connect

\`\`\`bash
npx zengin figma connect --map figma/map.json   # one template per mapped component
npx @figma/code-connect connect parse           # check them locally
npx @figma/code-connect connect publish         # needs a Figma access token
\`\`\`

\`map.json\` is \`{ "Button": "https://www.figma.com/design/…?node-id=…" }\`. Each template reads the Figma properties named like the props, Variant, Tone, Size, Loading, and renders the snippet Dev Mode shows, importing from the \`system.package\` in your \`zengin.config.yaml\`. Props a canvas has no use for, \`defaultValue\`, \`name\`, \`id\`, image URLs, are left out.

## What Figma cannot hold

- **Inter Tight** is not in Figma's font catalog. The zengin theme's headlines use Inter in the file; install Inter Tight and set the variable back.
- **Shadows** are CSS lists, so the shadow styles hold the default theme's values. Brutal's hard offsets live in code.
- **Booleans that change nothing at rest**, a Card's interactive or a Table's sticky header, are properties for the mapping and described on the component.

## Next

[Components you add](#add).`,
  },
  {
    slug: "add",
    section: "Making it yours",
    title: "Components you add",
    summary: "More from the registry, into your project as source.",
    body: `# Components you add

\`\`\`bash
npx zengin add dialog tooltip table
\`\`\`

Each one arrives as source in \`src/components/ui\`, with its stylesheet imported, its story written, its manifest entry added, its dependencies installed, and a line appended to the barrel. The files carry the ownership pragma, so \`zengin upgrade\` can reason about them later.

Every item is in [the hosted Storybook](https://zengin.timurtek.com/storybook/) with its manifest-driven controls, which is the fastest way to decide what you want before you add it.

## The tokens they need

A component added today may read a token family added today, and your \`zengin/tokens.json\` is as old as
your project. So \`add\` carries the tokens the arriving component actually reads, from the same registry and
the same version, and says which ones:

\`\`\`
Added 1 token to zengin/tokens.json that the new component read: --tracking-wider.
  Your own values were not touched. Run zengin tokens to rebuild the stylesheet.
\`\`\`

Only names your definitions lack entirely. A token you gave your own value is your brand, and it stays.
Without this the component installs, its stylesheet reads a custom property nothing defines, and
[\`zengin check\`](#first-check) fails a project that was just told it was up to date — which is exactly how
this was found.

## The packages they need

Adding a component writes its files and tells you what it needs from npm. It does not install anything unless you ask:

\`\`\`bash
npx zengin add combobox --install
\`\`\`

The package manager comes from your lockfile, so the command is the one your project actually uses. Without the flag the output ends with that command and the project will not typecheck until you run it — a missing peer dependency reads like a broken component otherwise, which is exactly how it read to the first person who hit it.

## A name it does not know

One wrong name no longer costs you the batch. The names the registry knows go in, and the one it does not comes back with its nearest match and the full list:

\`\`\`
$ npx zengin add button card dialog codeblock

Added button, card, dialog from https://zengin.timurtek.com/r (Zengin UI 0.1.0).

Not added, because the registry has no such item:
  codeblock  — did you mean code-block?
\`\`\`

## A story that is held back

A component's story ships with the component, and some stories demonstrate the component inside another one — a Loader inside a Message, for instance. If your project does not have that other component, the story is withheld rather than written, and \`add\` says which one it skipped and what would bring it in. The alternative was a project that does not compile the moment it is created.

## The registry

It is static JSON. The public one is served at [zengin.timurtek.com/r](https://zengin.timurtek.com/r/index.json), rebuilt on every deploy. Point somewhere else with \`--registry\`:

\`\`\`bash
npx zengin add card --registry https://design.acme.com/r
ZENGIN_REGISTRY=./our-registry npx zengin add card
\`\`\`

A private registry of your own components is the same shape at a different URL. There is no server to run.

## What is in it

Components, templates, themes, font pairings, icon sets, and the shared library files. \`npx zengin registry build --out public/r\` builds one from a Zengin repository checkout.

## Next

[Components you write](#define).`,
  },
  {
    slug: "define",
    section: "Making it yours",
    title: "Components you write",
    summary: "A component you invented, held to the same rules as the rest.",
    isNew: true,
    body: `# Components you write

Sooner or later your design needs something the system does not have. You write it, in \`src/components/ui\`, where the contract and substitution rules are off so the file may style itself freely.

That is right for the file and wrong for everyone else. Nothing tells the rest of your project what the component accepts, so a misspelled prop or an invented variant passes. The component joined the system's surface without joining its rules.

\`\`\`bash
npx zengin define            # a report
npx zengin define --write    # apply it
\`\`\`

## What it reads

Everything comes from what the component already declares, so there is nothing new to maintain.

- **Props** from its TypeScript types, with named aliases opened, so \`tone?: ThresholdTone\` becomes the enum it is rather than an opaque value.
- **Defaults** from the destructuring in the component's own signature.
- **\`extends\`** from the element whose attributes pass through, so \`InputHTMLAttributes<HTMLInputElement>\` records that it is an input.
- **\`owns\`** from its stylesheet. A property set under \`[data-tone="..."]\` is controlled by \`tone\`; one set under a state the component sets for itself, like \`[data-disabled]\`, is controlled by nobody and recorded as \`null\`.

It also exports the component from your barrel, because a definition nobody can import changes nothing.

## The result

\`\`\`
error  unknown-prop-value  Threshold has no tone "scarcity".
                           Valid: neutral, primary, danger.
error  unknown-prop        Threshold has no prop "wobble".
                           Props: label, size, tone, showValue.
\`\`\`

Your own component, enforced like any other.

## It never removes

A prop your manifest carries that the source cannot see, from a passthrough type or a compound component, survives. A hand-declared enum beats a type the walker could not open. And where your manifest and your stylesheet disagree about which prop controls a property, the manifest wins and the disagreement is reported:

\`\`\`
The manifest and the stylesheet disagree (1). The manifest was kept:
  Button.background-color: manifest says tone, stylesheet says variant
\`\`\`

That report is worth reading rather than clearing. One side of each disagreement is wrong.

## Next

[A different design in one place](#declared-differences).`,
  },
  {
    slug: "declared-differences",
    section: "Making it yours",
    title: "A different design in one place",
    summary: "Say that part of the project is meant to look different, in the definitions.",
    isNew: true,
    body: `# A different design in one place

A marketing page and an application are not the same design. The marketing button is a pill; the application button is not. Both are correct.

Until you can say that, the only ways to express it are to run two systems or to suppress a rule on every line, and both spell a deliberate difference as drift.

\`\`\`yaml
profiles:
  - name: marketing
    include: ["src/marketing/**"]
    tokens: zengin/tokens.marketing.json
    components:
      Button:
        props:
          shape: { type: enum, values: [pill, square] }
        owns: { border-radius: shape }
\`\`\`

## How it resolves

Each file is checked against the first entry whose \`include\` matches it, and against the base system when none does. So \`shape="pill"\` is correct under \`src/marketing\` and still a violation in the application, reported against that part's own list of valid values.

The point is not to loosen the rule. It is to say which rule applies where, once, in a file everyone can read.

## What it may change

Token values, layered over the base so the file carries only what differs, and a component's \`props\`, \`owns\` and \`className\` policy, merged over the base entry by name.

## What it may not

Add or remove a component. A different set of components is a different system, not a different look, and the engine refuses the config rather than checking half of one.

## In the rollup

The inventory records which profile checked each file, so a rollup shows the split rather than averaging two designs into one misleading number.

## Next

[Upgrading](#upgrade).`,
  },
  {
    slug: "doctor",
    section: "Making it yours",
    title: "Checking the project itself",
    summary: "Is this project's plumbing what this version of Zengin expects?",
    body: `# Checking the project itself

\`\`\`bash
npx zengin doctor
\`\`\`

Every other command answers a question about your code. This one answers a question about the project: the
agent wiring, the version pins, the definitions and the generated files. It is all local — no network, no
clock — so it gives the same answer every time.

## Why it exists

A project is wired to Zengin once, when it is created, and never again. [\`zengin upgrade\`](#upgrade) carries
the owned components forward; nothing carries the rest. So a project created before a fix keeps that fault for
as long as it lives, and nothing tells it.

That is not hypothetical. Projects created before 0.4.0 wrote the MCP server and the edit hook as bare
binaries, which an agent cannot launch — they live in \`node_modules/.bin\`, on PATH inside an npm script and
nowhere else. Those projects' enforcement loop never ran, and **a loop that never runs looks exactly like a
project that never drifts**: no errors, no warnings, nothing.

## What it checks

| | |
| --- | --- |
| Agent wiring | \`.mcp.json\` and the PostToolUse hook: present, and in a form an agent can actually launch |
| Version pins | whether this project's \`@zenginui/*\` ranges still admit what this Zengin pins |
| Definitions | \`zengin/tokens.json\` and \`zengin/components.json\` exist and parse |
| Generated CSS | \`src/styles/generated/tokens.css\` exists, and is not older than the tokens it came from |
| Component wiring | every component on disk is in the manifest, the barrel, and the stylesheet index |

An **error** means something is configured and broken. A **warning** means something is absent, or different
from what \`create\` writes — which may be exactly what you meant. It exits 1 on any error, so CI can run it.

## Repairing

\`\`\`bash
npx zengin doctor --fix
\`\`\`

\`--fix\` rewrites the files Zengin itself writes: the MCP entry (leaving every other server alone), the hook,
the missing stylesheet imports and barrel lines, and the generated tokens. It then looks again and reports what
is true afterwards.

It will not touch your dependencies. Changing a pin means running an install, and that is yours to do — doctor
prints the command.

**The MCP server and the hook are read when an agent session starts**, so open a new session after a repair.
The command says so too.

## On a project that predates the command

Old pins mean the project's own \`zengin\` is old, and \`npx zengin doctor\` would run that old copy, which has no
doctor in it. Ask for the current one explicitly:

\`\`\`bash
npx -y @zenginui/cli@latest doctor
\`\`\`

## Next

[What changed upstream](#upgrade).\``,
  },
  {
    slug: "upgrade",
    section: "Making it yours",
    title: "Upgrading",
    summary: "Take what changed upstream without losing what you changed.",
    body: `# Upgrading

You own your components, which is the point, and it is also the classic problem with copying source: the upstream improves and you never get it.

\`\`\`bash
npx zengin upgrade            # a report
npx zengin upgrade --write    # apply the safe part
\`\`\`

## How it can tell

Every copied file carries a pragma with the version it came from and a hash of exactly what was copied:

\`\`\`ts
/* zengin-owned Button, forked from @zenginui/ui@0.2.0, sha 6669982b4711 */
\`\`\`

Comparing the hash of the file on disk against that record says whether you edited it. Comparing the upstream against the recorded version says whether the system changed. Those two answers give five states:

| State | What it means |
| --- | --- |
| **current** | Nothing changed on either side. |
| **upstream** | The system changed, you did not. Safe to take. |
| **local** | You changed it, the system did not. Yours; left alone. |
| **conflict** | Both changed. The report shows the diff and you decide. |
| **gone** | The component no longer exists upstream. |

\`--write\` takes the upstream ones and moves the pinned version. \`--force\` takes upstream over a conflict, discarding your edit, which is why it is a separate flag.

## What a conflict looks like

The report prints a real diff of both sides, so the decision is made with the change in front of you rather than from a filename.

## Your definitions

The components in \`src/components/ui\` each record the version they were copied from, which is how upgrade tells
*current* from *edited*. \`zengin/tokens.json\` records nothing — JSON has no comments — so it used to sit outside
this command entirely, and a project a release behind on its tokens was told everything was current.

The definitions are compared token by token instead:

\`\`\`
  tokens    8 the registry defines and this project does not: --tracking-tighter, --tracking-tight, ...
  yours     1 token with your own value, left alone: --color-primary
\`\`\`

**\`--write\` is additive.** It adds what you are missing and never touches a value you changed, because a brand
that upgrade could overwrite would not be yours.

## Next

[CLI reference](#cli-reference).`,
  },

  // ---------------------------------------------------------------- Charts and dashboards
  {
    slug: "charts",
    section: "Charts and dashboards",
    title: "Charts",
    summary: "Eight chart components in your brand's colors, with examples you can hover.",
    isNew: true,
    body: `# Charts

Eight charts come with Zengin UI. They are plain SVG with no charting library behind them, and they take their colors from your tokens, in light and in dark. Hover to read a value, or focus a chart and use the arrow keys.

\`\`\`tsx
import { LineChart } from "@zenginui/ui";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];

export function Revenue() {
  return (
    <LineChart
      aria-label="Revenue by month"
      labels={months}
      series={[
        { name: "This year", values: [31200, 33800, 32900, 38400, 41200, 46800] },
        { name: "Last year", compare: true, values: [28100, 29400, 30200, 31800, 33500, 35100] },
      ]}
      format={{ currency: "USD" }}
      area
    />
  );
}
\`\`\`

{{line}}

All the numbers on this page are sample data.

## Which one

| To show | Use |
| --- | --- |
| Change over time | \`LineChart\`, with \`area\` for one amount |
| How a mix changes over time | \`LineChart\` with \`share\` |
| Amounts for a few names or periods | \`BarChart\` |
| A ranking, with each name readable | \`BarList\` |
| Parts of one whole, five at most | \`DonutChart\` |
| Whether two numbers move together | \`ScatterChart\` |
| Where there is more | \`MapChart\` |
| One number and its trend | \`StatTile\`, or \`Sparkline\` beside your own text |
| All of it, filtering together | \`Board\`, on [its own page](#dashboards) |

If you have a table and not an idea, [let the rules choose](#show).

## Shares of 100%

\`stacked\` piles the parts of a total up. \`share\` does the same and makes every point fill 100%, so you see the mix and not the growth. The panel still gives the amounts. Both work on \`LineChart\` and \`BarChart\`.

{{share}}

\`\`\`tsx
import { LineChart } from "@zenginui/ui";

export const Mix = () => (
  <LineChart
    aria-label="Share of revenue by channel"
    share
    endLabels
    labels={["Q1", "Q2", "Q3", "Q4"]}
    series={[
      { name: "Online", values: [52, 58, 61, 66] },
      { name: "Wholesale", values: [40, 38, 34, 30] },
      { name: "Subscriptions", values: [8, 19, 33, 52] },
    ]}
  />
);
\`\`\`

## Ranked lists

\`BarList\` is the one to reach for when people need to read the names. Give an item \`before\` and it shows the change. Set \`higherIsBetter={false}\` for refunds or churn, so a fall is the good news.

{{list}}

\`\`\`tsx
import { BarList } from "@zenginui/ui";

export const Products = () => (
  <BarList
    aria-label="Revenue by product"
    format={{ currency: "USD" }}
    items={[
      { name: "Gift box", value: 18400, before: 13900 },
      { name: "House blend", value: 15200, before: 15900 },
      { name: "Decaf", value: 6100, before: 5200 },
    ]}
  />
);
\`\`\`

## Parts of a whole

{{donut}}

\`\`\`tsx
import { DonutChart } from "@zenginui/ui";

export const Plans = () => (
  <DonutChart
    aria-label="Customers by plan"
    label="Customers"
    parts={[
      { name: "Starter", value: 420 },
      { name: "Team", value: 260 },
      { name: "Business", value: 90 },
    ]}
  />
);
\`\`\`

Past five parts, fold the rest into one toned \`neutral\`, or use a \`BarList\`.

## Two numbers at once

{{scatter}}

\`\`\`tsx
import { ScatterChart } from "@zenginui/ui";

export const Spend = () => (
  <ScatterChart
    aria-label="Orders against ad spend"
    xLabel="Spend"
    yLabel="Orders"
    xFormat={{ currency: "USD" }}
    points={[
      { x: 1200, y: 64, name: "Spring sale", group: "Search" },
      { x: 2100, y: 98, name: "Gift guide", group: "Social" },
    ]}
  />
);
\`\`\`

## Maps

\`MapChart\` shades US states or countries, or draws a dot for each latitude and longitude. The outlines are in the package, so there is no map service, no key and no request.

{{map}}

\`\`\`tsx
import { MapChart } from "@zenginui/ui";

export const Sales = () => (
  <MapChart
    aria-label="Sales by state"
    area="us-states"
    label="Sales"
    format={{ currency: "USD" }}
    places={[
      { place: "TX", value: 48200 },
      { place: "California", value: 61300 },
      { place: "NY", value: 39800 },
    ]}
  />
);

export const Stores = () => <MapChart aria-label="Our stores" area="us-states" label="Stores" spots={[{ lat: 30.27, lon: -97.74, name: "Austin" }]} />;
\`\`\`

A place is a two-letter code or an English name. There are no county, city or ZIP maps, and no zoom. Countries too small for the outline, such as Singapore, are listed under the map.

## The same everywhere

- **\`format\`** is plain data: \`"number"\`, \`"percent"\` (0.12 reads as 12%) or \`{ currency: "USD" }\`. The axis shortens, the panel does not. \`formatValue\` takes a function when none of these fit.
- **\`null\`** is a missing value. It draws nothing and reads "No data". It is never zero.
- **\`aria-label\`** is required. Every chart also carries its values as a table for screen readers, and \`showTable\` shows it to everyone.
- **\`cursor\` and \`onCursorChange\`** share one cursor between line and bar charts of the same period.
- **\`partial\`** on a line says the last period is still running: it is drawn dashed and reads "so far".
- **\`onSelect\` and \`selected\`** turn the parts of a \`BarList\`, \`DonutChart\` or \`MapChart\` into buttons, to filter the rest of the page.

Motion stops for readers who ask their system for less of it.

## Colors from your brand

The first series is your primary. The next four are \`--color-series-2\` to \`--color-series-5\`. \`zengin brand\` works them out from the primary: far enough apart for color-blind readers, visible on your background, and away from the colors that mean danger, success and warning. If you already have a brand file:

\`\`\`bash
npx zengin brand --charts
\`\`\`

It adds those colors and changes nothing else. Edit them afterwards if you like; a file that sets its own is left alone.

Colors run out at five on purpose. Past that, a reader is matching swatches and not reading a chart, so further series are neutral.

## Next

[A live dashboard](#dashboards).`,
  },
  {
    slug: "dashboards",
    section: "Charts and dashboards",
    title: "Dashboards",
    summary: "A board that filters itself, from rows your app already has.",
    isNew: true,
    body: `# Dashboards

\`Board\` takes rows and draws the dashboard: key numbers, charts that filter each other, a date range, a comparison, printing, and saving any chart as PNG, SVG or CSV. Click a product below and everything else narrows to it.

{{board}}

Sample data.

## Give it rows

\`\`\`tsx
import { Board } from "@zenginui/ui";

const spec = {
  fields: { revenue: { kind: "money", currency: "USD" } },
  range: "last-30-days",
  compare: "previous-period",
  views: [
    { chart: "stat", measure: "revenue" },
    { chart: "stat", measure: "orders" },
    { chart: "area", measure: "revenue", by: "date" },
    { chart: "bar", measure: "revenue", by: "product" },
    { chart: "donut", measure: "orders", by: "channel" },
  ],
} as const;

export function Sales({ rows }: { rows: Record<string, unknown>[] }) {
  return <Board title="Sales" data={rows} spec={spec} />;
}
\`\`\`

\`data\` is a list of objects, CSV text, or a table read with \`@zenginui/data\`. Leave \`spec\` out and the board works out what the columns mean and proposes its own views.

Keep the same \`data\` between renders, and define \`spec\` outside the component.

## Keep it live

The board never fetches. Your app owns the connection and tells the board how the last load went:

| Prop | What it does |
| --- | --- |
| \`status\` | \`ready\`, \`loading\` or \`error\`. With data already here, the last good numbers stay on screen |
| \`updatedAt\` | When the data was taken, shown as an age, so old numbers look old |
| \`onRetry\` | Adds a Try again button |
| \`lowerIsBetter\` | Columns where a fall is good news: \`["refunds"]\` |
| \`saveInUrl\` | Keeps the reader's choices in the web address, so a link opens the same view |

Two things to know before you ship one:

- **The rows are in the browser**, whether or not a filter shows them. Send only what the reader may see.
- **Past about 50,000 rows** a click takes around half a second. Add them up on the server first.

With \`saveInUrl\`, the names someone filters by are in the address. Leave it off if those are private.

## Start from a finished one

Two templates are dashboards you can hand over:

\`\`\`bash
npm create zengin@latest report -- --template marketing-report
npm create zengin@latest metrics -- --template saas-metrics
\`\`\`

**marketing-report** covers revenue, spend, revenue per dollar spent and cost per sale, by campaign and channel, with room for notes. **saas-metrics** covers recurring revenue, customers, churn and trials, by plan and region. Both open a CSV with the same column names without uploading it, and both print on two pages.

## The numbers on their own

\`@zenginui/data\` is the part that reads, chooses, refuses and adds up. It has no dependencies and no interface, so it runs on a server too:

\`\`\`ts
import { build, readTable, recommend } from "@zenginui/data";

const table = readTable("date,product,revenue\\n2026-12-01,Mug,120\\n2026-12-02,Mug,90\\n2026-12-02,Tee,210\\n", {
  fields: { revenue: { kind: "money", currency: "USD" } },
});

table.notices; // every doubt it had while reading, with the fix
recommend(table); // the charts that fit, best first, with reasons
const { ok, problems, charts } = build({ views: [{ chart: "bar", measure: "revenue", by: "product" }] }, table);
\`\`\`

## Next

[From a file to a page](#show), with no code at all.`,
  },
  {
    slug: "show",
    section: "Charts and dashboards",
    title: "Show a table",
    summary: "One command from a CSV file to a chart or a dashboard.",
    isNew: true,
    body: `# Show a table

\`zengin show\` turns a CSV or JSON file into a page: one HTML file that opens with a double-click, in your project's brand.

\`\`\`bash
npx zengin show sales.csv                                  # one chart, the one that fits
npx zengin show sales.csv --board                          # a dashboard
npx zengin show sales.csv --measure revenue --by product   # your choice of columns
npx zengin show sales.csv --split channel --share          # how the mix changes, as shares of 100%
npx zengin show stores.csv --chart map                     # states, countries, or latitude and longitude
\`\`\`

Outside a Zengin project, use \`npx @zenginui/cli show sales.csv\`.

There is no model in it. Fixed rules read the columns, pick the chart and do the sums, so the same file always gives the same page.

## Read what it prints

It lists what it took every column to mean, and anything it was unsure of. This is the part to check: a store number read as an amount would be wrong in every chart. Correct one in a spec:

\`\`\`json
{
  "source": "sales.csv",
  "title": "Q3 sales",
  "fields": {
    "amt": { "kind": "money", "currency": "USD", "label": "Revenue" },
    "zip": { "kind": "category" }
  },
  "range": "last-90-days",
  "compare": "previous-period",
  "views": [
    { "chart": "stat", "measure": "amt" },
    { "chart": "area", "measure": "amt", "by": "date" },
    { "chart": "bar", "measure": "amt", "by": "product" }
  ]
}
\`\`\`

\`\`\`bash
npx zengin show --spec q3.json
\`\`\`

Several views make a board. The kinds are \`date\`, \`money\`, \`count\`, \`number\`, \`rate\`, \`ratio\`, \`category\`, \`id\` and \`text\`.

## Useful options

| Option | For |
| --- | --- |
| \`--currency USD\` | Amounts that carry no currency |
| \`--range last-30-days --compare\` | A period against the one before |
| \`--where region=North\` | Only some rows |
| \`--as-of 2026-12-30\` | The day the data was taken, which is not over yet |
| \`--lower-is-better refunds\` | On a board, a fall is good news |
| \`--title "…"\` | Your own heading. Otherwise the chart states what it found |
| \`--brand <file>\`, \`--no-brand\` | Another brand, or none |
| \`--json\` | Everything it read and computed, and no page |

\`npx zengin show --help\` lists them all.

## Before you share the page

- **One chart** holds the grouped numbers, not your rows.
- **A board** holds the rows of the columns it uses, because its filters need them. The command names those columns. Read that list before you send the file.
- Emails and phone numbers are charted only when a spec names them. Other personal details, such as customer names, are not held back.

The page loads nothing from the network except fonts, when your brand takes them from Google.

It reads CSV and JSON. Export a spreadsheet as CSV first.

## From Claude Code

The plugin lets you ask in your own words:

\`\`\`text
/plugin marketplace add Timurtek/zengin
/plugin install zengin@zengin
\`\`\`

Then say "show me this data" about a file, or run \`/zengin:show-data sales.csv\`. Claude runs the command, reads what it printed and answers with those numbers. It does not do the arithmetic or write the page itself.

## Next

[What it refuses](#refusals), and why.`,
  },
  {
    slug: "refusals",
    section: "Charts and dashboards",
    title: "What the charts refuse",
    summary: "The charts that would mislead, why, and what to draw instead.",
    isNew: true,
    body: `# What the charts refuse

Some charts are wrong before anyone looks at the styling. \`zengin show\`, \`Board\` and \`@zenginui/data\` check for these and decline, with the reason and what to do instead. The command exits with code 1.

\`\`\`text
$ npx zengin show sales.csv --measure price --agg sum --by product
\`\`\`

## Sums that mean nothing

| It refuses | Because | Instead |
| --- | --- | --- |
| Adding up prices, rates or scores | The total of ten prices is not a price | Average them, or add up the amounts they came from |
| Adding up ids | Store 12 plus store 30 is not store 42 | Count how many different ones there are |
| Averaging a rate whose two parts are in the table | A day with 3 orders would weigh as much as one with 3,000 | It divides the totals for you |
| Adding a balance or stock level over time | January's and February's are mostly the same money | The latest one |
| Two currencies in one total | $100 and €100 are not 200 of anything | One currency at a time, with \`where\` |

## Pictures that mislead

| It refuses | Because | Instead |
| --- | --- | --- |
| Bars or fills that do not start at zero | Their length is the value | A line, which may start anywhere |
| Bars or fills on a log scale | It has no zero | A line |
| A line between names with no order | It draws a trend that is not there | Bars |
| Two units on one chart | Where the lines cross depends on the axes you picked | A chart each |
| A stack, share or donut of things that do not add up | Its height means nothing | Bars side by side |
| A donut with more than five parts | Nobody can compare them | A ranked list |
| A map of places all in one town | The dots land on each other | Bars by district |

## What it says and draws anyway

Some things are worth knowing but not wrong. These come back as notices, each with the line of the file where there is one:

- Days with no rows are gaps, not zeros.
- A period that has not finished is drawn dashed and left out of comparisons.
- A totals row is found and not counted twice.
- A date such as 01/02/2024 that could be read two ways is flagged with the reading it took.
- The smallest names are folded into "Other", and it says how many.

## If you disagree

A refusal is usually a column it misread. Say what the column is under \`fields\`, as in [Show a table](#show), and your word wins over its guess. A price column that really holds line totals is \`{ "kind": "money", "role": "additive" }\`.

There is no switch to turn the checks off. The chart components themselves do not check: \`BarChart\` draws the values you hand it.

## Next

[CLI reference](#cli-reference).`,
  },
  // ---------------------------------------------------------------- Reference
  {
    slug: "cli-reference",
    section: "Reference",
    title: "CLI reference",
    summary: "Every command, in one place.",
    body: `# CLI reference

Inside a project the CLI is a dev dependency, so commands are \`npx zengin <command>\`.

## Checking

| Command | What it does |
| --- | --- |
| \`zengin check [paths...]\` | Check files. Defaults to everything in scope. |
| \`zengin explain [rule]\` | What each rule checks, and how to suppress one. |
| \`zengin report [--out file]\` | One repository's snapshot, as JSON, for the rollup. |
| \`zengin report --into <dir>\` | The same, filed so the directory becomes the history. |
| \`zengin rollup <dirs...>\` | Drift, adoption and trends across repositories. |

Check options: \`--changed\`, \`--staged\`, \`--format pretty|json|github\`, \`--fail-on error|warn|info|never\`, \`--rules <ids>\`, \`--severity <level>\`.

## Starting and growing

| Command | What it does |
| --- | --- |
| \`zengin create <dir>\` | A new project: components copied in, engine, MCP, hook and Storybook wired. |
| \`zengin add <items...>\` | Components or templates from the registry. |
| \`zengin define [names...]\` | Your own components into the manifest, from their types and CSS. |
| \`zengin agents\` | The design-system section of \`AGENTS.md\`, from the project's own definitions. Keeps everything else in the file; \`add\`, \`define --write\` and \`upgrade --write\` refresh it. |
| \`zengin doctor\` | The project itself: agent wiring, pins, definitions, generated files. \`--fix\` repairs. |
| \`zengin upgrade [items...]\` | What changed upstream since you copied. \`--write\` takes it. |
| \`zengin init\` | A config in an existing project. \`--from shadcn\`, \`--from package <name>\`. |

Create options: \`--template\`, \`--theme\`, \`--framework vite\\|next\`, \`--name\`, \`--registry\`, \`--no-storybook\`.

Add options: \`--install\` (run the package manager your lockfile names), \`--registry\`, \`--force\` (overwrite files that already exist). An unknown name does not stop the rest of the batch; it comes back with the registry's own name for it.

## Charts

| Command | What it does |
| --- | --- |
| \`zengin show <table>\` | A chart page from a CSV or JSON file. \`--board\` for a dashboard. See [Show a table](#show). |
| \`zengin show --spec <json>\` | The same, from a file that says what the columns mean and which views to draw. |

## Making it yours

| Command | What it does |
| --- | --- |
| \`zengin theme [name]\` | List the themes, or swap this project's. |
| \`zengin fonts [name]\` | List the pairings, or set the three font tokens. \`--self-host\`. |
| \`zengin icons [set]\` | List the sets, or redraw the icon vocabulary from one. |
| \`zengin brand --name <n>\` | A brand from a name, a logo or a color, at WCAG AA. |
| \`zengin brand --charts\` | Chart colors added to the brand you have. |
| \`zengin tokens\` | Compile the token JSON to CSS custom properties. |
| \`zengin mock <presets...>\` | Typed, seeded mock data as source. \`--schema\`, \`--count\`. |
| \`zengin figma <sub>\` | \`export\`, \`import\`, \`connect\`, \`plugin\`. |
| \`zengin registry build --out <dir>\` | Build a registry from a Zengin checkout. |

## Next

[Configuration](#config-reference).`,
  },
  {
    slug: "config-reference",
    section: "Reference",
    title: "Configuration",
    summary: "Every key in zengin.config.yaml.",
    body: `# Configuration

\`zengin.config.yaml\`, at the project root. Paths resolve against the directory it sits in.

\`\`\`yaml
system:
  package: "@zenginui/ui"
  version: "0.2.0"                 # read from node_modules when omitted
  sources: ["@zenginui/ui", "@/components/ui/*"]
  definitions: ./zengin            # default: node_modules/<package>/zengin
  brand: src/theme/brand.css       # the default, read when it exists; false to match the token files alone

scope:
  include: ["src/**/*.{ts,tsx,css}"]
  exclude: ["**/*.stories.tsx", "**/*.test.tsx"]
  foundations: ["src/theme/**"]
  ownership: ["src/components/ui/**"]

classes:
  tailwind: auto                   # auto | true | false
  css: ["app/globals.css"]
  config: tailwind.config.ts       # Tailwind 3 only; default: tailwind.config.{ts,js,cjs,mjs} at the root

rules:
  color-literal: { severity: error, allow: semantic }
  spacing-literal: error
  token-reference: error
  unknown-prop: error
  unknown-prop-value: error
  classname-policy: error
  component-substitution:
    severity: error
    map: { "@headlessui/react#Dialog": Dialog }

profiles:
  - name: marketing
    include: ["src/marketing/**"]
    tokens: zengin/tokens.marketing.json
    components:
      Button:
        props:
          shape: { type: enum, values: [pill, square] }
\`\`\`

## system

\`package\` is the design system. \`sources\` are the import paths that count as the system, globs allowed, which is how an alias like \`@/components/ui\` is recognised. \`definitions\` overrides where \`tokens.json\` and \`components.json\` are read from.

## scope

See [Scope and ownership](#scope). \`foundations\` is where literals are allowed. \`ownership\` is where the contract and substitution rules switch off.

## classes

\`tailwind: auto\` enables the Tailwind adapter when your \`package.json\` depends on it, and the Tailwind it uses is the project's own: version 4 compiles from your CSS, version 3 from your \`tailwind.config\`, which the engine loads as Tailwind's build does. \`css\` names stylesheets whose \`@theme\`, \`@custom-variant\` and \`@utility\` rules the class compiler needs to know about, and stylesheets that ship precompiled utilities.

## rules

Each rule takes a severity, or \`off\`, or an object. Common options are \`allow: semantic|palette\` on \`color-literal\`, \`except: [globs]\` on any rule, and \`map\` on \`component-substitution\`.

## profiles

See [A different design in one place](#declared-differences). Optional, and empty by default, which is the single-design case. The key was called \`surfaces\` in 0.2.0, which collided with the four surfaces the engine reaches you through; a config that still says \`surfaces:\` is refused by name.`,
  },
];

/** The headings in a markdown body, for the on-this-page outline. */
export function headingsOf(body: string): Heading[] {
  const out: Heading[] = [];
  for (const line of body.split("\n")) {
    const m = /^(##|###)\s+(.+)$/.exec(line);
    if (!m) continue;
    const text = m[2]!.replace(/`/g, "").trim();
    out.push({ level: m[1] === "##" ? 2 : 3, text, id: text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") });
  }
  return out;
}
