import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { mailMode } from "../accounts/mail";
import { deviceHashOf, noteDevice } from "../accounts/devices";
import { requireLearner, requireProfile } from "../lib/access";
import { demoCheckoutOn, plansOn } from "../lib/env";
import { tokenHash } from "../lib/tokens";
import { today } from "../ai/usage";
import { DAY_MS, DEPTHS, isDisposable, mailboxOf, METERS, PAID_PLANS, planHasDepth, PLANS, refusalMessage, type Depth, type Limits, type Meter, type PaidPlan, type PlanId, type Refusal } from "./config";

/**
 * The plan gate (DECISIONS.md, 28 November 2026). Off unless PLANS_MODE is
 * "on"; off means the daily spending caps of convex/ai/usage.ts alone.
 *
 * Every learner starts on the trial the first time the gate sees them, once
 * per mailbox (convex/plans/config.ts, mailboxOf) and, when the app sends
 * its device id (start), once per device. A throwaway domain never gets one,
 * nor an unverified email while email codes are on. A paid plan is a demo
 * subscription; a reward month is a Standard subscription that starts when
 * the learner uses it, after any plan they are on.
 *
 * take counts one thing a learner starts (a question in a mode, a study tool,
 * pages read, a notebook) against the plan and refuses with a friendly
 * message when it is used up. The period's AI spend is added by
 * convex/ai/usage.ts (record), and the plan's daily spend cap is the
 * learner's daily cap there.
 */

export const depthValidator = v.union(...DEPTHS.map((d) => v.literal(d)));

/** The model tier of a question in a mode (convex/ai/models.ts). */
export function tierOf(depth: Depth | undefined): "fast" | "smart" | "deep" {
  return depth ?? "fast";
}

export type ActivePlan = { plan: PlanId; startsAt: number; endsAt: number; source: "trial" | "demo" | "reward" | "code" };
type Lookup = ActivePlan | { plan: null; reason: Refusal } | "none_yet";
export type TakeResult = { ok: true } | { ok: false; reason: Refusal; message: string };

const OK: TakeResult = { ok: true };

async function activePlan(ctx: QueryCtx, profileId: Id<"profiles">, now: number): Promise<Lookup> {
  const subs = await ctx.db.query("subscriptions").withIndex("by_profile", (q) => q.eq("profileId", profileId).gt("endsAt", now)).collect();
  const current = subs.filter((s) => s.startsAt <= now).sort((a, b) => b.startsAt - a.startsAt)[0];
  if (current !== undefined) return { plan: current.plan, startsAt: current.startsAt, endsAt: current.endsAt, source: current.source };
  const trial = await ctx.db.query("trials").withIndex("by_profile", (q) => q.eq("profileId", profileId)).first();
  if (trial === null) return "none_yet";
  if (trial.ended === "unverified") return { plan: null, reason: "no_plan" };
  if (trial.ended !== undefined) return { plan: null, reason: "trial_used" };
  if (trial.endsAt > now) return { plan: "trial", startsAt: trial.startsAt, endsAt: trial.endsAt, source: "trial" };
  const hadPlan = await ctx.db.query("subscriptions").withIndex("by_profile", (q) => q.eq("profileId", profileId)).first();
  return { plan: null, reason: hadPlan === null ? "trial_over" : "plan_over" };
}

/** The plan running now, for features only some plans include: "off" when plans are off, null with no plan. */
export async function currentPlan(ctx: QueryCtx, profileId: Id<"profiles">, now = Date.now()): Promise<PlanId | null | "off"> {
  if (!plansOn()) return "off";
  const found = await activePlan(ctx, profileId, now);
  return found === "none_yet" ? "trial" : found.plan;
}

/** The trial for a learner the gate has not seen, or the reason they have none. */
async function ensureTrial(ctx: MutationCtx, profileId: Id<"profiles">, now: number): Promise<Doc<"trials">> {
  const existing = await ctx.db.query("trials").withIndex("by_profile", (q) => q.eq("profileId", profileId)).first();
  if (existing !== null) return existing;
  const profile = await ctx.db.get(profileId);
  const user = profile === null ? null : await ctx.db.get(profile.userId);
  const email = (user?.email ?? "").trim().toLowerCase();
  const mailbox = await tokenHash(`mailbox:${email === "" ? `none:${profileId}` : mailboxOf(email)}`);
  const unverified = email === "" || (mailMode() !== "off" && user?.emailVerificationTime === undefined);
  const before = await ctx.db.query("trials").withIndex("by_mailbox", (q) => q.eq("mailbox", mailbox)).first();
  const ended = unverified ? ("unverified" as const) : isDisposable(email) ? ("disposable" as const) : before !== null ? ("email" as const) : undefined;
  const id = await ctx.db.insert("trials", { profileId, mailbox, startsAt: now, endsAt: now + PLANS.trial.days * DAY_MS, ...(ended === undefined ? {} : { ended }) });
  return (await ctx.db.get(id)) as Doc<"trials">;
}

