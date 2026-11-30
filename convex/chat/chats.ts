import { paginationOptsValidator } from "convex/server";
import { ConvexError, v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { action, internalMutation, internalQuery, mutation, query, type ActionCtx, type QueryCtx } from "../_generated/server";
import { ADULT_AGE, ageOn } from "../accounts/age";
import { PROMPTS } from "../data/generated";
import { requireLearner, requireLearnerInAction } from "../lib/access";
import { answerFromPages, asData, capReply, cleanDashes, REPLIES, type AskReply } from "../notebooks/ask";
import { BLOCKED_REPLY, inputCheck, outputAllowed } from "../safety/checks";
import { prefilter, type Audience } from "../safety/prefilter";
import { originValidator, studyModeValidator, testTurnValidator, widgetValidator } from "../schema";
import { depthValidator, tierOf, type TakeResult } from "../plans/gate";
import { QUESTION_MAX_CHARS } from "../plans/config";
import { citedTitles, readableNotebooks, retrieveAcross, scopeOf, type NotebookScope } from "./fromNotebooks";
import { needs, voiceOf, type StudyMode, type Voice } from "../accounts/voices";
import { examFor, EXAM_TEXT, SIMPLE_ENGLISH } from "../ai/promptLines";
import { extractTest, stripTestBlock, type TestTurn } from "./testTurns";
import { planBlock, planContext, type PlanContext } from "../study/topics";
import { findTitle } from "../study/topicRules";
import { extractWidget, stripWidgetBlock, widgetFromText, type StoredWidget } from "../widgets/inline";
import type { RouterPart } from "../ai/router";
import { SCREEN_ERRORS, screenForMinor } from "../notebooks/read";
import { ATTACH_LIMITS } from "../sources/limits";
import { ATTACH_ERRORS, ATTACHED_QUESTION, attachmentViews, dropChatAttachments, linkToMessage, notesPages, readAttachment, type ReadAttachment } from "./attachments";

/**
 * A normal chat with Taku from general knowledge (no notebook, no
 * citations), or, with notebooks picked for the chat, from those notebooks
 * with citations (./fromNotebooks.ts). Same safety order as notebook
 * questions: prefilter, spending caps, the model input check for every
 * learner, then Taku. An adult's reply
 * is saved to its message as it arrives, and the app shows it growing. An
 * under 18's reply is not streamed: it is written whole, passes the output
 * check, and only then is shown (audit S6).
 *
 * A question can carry photos and files (./attachments.ts): one page is read
 * with the question, longer notes go into Quick notes and are answered from
 * with citations.
 */

export const MAX_MESSAGE = QUESTION_MAX_CHARS;
/** A reply stopped before any words arrived. */
export const STOPPED_EMPTY = "You stopped this answer.";
const HISTORY = 10;
const TITLE_CHARS = 60;
const REMOVE_BATCH = 300;

async function ownChat(ctx: QueryCtx, chatId: Id<"chats">): Promise<{ profile: Doc<"profiles">; chat: Doc<"chats"> }> {
  const { profile } = await requireLearner(ctx);
  const chat = await ctx.db.get(chatId);
  if (chat === null || chat.profileId !== profile._id) throw new ConvexError("Chat not found.");
  return { profile, chat };
}

function titleFrom(question: string): string {
  const title = question.replace(/\s+/g, " ").trim().slice(0, TITLE_CHARS);
  return title.length > 0 ? title : "New chat";
}

/** The learner's chats, newest first, a page at a time, so old chats stay reachable (audit S11). */
export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const { profile } = await requireLearner(ctx);
    return await ctx.db.query("chats").withIndex("by_profile", (q) => q.eq("profileId", profile._id)).order("desc").paginate({ ...args.paginationOpts, numItems: Math.min(Math.max(1, args.paginationOpts.numItems), 50) });
  },
});

