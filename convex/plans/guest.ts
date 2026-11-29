import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, mutation, type ActionCtx, type MutationCtx } from "../_generated/server";
import { DEFAULT_DAILY_USD_CAP, scopeTotal, today } from "../ai/usage";
import type { RouterPart } from "../ai/router";
import { ATTACHED_QUESTION, readAttachment } from "../chat/attachments";
import { chatPrompt, MAX_TOKENS } from "../chat/chats";
import { extractTest } from "../chat/testTurns";
import { requireLearner } from "../lib/access";
import { envNumber, envString } from "../lib/env";
import { tokenHash } from "../lib/tokens";
import { asData, cleanDashes, REPLIES } from "../notebooks/ask";
import { base64 } from "../notebooks/read";
import { BLOCKED_REPLY, inputCheck, outputAllowed } from "../safety/checks";
import { prefilter } from "../safety/prefilter";
import { answerModeValidator, studyModeValidator } from "../schema";
import { ATTACH_LIMITS, fileKind } from "../sources/limits";
import { extractWidget } from "../widgets/inline";
import { DAY_MS, GUEST, QUESTION_MAX_CHARS } from "./config";

/**
 * Guests on /try, before signing up (DECISIONS.md, 28 and 29 November 2026).
 * Off unless GUEST_MODE is "on" and GUEST_PROXY_SECRET is set. Only the
 * Cloudflare Worker calls it (POST /guest in convex/http.ts), after it has
 * checked a Turnstile token; it sends the secret, a hash of the network
 * address and a hash of the device id, never the address itself.
 *
 * Fast only, GUEST.fast questions and one attachment of up to
 * ATTACH_LIMITS.guestPages pages per device, GUEST.perNetworkDaily questions
 * per network a day, and GUEST.spendDailyUsd for all guests together. A
 * guest's age is unknown, so their attachment and every answer are checked
 * as for an under 18 before anything is shown.
 *
 * The conversation is kept (guestChats) under a hash of a random token the
 * guest's browser holds, so that signing up can make it their first chat
 * (claim). Unclaimed, it goes a day after its last message (sweep).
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
  fileUsed: "Guests can attach one file. Sign up to add more of your notes.",
  filePages: `As a guest you can attach up to ${ATTACH_LIMITS.guestPages} pages. Sign up to add the rest, or attach a photo of the page you need.`,
  fileKind: "Attach a photo, a PDF, a Word file (.docx) or slides (.pptx).",
  fileSize: `Files can be up to ${ATTACH_LIMITS.maxFileBytes / 1024 / 1024} MB.`,
  fileUnreadable: "Taku could not read that file. Check it opens on your phone, then try again.",
  fileBlocked: "This material cannot be used here. Attach your school notes or textbook pages instead.",
} as const;

export type GuestReply =
  | { ok: true; kind: "answer" | "help" | "redirect" | "error"; text: string; left: number; fileLeft: number; test?: string }
  | { ok: false; message: string; left: number; fileLeft: number };

/** The Worker's request, as convex/http.ts reads it. */
export const TOKEN = /^[A-Za-z0-9_-]{22,64}$/;

async function bumpKey(ctx: MutationCtx, key: string, count: number): Promise<void> {
  const row = await ctx.db.query("guestUsage").withIndex("by_key", (q) => q.eq("key", key)).unique();
  if (row === null) await ctx.db.insert("guestUsage", { key, count, updatedAt: Date.now() });
  else await ctx.db.patch(row._id, { count: row.count + count, updatedAt: Date.now() });
}

async function countOf(ctx: MutationCtx, key: string): Promise<number> {
  return (await ctx.db.query("guestUsage").withIndex("by_key", (q) => q.eq("key", key)).unique())?.count ?? 0;
}

type Room = { ok: true; left: number; fileLeft: number } | { ok: false; message: string; left: number; fileLeft: number };

