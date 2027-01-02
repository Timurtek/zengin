import { offsetsToRange } from "../parse/css.js";
import { findColorLiterals, findVarRefs, isColorProp, rewriteAll, tokenUtilityPrefix } from "../resolve/css-props.js";
import type { Token, Fix, Violation } from "../types.js";
import { rewriteKey, utilityUses, type ClassUse, type Rule, type RuleContext } from "./context.js";
import { normalizeColor, tokenRef, type ColorMatch } from "../system/tokens.js";

const ID = "color-literal";

interface Match {
  message: string;
  token?: Token;
  confidence: Fix["confidence"];
  candidates?: string[];
  note?: string;
}

/** Where a matched value lives: the token file's default or the project's brand, light or dark. */
function where(m: ColorMatch): string {
  if (m.brand) return m.mode === "dark" ? "the project's brand (dark)" : "the project's brand";
  return m.mode === "dark" ? "the dark theme" : "the default theme";
}

/** A color with an alpha channel below 1: `rgba(0,0,0,.5)`, `#00000080`. */
function hasAlpha(literal: string): boolean {
  const n = normalizeColor(literal);
  return n !== undefined && n.length === 9 && !n.endsWith("ff");
}

/** What the engine knows about a color value relative to the token set. */
function describe(ctx: RuleContext, literal: string): Match {
  const matches = ctx.tokens.colorMatches(literal);
  const exact = matches.map((m) => m.token);
  if (exact.length === 1) {
    return {
      message: `Color literal where a token reference is required. The value matches ${exact[0]!.name} in ${where(matches[0]!)} but will not follow theme changes.`,
      token: exact[0],
      confidence: "exact",
    };
  }
  if (exact.length > 1) {
    const names = exact.map((t) => t.name);
    const places = [...new Set(matches.map(where))];
    return {
      message: `Color literal where a token reference is required. The value matches ${names.length} tokens (${names.join(", ")}) in ${places.join(" and ")} but will not follow theme changes.`,
      token: exact[0],
      confidence: "nearest",
      candidates: names,
      note: `Several tokens share this value. Pick by role: ${names.join(", ")}.`,
    };
  }
  if (hasAlpha(literal)) {
    // No token carries this transparency. Any opaque token is a different paint, so there is no fix to offer.
    return { message: `Color literal where a token reference is required. ${literal} is translucent and no token has this color at this alpha.`, confidence: "none" };
  }
  const near = ctx.tokens.nearestColorMatch(literal);
  if (near) {
    const at = near.brand || near.mode === "dark" ? ` in ${where(near)}` : "";
    return {
      message: `Color literal where a token reference is required. ${literal} has no exact token match.`,
      token: near.token,
      confidence: "nearest",
      note: `Nearest by value: ${near.token.name} = ${near.value}${at}. Verify the semantic role before applying.`,
    };
  }
  return { message: `Color literal where a token reference is required. ${literal} could not be matched to a token.`, confidence: "none" };
}

/** Palette families that carry a conventional meaning, and the token names that express it. */
const ROLE_BY_HUE: [RegExp, string[]][] = [
  [/^--color-(red|rose)-/, ["danger", "destructive", "error", "critical"]],
  [/^--color-(green|emerald|lime|teal)-/, ["success", "positive"]],
  [/^--color-(yellow|amber|orange)-/, ["warning", "caution"]],
  [/^--color-(blue|sky|indigo)-/, ["info", "primary", "accent"]],
];

/** A semantic token for a palette variable, by role rather than value. Undefined when the system has none. */
function describeByRole(ctx: RuleContext, paletteVar: string): Match | undefined {
  const roles = ROLE_BY_HUE.find(([re]) => re.test(paletteVar))?.[1];
  if (!roles) return undefined;
  for (const role of roles) {
    const token = ctx.tokens.colors.find((t) => t.key === role);
    if (token) {
      return {
        message: "",
        token,
        confidence: "nearest",
        note: `${role} is the system's token for this role. Chosen by role, not by value; verify it reads correctly here.`,
      };
    }
  }
  return undefined;
}

function fixFor(m: Match, replace: string | null): Fix {
  return {
    replace,
    confidence: replace ? m.confidence : "none",
    ...(replace && m.token ? { token: m.token.name } : {}),
    ...(replace && m.candidates ? { candidates: m.candidates } : {}),
    ...(replace && m.note ? { note: m.note } : {}),
  };
}

/** A class-level fix: rewrite the utility's key to the token's key, only if the result actually compiles. */
function classFix(ctx: RuleContext, use: ClassUse, m: Match): Fix {
  const prefix = tokenUtilityPrefix(use.base);
  let replace: string | null = null;
  if (m.token && prefix) {
    const candidate = rewriteKey(use, prefix, m.token.key);
    if (ctx.resolver.resolve(candidate)) replace = candidate;
  }
  return fixFor(m, replace);
}

