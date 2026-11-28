import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { auth } from "./auth";
import { guestModeOn, secretMatches, type GuestReply } from "./plans/guest";

/**
 * Convex Auth mounts its routes here. GET /og?path=/u/<handle> (or
 * /notes/<id>) answers the Cloudflare Worker (worker/index.ts) with the words
 * of a share preview, or 404 when the page is not public. It reads only what
 * the public pages show anyway.
 *
 * POST /guest answers a guest question on /try (convex/plans/guest.ts). Only
 * the Worker may call it: it sends GUEST_PROXY_SECRET in x-guest-proxy after
 * checking the Turnstile token, with hashes of the device and the network.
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

const HASH = /^[a-f0-9]{64}$/;

http.route({
  path: "/guest",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    if (!guestModeOn() || !secretMatches(request.headers.get("x-guest-proxy"))) return new Response("Not found", { status: 404 });
    let body: { question?: unknown; deviceHash?: unknown; networkHash?: unknown };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return new Response("Bad request", { status: 400 });
    }
    const { question, deviceHash, networkHash } = body;
    if (typeof question !== "string" || typeof deviceHash !== "string" || typeof networkHash !== "string" || !HASH.test(deviceHash) || !HASH.test(networkHash)) return new Response("Bad request", { status: 400 });
    const reply: GuestReply = await ctx.runAction(internal.plans.guest.ask, { question: question.slice(0, 4000), deviceHash, networkHash });
    return new Response(JSON.stringify(reply), { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  }),
});

export default http;
