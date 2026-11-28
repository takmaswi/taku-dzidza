import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { auth } from "./auth";

/**
 * Convex Auth mounts its routes here. GET /og?path=/u/<handle> (or
 * /notes/<id>) answers the Cloudflare Worker (worker/index.ts) with the words
 * of a share preview, or 404 when the page is not public. It reads only what
 * the public pages show anyway.
 */
const http = httpRouter();

auth.addHttpRoutes(http);

http.route({
  path: "/og",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const path = new URL(request.url).searchParams.get("path") ?? "";
    if (!/^\/(u|notes|badge)\/[A-Za-z0-9]{1,64}$/.test(path)) return new Response("Not found", { status: 404 });
    const data = await ctx.runQuery(internal.market.profiles.og, { path });
    if (data === null) return new Response("Not found", { status: 404 });
    return new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300" } });
  }),
});

export default http;
