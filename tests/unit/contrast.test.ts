import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

/**
 * WCAG AA contrast for every text and background pair the CSS uses, in the
 * light app, the public pages and the dark app. Colours are read from
 * src/styles/tokens.css so a changed token is checked automatically.
 */

const css = readFileSync(join(process.cwd(), "src", "styles", "tokens.css"), "utf8");
function token(name: string): string {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (m === null) throw new Error(`token --${name} not found`);
  return m[1];
}

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

export function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** [text, background]. All are held to 4.5, the body text level, even where the text is large. */
const LIGHT: [string, string][] = [
  // Ink: body text, headings, pill buttons, chips and selected cards.
  ["ink", "cream"],
  ["ink", "paper"],
  ["ink", "white"],
  ["ink", "tint"],
  ["ink", "butter"],
  ["ink", "butter-pick"],
  ["ink", "honey"],
  // Card stock panels, and the honey bookcloth on selected cards, the active tab and the rail indicator.
  ["ink", "card"],
  ["grey", "card"],
  ["msasa", "card"],
  ["sage", "card"],
  ["ink", "cloth-honey"],
  ["cloth-soft", "cloth-honey"],
  // Grey: secondary text on panels, raised cards, tiles and selected cards.
  ["grey", "cream"],
  ["grey", "paper"],
  ["grey", "white"],
  ["grey", "tint"],
  ["grey", "butter-pick"],
  // Deep amber: eyebrows, the rolling headline word, accents.
  ["msasa", "cream"],
  ["msasa", "paper"],
  ["msasa", "white"],
  ["sage", "cream"],
  ["sage", "paper"],
  ["sage", "white"],
  // On ink: primary pill buttons, learner bubbles, the avatar, flashcard backs, the mind map centre, ticks.
  ["cream", "ink"],
  ["honey", "ink"],
  ["mid", "ink"],
  // Scroll, on the dark page.
  ["cream", "d-page"],
  ["on-ink-soft", "d-page"],
  ["honey", "d-page"],
  ["white", "msasa"],
];

const DARK: [string, string][] = [
  ["d-text", "d-page"],
  ["d-text", "d-panel"],
  ["d-text", "d-raised"],
  ["d-text", "d-pick"],
  ["d-soft", "d-page"],
  ["d-soft", "d-panel"],
  ["d-soft", "d-raised"],
  ["d-accent", "d-page"],
  ["d-accent", "d-panel"],
  ["d-accent", "d-raised"],
  ["d-danger", "d-panel"],
  ["d-danger", "d-raised"],
  ["d-ok", "d-panel"],
  ["d-ok", "d-raised"],
  // Primary buttons in the dark app: ink on honey. Tiles keep ink on tint and butter.
  ["ink", "honey"],
  ["ink", "tint"],
  ["ink", "butter"],
  ["d-text", "d-page"],
];

/** Daylight (data-surface="clean", once Kyoto Light): sumi and soft text on porcelain and mist, the Ultramarine button and tints, the tiles. */
const KYOTO_LIGHT: [string, string][] = [
  ["k-sumi", "k-canvas"],
  ["k-sumi", "k-mist"],
  ["k-sumi", "k-page"],
  ["k-soft", "k-page"],
  ["k-ultra-ink", "k-page"],
  ["k-soft", "k-canvas"],
  ["k-soft", "k-mist"],
  ["white", "k-ultra"],
  ["k-ultra", "k-canvas"],
  ["k-ultra", "k-mist"],
  ["k-ultra-ink", "k-canvas"],
  ["k-ultra-ink", "k-mist"],
  ["k-ultra-ink", "k-ultra-tint"],
  ["k-sumi", "k-ultra-tint"],
  ["k-sumi", "k-honey"],
  ["k-sumi", "k-matcha"],
  ["k-sumi", "k-coral"],
  ["white", "k-sumi"],
  ["white", "k-stack"],
  ["k-honey", "k-sumi"],
  ["msasa", "k-canvas"],
  ["sage", "k-canvas"],
];

/** Obsidian (once Kyoto Obsidian): white and soft text on carbon and graphite, cobalt text, the honey button, the tiles. */
const OBSIDIAN: [string, string][] = [
  ["o-text", "o-canvas"],
  ["o-text", "o-surface"],
  ["o-text", "o-raised"],
  ["o-text", "o-stack"],
  ["o-text", "o-tile"],
  ["o-text", "o-active"],
  ["o-soft", "o-canvas"],
  ["o-soft", "o-surface"],
  ["o-soft", "o-raised"],
  ["o-soft", "o-stack"],
  ["o-cobalt-text", "o-canvas"],
  ["o-cobalt-text", "o-surface"],
  ["o-cobalt-text", "o-raised"],
  ["o-active-text", "o-active"],
  ["o-active-num", "o-active"],
  ["o-weak-text", "o-weak"],
  ["o-mint", "o-weak"],
  ["o-mint", "o-raised"],
  ["o-canvas", "k-honey"],
  ["o-canvas", "o-mint"],
  ["d-danger", "o-raised"],
];