export const removeRest = internalMutation({
  args: { chatId: v.id("chats") },
  handler: async (ctx, args) => {
    await dropChatAttachments(ctx, args.chatId);
    const rows = await ctx.db.query("chatMessages").withIndex("by_chat", (q) => q.eq("chatId", args.chatId)).take(REMOVE_BATCH);
    for (const m of rows) await ctx.db.delete(m._id);
    if (rows.length < REMOVE_BATCH) {
      if ((await ctx.db.get(args.chatId)) !== null) await ctx.db.delete(args.chatId);
    } else await ctx.scheduler.runAfter(0, internal.chat.chats.removeRest, { chatId: args.chatId });
  },
});

export const get = query({
  args: { chatId: v.id("chats") },
  handler: async (ctx, args) => {
    const { profile, chat } = await ownChat(ctx, args.chatId);
    const messages = (await ctx.db.query("chatMessages").withIndex("by_chat", (q) => q.eq("chatId", chat._id)).order("desc").take(200)).reverse();
    const picked = (await scopeOf(ctx, await readableNotebooks(ctx, profile._id, chat.notebookIds ?? []))).picked;
    // A Test me answer stays on the server: the learner sees the question and the mark only.
    const attached: Record<string, Awaited<ReturnType<typeof attachmentViews>>> = {};
    for (const m of messages) if (m.attachments !== undefined) attached[m._id] = await attachmentViews(ctx, m.attachments);
    return { chat, picked, titles: await citedTitles(ctx, messages), attached, messages: messages.map((m) => (m.test === undefined ? m : { ...m, test: { ...m.test, answer: "" } })) };
  },
});

export const remove = mutation({
  args: { chatId: v.id("chats") },
  handler: async (ctx, args) => {
    const { chat } = await ownChat(ctx, args.chatId);
    await dropChatAttachments(ctx, chat._id);
    // A chat keeps at most a few hundred short messages; a very long one is finished by the next call.
    const rows = await ctx.db.query("chatMessages").withIndex("by_chat", (q) => q.eq("chatId", chat._id)).take(REMOVE_BATCH);
    for (const m of rows) await ctx.db.delete(m._id);
    if (rows.length < REMOVE_BATCH) await ctx.db.delete(chat._id);
    else await ctx.scheduler.runAfter(0, internal.chat.chats.removeRest, { chatId: chat._id });
  },
});

/** Makes the chat first, so the app can open it and watch the reply arrive. */
export const start = mutation({
  args: { message: v.string(), notebookIds: v.optional(v.array(v.id("notebooks"))) },
  handler: async (ctx, args): Promise<Id<"chats">> => {
    const { profile } = await requireLearner(ctx);
    const now = Date.now();
    const notebookIds = (await readableNotebooks(ctx, profile._id, args.notebookIds ?? [])).map((n) => n._id);
    return await ctx.db.insert("chats", { profileId: profile._id, title: titleFrom(args.message), ...(notebookIds.length > 0 ? { notebookIds } : {}), createdAt: now, updatedAt: now });
  },
});

/** The notebooks Taku answers from in this chat: none for general knowledge, or up to 5. */
export const setNotebooks = mutation({
  args: { chatId: v.id("chats"), notebookIds: v.array(v.id("notebooks")) },
  handler: async (ctx, args) => {
    const { profile, chat } = await ownChat(ctx, args.chatId);
    const notebookIds = (await readableNotebooks(ctx, profile._id, args.notebookIds)).map((n) => n._id);
    await ctx.db.patch(chat._id, { notebookIds: notebookIds.length > 0 ? notebookIds : undefined });
    return null;
  },
});

type ChatContext = {
  profileId: Id<"profiles">;
  audience: Audience;
  answerMode: Doc<"profiles">["answerMode"];
  voice: Voice;
  shortChunks: boolean;
  simpleEnglish: boolean;
  studyingFor: Doc<"profiles">["studyingFor"];
  history: { role: "learner" | "taku"; text: string }[];
  /** The question Taku asked last in Test me, with its answer (and its page, from notebooks), if the learner has not answered it yet. */
  asked: { question: string; answer: string; origin?: Infer<typeof originValidator>; topic?: string } | null;
  /** The notebooks picked for this chat, if any. */
  notebooks: NotebookScope;
  /** The next exam and the topic list from Progress, or null with neither (convex/study/topics.ts). */
  plan: PlanContext | null;
};