/** A Tailwind palette utility: `bg-neutral-100`, `border-red-500/50`, `text-white`. */
const PALETTE_STEP = /^[a-z]+(?:-[a-z]+)*-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:50|[1-9]00|950)|white|black)(?:\/[\w.[\]%]+)?$/;

export const colorLiteral: Rule = {
  id: ID,
  check(ctx) {
    const out: Violation[] = [];
    const allowPalette = ctx.config.rules[ID].allow === "palette";

    for (const use of utilityUses(ctx)) {
      if (!use.decls) continue;
      const colorDecls = use.decls.filter((d) => isColorProp(d.prop));
      if (colorDecls.length === 0) continue;

      // Tailwind 3 compiles a palette step to a literal (`rgb(245 245 245)`), not to `--color-neutral-100`; with
      // the palette allowed, the class is the vocabulary, whatever it compiles to.
      if (allowPalette && PALETTE_STEP.test(use.base)) continue;
      const literal = colorDecls.flatMap((d) => findColorLiterals(d.value))[0];
      if (literal) {
        const m = describe(ctx, literal.literal);
        out.push(ctx.report(ID, { range: use.range, found: use.candidate, message: m.message, fix: classFix(ctx, use, m) }));
        continue;
      }
      if (allowPalette) continue;
      const palette = colorDecls
        .flatMap((d) => findVarRefs(d.value))
        .find((r) => !ctx.tokens.byVar.has(r.literal) && ctx.resolver.defaultVars.has(r.literal) && r.literal.startsWith("--color-"));
      if (palette) {
        const value = ctx.resolver.defaultVarValues.get(palette.literal) ?? "";
        const m = describeByRole(ctx, palette.literal) ?? describe(ctx, value);
        out.push(
          ctx.report(ID, {
            range: use.range,
            found: use.candidate,
            message: `${use.candidate} references the Tailwind default palette (${palette.literal}), not a system token.`,
            fix: classFix(ctx, use, m),
          }),
        );
      }
    }

    for (const el of ctx.tsx?.elements ?? []) {
      for (const attr of el.attrs) {
        for (const sp of attr.styleProps) {
          if (!isColorProp(sp.prop)) continue;
          const lits = findColorLiterals(sp.value);
          if (lits.length === 0) continue;
          // One violation per property; the fix rewrites every literal in the value at once.
          const matches = lits.map((l) => ({ lit: l, m: describe(ctx, l.literal) }));
          const worst = matches.find((x) => x.m.confidence === "none")?.m ?? matches.find((x) => x.m.confidence === "nearest")?.m ?? matches[0]!.m;
          const replaceable = matches.every((x) => x.m.token);
          const rewritten = replaceable ? rewriteAll(sp.value, matches.map((x) => ({ literal: x.lit.literal, offset: x.lit.offset, ref: tokenRef(x.m.token!) }))) : null;
          out.push(
            ctx.report(ID, {
              range: sp.valueRange,
              found: JSON.stringify(sp.value),
              message: worst.message.replace("Color literal", `Color literal in inline style (${sp.prop})`),
              fix: fixFor(worst, rewritten ? JSON.stringify(rewritten) : null),
            }),
          );
        }
      }
    }

    for (const p of ctx.tsx?.paints ?? []) {
      const value = p.value.trim();
      // The whole value has to be one color: `url(#fade)` and `hsl(var(--chart-1))` are not literals.
      if (findColorLiterals(value)[0]?.literal !== value) continue;
      // On a component's own prop a bare name is as likely a variant: <Badge color="green">.
      if (p.via === "prop" && /^[a-z]+$/i.test(value)) continue;
      const m = describe(ctx, value);
      const fix = fixFor(m, m.token ? JSON.stringify(tokenRef(m.token)) : null);
      if (fix.replace && p.via === "prop") fix.note = [fix.note, `Check that <${p.tag}> passes the color on to CSS or SVG; a canvas chart cannot read a CSS variable.`].filter(Boolean).join(" ");
      out.push(
        ctx.report(ID, {
          range: p.range,
          found: JSON.stringify(p.value),
          message: m.message.replace("Color literal", `Color literal in the ${p.attr} prop of <${p.tag}>`),
          fix,
        }),
      );
    }

    for (const decl of ctx.css?.decls ?? []) {
      if (!isColorProp(decl.prop)) continue;
      for (const lit of findColorLiterals(decl.value)) {
        const m = describe(ctx, lit.literal);
        const start = decl.valueOffset + lit.offset;
        out.push(
          ctx.report(ID, {
            range: offsetsToRange(ctx.file.content, start, start + lit.literal.length),
            found: lit.literal,
            message: m.message,
            fix: fixFor(m, m.token ? tokenRef(m.token) : null),
          }),
        );
      }
    }

    return out;
  },
};
