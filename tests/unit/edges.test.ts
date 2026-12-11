import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

/**
 * Can you see where every card ends? (docs/UI_RESCUE_PLAN.md section 2)
 *
 * For every look, the tokens in src/styles/tokens.css are resolved the way the
 * browser would for the signed in app, and then:
 * - every card surface (raised cards, panels, the plain study tile) must have
 *   a visible hairline or a fill that differs from the page canvas;
 * - the focus ring must reach 3:1 against the canvas and against a card, and
 *   the outline of a text field 3:1 against the field (WCAG 1.4.11).
 */

const css = readFileSync(join(process.cwd(), "src", "styles", "tokens.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

type Attrs = Record<string, string>;
const LOOKS: Record<string, Attrs> = {
  daylight: { theme: "light", surface: "clean", contrast: "false" },
  obsidian: { theme: "dark", surface: "clean", contrast: "false" },
  paper: { theme: "light", surface: "textured", contrast: "false" },
  linen: { theme: "dark", surface: "textured", contrast: "false" },
  "high contrast": { theme: "light", surface: "clean", contrast: "true" },
  "high contrast dark": { theme: "dark", surface: "clean", contrast: "true" },
};

/** Does a :root selector made of [data-x="v"] and :not([data-x="v"]) parts match these attributes? */
function matches(selector: string, attrs: Attrs): boolean {
  const s = selector.trim();
  if (!s.startsWith(":root") || /\s/.test(s)) return false;
  const all: Record<string, string> = { ...attrs, shell: "app" };
  for (const m of s.matchAll(/(:not\()?\[data-([a-z]+)="([^"]+)"\]\)?/g)) {
    const hit = all[m[2]] === m[3];
    if (m[1] !== undefined ? hit : !hit) return false;
  }
  return true;
}

function tokensFor(attrs: Attrs): Map<string, string> {
  const out = new Map<string, string>();
  for (const block of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!block[1].split(",").some((sel) => matches(sel, attrs))) continue;
    for (const d of block[2].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) out.set(d[1], d[2].trim());
  }
  return out;
}

function resolve(value: string, tokens: Map<string, string>, depth = 0): string {
  if (depth > 20) throw new Error(`var loop in ${value}`);
  return value.replace(/var\((--[a-z0-9-]+)(?:,\s*([^()]+))?\)/g, (_, name: string, fallback?: string) => {
    const v = tokens.get(name) ?? fallback;
    if (v === undefined) throw new Error(`token ${name} not found`);
    return resolve(v, tokens, depth + 1);
  });
}

type Rgba = [number, number, number, number];

/** The colour a value paints: its last colour, so a texture or wash over a base colour reads as the base. */
function colour(value: string): Rgba {
  const found: Rgba[] = [];
  for (const m of value.matchAll(/#([0-9a-f]{6})\b|rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:\s*[/,]\s*([\d.]+))?\s*\)|\btransparent\b/gi)) {
    if (m[0].toLowerCase() === "transparent") found.push([0, 0, 0, 0]);
    else if (m[1] !== undefined) found.push([0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1) as Rgba);
    else found.push([Number(m[2]), Number(m[3]), Number(m[4]), m[5] === undefined ? 1 : Number(m[5])]);
  }
  if (found.length === 0) throw new Error(`no colour in ${value}`);
  return found[found.length - 1];
}

function over([r, g, b, a]: Rgba, [br, bg, bb]: Rgba): Rgba {
  return [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a), 1];
}

function luminance([r, g, b]: Rgba): number {
  const c = [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function ratio(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const differs = (a: Rgba, b: Rgba) => a.slice(0, 3).some((v, i) => Math.abs(v - b[i]) >= 3);

describe("edges: where every card ends", () => {
  for (const [name, attrs] of Object.entries(LOOKS)) {
    const tokens = tokensFor(attrs);
    const get = (t: string) => colour(resolve(tokens.get(t) ?? `var(${t})`, tokens));
    const canvas = get("--page-bg");
    const edge = get("--edge");

    for (const surface of ["--raised", "--panel-fill", "--tile-mist"]) {
      test(`${name}: ${surface} has a hairline or a fill unlike the canvas`, () => {
        const fill = over(get(surface), canvas);
        const hairline = edge[3] > 0 && differs(over(edge, fill), fill);
        expect(hairline || differs(fill, canvas), `${surface} on ${name}`).toBe(true);
      });
    }

    test(`${name}: the focus ring is at least 3:1 on the canvas and on a card`, () => {
      const ring = get("--focus-ring");
      expect(ratio(over(ring, canvas), canvas)).toBeGreaterThanOrEqual(3);
      const card = over(get("--raised"), canvas);
      expect(ratio(over(ring, card), card)).toBeGreaterThanOrEqual(3);
    });

    test(`${name}: a text field's outline is at least 3:1 against the field`, () => {
      const field = over(get("--raised"), canvas);
      expect(ratio(over(get("--field-line"), field), field)).toBeGreaterThanOrEqual(3);
    });
  }

  test("the resolver sees a look's own block: Obsidian is dark, Daylight is light", () => {
    const dark = colour(resolve(tokensFor(LOOKS.obsidian).get("--page-bg")!, tokensFor(LOOKS.obsidian)));
    const light = colour(resolve(tokensFor(LOOKS.daylight).get("--page-bg")!, tokensFor(LOOKS.daylight)));
    expect(luminance(dark)).toBeLessThan(0.05);
    expect(luminance(light)).toBeGreaterThan(0.85);
  });

  test("a transparent edge on a card the colour of the canvas fails the check", () => {
    const canvas: Rgba = [255, 255, 255, 1];
    const edge: Rgba = [0, 0, 0, 0];
    expect(edge[3] > 0 || differs(canvas, canvas)).toBe(false);
  });
});