export const context = internalQuery({
  args: { chatId: v.optional(v.id("chats")) },
  handler: async (ctx, args): Promise<ChatContext> => {
    const { profile } = await requireLearner(ctx);
    let history: ChatContext["history"] = [];
    let asked: ChatContext["asked"] = null;
    let picked: Doc<"notebooks">[] = [];
    if (args.chatId !== undefined) {
      const chat = await ctx.db.get(args.chatId);
      if (chat === null || chat.profileId !== profile._id) throw new ConvexError("Chat not found.");
      picked = await readableNotebooks(ctx, profile._id, chat.notebookIds ?? []);
      const rows = (await ctx.db.query("chatMessages").withIndex("by_chat", (q) => q.eq("chatId", chat._id)).order("desc").take(HISTORY)).reverse();
      history = rows.filter((m) => (m.kind === "question" || m.kind === "answer") && m.text !== "").map((m) => ({ role: m.role, text: m.text }));
      // The newest message is Taku's, so the learner's next message answers its question.
      const lastTurn = rows[rows.length - 1];
      if (lastTurn?.role === "taku" && lastTurn.test !== undefined && lastTurn.test.question !== "") asked = { question: lastTurn.test.question, answer: lastTurn.test.answer, ...(lastTurn.test.origin === undefined ? {} : { origin: lastTurn.test.origin }), ...(lastTurn.test.topic === undefined ? {} : { topic: lastTurn.test.topic }) };
    }
    return {
      profileId: profile._id,
      audience: ageOn(profile.birthYear, profile.birthMonth, new Date()) < ADULT_AGE ? "minor" : "adult",
      answerMode: profile.answerMode,
      voice: voiceOf(profile),
      shortChunks: profile.accessibility.shortChunks,
      simpleEnglish: needs(profile, "english"),
      studyingFor: profile.studyingFor,
      history,
      asked,
      notebooks: await scopeOf(ctx, picked),
      plan: await planContext(ctx, profile),
    };
  },
});

/** The question, and an empty reply for Taku to fill in. */
export const begin = internalMutation({
  args: { chatId: v.optional(v.id("chats")), profileId: v.id("profiles"), question: v.string(), studyMode: studyModeValidator, attachmentIds: v.optional(v.array(v.id("chatAttachments"))), title: v.optional(v.string()) },
  handler: async (ctx, args): Promise<{ chatId: Id<"chats">; messageId: Id<"chatMessages"> }> => {
    const now = Date.now();
    let chatId = args.chatId;
    if (chatId === undefined) chatId = await ctx.db.insert("chats", { profileId: args.profileId, title: titleFrom(args.question || (args.title ?? "")), createdAt: now, updatedAt: now });
    else await ctx.db.patch(chatId, { updatedAt: now });
    const ids = args.attachmentIds ?? [];
    const asked = await ctx.db.insert("chatMessages", { chatId, role: "learner", kind: "question", text: args.question, ...(ids.length > 0 ? { attachments: ids } : {}), createdAt: now });
    await linkToMessage(ctx, ids, chatId, asked);
    const messageId = await ctx.db.insert("chatMessages", { chatId, role: "taku", kind: "answer", text: "", streaming: true, studyMode: args.studyMode, createdAt: now + 1 });
    return { chatId, messageId };
  },
});

