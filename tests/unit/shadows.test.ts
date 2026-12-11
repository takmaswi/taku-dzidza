import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

/**
 * No drop shadows anywhere (docs/FIX_ROUND_2.md section 1). Depth comes from
 * the surface colour and a 1px hairline. The only box-shadow a stylesheet may
 * set is none, or a focus ring: no offset, no blur, a spread of 2 to 3px.
 * Custom properties used in a box-shadow are checked in every block that sets
 * them, so a token cannot bring a shadow back in one look.
 */

const dir = join(process.cwd(), "src", "styles");
const files = readdirSync(dir).filter((f) => f.endsWith(".css"));
const sources = files.map((f) => ({ file: f, css: readFileSync(join(dir, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "") }));

/** Every value each custom property is given, in any file. */
const tokens = new Map<string, string[]>();
for (const { css } of sources) {
  for (const m of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;{}]+)[;}]/g)) tokens.set(m[1], [...(tokens.get(m[1]) ?? []), m[2].trim()]);
}

/** Split on commas that are not inside brackets. */
function layers(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === "(") depth++;
    else if (value[i] === ")") depth--;
    else if (value[i] === "," && depth === 0) {
      out.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(value.slice(start).trim());
  return out;
}

const COLOUR = /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla|color-mix|oklch|oklab)\(.*\)|var\(--[a-z0-9-]+\)|currentcolor|transparent|[a-z]+)$/i;

/** Why one layer is not allowed, or null when it is a ring or none. */
function problem(layer: string, seen: Set<string>): string | null {
  const v = layer.replace(/\s*!important$/, "").trim();
  if (v === "none" || v === "initial" || v === "unset" || v === "inherit") return null;
  const only = /^var\((--[a-z0-9-]+)\)$/.exec(v);
  if (only !== null) return check(only[1], seen);
  // Split the layer into parts, keeping brackets whole.
  const parts = v.match(/[a-z-]+\([^()]*(\([^()]*\))*[^()]*\)|[^\s]+/gi) ?? [];
  const lengths: string[] = [];
  for (const p of parts) {
    if (p === "inset") continue;
    if (/^-?[\d.]+(px|rem|em)?$/.test(p) || /^calc\(/.test(p)) lengths.push(p);
    else if (!COLOUR.test(p)) return `unknown part ${p}`;
  }
  const n = lengths.map((l) => (/^calc\(/.test(l) ? Number.NaN : parseFloat(l)));
  if (n.length !== 4) return `${n.length} lengths (a ring needs 0 0 0 and a spread)`;
  if (n[0] !== 0 || n[1] !== 0) return "has an offset";
  if (n[2] !== 0) return "has a blur";
  if (!(n[3] >= 2 && n[3] <= 3)) return `spread ${lengths[3]} is not a 2 to 3px ring`;
  return null;
}

const checked = new Map<string, string | null>();
function check(name: string, seen: Set<string>): string | null {
  if (checked.has(name)) return checked.get(name) ?? null;
  if (seen.has(name)) return null;
  const values = tokens.get(name);
  if (values === undefined) return `token ${name} is never set`;
  const next = new Set(seen).add(name);
  for (const value of values) {
    for (const layer of layers(value)) {
      const p = problem(layer, next);
      if (p !== null) {
        checked.set(name, `${name}: ${value} (${p})`);
        return checked.get(name) ?? null;
      }
    }
  }
  checked.set(name, null);
  return null;
}

describe("no drop shadows", () => {
  test("every box-shadow is none or a focus ring", () => {
    const bad: string[] = [];
    for (const { file, css } of sources) {
      for (const m of css.matchAll(/(?<![-\w])box-shadow\s*:\s*([^;{}]+)[;}]/g)) {
        for (const layer of layers(m[1].trim())) {
          const p = problem(layer, new Set());
          if (p !== null) bad.push(`${file}: box-shadow: ${m[1].trim()} -> ${p}`);
        }
      }
    }
    expect(bad.join("\n")).toBe("");
  });

  test("the checker catches a drop shadow and passes a ring", () => {
    expect(problem("0 12px 32px -12px rgb(16 20 32 / 0.1)", new Set())).not.toBeNull();
    expect(problem("0 0 0 1px var(--line)", new Set())).not.toBeNull();
    expect(problem("inset 0 0 0 2px var(--primary)", new Set())).toBeNull();
    expect(problem("0 0 0 3px var(--focus-ring)", new Set())).toBeNull();
    expect(problem("none", new Set())).toBeNull();
  });

  test("borders are thin 1px lines, with no thick coloured strips", () => {
    // Drawn objects, not borders: the slider knob in a lab, the medal on a badge page, and a tick drawn with two border sides.
    const KEPT = [/^\.lab-range::-(webkit-slider|moz-range)-thumb/, /^\.badge-medal\b/, /^\.menu-choice\[aria-checked="true"\]::after$/];
    const bad: string[] = [];
    for (const { file, css } of sources) {
      for (const block of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const selector = block[1].trim();
        if (KEPT.some((k) => k.test(selector))) continue;
        for (const m of block[2].matchAll(/(?<![-\w])border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-width)?\s*:\s*([^;]+)/g)) {
          const widths = [...m[1].matchAll(/(\d*\.?\d+)px/g)].map((w) => Number(w[1]));
          if (widths.some((w) => w > 1)) bad.push(`${file}: ${selector} { ${m[0].trim()} }`);
        }
      }
    }
    expect(bad.join("\n")).toBe("");
  });

  test("no peeking stack under the anchor cards", () => {
    const all = sources.map((s) => s.css).join("\n");
    expect(all).not.toMatch(/--anchor-stack/);
  });
});