async function planFor(ctx: MutationCtx, profileId: Id<"profiles">, now: number): Promise<ActivePlan | { plan: null; reason: Refusal }> {
  const found = await activePlan(ctx, profileId, now);
  if (found !== "none_yet") return found;
  await ensureTrial(ctx, profileId, now);
  const again = await activePlan(ctx, profileId, now);
  return again === "none_yet" ? { plan: null, reason: "no_plan" } : again;
}

const periodKey = (p: ActivePlan) => `p:${p.startsAt}`;
const dayKey = (now: number) => `d:${today(now)}`;

async function usageRow(ctx: QueryCtx, profileId: Id<"profiles">, key: string): Promise<Doc<"planUsage"> | null> {
  return await ctx.db.query("planUsage").withIndex("by_profile_key", (q) => q.eq("profileId", profileId).eq("key", key)).unique();
}

async function bump(ctx: MutationCtx, profileId: Id<"profiles">, key: string, field: Meter | "spendUsd", amount: number): Promise<void> {
  const row = await usageRow(ctx, profileId, key);
  if (row === null) await ctx.db.insert("planUsage", { profileId, key, [field]: amount });
  else await ctx.db.patch(row._id, { [field]: (row[field] ?? 0) + amount });
}

function refuse(reason: Refusal, meter: Meter): TakeResult {
  return { ok: false, reason, message: refusalMessage(reason, meter) };
}

/** Counts `amount` of `meter` against the learner's plan, or says why not. Nothing is counted when it refuses. */
export async function takeAllowance(ctx: MutationCtx, profileId: Id<"profiles">, meter: Meter, amount = 1, now = Date.now()): Promise<TakeResult> {
  if (!plansOn() || amount <= 0) return OK;
  const plan = await planFor(ctx, profileId, now);
  if (plan.plan === null) return refuse(plan.reason, meter);
  const cfg = PLANS[plan.plan];
  if (cfg.period[meter] === 0) return refuse("not_in_plan", meter);
  const period = await usageRow(ctx, profileId, periodKey(plan));
  // Notebooks and pages are kept, not spent: they are counted however little AI they used.
  if (meter !== "notebooks" && meter !== "pages" && (period?.spendUsd ?? 0) >= cfg.spendUsd.period) return refuse("spend_period", meter);
  if ((period?.[meter] ?? 0) + amount > cfg.period[meter]) return refuse("period_limit", meter);
  const daily = meter === "fast" ? cfg.daily.fast : meter === "tools" ? cfg.daily.tools : null;
  if (daily !== null && ((await usageRow(ctx, profileId, dayKey(now)))?.[meter] ?? 0) + amount > daily) return refuse("daily_limit", meter);
  await bump(ctx, profileId, periodKey(plan), meter, amount);
  if (daily !== null) await bump(ctx, profileId, dayKey(now), meter, amount);
  return OK;
}

/** From an action: a question in a mode, or a study tool. */
export const take = internalMutation({
  args: { profileId: v.id("profiles"), meter: v.union(...METERS.map((m) => v.literal(m))), amount: v.optional(v.number()) },
  handler: async (ctx, args): Promise<TakeResult> => await takeAllowance(ctx, args.profileId, args.meter, args.amount ?? 1),
});

/** Adds AI spend to the learner's current period (from convex/ai/usage.ts, record). */
export async function addSpend(ctx: MutationCtx, profileId: string, costUsd: number, now = Date.now()): Promise<void> {
  if (!plansOn() || costUsd <= 0) return;
  const id = ctx.db.normalizeId("profiles", profileId);
  if (id === null) return;
  const plan = await activePlan(ctx, id, now);
  if (plan === "none_yet" || plan.plan === null) return;
  await bump(ctx, id, periodKey(plan), "spendUsd", costUsd);
}

/** The learner's daily AI spend cap in US dollars, or null to use LEARNER_DAILY_USD_CAP (plans off, or no plan). */
export async function planDailyCapUsd(ctx: QueryCtx, profileId: string, now = Date.now()): Promise<number | null> {
  if (!plansOn()) return null;
  const id = ctx.db.normalizeId("profiles", profileId);
  if (id === null) return null;
  const plan = await activePlan(ctx, id, now);
  // No plan: take refuses first, with words that say why.
  return plan === "none_yet" || plan.plan === null ? null : PLANS[plan.plan].spendUsd.daily;
}

/**
 * The app calls this once a session with its device id (src/device.ts).
 * It starts the trial if the learner has none, and a device that already
 * had another account's trial ends this one: one trial per device.
 */
