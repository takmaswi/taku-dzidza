import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

/**
 * Light is the default. Dark mode only comes from the learner's own switch
 * (data-theme="dark"), never from the phone or computer setting, and the
 * light set has no brown text or brown fills.
 */
const dir = join(process.cwd(), "src", "styles");
const styles = readdirSync(dir).filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
const tokens = readFileSync(join(dir, "tokens.css"), "utf8");
const light = tokens.slice(0, tokens.indexOf('[data-theme="dark"]'));

describe("theme", () => {
  test("nothing follows the device dark setting", () => {
    expect(styles).not.toMatch(/prefers-color-scheme:\s*dark/);
  });

  test("dark styles hang off the learner's switch", () => {
    expect(tokens).toMatch(/:root\[data-theme="dark"\]/);
  });

  test("light text and dark fills are black ink, not brown", () => {
    for (const name of ["heading", "primary", "bubble", "dark-fill", "accent-text"]) {
      expect(light).toMatch(new RegExp(`--${name}: var\\(--ink\\);`));
    }
    expect(light).toMatch(/--ink: #111111;/);
  });

  test("Daylight (kyoto-light inside the code) is the default look and stays light: clean surface, no dark selector in its block", () => {
    const theme = readFileSync(join(process.cwd(), "src", "theme.ts"), "utf8");
    expect(theme).toMatch(/return "clean";/);
    expect(theme).toMatch(/=== "textured" \? "textured" : "clean"/);
    const block = tokens.match(/:root\[data-shell="app"\]\[data-surface="clean"\]:not\(\[data-theme="dark"\]\)[^{]*\{[^}]*\}/);
    expect(block).not.toBeNull();
    expect(block![0]).not.toMatch(/color-scheme:\s*dark/);
  });

  test("Obsidian hangs off the learner's dark switch on the clean surface", () => {
    expect(tokens).toMatch(/:root\[data-theme="dark"\]\[data-shell="app"\]\[data-surface="clean"\]:not\(\[data-contrast="true"\]\)/);
  });

  test("high contrast wins over every Kyoto block", () => {
    for (const m of tokens.matchAll(/:root[^{]*\[data-surface="clean"\][^{]*\{/g)) expect(m[0]).toContain(':not([data-contrast="true"])');
  });

  test("motion only runs behind the learner's switch and the device setting", () => {
    const motion = readFileSync(join(dir, "motion.css"), "utf8");
    const gate = motion.indexOf("@media (prefers-reduced-motion: no-preference)");
    expect(gate).toBeGreaterThan(0);
    // Every animation and every spring is after the gate, behind :root:not([data-motion="off"]).
    const ungated = motion.slice(0, gate);
    expect(ungated).not.toMatch(/animation:/);
    const gated = motion.slice(gate, motion.indexOf("@keyframes"));
    for (const line of gated.split("\n").filter((l) => l.includes("{") && !l.includes("@media"))) expect(line).toContain(':root:not([data-motion="off"])');
  });

  test("no style colours text with the brand browns", () => {
    expect(styles).not.toMatch(/color: var\(--(brown|deep)\)/);
  });
});