/** One guest question (and its attachment), or why not. Counted before the model is asked, so parallel calls cannot slip past. */
export const admit = internalMutation({
  args: { deviceHash: v.string(), networkHash: v.string(), withFile: v.optional(v.boolean()) },
  handler: async (ctx, args): Promise<Room> => {
    const day = today();
    const deviceKey = `device:${args.deviceHash}`;
    const fileKey = `file:${args.deviceHash}`;
    const networkKey = `net:${args.networkHash}:${day}`;
    const left = Math.max(GUEST.fast - (await countOf(ctx, deviceKey)), 0);
    const fileLeft = Math.max(1 - (await countOf(ctx, fileKey)), 0);
    if (left === 0) return { ok: false, message: GUEST_MESSAGES.used, left, fileLeft };
    if (args.withFile === true && fileLeft === 0) return { ok: false, message: GUEST_MESSAGES.fileUsed, left, fileLeft };
    if ((await countOf(ctx, networkKey)) >= GUEST.perNetworkDaily) return { ok: false, message: GUEST_MESSAGES.network, left, fileLeft };
    const guests = await ctx.db.query("aiUsageDaily").withIndex("by_day_scope", (q) => q.eq("day", day).eq("scope", "guest")).unique();
    if ((guests?.costUsd ?? 0) >= GUEST.spendDailyUsd) return { ok: false, message: GUEST_MESSAGES.busy, left, fileLeft };
    if ((await scopeTotal(ctx, day, "all")).costUsd >= envNumber("AI_DAILY_USD_CAP", DEFAULT_DAILY_USD_CAP)) return { ok: false, message: GUEST_MESSAGES.busy, left, fileLeft };
    await bumpKey(ctx, deviceKey, 1);
    await bumpKey(ctx, networkKey, 1);
    if (args.withFile === true) await bumpKey(ctx, fileKey, 1);
    return { ok: true, left: left - 1, fileLeft: args.withFile === true ? 0 : fileLeft };
  },
});

/** Whether this device may still attach a file: asked before the file is stored. */
export const fileRoom = internalQuery({
  args: { deviceHash: v.string() },
  handler: async (ctx, args): Promise<boolean> => ((await ctx.db.query("guestUsage").withIndex("by_key", (q) => q.eq("key", `file:${args.deviceHash}`)).unique())?.count ?? 0) < 1,
});

export const dropFile = internalMutation({
  args: { fileId: v.id("_storage") },
  handler: async (ctx, args) => {
    if ((await ctx.db.query("guestChats").withIndex("by_file", (q) => q.eq("fileId", args.fileId)).first()) !== null) return;
    if ((await ctx.db.system.get(args.fileId)) !== null) await ctx.storage.delete(args.fileId);
  },
});

const HISTORY = 6;

export const history = internalQuery({
  args: { tokenHash: v.string() },
  handler: async (ctx, args): Promise<{ role: "learner" | "taku"; text: string }[]> => {
    const chat = await ctx.db.query("guestChats").withIndex("by_token", (q) => q.eq("tokenHash", args.tokenHash)).unique();
    return (chat?.messages ?? []).filter((m) => m.kind === "question" || m.kind === "answer").slice(-HISTORY).map((m) => ({ role: m.role, text: m.text }));
  },
});

const fileValidator = v.object({ id: v.id("_storage"), kind: v.union(v.literal("pdf"), v.literal("docx"), v.literal("pptx"), v.literal("image")), name: v.string(), bytes: v.number(), pages: v.number() });