/** The reply so far, with the copy rule applied and any widget block still hidden. Answers false once the learner has pressed Stop, so the model call ends. */
export const saveDraft = internalMutation({
  args: { messageId: v.id("chatMessages"), text: v.string() },
  handler: async (ctx, args): Promise<boolean> => {
    const message = await ctx.db.get(args.messageId);
    if (message === null || message.stopped === true) return false;
    if (message.streaming === true) await ctx.db.patch(args.messageId, { text: cleanDashes(stripWidgetBlock(stripTestBlock(args.text))) });
    return true;
  },
});

/** Stop, while Taku is still writing: the reply keeps what has arrived. The question still counts, as the model had started. */
export const stop = mutation({
  args: { messageId: v.id("chatMessages") },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (message === null || message.role !== "taku") return null;
    await ownChat(ctx, message.chatId);
    if (message.streaming !== true || message.stopped === true) return null;
    await ctx.db.patch(args.messageId, { stopped: true, streaming: undefined, text: message.text === "" ? STOPPED_EMPTY : message.text });
    return null;
  },
});

export const finish = internalMutation({
  args: {
    messageId: v.id("chatMessages"),
    kind: v.union(v.literal("answer"), v.literal("help"), v.literal("redirect"), v.literal("error")),
    text: v.string(),
    widget: v.optional(widgetValidator),
    test: v.optional(testTurnValidator),
    parts: v.optional(v.array(v.object({ text: v.string(), origin: originValidator }))),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // A stopped reply keeps what the learner saw when they pressed Stop.
    if ((await ctx.db.get(args.messageId))?.stopped === true) return;
    await ctx.db.patch(args.messageId, { kind: args.kind, text: args.text, streaming: undefined, widget: args.widget, test: args.test, parts: args.parts, note: args.note });
  },
});

const ANSWER_MODE_TEXT: Record<Doc<"profiles">["answerMode"], string> = {
  answer: "ANSWER MODE: SHOW ME THE ANSWER. Give the answer with full working, step by step.",
  guide: `ANSWER MODE: GUIDE ME. Do not give the final answer. Give one hint or guiding question at a time and ask the learner to try. If they are stuck after trying, show a worked example of a similar problem with different numbers. Never write a finished essay for them to hand in.

If the question is an equation in one unknown, or a long division, also let the learner work it through step by step: after your hint, add a block on its own lines that starts with \`\`\`widget and ends with \`\`\`, holding JSON. For an equation: {"slug": "equation-steps", "data": {"title": "...", "equation": "2x + 3 = 11", "variable": "x", "hints": ["..."]}}. For a long division: {"slug": "long-division", "data": {"title": "...", "dividend": 1234, "divisor": 7}}. Never put the answer in the block or the hints.`,
};
const VOICE_TEXT: Record<Voice, string> = {
  gentle: "VOICE: GENTLE. Patient, warm and calm. Reassure without fuss and never hurry the learner.",
  direct: "VOICE: DIRECT. Plain and to the point. No small talk, no slang, no padding.",
  upbeat: "VOICE: UPBEAT. Lively and encouraging, short sentences, a little everyday lingo is fine (like \"lock in\"), always accurate and never rude.",
};

const TEST_TEXT = `STUDY MODE: TEST ME. Test the learner on the topic of this chat. Ask one question at a time and wait for the answer. When the learner answers your last question, mark it at once: say plainly whether it is right, and if it is not, give the right answer in one or two sentences. Then ask the next question. Keep each reply short.

At the very end of every reply, add a block on its own lines that starts with \`\`\`test and ends with \`\`\`, holding JSON only: {"correct": true or false or null, "question": "the question you just asked", "answer": "its right answer in a few words", "topic": "the learner's topic it tests, or empty"}. correct is the mark for the learner's last answer, or null when there was nothing to mark. Never write the answer to your new question outside the block.`;

const MODE_TEXT: Record<StudyMode, string> = {
  learn: "STUDY MODE: LEARN. Explain the idea clearly at the learner's level, give one worked example, then end with one short check question for the learner to answer before you move on. When the learner answers a check question, say whether they are right before you go further.",
  test: TEST_TEXT,
  sprint: "STUDY MODE: SPRINT. The learner is in a short timed study sprint. Keep every reply under 120 words. One idea per message. No introductions and no recaps. End with the next small step.",
  exam: "",
};

