import { afterEach, beforeEach, describe, expect, onTestFinished, test } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { GUEST, PLAN_MESSAGES, PLANS } from "../../convex/plans/config";
import { makeLearner, makeT, makeUser, birthForAge, type Person, type T } from "./people";

/** Plans, modes and limits (convex/plans): the gate is on for these tests only. */

let before: string | undefined;
beforeEach(() => {
  before = process.env.PLANS_MODE;
  process.env.PLANS_MODE = "on";
});
afterEach(() => {
  if (before === undefined) delete process.env.PLANS_MODE;
  else process.env.PLANS_MODE = before;
});

async function verified(t: T, p: Person): Promise<Id<"profiles">> {
  return await t.run(async (ctx) => {
    await ctx.db.patch(p.userId, { emailVerificationTime: Date.now() });
    const profile = await ctx.db.query("profiles").withIndex("by_user", (q) => q.eq("userId", p.userId)).unique();
    return profile!._id;
  });
}

async function lastReply(t: T, chatId: Id<"chats">): Promise<{ kind?: string; text: string }> {
  return await t.run(async (ctx) => {
    const rows = await ctx.db.query("chatMessages").collect();
    const mine = rows.filter((m) => m.chatId === chatId && m.role === "taku");
    return mine[mine.length - 1] as unknown as { kind?: string; text: string };
  });
}

async function learnerWithEmail(t: T, email: string): Promise<Person> {
  const userId = await t.run(async (ctx) => await ctx.db.insert("users", { email, emailVerificationTime: Date.now() }));
  const p: Person = { userId, email, as: t.withIdentity({ subject: `${userId}|s`, email }) };
  await p.as.mutation(api.accounts.profiles.create, { displayName: "Tendai", ...birthForAge(20) });
  return p;
}

