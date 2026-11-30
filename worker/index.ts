import { guestAsk, guestPolicy, type GuestEnv } from "./guest";
import { SECURITY_HEADERS } from "./headers";
import { SHARE_PATH, withoutLanding, withPreview, type Og } from "./og";

/**
 * The Worker in front of the static app (wrangler.jsonc). It runs first only
 * for share paths (/u/<handle>, /notes/<id>, /badge/<id>), the guest try page
 * (/try) and its question endpoint (/api/guest, worker/guest.ts); everything
 * else is served straight from the assets. For a share path it asks Convex for the
 * preview (GET <CONVEX_SITE_URL>/og) and writes it into index.html. If Convex
 * is slow or says no, the plain page is served: a share link never breaks.
 */

type Env = GuestEnv & { ASSETS: { fetch(request: Request): Promise<Response> } };

const OG_TIMEOUT_MS = 2500;

async function preview(env: Env, path: string): Promise<Og | null> {
  if (env.CONVEX_SITE_URL === undefined || env.CONVEX_SITE_URL === "") return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OG_TIMEOUT_MS);
  try {
    const res = await fetch(`${env.CONVEX_SITE_URL}/og?path=${encodeURIComponent(path)}`, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<Og>;
    if (typeof data.title !== "string" || typeof data.description !== "string" || typeof data.image !== "string") return null;
    return { title: data.title, description: data.description, image: data.image };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // The old workers.dev address moves people to the real domain, keeping the page they asked for.
    if (url.hostname === "taku-dzidza.takmaswi.workers.dev") return Response.redirect(`https://takudzidza.com${url.pathname}${url.search}`, 301);
    if (url.pathname === "/api/guest") return await guestAsk(request, env);
    const page = await env.ASSETS.fetch(request);
    if (url.pathname.replace(/\/$/, "") === "/try" && (page.headers.get("Content-Type") ?? "").includes("text/html")) {
      const headers = new Headers(page.headers);
      headers.delete("Content-Length");
      for (const [name, value] of SECURITY_HEADERS) headers.set(name, value);
      headers.set("Content-Security-Policy", guestPolicy());
      return new Response(withoutLanding(await page.text()), { status: 200, headers });
    }
    if (!SHARE_PATH.test(url.pathname) || !(page.headers.get("Content-Type") ?? "").includes("text/html")) return page;
    const html = await page.text();
    const path = url.pathname.replace(/\/$/, "");
    const og = await preview(env, path);
    const body = og === null ? withoutLanding(html) : withPreview(html, og, `${url.origin}${path}`, `${url.origin}/og/${og.image.replace(/[^a-z0-9-]/g, "")}.png`);
    const headers = new Headers(page.headers);
    headers.delete("Content-Length");
    headers.set("Cache-Control", "public, max-age=300");
    for (const [name, value] of SECURITY_HEADERS) headers.set(name, value);
    return new Response(body, { status: 200, headers });
  },
};
