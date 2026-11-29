import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type ActionCtx, type MutationCtx } from "../_generated/server";
import { PROMPTS } from "../data/generated";
import type { LinkOutcome } from "../sources/linkGuard";
import { SOURCE_LIMITS } from "../sources/limits";
import { ADULT_AGE, ageOn } from "../accounts/age";
import { embeddingsOn } from "../lib/env";
import { takeAllowance } from "../plans/gate";
import { sourceAllowed } from "../safety/checks";
import { prefilter } from "../safety/prefilter";
import { chunkPage, findSections, htmlToText, linkProblem, splitPages } from "../sources/text";

/**
 * Reading a source into pages and search chunks. Text, Word files, PDFs with
 * a text layer and links are read without any AI call. Photos and scanned
 * PDFs are read by the model (purpose source_read), which costs money, so
 * they go through the router (mock fixtures in tests).
 */

/**
 * Saves a source's pages and search chunks. The pages count against the
 * owner's plan (convex/plans/gate.ts): only pages beyond what the source had
 * before, and never for the sample notebook (`metered` false).
 */
export async function writePages(ctx: MutationCtx, sourceId: Id<"sources">, pages: readonly string[], title?: string, metered = true): Promise<void> {
  const source = await ctx.db.get(sourceId);
  if (source === null || source.deletingAt !== undefined) return;
  if (metered && source.profileId !== undefined) {
    const extra = Math.min(pages.length, SOURCE_LIMITS.maxPages) - (source.pageCount ?? 0);
    const plan = await takeAllowance(ctx, source.profileId, "pages", extra);
    if (!plan.ok) return void (await ctx.db.patch(sourceId, { status: "failed", error: plan.message }));
  }
  for (const row of await ctx.db.query("chunks").withIndex("by_source", (q) => q.eq("sourceId", sourceId)).collect()) await ctx.db.delete(row._id);
  for (const row of await ctx.db.query("pages").withIndex("by_source_page", (q) => q.eq("sourceId", sourceId)).collect()) await ctx.db.delete(row._id);
  const kept = pages.slice(0, SOURCE_LIMITS.maxPages);
  for (let i = 0; i < kept.length; i++) {
    const page = i + 1;
    await ctx.db.insert("pages", { sourceId, notebookId: source.notebookId, page, text: kept[i] });
    for (const text of chunkPage(kept[i])) await ctx.db.insert("chunks", { sourceId, notebookId: source.notebookId, page, text });
  }
  const readable = kept.some((p) => p.trim().length > 0);
  await ctx.db.patch(sourceId, {
    status: readable ? "ready" : "failed",
    pageCount: kept.length,
    ...(readable ? { error: undefined } : { error: "No text could be read from this source." }),
    ...(title !== undefined && title.length > 0 ? { title: title.slice(0, 120) } : {}),
    sections: findSections(kept),
    embeddedAt: undefined,
    // Read again: the under 18 check runs again before it reaches a pack or a class.
    minorCheck: undefined,
  });
  if (readable && embeddingsOn()) await ctx.scheduler.runAfter(0, internal.ai.embeddings.embedSource, { sourceId });
}

/** Flagged pages of one source the model looks at. More than this and the source is refused: it is not study material. */
export const MAX_FLAGGED_PAGES = 8;

export const SCREEN_ERRORS = {
  blocked: "This material cannot be used here. Add your school notes or textbook pages instead.",
  unchecked: "Taku could not check this material just now. Add it again in a moment.",
} as const;

export const audienceFor = internalQuery({
  args: { sourceId: v.id("sources") },
  handler: async (ctx, args): Promise<"minor" | "adult"> => {
    const source = await ctx.db.get(args.sourceId);
    const profile = source === null || source.profileId === undefined ? null : await ctx.db.get(source.profileId);
    return profile !== null && ageOn(profile.birthYear, profile.birthMonth, new Date()) < ADULT_AGE ? "minor" : "adult";
  },
});

export type Screen = { verdict: "allowed" } | { verdict: "blocked"; page: number } | { verdict: "unchecked" };

/**
 * The source screen for under 18s, on pages numbered from 1. The word filter
 * runs on every page for free. Only pages it flags go to the model, charged to
 * `payerId`, and any answer but a clear allow blocks the source. More than
 * MAX_FLAGGED_PAGES flagged pages and it is not study material.
 */