export const start = mutation({
  args: { device: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { profile } = await requireProfile(ctx);
    if (!plansOn()) return null;
    const now = Date.now();
    const trial = await ensureTrial(ctx, profile._id, now);
    const deviceHash = await deviceHashOf(args.device);
    if (deviceHash === null) return null;
    await noteDevice(ctx, profile._id, deviceHash);
    if (trial.deviceHash !== undefined) return null;
    const other = (await ctx.db.query("trials").withIndex("by_device", (q) => q.eq("deviceHash", deviceHash)).collect()).find((t) => t.profileId !== profile._id);
    // A learner who already used some of their trial keeps it: only a fresh one on a used device ends.
    const used = await usageRow(ctx, profile._id, `p:${trial.startsAt}`);
    const ended = trial.ended === undefined && other !== undefined && used === null ? { ended: "device" as const } : {};
    await ctx.db.patch(trial._id, { deviceHash, ...ended });
    return null;
  },
});

function emptyLimits(): Limits {
  return Object.fromEntries(METERS.map((m) => [m, 0])) as Limits;
}

/** For the Upgrade screen and the mode chip: the plan, what it includes and what is used. Never money spent. */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const { profile } = await requireProfile(ctx);
    const now = Date.now();
    const rewards = (await ctx.db.query("rewards").withIndex("by_profile", (q) => q.eq("profileId", profile._id)).collect()).map((r) => ({ _id: r._id, kind: r.kind, months: r.months, used: r.usedAt !== undefined }));
    const checkout = demoCheckoutOn();
    if (!plansOn()) return { on: false as const, rewards, checkout };
    const found = await activePlan(ctx, profile._id, now);
    // Before the first visit starts it, the trial shows as it will be.
    const plan: ActivePlan | null = found === "none_yet" ? { plan: "trial", startsAt: now, endsAt: now + PLANS.trial.days * DAY_MS, source: "trial" } : found.plan === null ? null : found;
    const reason = found !== "none_yet" && found.plan === null ? found.reason : null;
    const period = plan === null || found === "none_yet" ? null : await usageRow(ctx, profile._id, periodKey(plan));
    const used = emptyLimits();
    for (const m of METERS) used[m] = period?.[m] ?? 0;
    const queued = (await ctx.db.query("subscriptions").withIndex("by_profile", (q) => q.eq("profileId", profile._id).gt("endsAt", now)).collect()).filter((s) => s.startsAt > now).map((s) => ({ plan: s.plan, startsAt: s.startsAt, endsAt: s.endsAt }));
    return {
      on: true as const,
      plan: plan?.plan ?? null,
      source: plan?.source ?? null,
      endsAt: plan?.endsAt ?? null,
      message: reason === null ? null : refusalMessage(reason, "fast"),
      limits: plan === null ? emptyLimits() : PLANS[plan.plan].period,
      used,
      depths: DEPTHS.filter((d: Depth) => plan !== null && planHasDepth(plan.plan, d)),
      queued,
      rewards,
      checkout,
    };
  },
});

/** Demo checkout: the plan starts now and replaces any paid plan running. No money moves. */
export const subscribe = mutation({
  args: { plan: v.union(...PAID_PLANS.map((p) => v.literal(p))) },
  handler: async (ctx, args) => {
    const { profile } = await requireLearner(ctx);
    if (!plansOn()) throw new ConvexError("Plans are not open yet.");
    if (!demoCheckoutOn()) throw new ConvexError("Payments open soon. If you have an access code, enter it above.");
    const now = Date.now();
    for (const s of await ctx.db.query("subscriptions").withIndex("by_profile", (q) => q.eq("profileId", profile._id).gt("endsAt", now)).collect()) {
      if (s.source === "demo" && s.startsAt <= now) await ctx.db.patch(s._id, { endsAt: now });
    }
    const plan: PaidPlan = args.plan;
    await ctx.db.insert("subscriptions", { profileId: profile._id, plan, startsAt: now, endsAt: now + PLANS[plan].days * DAY_MS, source: "demo", createdAt: now });
    return null;
  },
});

/** Uses a reward: free Standard months that start now, or when the plan running ends. */
export const useReward = mutation({
  args: { rewardId: v.id("rewards") },
  handler: async (ctx, args) => {
    const { profile } = await requireLearner(ctx);
    if (!plansOn()) throw new ConvexError("Plans are not open yet.");
    const reward = await ctx.db.get(args.rewardId);
    if (reward === null || reward.profileId !== profile._id) throw new ConvexError("That reward was not found.");
    if (reward.usedAt !== undefined) throw new ConvexError("That reward is already in use.");
    const now = Date.now();
    const later = (await ctx.db.query("subscriptions").withIndex("by_profile", (q) => q.eq("profileId", profile._id).gt("endsAt", now)).collect()).reduce((end, s) => Math.max(end, s.endsAt), now);
    await ctx.db.insert("subscriptions", { profileId: profile._id, plan: "standard", startsAt: later, endsAt: later + reward.months * PLANS.standard.days * DAY_MS, source: "reward", createdAt: now });
    await ctx.db.patch(reward._id, { usedAt: now });
    return null;
  },
});
