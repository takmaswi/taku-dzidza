import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, internalQuery, mutation, type ActionCtx, type MutationCtx, type QueryCtx } from "../_generated/server";
import { requireLearner } from "../lib/access";
import type { Retrieved } from "../notebooks/ask";
import { retrievePages } from "../notebooks/ask";
import { base64 } from "../notebooks/read";
import { claimUpload, dropUpload, UNCLAIMED_MS } from "../notebooks/uploads";
import type { RouterPart } from "../ai/router";
import { ATTACH_LIMITS, fileKind, SOURCE_LIMITS } from "../sources/limits";
import { MAX_PICKED } from "./fromNotebooks";

/**
 * Photos and files attached to a question in Ask Taku (DECISIONS.md,
 * 29 November 2026). The file is uploaded with the same ticket as a notebook
 * file (convex/notebooks/uploads.ts), so it is bound to the learner and
 * counts against their storage.
 *
 * A one page attachment (a photo, a one page PDF, Word file or slide) is
 * read with the question: text goes in as data, a photo or a scanned page
 * goes to the model as an image or a file (convex/ai/router.ts; MODEL_VISION
 * when the Fast model reads text only). Its page counts against the plan.
 * Anything longer, or anything the learner asks to save, becomes a source in
 * their Quick notes notebook through the notebook pipeline
 * (convex/notebooks/read.ts, readFile), which counts its pages and screens an
 * under 18's material, and Taku answers from its pages with citations.
 */

export const ATTACH_ERRORS = {
  kind: "Attach a photo, a PDF, a Word file (.docx) or slides (.pptx).",
  size: `Files can be up to ${ATTACH_LIMITS.maxFileBytes / 1024 / 1024} MB. Try a smaller file, or a photo of the page you need.`,
  empty: "That file is empty.",
  tooMany: `Attach up to ${ATTACH_LIMITS.perQuestion} files to one question.`,
  gone: "That attachment is no longer here. Attach it again.",
  unreadable: "Taku could not read that file. Check it opens on your phone, then attach it again.",
} as const;

/** What Taku is asked when the learner sends an attachment with no words. */
export const ATTACHED_QUESTION = "Help me with what I attached.";
export const QUICK_NOTES_TITLE = "Quick notes";

/** Binds an uploaded file to the learner as an attachment, or says why it cannot be one. */
export const add = mutation({
  args: { uploadId: v.id("uploads"), storageId: v.id("_storage"), fileName: v.string() },
  handler: async (ctx, args): Promise<{ ok: true; attachmentId: Id<"chatAttachments">; kind: Doc<"chatAttachments">["kind"] } | { ok: false; message: string }> => {
    const { profile } = await requireLearner(ctx);
    const meta = await claimUpload(ctx, profile, args.uploadId, args.storageId);
    const kind = fileKind(meta.contentType, args.fileName);
    const problem = kind === null ? ATTACH_ERRORS.kind : meta.size > ATTACH_LIMITS.maxFileBytes ? ATTACH_ERRORS.size : meta.size === 0 ? ATTACH_ERRORS.empty : null;
    if (problem !== null || kind === null) {
      // Returned, not thrown: a thrown error would undo giving the file back.
      await dropUpload(ctx, profile, args.uploadId);
      return { ok: false, message: problem ?? ATTACH_ERRORS.kind };
    }
    const attachmentId = await ctx.db.insert("chatAttachments", {
      profileId: profile._id,
      uploadId: args.uploadId,
      storageId: args.storageId,
      kind,
      name: args.fileName.trim().slice(0, 120) || "Attachment",
      bytes: meta.size,
      createdAt: Date.now(),
    });
    return { ok: true, attachmentId, kind };
  },
});

/** Removes an attachment before it is sent, with its file. */
export const discard = mutation({
  args: { attachmentId: v.id("chatAttachments") },
  handler: async (ctx, args) => {
    const { profile } = await requireLearner(ctx);
    const row = await ctx.db.get(args.attachmentId);
    if (row === null || row.profileId !== profile._id || row.messageId !== undefined) return null;
    await dropUpload(ctx, profile, row.uploadId);
    await ctx.db.delete(row._id);
    return null;
  },
});

/** The learner's attachments that are not sent yet, in the order asked. */
export const forSend = internalQuery({
  args: { profileId: v.id("profiles"), ids: v.array(v.id("chatAttachments")) },
  handler: async (ctx, args): Promise<Doc<"chatAttachments">[]> => {
    const out: Doc<"chatAttachments">[] = [];
    for (const id of [...new Set(args.ids)]) {
      const row = await ctx.db.get(id);
      if (row !== null && row.profileId === args.profileId && row.messageId === undefined) out.push(row);
    }
    return out;
  },
});