/** Reply length per mode: a sprint answer is capped near 120 words. */
export const MAX_TOKENS: Record<StudyMode, number> = { learn: 1600, test: 900, sprint: 450, exam: 1600 };

export function modeText(mode: StudyMode, studyingFor: Doc<"profiles">["studyingFor"]): string {
  return mode === "exam" ? EXAM_TEXT(examFor(studyingFor)) : MODE_TEXT[mode];
}

export function chatPrompt(c: Pick<ChatContext, "answerMode" | "voice" | "shortChunks" | "simpleEnglish" | "studyingFor">, mode: StudyMode = "learn"): string {
  const voice = VOICE_TEXT[c.voice] + (c.shortChunks && mode !== "sprint" ? " Keep answers short: at most about 120 words." : "") + (c.simpleEnglish ? `\n\n${SIMPLE_ENGLISH}` : "");
  return PROMPTS["taku-chat"].replace("{{ANSWER_MODE}}", ANSWER_MODE_TEXT[c.answerMode]).replace("{{VOICE}}", voice).replace("{{STUDY_MODE}}", modeText(mode, c.studyingFor));
}

/** In Test me, the question Taku asked last and its answer go with the learner's reply, so Taku can mark it. The learner never sees the answer. */
export function askedBlock(asked: { question: string; answer: string } | null): string {
  if (asked === null) return "";
  return `<asked>${asData(asked.question)}</asked>\n<expected>${asData(asked.answer)}</expected>\nThe learner's message is their answer to the asked question. Mark it against the expected answer, accepting other correct wording.\n`;
}
type ReplyKind = "answer" | "help" | "redirect" | "error";
const NO_READY = "The notebooks you picked have no notes ready yet. Add some, wait for them to be read, or pick other notebooks.";

/** A wrong answer to the last question becomes a review card; the new question is kept with its answer for the next mark. */
async function settleTest(ctx: ActionCtx, c: ChatContext, turn: TestTurn | null): Promise<{ question: string; answer: string; correct?: boolean; topic?: string } | undefined> {
  if (turn === null) return undefined;
  const correct = c.asked === null || turn.correct === null ? undefined : turn.correct;
  if (correct === false && c.asked !== null) await ctx.runMutation(internal.study.testCards.add, { profileId: c.profileId, front: c.asked.question, back: c.asked.answer });
  // Every mark counts on the Progress topic the question was about.
  if (correct !== undefined && c.asked !== null && c.plan !== null && c.plan.counts.total > 0) await ctx.runMutation(internal.study.topics.record, { profileId: c.profileId, text: `${c.asked.question} ${c.asked.answer}`, correct, ...(c.asked.topic === undefined ? {} : { topic: c.asked.topic }) });
  // The new question keeps its topic, from the learner's list only, for the next mark.
  const titles = c.plan?.titles ?? [];
  const found = findTitle(turn.topic, titles);
  return { question: cleanDashes(turn.question), answer: cleanDashes(turn.answer), ...(correct === undefined ? {} : { correct }), ...(found === null ? {} : { topic: titles[found] }) };
}

type Reply = { kind: ReplyKind; text: string; widget?: StoredWidget; test?: AskReply["test"]; parts?: AskReply["parts"]; note?: string };
type Tier3 = "fast" | "smart" | "deep";

/** One attachment read with the question: its parts for the model and its key for the mock fixtures. */
type WithAttachment = { parts: RouterPart[]; block: string; key: { kind: string; name: string; pages: number } };

