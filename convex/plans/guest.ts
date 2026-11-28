import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, type MutationCtx } from "../_generated/server";
import { DEFAULT_DAILY_USD_CAP, scopeTotal, today } from "../ai/usage";
import { chatPrompt } from "../chat/chats";
import { envNumber, envString } from "../lib/env";
import { asData, cleanDashes, REPLIES } from "../notebooks/ask";
import { BLOCKED_REPLY, inputCheck, outputAllowed } from "../safety/checks";
import { prefilter } from "../safety/prefilter";
import { GUEST, QUESTION_MAX_CHARS } from "./config";

/**
 * Guest questions on /try, before signing up (DECISIONS.md, 28 November
 * 2026). Off unless GUEST_MODE is "on" and GUEST_PROXY_SECRET is set. Only
 * the Cloudflare Worker calls it (POST /guest in convex/http.ts), after it
 * has checked a Turnstile token; it sends the secret, a hash of the network
 * address and a hash of the device id, never the address itself.
 *
 * Fast only, GUEST.fast questions per device, GUEST.perNetworkDaily per
 * network a day, and GUEST.spendDailyUsd for all guests together. Nothing is
 * kept but the counts: no question, no answer. A guest's age is unknown, so
 * every answer is checked as for an under 18 before it is shown.
 */

export function guestModeOn(): boolean {
  return envString("GUEST_MODE") === "on" && envString("GUEST_PROXY_SECRET") !== undefined;
}

/** Compares the Worker's secret in constant time. */
export function secretMatches(sent: string | null): boolean {
  const want = envString("GUEST_PROXY_SECRET");
  if (want === undefined || sent === null || sent.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sent.charCodeAt(i);
  return diff === 0;
}

export const GUEST_MESSAGES = {
  used: "You have asked your guest questions. Sign up to keep studying with Taku.",
  network: "A lot of guests on this network have asked today. Sign up to keep studying with Taku.",
  busy: "Taku has answered a lot of guests today. Sign up to keep studying, or try again tomorrow.",
  tooLong: `Keep your question under ${QUESTION_MAX_CHARS.toLocaleString("en")} characters.`,
  empty: "Type a question first.",
} as const;

export type GuestReply = { ok: true; kind: "answer" | "help" | "redirect" | "error"; text: string; left: number } | { ok: false; message: string; left: number };

async function bumpKey(ctx: MutationCtx, key: string, count: number): Promise<void> {
  const row = await ctx.db.query("guestUsage").withIndex("by_key", (q) => q.eq("key", key)).unique();
  if (row === null) await ctx.db.insert("guestUsage", { key, count, updatedAt: Date.now() });
  else await ctx.db.patch(row._id, { count: row.count + count, updatedAt: Date.now() });
}

/** One guest question, or why not. Counted before the model is asked, so parallel calls cannot slip past. */
export const admit = internalMutation({
  args: { deviceHash: v.string(), networkHash: v.string() },
  handler: async (ctx, args): Promise<{ ok: true; left: number } | { ok: false; message: string; left: number }> => {
    const day = today();
    const deviceKey = `device:${args.deviceHash}`;
    const networkKey = `net:${args.networkHash}:${day}`;
    const device = (await ctx.db.query("guestUsage").withIndex("by_key", (q) => q.eq("key", deviceKey)).unique())?.count ?? 0;
    const left = Math.max(GUEST.fast - device, 0);
    if (left === 0) return { ok: false, message: GUEST_MESSAGES.used, left };
    const network = (await ctx.db.query("guestUsage").withIndex("by_key", (q) => q.eq("key", networkKey)).unique())?.count ?? 0;
    if (network >= GUEST.perNetworkDaily) return { ok: false, message: GUEST_MESSAGES.network, left };
    const guests = await ctx.db.query("aiUsageDaily").withIndex("by_day_scope", (q) => q.eq("day", day).eq("scope", "guest")).unique();
    if ((guests?.costUsd ?? 0) >= GUEST.spendDailyUsd) return { ok: false, message: GUEST_MESSAGES.busy, left };
    if ((await scopeTotal(ctx, day, "all")).costUsd >= envNumber("AI_DAILY_USD_CAP", DEFAULT_DAILY_USD_CAP)) return { ok: false, message: GUEST_MESSAGES.busy, left };
    await bumpKey(ctx, deviceKey, 1);
    await bumpKey(ctx, networkKey, 1);
    return { ok: true, left: left - 1 };
  },
});

const GUEST_PROMPT_CONTEXT = { answerMode: "answer", voice: "gentle", shortChunks: true, simpleEnglish: false, studyingFor: undefined } as const;

/** A guest's question, answered Fast from general knowledge, as Ask Taku would. */
export const ask = internalAction({
  args: { question: v.string(), deviceHash: v.string(), networkHash: v.string() },
  handler: async (ctx, args): Promise<GuestReply> => {
    const question = args.question.trim();
    if (question.length === 0) return { ok: false, message: GUEST_MESSAGES.empty, left: GUEST.fast };
    if (question.length > QUESTION_MAX_CHARS) return { ok: false, message: GUEST_MESSAGES.tooLong, left: GUEST.fast };
    // Free checks first: nothing is counted for a question Taku would not send to a model.
    const pre = prefilter(question, "minor");
    if (pre.kind === "distress") return { ok: true, kind: "help", text: REPLIES.help, left: GUEST.fast };
    if (pre.kind === "redirect") return { ok: true, kind: "redirect", text: REPLIES.redirect, left: GUEST.fast };
    if (pre.kind === "personal_info") return { ok: true, kind: "redirect", text: "Please leave out phone numbers, addresses, ID numbers and full names. Ask again without them.", left: GUEST.fast };

    const room: { ok: true; left: number } | { ok: false; message: string; left: number } = await ctx.runMutation(internal.plans.guest.admit, { deviceHash: args.deviceHash, networkHash: args.networkHash });
    if (!room.ok) return room;
    const verdict = await inputCheck(ctx, { profileId: "guest", question });
    if (verdict === "help") return { ok: true, kind: "help", text: REPLIES.help, left: room.left };
    if (verdict === "redirect") return { ok: true, kind: "redirect", text: REPLIES.redirect, left: room.left };
    if (verdict !== "allow") return { ok: true, kind: "error", text: REPLIES.failed, left: room.left };

    const result = await ctx.runAction(internal.ai.router.call, {
      tier: "fast",
      purpose: "taku_chat",
      messages: [
        { role: "system", content: chatPrompt(GUEST_PROMPT_CONTEXT) },
        { role: "user", content: `<question>${asData(question)}</question>` },
      ],
      maxTokens: 900,
      stablePrefixCount: 1,
      fixtureKey: { kind: "guest", question },
    });
    await ctx.runMutation(internal.ai.usage.record, { profileId: "guest", tool: "guest", costUsd: result.costUsd });
    if (!result.ok || result.content.trim() === "") return { ok: true, kind: "error", text: REPLIES.failed, left: room.left };
    const text = cleanDashes(result.content.trim());
    if (!(await outputAllowed(ctx, { profileId: "guest", text, key: { question, guest: true } }))) return { ok: true, kind: "error", text: BLOCKED_REPLY, left: room.left };
    return { ok: true, kind: "answer", text, left: room.left };
  },
});