describe("plans", () => {
  test("a new learner starts on the trial, and the trial has no Smart", async () => {
    const t = makeT();
    const p = await makeLearner(t, 20);
    await verified(t, p);
    await p.as.mutation(api.plans.gate.start, { device: "device-aaaaaaaaaaaaaaaa" });
    const status = await p.as.query(api.plans.gate.status, {});
    expect(status.on && status.plan).toBe("trial");

    const fast = await p.as.action(api.chat.chats.send, { message: "Explain osmosis simply", depth: "fast" });
    expect(fast.kind).toBe("answer");
    const smart = await p.as.action(api.chat.chats.send, { message: "Explain osmosis simply", depth: "smart" });
    expect(smart.kind).toBe("error");
    expect((await lastReply(t, smart.chatId)).text).toBe(PLAN_MESSAGES.not_in_plan.smart);

    const after = await p.as.query(api.plans.gate.status, {});
    expect(after.on && after.used.fast).toBe(1);
    expect(after.on && after.used.smart).toBe(0);
  });

  test("the trial counts Fast questions to its limit, then refuses with friendly words", async () => {
    const t = makeT();
    const p = await makeLearner(t, 20);
    const profileId = await verified(t, p);
    for (let i = 0; i < PLANS.trial.period.fast; i++) {
      expect((await t.mutation(internal.plans.gate.take, { profileId, meter: "fast" })).ok).toBe(true);
    }
    const over = await t.mutation(internal.plans.gate.take, { profileId, meter: "fast" });
    expect(over).toMatchObject({ ok: false, reason: "period_limit" });
    if (!over.ok) expect(over.message).not.toMatch(/\$|token|haiku|sonnet|opus/i);
  });

  test("the trial includes one notebook and three study tools", async () => {
    const t = makeT();
    const p = await makeLearner(t, 20);
    const profileId = await verified(t, p);
    await p.as.mutation(api.notebooks.notebooks.create, { title: "Biology" });
    await expect(p.as.mutation(api.notebooks.notebooks.create, { title: "Maths" })).rejects.toThrow(PLAN_MESSAGES.period_limit.notebooks);
    for (let i = 0; i < 3; i++) expect((await t.mutation(internal.plans.gate.take, { profileId, meter: "tools" })).ok).toBe(true);
    expect(await t.mutation(internal.plans.gate.take, { profileId, meter: "tools" })).toMatchObject({ ok: false });
  });

  test("pages beyond the trial's 20 are refused and the source says why", async () => {
    const t = makeT();
    const p = await makeLearner(t, 20);
    const profileId = await verified(t, p);
    expect((await t.mutation(internal.plans.gate.take, { profileId, meter: "pages", amount: 20 })).ok).toBe(true);
    expect(await t.mutation(internal.plans.gate.take, { profileId, meter: "pages", amount: 1 })).toMatchObject({ ok: false, reason: "period_limit" });
  });

  test("a demo Weekly plan opens Smart; Deep study stays on Pro", async () => {
    // The demo checkout is off unless DEMO_CHECKOUT is on (convex/lib/env.ts); this test is about the demo plans.
    const demoBefore = process.env.DEMO_CHECKOUT;
    process.env.DEMO_CHECKOUT = "on";
    onTestFinished(() => {
      if (demoBefore === undefined) delete process.env.DEMO_CHECKOUT;
      else process.env.DEMO_CHECKOUT = demoBefore;
    });
    const t = makeT();
    const p = await makeLearner(t, 20);
    const profileId = await verified(t, p);
    await p.as.mutation(api.plans.gate.subscribe, { plan: "weekly" });
    const s = await p.as.query(api.plans.gate.status, {});
    expect(s.on && s.plan).toBe("weekly");
    expect(s.on && s.depths).toEqual(["fast", "smart"]);
    const smart = await p.as.action(api.chat.chats.send, { message: "Explain osmosis simply", depth: "smart" });
    expect(smart.kind).toBe("answer");
    expect(await t.mutation(internal.plans.gate.take, { profileId, meter: "deep" })).toMatchObject({ ok: false, reason: "not_in_plan" });
    await p.as.mutation(api.plans.gate.subscribe, { plan: "pro" });
    expect((await t.mutation(internal.plans.gate.take, { profileId, meter: "deep" })).ok).toBe(true);
  });

  test("the period spend cap stops AI use, without saying how much", async () => {
    const t = makeT();
    const p = await makeLearner(t, 20);
    const profileId = await verified(t, p);
    await t.mutation(internal.plans.gate.take, { profileId, meter: "fast" });
    await t.mutation(internal.ai.usage.record, { profileId, tool: "chat", costUsd: PLANS.trial.spendUsd.period });
    const r = await t.mutation(internal.plans.gate.take, { profileId, meter: "fast" });
    expect(r).toMatchObject({ ok: false, reason: "spend_period", message: PLAN_MESSAGES.spend_period });
  });

  test("one trial per mailbox, however it is written, and none for a throwaway domain", async () => {
    const t = makeT();
    const a = await learnerWithEmail(t, "tendai.moyo@gmail.com");
    await a.as.mutation(api.plans.gate.start, {});
    const b = await learnerWithEmail(t, "TendaiMoyo+study@gmail.com");
    await b.as.mutation(api.plans.gate.start, {});
    const bs = await b.as.query(api.plans.gate.status, {});
    expect(bs.on && bs.plan).toBeNull();
    expect(bs.on && bs.message).toBe(PLAN_MESSAGES.trial_used);
    const c = await learnerWithEmail(t, "someone@mailinator.com");
    await c.as.mutation(api.plans.gate.start, {});
    const cs = await c.as.query(api.plans.gate.status, {});
    expect(cs.on && cs.plan).toBeNull();
  });

  test("a device that already had a trial does not start another", async () => {
    const t = makeT();
    const device = "device-bbbbbbbbbbbbbbbb";
    const a = await makeLearner(t, 20);
    await verified(t, a);
    await a.as.mutation(api.plans.gate.start, { device });
    const b = await makeLearner(t, 20);
    await verified(t, b);
    await b.as.mutation(api.plans.gate.start, { device });
    const bs = await b.as.query(api.plans.gate.status, {});
    expect(bs.on && bs.plan).toBeNull();
    const as = await a.as.query(api.plans.gate.status, {});
    expect(as.on && as.plan).toBe("trial");
  });

  test("a reward month is a Standard plan that starts when used", async () => {
    const t = makeT();
    const p = await makeLearner(t, 20);
    const profileId = await verified(t, p);
    const rewardId = await t.run(async (ctx) => await ctx.db.insert("rewards", { profileId, kind: "reads_100", months: 1, grantedAt: Date.now() }));
    await p.as.mutation(api.plans.gate.useReward, { rewardId });
    const s = await p.as.query(api.plans.gate.status, {});
    expect(s.on && s.plan).toBe("standard");
    expect(s.on && s.rewards[0]?.used).toBe(true);
    await expect(p.as.mutation(api.plans.gate.useReward, { rewardId })).rejects.toThrow(/already in use/);
  });

  test("with plans off nothing is counted", async () => {
    process.env.PLANS_MODE = "off";
    const t = makeT();
    const p = await makeUser(t);
    await p.as.mutation(api.accounts.profiles.create, { displayName: "Tari", ...birthForAge(20) });
    const s = await p.as.query(api.plans.gate.status, {});
    expect(s.on).toBe(false);
    await p.as.mutation(api.notebooks.notebooks.create, { title: "One" });
    await p.as.mutation(api.notebooks.notebooks.create, { title: "Two" });
  });

  test("a question over the size cap is refused", async () => {
    const t = makeT();
    const p = await makeLearner(t, 20);
    await verified(t, p);
    await expect(p.as.action(api.chat.chats.send, { message: "a".repeat(6001) })).rejects.toThrow(/under 6,000 characters/);
  });
});

describe("guests", () => {
  test("three questions per device, then a sign up message", async () => {
    const t = makeT();
    const deviceHash = "a".repeat(64);
    for (let i = 0; i < GUEST.fast; i++) expect((await t.mutation(internal.plans.guest.admit, { deviceHash, networkHash: "b".repeat(64) })).ok).toBe(true);
    const over = await t.mutation(internal.plans.guest.admit, { deviceHash, networkHash: "b".repeat(64) });
    expect(over).toMatchObject({ ok: false, left: 0 });
  });

  test("a network has a daily cap across devices", async () => {
    const t = makeT();
    const networkHash = "c".repeat(64);
    for (let i = 0; i < GUEST.perNetworkDaily; i++) {
      const deviceHash = i.toString(16).padStart(64, "0");
      expect((await t.mutation(internal.plans.guest.admit, { deviceHash, networkHash })).ok).toBe(true);
    }
    expect(await t.mutation(internal.plans.guest.admit, { deviceHash: "f".repeat(64), networkHash })).toMatchObject({ ok: false });
  });
});