/** Taku from general knowledge, or about a one page attachment: streamed to an adult, checked whole for an under 18. */
async function generalReply(ctx: ActionCtx, a: { c: ChatContext; question: string; mode: StudyMode; tier: Tier3; messageId: Id<"chatMessages">; attachment?: WithAttachment }): Promise<Reply> {
  const { c, question, mode, tier, messageId, attachment } = a;
  const text = `${planBlock(c.plan, mode === "test")}${mode === "test" ? askedBlock(c.asked) : ""}${attachment?.block ?? ""}<question>${asData(question)}</question>`;
  // Learn keeps the key it had before study modes, so existing fixtures still match.
  const baseKey = mode === "learn" ? { kind: "chat", question, answerMode: c.answerMode } : { kind: "chat", question, answerMode: c.answerMode, studyMode: mode, asked: c.asked?.question ?? "" };
  const result = await ctx.runAction(internal.ai.router.call, {
    tier,
    purpose: "taku_chat",
    messages: [
      { role: "system", content: chatPrompt(c, mode) },
      ...c.history.map((m) => ({ role: m.role === "learner" ? ("user" as const) : ("assistant" as const), content: m.role === "learner" ? `<question>${asData(m.text)}</question>` : m.text })),
      { role: "user", content: attachment === undefined ? text : [...attachment.parts, { type: "text" as const, text }] },
    ],
    maxTokens: MAX_TOKENS[mode],
    stablePrefixCount: 1,
    // An under 18 never sees a draft: nothing is on screen before the output check.
    ...(c.audience === "minor" ? {} : { streamTo: messageId }),
    fixtureKey: attachment === undefined ? baseKey : { ...baseKey, attachment: attachment.key },
  });
  await ctx.runMutation(internal.ai.usage.record, { profileId: c.profileId, tool: "chat", costUsd: result.costUsd });
  if (!result.ok || result.content.trim() === "") return { kind: "error", text: REPLIES.failed };
  const tested = mode === "test" ? extractTest(result.content) : { text: result.content, turn: null };
  const { text: shown, raw } = extractWidget(tested.text);
  const widget = c.answerMode === "guide" && raw !== null ? widgetFromText(raw, ["equation-steps", "long-division"]) : null;
  const turn = tested.turn;
  if (c.audience === "minor" && !(await outputAllowed(ctx, { profileId: c.profileId, text: `${shown}\n${turn?.question ?? ""}\n${widget === null ? "" : JSON.stringify(widget.data)}`, key: { question } }))) return { kind: "error", text: BLOCKED_REPLY };
  const test = await settleTest(ctx, c, turn);
  return { kind: "answer", text: cleanDashes(shown.trim()), ...(widget === null ? {} : { widget }), ...(test === undefined ? {} : { test }) };
}

type AttachArgs = { c: ChatContext; chatId: Id<"chats">; question: string; mode: StudyMode; tier: Tier3; messageId: Id<"chatMessages">; attached: Doc<"chatAttachments">[]; saveToNotes: boolean };

/** A one page attachment, read here and sent with the question. Its page counts against the plan. */
async function onePageReply(ctx: ActionCtx, a: AttachArgs, row: Doc<"chatAttachments">, read: ReadAttachment): Promise<Reply> {
  const { c } = a;
  await ctx.runMutation(internal.chat.attachments.setPages, { attachmentId: row._id, pages: 1 });
  const plan: TakeResult = await ctx.runMutation(internal.plans.gate.take, { profileId: c.profileId, meter: "pages", amount: 1 });
  if (!plan.ok) return { kind: "error", text: plan.message };
  const page = (read.pages[0] ?? "").slice(0, ATTACH_LIMITS.maxPromptChars);
  // An under 18's material is screened as a notebook source would be.
  if (c.audience === "minor" && page.trim() !== "") {
    const screen = await screenForMinor(ctx, c.profileId, [page]);
    if (screen.verdict !== "allowed") return { kind: "redirect", text: screen.verdict === "blocked" ? SCREEN_ERRORS.blocked : SCREEN_ERRORS.unchecked };
  }
  return await generalReply(ctx, { ...a, attachment: { parts: read.media === null ? [] : [read.media], block: attachmentBlock(row, page), key: { kind: row.kind, name: row.name, pages: 1 } } });
}

