import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { auth } from "./auth";
import type { Id } from "./_generated/dataModel";
import { STUDY_MODES } from "./accounts/voices";
import { GUEST, QUESTION_MAX_CHARS } from "./plans/config";
import { GUEST_MESSAGES, guestModeOn, secretMatches, type GuestReply } from "./plans/guest";
import { ATTACH_LIMITS } from "./sources/limits";

/**
 * Convex Auth mounts its routes here. GET /og?path=/u/<handle> (or
 * /notes/<id>) answers the Cloudflare Worker (worker/index.ts) with the words
 * of a share preview, or 404 when the page is not public. It reads only what
 * the public pages show anyway.
 *
 * POST /guest answers a guest question on /try (convex/plans/guest.ts). Only
 * the Worker may call it: it sends GUEST_PROXY_SECRET in x-guest-proxy after
 * checking the Turnstile token, with hashes of the device and the network,
 * as a form that may carry the guest's one attachment.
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
const ANSWER_MODES = ["answer", "guide"] as const;

function json(data: unknown): Response {
  return new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

/** The Worker's form: question, deviceHash, networkHash, chatToken, answerMode, studyMode and an optional file. */
http.route({
  path: "/guest",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    if (!guestModeOn() || !secretMatches(request.headers.get("x-guest-proxy"))) return new Response("Not found", { status: 404 });
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return new Response("Bad request", { status: 400 });
    }
    const field = (name: string): string | null => {
      const value = form.get(name);
      return typeof value === "string" ? value : null;
    };
    const question = field("question") ?? "";
    const deviceHash = field("deviceHash") ?? "";
    const networkHash = field("networkHash") ?? "";
    const chatToken = field("chatToken");
    const answerMode = ANSWER_MODES.find((m) => m === field("answerMode"));
    const studyMode = STUDY_MODES.find((m) => m === field("studyMode"));
    if (!HASH.test(deviceHash) || !HASH.test(networkHash)) return new Response("Bad request", { status: 400 });
    const upload = form.get("file");
    let file: { id: Id<"_storage">; name: string; type: string; bytes: number } | undefined;
    if (upload !== null && typeof upload !== "string" && upload.size > 0) {
      if (upload.size > ATTACH_LIMITS.maxFileBytes) return json({ ok: false, message: GUEST_MESSAGES.fileSize, left: GUEST.fast, fileLeft: 1 });
      // Asked before the file is stored; admit counts it for good once the question is let in.
      if (!(await ctx.runQuery(internal.plans.guest.fileRoom, { deviceHash }))) return json({ ok: false, message: GUEST_MESSAGES.fileUsed, left: GUEST.fast, fileLeft: 0 });
      const name = "name" in upload && typeof upload.name === "string" && upload.name !== "" ? upload.name : "Attachment";
      file = { id: await ctx.storage.store(upload), name, type: upload.type, bytes: upload.size };
    }
    const reply: GuestReply = await ctx.runAction(internal.plans.guest.ask, {
      question: question.slice(0, QUESTION_MAX_CHARS + 1),
      deviceHash,
      networkHash,
      ...(chatToken === null ? {} : { chatToken }),
      ...(answerMode === undefined ? {} : { answerMode }),
      ...(studyMode === undefined ? {} : { studyMode }),
      ...(file === undefined ? {} : { file }),
    });
    return json(reply);
  }),
});

export default http;
