import { describe, expect, test } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { GUEST_MESSAGES } from "../../convex/plans/guest";
import { GUEST } from "../../convex/plans/config";
import { makeLearner, makeT, type T } from "./people";

/** Guests on /try in the real app (convex/plans/guest.ts): kept conversation, one small attachment, claimed on sign up. */

const TOKEN = "abcdefghijklmnopqrstuvwxyz012345";
const base = { deviceHash: "d".repeat(64), networkHash: "e".repeat(64), chatToken: TOKEN };

async function photo(t: T): Promise<{ id: Id<"_storage">; name: string; type: string; bytes: number }> {
  const id = await t.run(async (ctx) => await ctx.storage.store(new Blob([new Uint8Array(900)], { type: "image/jpeg" })));
  return { id, name: "leaf.jpg", type: "image/jpeg", bytes: 900 };
}

const files = (t: T) => t.run(async (ctx) => (await ctx.db.system.query("_storage").collect()).length);

describe("guests in the app", () => {
  test("a guest's questions are answered and kept, then become the learner's first chat", async () => {
    const t = makeT();
    const first = await t.action(internal.plans.guest.ask, { ...base, question: "Explain osmosis simply" });
    expect(first).toMatchObject({ ok: true, kind: "answer", left: GUEST.fast - 1, fileLeft: 1 });
    const second = await t.action(internal.plans.guest.ask, { ...base, question: "What is in this photo?", file: await photo(t) });
    expect(second).toMatchObject({ ok: true, kind: "answer", left: GUEST.fast - 2, fileLeft: 0 });

    const p = await makeLearner(t, 20);
    const chatId = await p.as.mutation(api.plans.guest.claim, { token: TOKEN });
    expect(chatId).not.toBeNull();
    const data = await p.as.query(api.chat.chats.get, { chatId: chatId! });
    expect(data.chat.title).toBe("Explain osmosis simply");
    expect(data.messages.map((m) => m.role)).toEqual(["learner", "taku", "learner", "taku"]);
    expect(data.attached[data.messages[2]._id]).toMatchObject([{ kind: "image", name: "leaf.jpg", pages: 1 }]);
    // The file now counts in the learner's storage, and the guest copy is gone: the token works once.
    expect(await t.run(async (ctx) => (await ctx.db.query("profiles").collect()).find((r) => r.userId === p.userId)?.storageBytes)).toBe(900);
    expect(await p.as.mutation(api.plans.guest.claim, { token: TOKEN })).toBeNull();
    expect(await files(t)).toBe(1);
  });

  test("one attachment per device: a second is refused and its file deleted", async () => {
    const t = makeT();
    await t.action(internal.plans.guest.ask, { ...base, question: "What is in this photo?", file: await photo(t) });
    const again = await t.action(internal.plans.guest.ask, { ...base, question: "What is in this photo?", file: await photo(t) });
    expect(again).toMatchObject({ ok: false, message: GUEST_MESSAGES.fileUsed });
    expect(await files(t)).toBe(1);
  });

  test("a file of the wrong kind is refused before anything is counted", async () => {
    const t = makeT();
    const id = await t.run(async (ctx) => await ctx.storage.store(new Blob([new Uint8Array(10)], { type: "application/zip" })));
    const r = await t.action(internal.plans.guest.ask, { ...base, question: "What is in this photo?", file: { id, name: "a.zip", type: "application/zip", bytes: 10 } });
    expect(r).toMatchObject({ ok: false, message: GUEST_MESSAGES.fileKind });
    expect(await files(t)).toBe(0);
    expect(await t.mutation(internal.plans.guest.admit, { deviceHash: base.deviceHash, networkHash: base.networkHash })).toMatchObject({ ok: true, left: GUEST.fast - 1 });
  });

  test("unclaimed guest chats go a day after the last message, with their file", async () => {
    const t = makeT();
    await t.action(internal.plans.guest.ask, { ...base, question: "What is in this photo?", file: await photo(t) });
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("guestChats").collect()) await ctx.db.patch(row._id, { updatedAt: Date.now() - 2 * 24 * 60 * 60 * 1000 });
    });
    expect(await t.mutation(internal.plans.guest.sweep, {})).toBe(1);
    expect(await files(t)).toBe(0);
  });
});