/**
 * A question with attachments. One page, not saved: read with the question
 * (onePageReply). Otherwise every attachment is saved to Quick notes, read by
 * the notebook pipeline (pages counted, an under 18's material screened,
 * photos and scans read by the model), and answered from its pages with
 * citations; the chat then answers from Quick notes too.
 */
async function attachedReply(ctx: ActionCtx, a: AttachArgs): Promise<Reply> {
  const { c, attached } = a;
  if (attached.length === 1 && !a.saveToNotes) {
    const read = await readAttachment(ctx, attached[0]);
    if (read === null) return { kind: "error", text: ATTACH_ERRORS.unreadable };
    if (read.pages.length <= 1) return await onePageReply(ctx, a, attached[0], read);
  }
  const sourceIds: Id<"sources">[] = [];
  for (const row of attached) sourceIds.push(await ctx.runMutation(internal.chat.attachments.toNotes, { attachmentId: row._id }));
  for (const sourceId of sourceIds) await ctx.runAction(internal.notebooks.read.readFile, { sourceId });
  const state: { notebookId: Id<"notebooks"> | null; ready: Id<"sources">[]; error: string | null } = await ctx.runQuery(internal.chat.attachments.notesState, { sourceIds });
  for (const row of attached) {
    const pages: number | null = await ctx.runQuery(internal.chat.attachments.sourcePages, { attachmentId: row._id });
    if (pages !== null) await ctx.runMutation(internal.chat.attachments.setPages, { attachmentId: row._id, pages });
  }
  if (state.notebookId === null || state.ready.length === 0) return { kind: "error", text: state.error ?? ATTACH_ERRORS.unreadable };
  await ctx.runMutation(internal.chat.attachments.pickNotes, { chatId: a.chatId, notebookId: state.notebookId });
  const asked = a.mode === "test" ? c.asked : null;
  const pages = await notesPages(ctx, { profileId: c.profileId, notebookId: state.notebookId, sourceIds: state.ready, question: a.question });
  if (pages.length === 0) return { kind: "answer", text: REPLIES.nothingFound, parts: [] };
  const answer = await answerFromPages(ctx, { c: { ...c, sourceMode: "mine_plus" }, question: a.question, mode: a.mode, tier: a.tier, asked, pages, fixtureExtra: { from: "attach" } });
  // One of several files could not be read: say so beside the answer from the rest.
  return state.error === null ? answer : { ...answer, note: [answer.note, state.error].filter((n): n is string => n !== undefined && n !== "").join(" ") };
}

function attachmentBlock(row: Doc<"chatAttachments">, page: string): string {
  if (page.trim() === "") return `The learner attached ${row.kind === "image" ? "a photo" : "a file"}. Read it and answer their question about it.\n`;
  return `<attachment name="${asData(row.name).replace(/"/g, "'")}">\n${asData(page)}\n</attachment>\nThe learner attached this. Answer their question about it.\n`;
}