export async function screenForMinor(ctx: ActionCtx, payerId: Id<"profiles">, pages: readonly string[]): Promise<Screen> {
  const flagged = pages.flatMap((text, i) => {
    const verdict = prefilter(text.slice(0, 4000), "minor");
    return verdict.kind === "redirect" || verdict.kind === "distress" ? [{ page: i + 1, text }] : [];
  });
  if (flagged.length === 0) return { verdict: "allowed" };
  if (flagged.length > MAX_FLAGGED_PAGES) return { verdict: "blocked", page: flagged[0].page };
  const room = await ctx.runQuery(internal.ai.usage.check, { profileId: payerId });
  if (!room.allowed) return { verdict: "unchecked" };
  for (const f of flagged) if (!(await sourceAllowed(ctx, { profileId: payerId, text: f.text }))) return { verdict: "blocked", page: f.page };
  return { verdict: "allowed" };
}

/**
 * An under 18's source is screened as it is read (audit S6). Returns the error
 * to show, or null when the source may be used. Adults' material is theirs:
 * not screened here (a pack or a class share screens it, convex/safety/minorCheck.ts).
 */
export async function screenPages(ctx: ActionCtx, source: Pick<Doc<"sources">, "_id" | "profileId">, pages: readonly string[]): Promise<string | null> {
  if (source.profileId === undefined) return null;
  const audience: "minor" | "adult" = await ctx.runQuery(internal.notebooks.read.audienceFor, { sourceId: source._id });
  if (audience === "adult") return null;
  const screen = await screenForMinor(ctx, source.profileId, pages);
  return screen.verdict === "allowed" ? null : screen.verdict === "blocked" ? SCREEN_ERRORS.blocked : SCREEN_ERRORS.unchecked;
}

export const savePages = internalMutation({
  args: { sourceId: v.id("sources"), pages: v.array(v.string()), title: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await writePages(ctx, args.sourceId, args.pages, args.title);
  },
});

export const markFailed = internalMutation({
  args: { sourceId: v.id("sources"), error: v.string() },
  handler: async (ctx, args) => {
    const source = await ctx.db.get(args.sourceId);
    if (source !== null) await ctx.db.patch(args.sourceId, { status: "failed", error: args.error });
  },
});

export const sourceFor = internalQuery({
  args: { sourceId: v.id("sources") },
  handler: async (ctx, args) => await ctx.db.get(args.sourceId),
});

/** What the model returns when it reads photos or scanned pages. */
const TRANSCRIBE_SCHEMA = {
  name: "page_text",
  strict: true,
  schema: {
    type: "object",
    properties: { pages: { type: "array", items: { type: "string" } } },
    required: ["pages"],
    additionalProperties: false,
  },
};

export function base64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

/** Photos and scanned PDFs: the model writes out each page's text exactly. */
async function transcribe(ctx: ActionCtx, args: { profileId: string; name: string; kind: "image" | "pdf"; bytes: Uint8Array; contentType: string }): Promise<string[] | "limit" | null> {
  const room = await ctx.runMutation(internal.ai.usage.admit, { profileId: args.profileId, kind: "read" });
  if (!room.allowed) return "limit";
  const dataUrl = `data:${args.contentType};base64,${base64(args.bytes)}`;
  const part = args.kind === "image" ? { type: "image_url" as const, image_url: { url: dataUrl } } : { type: "file" as const, file: { filename: args.name, file_data: dataUrl } };
  const result = await ctx.runAction(internal.ai.router.call, {
    tier: "main",
    purpose: "source_read",
    messages: [
      { role: "system", content: PROMPTS["source-transcribe"] },
      { role: "user", content: [part] },
    ],
    jsonSchema: TRANSCRIBE_SCHEMA,
    maxTokens: 8000,
    reasoningEffort: "none",
    stablePrefixCount: 1,
    fixtureKey: { kind: "transcribe", name: args.name, bytes: args.bytes.length },
  });
  await ctx.runMutation(internal.ai.usage.record, { profileId: args.profileId, tool: "source_read", costUsd: result.costUsd });
  if (!result.ok) return null;
  try {
    const parsed = JSON.parse(result.content) as { pages?: unknown };
    if (!Array.isArray(parsed.pages)) return null;
    return parsed.pages.filter((p): p is string => typeof p === "string").slice(0, SOURCE_LIMITS.maxModelPages);
  } catch {
    return null;
  }
}

