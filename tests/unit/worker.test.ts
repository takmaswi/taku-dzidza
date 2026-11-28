import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { SECURITY_HEADERS } from "../../worker/headers";
import { SHARE_PATH, withoutLanding, withPreview } from "../../worker/og";

/** The Worker that writes share previews into public pages (worker/index.ts, DECISIONS.md 28 November 2026). */

const PAGE = `<html><head><title>Takudzidza by Taku</title><link rel="canonical" href="https://old.example/" />
<meta name="description" content="Old" />
<meta property="og:title" content="Old" />
<meta property="og:image" content="https://old.example/a.jpg" />
</head><body><div id="prerender"><h1>Landing</h1></div><script>x</script><div id="root"></div></body></html>`;

describe("share previews", () => {
  test("only profile, notebook and badge paths get a preview", () => {
    expect(SHARE_PATH.test("/u/chipodube")).toBe(true);
    expect(SHARE_PATH.test("/notes/k57abc123")).toBe(true);
    expect(SHARE_PATH.test("/badge/j9x1")).toBe(true);
    expect(SHARE_PATH.test("/market/l/abc")).toBe(false);
    expect(SHARE_PATH.test("/u/../secret")).toBe(false);
  });

  test("the title, description, image and address are written in and escaped", () => {
    const out = withPreview(PAGE, { title: 'Notes "A" & <B>', description: "4.5 stars", image: "notebook" }, "https://site.example/notes/abc", "https://site.example/og/notebook.png");
    expect(out).toContain("<title>Notes &quot;A&quot; &amp; &lt;B&gt;</title>");
    expect(out).toContain('<meta property="og:title" content="Notes &quot;A&quot; &amp; &lt;B&gt;" />');
    expect(out).toContain('<meta name="description" content="4.5 stars" />');
    expect(out).toContain('<meta property="og:image" content="https://site.example/og/notebook.png" />');
    expect(out).toContain('<meta property="og:url" content="https://site.example/notes/abc" />');
    expect(out).toContain('<link rel="canonical" href="https://site.example/notes/abc" />');
    expect(out).not.toContain("Old");
  });

  test("the prerendered landing copy is taken out of shared pages", () => {
    const out = withoutLanding(PAGE);
    expect(out).not.toContain("prerender");
    expect(out).toContain('<div id="root"></div>');
  });

  test("the Worker sends the same security headers as public/_headers", () => {
    const lines = readFileSync(join(process.cwd(), "public", "_headers"), "utf8").split(/\r?\n/).slice(1).map((l) => l.trim()).filter((l) => l !== "");
    expect(lines.map((l) => l.split(": ")[0])).toEqual(SECURITY_HEADERS.map(([k]) => k));
    expect(lines).toEqual(SECURITY_HEADERS.map(([k, v]) => `${k}: ${v}`));
  });
});