export const send = action({
  args: {
    chatId: v.optional(v.id("chats")),
    message: v.string(),
    studyMode: v.optional(studyModeValidator),
    depth: v.optional(depthValidator),
    attachmentIds: v.optional(v.array(v.id("chatAttachments"))),
    /** Save the attachments to Quick notes even when they are one page. */
    saveToNotes: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<{ chatId: Id<"chats">; kind: string }> => {
    await requireLearnerInAction(ctx);
    const c: ChatContext = await ctx.runQuery(internal.chat.chats.context, { chatId: args.chatId });
    const mode: StudyMode = args.studyMode ?? "learn";
    const tier = tierOf(args.depth);
    const ids = [...new Set(args.attachmentIds ?? [])];
    if (ids.length > ATTACH_LIMITS.perQuestion) throw new ConvexError(ATTACH_ERRORS.tooMany);
    const attached: Doc<"chatAttachments">[] = ids.length === 0 ? [] : await ctx.runQuery(internal.chat.attachments.forSend, { profileId: c.profileId, ids });
    if (attached.length !== ids.length) throw new ConvexError(ATTACH_ERRORS.gone);
    const typed = args.message.trim();
    if (typed.length === 0 && attached.length === 0) throw new ConvexError("Type a message first.");
    if (typed.length > MAX_MESSAGE) throw new ConvexError(REPLIES.tooLong);
    const question = typed.length > 0 ? typed : ATTACHED_QUESTION;
    const { chatId, messageId }: { chatId: Id<"chats">; messageId: Id<"chatMessages"> } = await ctx.runMutation(internal.chat.chats.begin, { chatId: args.chatId, profileId: c.profileId, question: typed, studyMode: mode, attachmentIds: ids, title: attached[0]?.name });
    const reply = async (r: Reply) => {
      await ctx.runMutation(internal.chat.chats.finish, { messageId, ...r });
      return { chatId, kind: r.kind };
    };

    try {
      const pre = prefilter(question, c.audience);
      if (pre.kind === "distress") return await reply({ kind: "help", text: REPLIES.help });
      if (pre.kind === "redirect") return await reply({ kind: "redirect", text: pre.category === "companion" || pre.category === "romance" ? REPLIES.companion : REPLIES.redirect });
      if (pre.kind === "personal_info") return await reply({ kind: "redirect", text: "Please leave out phone numbers, addresses, ID numbers and full names. Ask again without them." });

      const room = await ctx.runMutation(internal.ai.usage.admit, { profileId: c.profileId, kind: "ask" });
      if (!room.allowed) return await reply({ kind: "error", text: capReply(room.reason) });
      // The learner's plan (convex/plans/gate.ts): one question in this mode. Attachments ride on the question; their pages count as pages.
      const plan: TakeResult = await ctx.runMutation(internal.plans.gate.take, { profileId: c.profileId, meter: tier });
      if (!plan.ok) return await reply({ kind: "error", text: plan.message });

      // Every learner, whatever age they gave (audit S5). Fail closed: no clear allow, no answer.
      const verdict = await inputCheck(ctx, { profileId: c.profileId, question });
      if (verdict === "help") return await reply({ kind: "help", text: REPLIES.help });
      if (verdict === "redirect") return await reply({ kind: "redirect", text: REPLIES.redirect });
      if (verdict !== "allow") return await reply({ kind: "error", text: REPLIES.failed });

      if (attached.length > 0) return await reply(await attachedReply(ctx, { c, chatId, question, mode, tier, messageId, attached, saveToNotes: args.saveToNotes === true }));

      // Notebooks picked: answered from them with citations, exactly as in a notebook.
      if (c.notebooks.picked.length > 0) {
        if (c.notebooks.ready === 0) return await reply({ kind: "redirect", text: NO_READY });
        const asked = mode === "test" ? c.asked : null;
        const pages = await retrieveAcross(ctx, { profileId: c.profileId, question: asked === null ? question : `${asked.question} ${question}`, notebookIds: c.notebooks.picked.map((p) => p.notebookId) });
        if (pages.length === 0) return await reply({ kind: "answer", text: REPLIES.nothingFound, parts: [], note: "Try other words, or pick notebooks that cover this." });
        const answer = await answerFromPages(ctx, { c: { ...c, sourceMode: c.notebooks.sourceMode }, question, mode, tier, asked, pages, fixtureExtra: { from: "chat" } });
        return await reply(answer);
      }

      return await reply(await generalReply(ctx, { c, question, mode, tier, messageId }));
    } catch (error) {
      // Never leave a reply stuck on the typing dots. A friendly error (a full Quick notes) is shown as it is.
      await ctx.runMutation(internal.chat.chats.finish, { messageId, kind: "error", text: error instanceof ConvexError && typeof error.data === "string" ? error.data : REPLIES.failed });
      throw error;
    }
  },
});
