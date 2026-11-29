import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { guestAsk, MAX_FILE } from "../../worker/guest";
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

describe("guest questions", () => {
  const env = { CONVEX_SITE_URL: "https://convex.example", TURNSTILE_SECRET_KEY: "t", GUEST_PROXY_SECRET: "s" };
  afterEach(() => vi.unstubAllGlobals());

  function form(extra: Record<string, string | Blob> = {}): FormData {
    const f = new FormData();
    f.append("question", "What is in this photo?");
    f.append("token", "tok");
    f.append("device", "d".repeat(20));
    for (const [k, v] of Object.entries(extra)) f.append(k, v);
    return f;
  }

  test("the form goes to Convex with hashes and the file, never the network address", async () => {
    const sent: FormData[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.includes("siteverify")) return new Response(JSON.stringify({ success: true }));
      sent.push(init.body as FormData);
      return new Response(JSON.stringify({ ok: true, kind: "answer", text: "Hi", left: 2, fileLeft: 0 }));
    });
    const req = new Request("https://app.example/api/guest", { method: "POST", headers: { "CF-Connecting-IP": "203.0.113.9" }, body: form({ chatToken: "c".repeat(30), file: new File([new Uint8Array(5)], "leaf.jpg", { type: "image/jpeg" }) }) });
    const res = await guestAsk(req, env);
    expect(await res.json()).toMatchObject({ ok: true, left: 2 });
    const out = sent[0];
    expect(out.get("deviceHash")).toMatch(/^[a-f0-9]{64}$/);
    expect(out.get("networkHash")).toMatch(/^[a-f0-9]{64}$/);
    expect(out.get("chatToken")).toBe("c".repeat(30));
    expect((out.get("file") as File).name).toBe("leaf.jpg");
    expect([...out.values()].some((v) => typeof v === "string" && v.includes("203.0.113.9"))).toBe(false);
  });

  test("a file over the limit is refused before Turnstile or Convex", async () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const req = new Request("https://app.example/api/guest", { method: "POST", body: form({ file: new File([new Uint8Array(MAX_FILE + 1)], "big.pdf", { type: "application/pdf" }) }) });
    expect((await guestAsk(req, env)).status).toBe(413);
    expect(fetched).not.toHaveBeenCalled();
  });
});