/** Adds a question and Taku's reply to the guest's conversation, with the attachment when Taku answered about it. */
export const save = internalMutation({
  args: { tokenHash: v.string(), deviceHash: v.string(), question: v.string(), kind: v.union(v.literal("answer"), v.literal("help"), v.literal("redirect"), v.literal("error")), text: v.string(), file: v.optional(fileValidator) },
  handler: async (ctx, args) => {
    const now = Date.now();
    const existing = await ctx.db.query("guestChats").withIndex("by_token", (q) => q.eq("tokenHash", args.tokenHash)).unique();
    const before = existing?.messages ?? [];
    const messages = [...before, { role: "learner" as const, kind: "question" as const, text: args.question, createdAt: now }, { role: "taku" as const, kind: args.kind, text: args.text, createdAt: now + 1 }];
    const keep = args.file !== undefined && args.kind === "answer" && existing?.fileId === undefined;
    const file = keep && args.file !== undefined ? { fileId: args.file.id, file: { kind: args.file.kind, name: args.file.name, bytes: args.file.bytes, pages: args.file.pages, messageIndex: before.length } } : {};
    if (existing === null) await ctx.db.insert("guestChats", { tokenHash: args.tokenHash, deviceHash: args.deviceHash, messages, ...file, createdAt: now, updatedAt: now });
    else await ctx.db.patch(existing._id, { messages, ...file, updatedAt: now });
    if (args.file !== undefined && !keep && (await ctx.db.system.get(args.file.id)) !== null) await ctx.storage.delete(args.file.id);
  },
});

const GUEST_PROFILE = { voice: "gentle", shortChunks: true, simpleEnglish: false, studyingFor: undefined } as const;

type FileArg = { id: Id<"_storage">; name: string; type: string; bytes: number };
type ReadFile = { kind: Doc<"chatAttachments">["kind"]; pages: string[]; media: RouterPart | null };

/** The attachment, read before anything is counted: its kind, at most guestPages pages, and the free word check on its text. */
async function readGuestFile(ctx: ActionCtx, file: FileArg): Promise<ReadFile | string> {
  const kind = fileKind(file.type, file.name);
  if (kind === null) return GUEST_MESSAGES.fileKind;
  if (file.bytes > ATTACH_LIMITS.maxFileBytes) return GUEST_MESSAGES.fileSize;
  const read = await readAttachment(ctx, { storageId: file.id, kind, name: file.name });
  if (read === null) return GUEST_MESSAGES.fileUnreadable;
  if (read.pages.length > ATTACH_LIMITS.guestPages) return GUEST_MESSAGES.filePages;
  // A guest may be under 18: material the word filter flags is not used (fail closed, no model check for guests).
  if (read.pages.some((p) => ["redirect", "distress"].includes(prefilter(p.slice(0, 4000), "minor").kind))) return GUEST_MESSAGES.fileBlocked;
  // A scan of a few pages goes to the model as the file itself.
  const scanned = kind === "pdf" && read.media === null && read.pages.filter((p) => p.trim().length < 30).length > read.pages.length / 2;
  if (!scanned) return { kind, pages: read.pages, media: read.media };
  const blob = await ctx.storage.get(file.id);
  if (blob === null) return GUEST_MESSAGES.fileUnreadable;
  const data = `data:application/pdf;base64,${base64(new Uint8Array(await blob.arrayBuffer()))}`;
  return { kind, pages: read.pages, media: { type: "file", file: { filename: file.name, file_data: data } } };
}

function fileBlock(name: string, pages: readonly string[]): string {
  const text = pages
    .map((p, i) => (p.trim() === "" ? "" : `<page n="${i + 1}">\n${asData(p)}\n</page>`))
    .filter((p) => p !== "")
    .join("\n")
    .slice(0, ATTACH_LIMITS.maxPromptChars);
  if (text === "") return "The learner attached a photo or a scanned page. Read it and answer their question about it.\n";
  return `<attachment name="${asData(name).replace(/"/g, "'")}">\n${text}\n</attachment>\nThe learner attached this. Answer their question about it.\n`;
}