/** High contrast dark, where AAA (7) is the bar for text. */
const HC_DARK: [string, string][] = [
  ["hc-text", "hc-page"],
  ["hc-text", "hc-raised"],
  ["hc-text", "hc-pick"],
  ["hc-accent", "hc-page"],
  ["hc-accent", "hc-raised"],
  ["hc-danger", "hc-page"],
  ["hc-ok", "hc-page"],
  ["ink", "hc-text"],
  ["ink", "hc-accent"],
];

/**
 * Pressed and active chips (docs/FIX_ROUND_2.md section 6): a honey fill with
 * --on-honey text in every look. Before this, a pressed chip in Obsidian kept
 * its pale blue active text on the pale butter fill, about 1.1 to 1.
 */
const CHIPS: { look: string; text: string; fill: string }[] = [
  { look: "Paper, Linen and high contrast", text: "ink", fill: "honey" },
  { look: "Daylight", text: "k-sumi", fill: "k-honey" },
  { look: "Obsidian", text: "o-canvas", fill: "k-honey" },
];
const styles = (file: string) => readFileSync(join(process.cwd(), "src", "styles", file), "utf8");
/** The custom properties a block of tokens.css sets, found by a piece of its selector. */
function blockSets(selectorPart: string): string {
  const block = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1].includes(selectorPart) && m[2].includes("--on-honey"));
  return block?.[2] ?? "";
}

describe("contrast", () => {
  for (const { look, text, fill } of CHIPS) {
    test(`pressed and active chips, ${look}: ${text} on ${fill} is at least 4.5`, () => {
      expect(ratio(token(text), token(fill))).toBeGreaterThanOrEqual(4.5);
    });
  }

  test("pressed and active chips use the honey fill and --on-honey in every look", () => {
    expect(styles("pages.css")).toMatch(/\.chip\[aria-pressed="true"\], \.chip\.on \{[^}]*background: var\(--honey\);[^}]*color: var\(--on-honey\)/);
    expect(styles("pages.css")).not.toMatch(/\.chip\[aria-pressed="true"\][^{]*\{[^}]*butter-pick/);
    expect(styles("workspace.css")).toMatch(/\.chip-menu \.chip\.chip-on \{[^}]*background: var\(--honey\);[^}]*color: var\(--on-honey\)/);
    expect(css).toMatch(/:root \{[^}]*--on-honey: var\(--ink\);/);
    expect(blockSets(':not([data-theme="dark"]):not([data-contrast="true"])')).toContain("--on-honey: var(--k-sumi);");
    expect(blockSets(':root[data-theme="dark"][data-shell="app"][data-surface="clean"]')).toContain("--on-honey: var(--o-canvas);");
    // The old pressed chip: Obsidian's pale blue active text on the pale butter fill.
    expect(ratio(token("o-active-text"), token("butter-pick"))).toBeLessThan(1.5);
  });

  for (const [fg, bg] of [...LIGHT, ...DARK]) {
    test(`${fg} on ${bg} is at least 4.5`, () => {
      expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
    });
  }

  for (const [fg, bg] of KYOTO_LIGHT) {
    test(`Daylight: ${fg} on ${bg} is at least 4.5`, () => {
      expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
    });
  }

  for (const [fg, bg] of OBSIDIAN) {
    test(`Obsidian: ${fg} on ${bg} is at least 4.5`, () => {
      expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
    });
  }

  test("the Kyoto pairs kept off text really fail AA", () => {
    // Why soft text is #626977, coral carries sumi text, and Obsidian buttons are honey rather than cobalt.
    expect(ratio("#6b7280", token("k-mist"))).toBeLessThan(4.5);
    expect(ratio(token("white"), token("k-coral"))).toBeLessThan(4.5);
    expect(ratio(token("white"), token("o-cobalt"))).toBeLessThan(4.5);
  });

  for (const [fg, bg] of HC_DARK) {
    test(`high contrast: ${fg} on ${bg} is at least 7`, () => {
      expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(7);
    });
  }

  test("the colours kept off text really are too light for it", () => {
    // Honey is a fill only; suffix amber and mid are for the logo and line marks.
    expect(ratio(token("honey"), token("cream"))).toBeLessThan(3);
    expect(ratio(token("suffix"), token("cream"))).toBeLessThan(4.5);
    expect(ratio(token("mid"), token("cream"))).toBeLessThan(3);
  });

  test("the app has no teal", () => {
    const styles = ["tokens.css", "base.css", "shell.css", "workspace.css", "pages.css", "features.css"].map((f) => readFileSync(join(process.cwd(), "src", "styles", f), "utf8")).join("\n");
    expect(styles.toLowerCase()).not.toMatch(/#2a9d8f|teal/);
  });
});
