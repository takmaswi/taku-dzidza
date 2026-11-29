import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { ATTACH_ERRORS } from "../../convex/chat/attachments";
import { ATTACH_LIMITS } from "../../convex/sources/limits";
import { makeLearner, type Person, type T, makeT } from "./people";

/** Attaching a photo or a file to a question in Ask Taku (convex/chat/attachments.ts). */

async function attach(t: T, p: Person, a: { bytes?: number; type?: string; name?: string } = {}) {
  const { uploadId } = await p.as.mutation(api.notebooks.sources.generateUploadUrl, {});
  const storageId = await t.run(async (ctx) => await ctx.storage.store(new Blob([new Uint8Array(a.bytes ?? 1234)], { type: a.type ?? "image/jpeg" })));
  return await p.as.mutation(api.chat.attachments.add, { uploadId, storageId, fileName: a.name ?? "leaf.jpg" });
}

async function attachedId(t: T, p: Person): Promise<Id<"chatAttachments">> {
  const added = await attach(t, p);
  if (!added.ok) throw new Error(added.message);
  return added.attachmentId;
}

const files = (t: T) => t.run(async (ctx) => (await ctx.db.system.query("_storage").collect()).length);

describe("attachments in Ask Taku", () => {
  test("a photo is read with the question and shown on the learner's message", async () => {
    const t = makeT();
    const p = await makeLearner(t, 20);
    const attachmentId = await attachedId(t, p);
    const { chatId, kind } = await p.as.action(api.chat.chats.send, { message: "What is in this photo?", attachmentIds: [attachmentId] });
    expect(kind).toBe("answer");
    const data = await p.as.query(api.chat.chats.get, { chatId });
    const [asked, reply] = data.messages;
    expect(reply.text).toMatch(/chloroplasts/);
    expect(data.attached[asked._id]).toMatchObject([{ kind: "image", name: "leaf.jpg", pages: 1, notebookId: null }]);
    expect(data.attached[asked._id][0].url).toEqual(expect.any(String));
  });

  test("notes the learner saves go into Quick notes and are answered from with the page", async () => {
    const t = makeT();
    const p = await makeLearner(t, 20);
    const attachmentId = await attachedId(t, p);
    const { chatId } = await p.as.action(api.chat.chats.send, { message: "", attachmentIds: [attachmentId], saveToNotes: true });
    const data = await p.as.query(api.chat.chats.get, { chatId });
    expect(data.chat.title).toBe("leaf.jpg");
    const reply = data.messages[1];
    expect(reply.parts?.[0]).toMatchObject({ origin: { kind: "source", page: 1 } });
    const notebooks = await p.as.query(api.notebooks.notebooks.list, {});
    expect(notebooks).toHaveLength(1);
    expect(notebooks[0]).toMatchObject({ title: "Quick notes", quickNotes: true, sourceCount: 1 });
    expect(data.attached[data.messages[0]._id][0]).toMatchObject({ notebookId: notebooks[0]._id, pages: 1 });
    // Follow ups answer from Quick notes too.
    expect(data.picked.map((n) => n.notebookId)).toEqual([notebooks[0]._id]);
    // Deleting the chat keeps the saved notes and their file.
    await p.as.mutation(api.chat.chats.remove, { chatId });
    expect(await files(t)).toBe(1);
  });

  test("wrong kinds and big files are given back with a clear message", async () => {
    const t = makeT();
    const p = await makeLearner(t, 20);
    expect(await attach(t, p, { type: "application/zip", name: "archive.zip" })).toEqual({ ok: false, message: ATTACH_ERRORS.kind });
    expect(await attach(t, p, { bytes: ATTACH_LIMITS.maxFileBytes + 1 })).toEqual({ ok: false, message: ATTACH_ERRORS.size });
    expect(await files(t)).toBe(0);
  });

  test("an attachment removed before sending, or in a deleted chat, goes with its file", async () => {
    const t = makeT();
    const p = await makeLearner(t, 20);
    const first = await attachedId(t, p);
    await p.as.mutation(api.chat.attachments.discard, { attachmentId: first });
    expect(await files(t)).toBe(0);
    const second = await attachedId(t, p);
    const { chatId } = await p.as.action(api.chat.chats.send, { message: "What is in this photo?", attachmentIds: [second] });
    await p.as.mutation(api.chat.chats.remove, { chatId });
    expect(await files(t)).toBe(0);
    expect(await t.run(async (ctx) => (await ctx.db.query("chatAttachments").collect()).length)).toBe(0);
  });

  test("someone else's attachment cannot be sent", async () => {
    const t = makeT();
    const owner = await makeLearner(t, 20);
    const other = await makeLearner(t, 21);
    const attachmentId = await attachedId(t, owner);
    await expect(other.as.action(api.chat.chats.send, { message: "What is in this photo?", attachmentIds: [attachmentId] })).rejects.toThrow(/no longer here/);
  });
});