/** A guest's question, answered Fast as Ask Taku would: from general knowledge, or about their attachment. */
export const ask = internalAction({
  args: {
    question: v.string(),
    deviceHash: v.string(),
    networkHash: v.string(),
    chatToken: v.optional(v.string()),
    answerMode: v.optional(answerModeValidator),
    studyMode: v.optional(studyModeValidator),
    file: v.optional(v.object({ id: v.id("_storage"), name: v.string(), type: v.string(), bytes: v.number() })),
  },
  handler: async (ctx, args): Promise<GuestReply> => {
    const file = args.file;
    const refuse = async (message: string): Promise<GuestReply> => {
      if (file !== undefined) await ctx.runMutation(internal.plans.guest.dropFile, { fileId: file.id });
      return { ok: false, message, left: GUEST.fast, fileLeft: 1 };
    };
    const typed = args.question.trim();
    if (typed.length === 0 && file === undefined) return await refuse(GUEST_MESSAGES.empty);
    if (typed.length > QUESTION_MAX_CHARS) return await refuse(GUEST_MESSAGES.tooLong);
    const question = typed.length > 0 ? typed : ATTACHED_QUESTION;
    // Free checks first: nothing is counted for a question Taku would not send to a model.
    const pre = prefilter(question, "minor");
    if (pre.kind === "distress") return { ok: true, kind: "help", text: REPLIES.help, left: GUEST.fast, fileLeft: 1 };
    if (pre.kind === "redirect") return { ok: true, kind: "redirect", text: REPLIES.redirect, left: GUEST.fast, fileLeft: 1 };
    if (pre.kind === "personal_info") return await refuse("Please leave out phone numbers, addresses, ID numbers and full names. Ask again without them.");
    const read = file === undefined ? null : await readGuestFile(ctx, file);
    if (typeof read === "string") return await refuse(read);

    const room: Room = await ctx.runMutation(internal.plans.guest.admit, { deviceHash: args.deviceHash, networkHash: args.networkHash, withFile: file !== undefined });
    if (!room.ok) {
      if (file !== undefined) await ctx.runMutation(internal.plans.guest.dropFile, { fileId: file.id });
      return room;
    }
    const token = args.chatToken === undefined || !TOKEN.test(args.chatToken) ? null : await tokenHash(`guest:${args.chatToken}`);
    const done = async (kind: "answer" | "help" | "redirect" | "error", text: string, test?: string): Promise<GuestReply> => {
      const kept = file !== undefined && read !== null && kind === "answer" ? { id: file.id, kind: read.kind, name: file.name.slice(0, 120), bytes: file.bytes, pages: read.pages.length } : undefined;
      if (token !== null) await ctx.runMutation(internal.plans.guest.save, { tokenHash: token, deviceHash: args.deviceHash, question: typed, kind, text, ...(kept === undefined ? {} : { file: kept }) });
      else if (file !== undefined) await ctx.runMutation(internal.plans.guest.dropFile, { fileId: file.id });
      return { ok: true, kind, text, left: room.left, fileLeft: room.fileLeft, ...(test === undefined ? {} : { test }) };
    };

    const verdict = await inputCheck(ctx, { profileId: "guest", question });
    if (verdict === "help") return await done("help", REPLIES.help);
    if (verdict === "redirect") return await done("redirect", REPLIES.redirect);
    if (verdict !== "allow") return await done("error", REPLIES.failed);

    const mode = args.studyMode ?? "learn";
    const answerMode = args.answerMode ?? "answer";
    const past = token === null ? [] : await ctx.runQuery(internal.plans.guest.history, { tokenHash: token });
    const text = `${read === null ? "" : fileBlock(file?.name ?? "", read.pages)}<question>${asData(question)}</question>`;
    const result = await ctx.runAction(internal.ai.router.call, {
      tier: "fast",
      purpose: "taku_chat",
      messages: [
        { role: "system", content: chatPrompt({ ...GUEST_PROFILE, answerMode }, mode) },
        ...past.map((m) => ({ role: m.role === "learner" ? ("user" as const) : ("assistant" as const), content: m.role === "learner" ? `<question>${asData(m.text)}</question>` : m.text })),
        { role: "user", content: read === null || read.media === null ? text : [read.media, { type: "text" as const, text }] },
      ],
      maxTokens: Math.min(MAX_TOKENS[mode], 900),
      stablePrefixCount: 1,
      fixtureKey: { kind: "guest", question, ...(answerMode === "answer" ? {} : { answerMode }), ...(mode === "learn" ? {} : { studyMode: mode }), ...(read === null ? {} : { file: { kind: read.kind, pages: read.pages.length } }) },
    });
    await ctx.runMutation(internal.ai.usage.record, { profileId: "guest", tool: "guest", costUsd: result.costUsd });
    if (!result.ok || result.content.trim() === "") return await done("error", REPLIES.failed);
    const tested = mode === "test" ? extractTest(result.content) : { text: result.content, turn: null };
    // Guests get the answer as text: the step by step widgets need an account.
    const answer = cleanDashes(extractWidget(tested.text).text.trim());
    const next = tested.turn === null || tested.turn.question === "" ? undefined : cleanDashes(tested.turn.question);
    if (!(await outputAllowed(ctx, { profileId: "guest", text: `${answer}\n${next ?? ""}`, key: { question, guest: true } }))) return await done("error", BLOCKED_REPLY);
    return await done("answer", next === undefined ? answer : `${answer}\n\n${next}`, next);
  },
});