export const readFile = internalAction({
  args: { sourceId: v.id("sources") },
  handler: async (ctx, args): Promise<void> => {
    const source: Doc<"sources"> | null = await ctx.runQuery(internal.notebooks.read.sourceFor, { sourceId: args.sourceId });
    // A course pack's copy has no account and is never read again: it was copied already read.
    if (source === null || source.storageId === undefined || source.profileId === undefined) return;
    const profileId = source.profileId;
    const fail = async (error: string): Promise<void> => {
      await ctx.runMutation(internal.notebooks.read.markFailed, { sourceId: args.sourceId, error });
    };
    try {
      const blob = await ctx.storage.get(source.storageId);
      if (blob === null) return await fail("The file is missing. Add it again.");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let pages: string[] | "limit" | null = null;
      if (source.kind === "docx") {
        const read: string[] = await ctx.runAction(internal.sources.fileText.docx, { storageId: source.storageId });
        pages = read.flatMap((p) => (p.length > SOURCE_LIMITS.pageChars * 2 ? splitPages(p) : [p]));
      } else if (source.kind === "pptx") {
        pages = await ctx.runAction(internal.sources.fileText.pptx, { storageId: source.storageId });
      } else if (source.kind === "pdf") {
        const layer: string[] = await ctx.runAction(internal.sources.fileText.pdf, { storageId: source.storageId });
        const empty = layer.filter((p: string) => p.trim().length < 30).length;
        // Mostly scans: the model reads the pages instead.
        pages = layer.length > 0 && empty <= layer.length / 2 ? layer : await transcribe(ctx, { profileId, name: source.title, kind: "pdf", bytes, contentType: "application/pdf" });
      } else if (source.kind === "image") {
        pages = await transcribe(ctx, { profileId, name: source.title, kind: "image", bytes, contentType: blob.type || "image/jpeg" });
      }
      if (pages === "limit") return await fail("You have used today's Taku allowance, so this file was not read. Add it again after 2am Harare time.");
      if (pages === null) return await fail("Taku could not read this file just now. Try again later.");
      const refused = await screenPages(ctx, source, pages);
      if (refused !== null) return await fail(refused);
      await ctx.runMutation(internal.notebooks.read.savePages, { sourceId: args.sourceId, pages });
    } catch (error) {
      console.warn(`reading source failed: ${error instanceof Error ? error.name : "error"}`);
      await fail("This file could not be read. Check it opens on your phone, then add it again.");
    }
  },
});

export const readLink = internalAction({
  args: { sourceId: v.id("sources") },
  handler: async (ctx, args): Promise<void> => {
    const source: Doc<"sources"> | null = await ctx.runQuery(internal.notebooks.read.sourceFor, { sourceId: args.sourceId });
    if (source === null || source.url === undefined) return;
    const fail = async (error: string): Promise<void> => {
      await ctx.runMutation(internal.notebooks.read.markFailed, { sourceId: args.sourceId, error });
    };
    if (linkProblem(source.url) !== null) return await fail("That address cannot be read.");
    const outcome: LinkOutcome = await ctx.runAction(internal.sources.linkFetch.fetchLink, { url: source.url });
    if (!outcome.ok) return await fail(outcome.error);
    const { status, contentType, body } = outcome.response;
    if (status < 200 || status >= 300) return await fail(`The page answered with an error (${status}).`);
    if (!/text\/html|text\/plain/.test(contentType)) return await fail("Only web pages can be added as links. Download a PDF and add it as a file.");
    const { title, text } = contentType.includes("html") ? htmlToText(body) : { title: "", text: body };
    const pages = splitPages(text);
    if (pages.length === 0) return await fail("No text could be read from this page.");
    const refused = await screenPages(ctx, source, pages);
    if (refused !== null) return await fail(refused);
    await ctx.runMutation(internal.notebooks.read.savePages, { sourceId: args.sourceId, pages, title });
  },
});

/** Pasted text from an under 18: screened, then saved. Adults' text is saved in the mutation that adds it. */
export const readText = internalAction({
  args: { sourceId: v.id("sources"), pages: v.array(v.string()) },
  handler: async (ctx, args): Promise<void> => {
    const source: Doc<"sources"> | null = await ctx.runQuery(internal.notebooks.read.sourceFor, { sourceId: args.sourceId });
    if (source === null) return;
    try {
      const refused = await screenPages(ctx, source, args.pages);
      if (refused !== null) return void (await ctx.runMutation(internal.notebooks.read.markFailed, { sourceId: args.sourceId, error: refused }));
      await ctx.runMutation(internal.notebooks.read.savePages, { sourceId: args.sourceId, pages: args.pages });
    } catch (error) {
      console.warn(`screening text failed: ${error instanceof Error ? error.name : "error"}`);
      await ctx.runMutation(internal.notebooks.read.markFailed, { sourceId: args.sourceId, error: SCREEN_ERRORS.unchecked });
    }
  },
});