/** Ties attachments to the learner's message (chats.begin). */
export async function linkToMessage(ctx: MutationCtx, ids: readonly Id<"chatAttachments">[], chatId: Id<"chats">, messageId: Id<"chatMessages">): Promise<void> {
  for (const id of ids) await ctx.db.patch(id, { chatId, messageId });
}

export const setPages = internalMutation({
  args: { attachmentId: v.id("chatAttachments"), pages: v.number() },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.attachmentId, { pages: args.pages });
  },
});

/** The learner's Quick notes notebook, made the first time. Made by Taku, so it does not count as a notebook on the plan. */
export async function quickNotes(ctx: MutationCtx, profileId: Id<"profiles">): Promise<Id<"notebooks">> {
  const mine = await ctx.db.query("notebooks").withIndex("by_profile", (q) => q.eq("profileId", profileId)).collect();
  const found = mine.find((n) => n.quickNotes === true && n.deletingAt === undefined);
  if (found !== undefined) return found._id;
  const now = Date.now();
  return await ctx.db.insert("notebooks", { profileId, title: QUICK_NOTES_TITLE, sourceMode: "mine_plus", quickNotes: true, createdAt: now, updatedAt: now });
}

/** An attachment becomes a source in Quick notes. The source holds the file from here on. */
export const toNotes = internalMutation({
  args: { attachmentId: v.id("chatAttachments") },
  handler: async (ctx, args): Promise<Id<"sources">> => {
    const row = await ctx.db.get(args.attachmentId);
    if (row === null) throw new ConvexError(ATTACH_ERRORS.gone);
    if (row.sourceId !== undefined) return row.sourceId;
    const notebookId = await quickNotes(ctx, row.profileId);
    const count = (await ctx.db.query("sources").withIndex("by_notebook", (q) => q.eq("notebookId", notebookId)).take(SOURCE_LIMITS.maxSourcesPerNotebook + 1)).filter((s) => s.deletingAt === undefined).length;
    if (count >= SOURCE_LIMITS.maxSourcesPerNotebook) throw new ConvexError(`Your Quick notes notebook is full (${SOURCE_LIMITS.maxSourcesPerNotebook} sources). Move or delete some notes, then try again.`);
    const now = Date.now();
    const sourceId = await ctx.db.insert("sources", { notebookId, profileId: row.profileId, kind: row.kind, title: row.name, storageId: row.storageId, status: "reading", pageCount: 0, createdAt: now });
    await ctx.db.patch(notebookId, { updatedAt: now });
    await ctx.db.patch(row._id, { sourceId, notebookId });
    return sourceId;
  },
});

/** After reading: how many of the saved notes are ready, the first error, and their notebook. */
export const notesState = internalQuery({
  args: { sourceIds: v.array(v.id("sources")) },
  handler: async (ctx, args): Promise<{ notebookId: Id<"notebooks"> | null; ready: Id<"sources">[]; error: string | null }> => {
    let notebookId: Id<"notebooks"> | null = null;
    const ready: Id<"sources">[] = [];
    let error: string | null = null;
    for (const id of args.sourceIds) {
      const s = await ctx.db.get(id);
      if (s === null) continue;
      notebookId = s.notebookId;
      if (s.status === "ready") ready.push(s._id);
      else error ??= s.error ?? ATTACH_ERRORS.unreadable;
    }
    return { notebookId, ready, error };
  },
});

/** The first pages of some sources, for a question their words do not match ("help me with this"). */
export const firstPages = internalQuery({
  args: { sourceIds: v.array(v.id("sources")), limit: v.number() },
  handler: async (ctx, args): Promise<Retrieved[]> => {
    const out: Retrieved[] = [];
    for (const [i, sourceId] of args.sourceIds.entries()) {
      const source = await ctx.db.get(sourceId);
      if (source === null) continue;
      const rows = await ctx.db.query("pages").withIndex("by_source_page", (q) => q.eq("sourceId", sourceId)).take(args.limit);
      for (const row of rows) if (out.length < args.limit) out.push({ ref: `S${i + 1}`, sourceId, title: source.title, page: row.page, text: row.text });
    }
    return out;
  },
});

const NOTES_PAGES = 8;

/** The pages of just-saved notes that fit the question: a search in Quick notes kept to those notes, or their first pages. */
export async function notesPages(ctx: ActionCtx, a: { profileId: Id<"profiles">; notebookId: Id<"notebooks">; sourceIds: Id<"sources">[]; question: string }): Promise<Retrieved[]> {
  const wanted = new Set<string>(a.sourceIds);
  const found = (await retrievePages(ctx, { notebookId: a.notebookId, profileId: a.profileId, question: a.question })).filter((p) => wanted.has(p.sourceId));
  if (found.length > 0) return found.slice(0, NOTES_PAGES);
  return await ctx.runQuery(internal.chat.attachments.firstPages, { sourceIds: a.sourceIds, limit: NOTES_PAGES });
}