/**
 * After signing up: the guest's conversation becomes the learner's first chat,
 * with the attachment on the question it went with. The token is the one the
 * guest's browser kept; it works once.
 */
export const claim = mutation({
  args: { token: v.string() },
  handler: async (ctx, args): Promise<Id<"chats"> | null> => {
    const { profile } = await requireLearner(ctx);
    if (!TOKEN.test(args.token)) return null;
    const hash = await tokenHash(`guest:${args.token}`);
    const guest = await ctx.db.query("guestChats").withIndex("by_token", (q) => q.eq("tokenHash", hash)).unique();
    if (guest === null || guest.messages.length === 0) return null;
    const now = Date.now();
    const first = guest.messages.find((m) => m.role === "learner")?.text ?? "";
    const title = (first || guest.file?.name || "New chat").replace(/\s+/g, " ").trim().slice(0, 60);
    const chatId = await ctx.db.insert("chats", { profileId: profile._id, title, createdAt: now, updatedAt: now });
    for (const [i, m] of guest.messages.entries()) {
      const messageId = await ctx.db.insert("chatMessages", { chatId, role: m.role, kind: m.kind, text: m.text, createdAt: m.createdAt });
      if (guest.fileId === undefined || guest.file === undefined || guest.file.messageIndex !== i) continue;
      // The file joins the account like any upload: held by a ticket, counted in its storage.
      const uploadId = await ctx.db.insert("uploads", { profileId: profile._id, storageId: guest.fileId, bytes: guest.file.bytes, createdAt: now, claimedAt: now });
      await ctx.db.patch(profile._id, { storageBytes: (profile.storageBytes ?? 0) + guest.file.bytes });
      const attachmentId = await ctx.db.insert("chatAttachments", { profileId: profile._id, uploadId, storageId: guest.fileId, kind: guest.file.kind, name: guest.file.name, bytes: guest.file.bytes, pages: guest.file.pages, chatId, messageId, createdAt: now });
      await ctx.db.patch(messageId, { attachments: [attachmentId] });
    }
    await ctx.db.delete(guest._id);
    return chatId;
  },
});

const SWEEP_BATCH = 200;

/** Hourly (crons.ts): guest conversations nobody claimed, a day after their last message, with their file. */
export const sweep = internalMutation({
  args: {},
  handler: async (ctx): Promise<number> => {
    const rows = await ctx.db.query("guestChats").withIndex("by_updated", (q) => q.lt("updatedAt", Date.now() - DAY_MS)).take(SWEEP_BATCH);
    for (const row of rows) {
      if (row.fileId !== undefined && (await ctx.db.system.get(row.fileId)) !== null) await ctx.storage.delete(row.fileId);
      await ctx.db.delete(row._id);
    }
    return rows.length;
  },
});
