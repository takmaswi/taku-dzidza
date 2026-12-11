import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { describe, expect, test } from "vitest";

/**
 * The old brand book's charcoal #2B2D42 and slate #5C677D must not come back
 * anywhere in src/ or public/, in hex or rgb form. No colour in the styles may
 * lean blue, except the Kyoto looks' Ultramarine, Cobalt, sumi navy, mist and
 * Matcha tokens (docs/KYOTO_UI_HANDOFF.md), allowed by name below and only in
 * tokens.css: every other file reaches them through var().
 */

const TEXT = new Set([".ts", ".tsx", ".css", ".svg", ".html", ".json", ".webmanifest"]);
const BANNED = [/#2b2d42/i, /#5c677d/i, /rgba?\(\s*43[\s,]+45[\s,]+66\b/, /rgba?\(\s*92[\s,]+103[\s,]+125\b/];

/** The Kyoto colours that lean blue or green blue, each named once in tokens.css. */
const KYOTO_ALLOWED = new Set([
  // Daylight: sumi navy, peeking stack, mist, soft text, Ultramarine and its tint and ink, Soft Matcha.
  "101420", "1c2336", "f4f6f9", "626977", "3a5bff", "dce5ff", "1d35b5", "d2eed9",
  // Daylight edges: the grey page, the card hairline, the secondary button line and the field outline.
  "f6f7f9", "e4e7ec", "c5cad3", "8a909c",
  // Obsidian: carbon, surface, graphite, stack, soft text, Cobalt and its text, Mint, the tiles and the bar.
  "07080a", "111216", "1a1d24", "21242c", "9ca3af", "4d73ff", "93b0ff", "4fe3b5", "14161b", "151d38", "7da0ff", "102620", "a7f3d0", "283254", "6b7280",
  // rgb() forms: sumi hairlines and cloud shadows, the cobalt tint, the carbon top bar.
  "16,20,32", "77,115,255", "7,8,10",
]);

function key([r, g, b]: [number, number, number], hex: boolean): string {
  return hex ? [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("") : `${r},${g},${b}`;
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return TEXT.has(extname(name)) ? [path] : [];
  });
}

type Colour = { rgb: [number, number, number]; hex: boolean };

function channels(css: string): Colour[] {
  const out: Colour[] = [];
  for (const m of css.matchAll(/#([0-9a-f]{6})\b/gi)) out.push({ rgb: [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) as [number, number, number], hex: true });
  for (const m of css.matchAll(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/g)) out.push({ rgb: [Number(m[1]), Number(m[2]), Number(m[3])], hex: false });
  return out;
}

describe("warm palette", () => {
  const root = process.cwd();
  const all = [...files(join(root, "src")), ...files(join(root, "public"))];

  test("finds the files it checks", () => {
    expect(all.some((f) => f.endsWith("tokens.css"))).toBe(true);
  });

  for (const pattern of BANNED) {
    test(`${pattern.source} appears nowhere in src or public`, () => {
      const hits = all.filter((f) => pattern.test(readFileSync(f, "utf8")));
      expect(hits).toEqual([]);
    });
  }

  test("no colour in the styles leans blue, except the named Kyoto tokens in tokens.css", () => {
    const styles = readdirSync(join(root, "src", "styles")).filter((f) => f.endsWith(".css"));
    const cool = styles.flatMap((f) =>
      channels(readFileSync(join(root, "src", "styles", f), "utf8"))
        .filter(({ rgb: [r, , b] }) => b > r)
        .filter((c) => !(f === "tokens.css" && KYOTO_ALLOWED.has(key(c.rgb, c.hex))))
        .map(({ rgb }) => `${f}: rgb(${rgb.join(" ")})`),
    );
    expect(cool).toEqual([]);
  });

  test("every allowed Kyoto colour is really in tokens.css, and none is a banned one", () => {
    const tokens = readFileSync(join(root, "src", "styles", "tokens.css"), "utf8");
    const found = new Set(channels(tokens).map((c) => key(c.rgb, c.hex)));
    for (const allowed of KYOTO_ALLOWED) expect(found.has(allowed), allowed).toBe(true);
    expect(KYOTO_ALLOWED.has("2b2d42")).toBe(false);
    expect(KYOTO_ALLOWED.has("5c677d")).toBe(false);
  });

  test("the check still catches a blue outside the allowed list", () => {
    const stray = channels("a { color: #2b2d42; background: #3a5bfe; }").filter(({ rgb: [r, , b] }) => b > r);
    expect(stray.map((c) => KYOTO_ALLOWED.has(key(c.rgb, c.hex)))).toEqual([false, false]);
  });
});