/** Follow up questions in the chat answer from Quick notes too, while there is room among the picked notebooks. */
export const pickNotes = internalMutation({
  args: { chatId: v.id("chats"), notebookId: v.id("notebooks") },
  handler: async (ctx, args) => {
    const chat = await ctx.db.get(args.chatId);
    if (chat === null) return;
    const ids = chat.notebookIds ?? [];
    if (ids.includes(args.notebookId) || ids.length >= MAX_PICKED) return;
    await ctx.db.patch(chat._id, { notebookIds: [...ids, args.notebookId] });
  },
});

/** Pages read from a saved attachment's source, once read. */
export const sourcePages = internalQuery({
  args: { attachmentId: v.id("chatAttachments") },
  handler: async (ctx, args): Promise<number | null> => {
    const row = await ctx.db.get(args.attachmentId);
    const source = row?.sourceId === undefined ? null : await ctx.db.get(row.sourceId);
    return source === null || source.status !== "ready" ? null : source.pageCount;
  },
});

export type ReadAttachment ={ pages: string[]; media: RouterPart | null };

/**
 * A one page attachment, read for the question: its text, and the image or
 * file part the model reads when there is no text (a photo, a scanned page).
 * null when the file cannot be read.
 */
export async function readAttachment(ctx: ActionCtx, a: Pick<Doc<"chatAttachments">, "storageId" | "kind" | "name">): Promise<ReadAttachment | null> {
  try {
    if (a.kind === "docx") return { pages: await ctx.runAction(internal.sources.fileText.docx, { storageId: a.storageId }), media: null };
    if (a.kind === "pptx") return { pages: await ctx.runAction(internal.sources.fileText.pptx, { storageId: a.storageId }), media: null };
    const blob = await ctx.storage.get(a.storageId);
    if (blob === null) return null;
    if (a.kind === "image") {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return { pages: [""], media: { type: "image_url", image_url: { url: `data:${blob.type || "image/jpeg"};base64,${base64(bytes)}` } } };
    }
    const layer: string[] = await ctx.runAction(internal.sources.fileText.pdf, { storageId: a.storageId });
    if (layer.length === 0) return null;
    const empty = layer.filter((p) => p.trim().length < 30).length;
    if (layer.length > 1 || empty <= layer.length / 2) return { pages: layer, media: null };
    // A scanned page: the model reads the PDF itself.
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return { pages: layer, media: { type: "file", file: { filename: a.name, file_data: `data:application/pdf;base64,${base64(bytes)}` } } };
  } catch (error) {
    console.warn(`reading attachment failed: ${error instanceof Error ? error.name : "error"}`);
    return null;
  }
}

/** What a learner's message shows of its attachments: a picture for photos, a name and page count for files, and where saved notes went. */
export async function attachmentViews(ctx: QueryCtx, ids: readonly Id<"chatAttachments">[] | undefined) {
  const out: { _id: Id<"chatAttachments">; kind: Doc<"chatAttachments">["kind"]; name: string; pages: number | null; url: string | null; notebookId: Id<"notebooks"> | null }[] = [];
  for (const id of ids ?? []) {
    const row = await ctx.db.get(id);
    if (row === null) continue;
    const url = row.kind === "image" ? await ctx.storage.getUrl(row.storageId) : null;
    out.push({ _id: row._id, kind: row.kind, name: row.name, pages: row.pages ?? null, url, notebookId: row.notebookId ?? null });
  }
  return out;
}

/** A chat's attachments go with it. Saved notes stay in Quick notes: their source holds the file. */
export async function dropChatAttachments(ctx: MutationCtx, chatId: Id<"chats">): Promise<void> {
  for (const row of await ctx.db.query("chatAttachments").withIndex("by_chat", (q) => q.eq("chatId", chatId)).collect()) {
    const profile = await ctx.db.get(row.profileId);
    if (row.sourceId === undefined && profile !== null) await dropUpload(ctx, profile, row.uploadId);
    await ctx.db.delete(row._id);
  }
}

const SWEEP_BATCH = 200;

/** Hourly (crons.ts): attachments never sent, an hour on, go with their files. */
export const sweep = internalMutation({
  args: {},
  handler: async (ctx): Promise<number> => {
    let dropped = 0;
    for (const row of await ctx.db.query("chatAttachments").withIndex("by_created", (q) => q.lt("createdAt", Date.now() - UNCLAIMED_MS)).take(SWEEP_BATCH)) {
      if (row.messageId !== undefined) continue;
      const profile = await ctx.db.get(row.profileId);
      if (profile !== null) await dropUpload(ctx, profile, row.uploadId);
      await ctx.db.delete(row._id);
      dropped++;
    }
    return dropped;
  },
});
