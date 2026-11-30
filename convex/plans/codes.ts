import { ConvexError, v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, mutation, query } from "../_generated/server";
import { requireAdmin, requireLearner, requireProfile, requireUser } from "../lib/access";
import { isAdminUser } from "../lib/features";
import { today } from "../ai/usage";
import { CODE_PLANS, DAY_MS, PLANS } from "./config";

/**
 * Access codes (30 November 2026). The owner makes a code, such as
 * TAKUTESTER, that gives a plan for a number of days, up to a number of
 * people, until an optional date. A learner enters it at sign up or on the
 * Upgrade screen and the plan starts at once, as a subscription with source
 * "code" (convex/plans/gate.ts reads it like any other plan). Each learner
 * uses each code once, and ten wrong codes in a UTC day stop more tries, so
 * codes cannot be guessed. No money moves.
 */

const MAX_FAILS_A_DAY = 10;
const planValidator = v.union(...CODE_PLANS.map((p) => v.literal(p)));

/** Upper case, spaces removed: "taku tester" and "TAKUTESTER " are typed the same way people say them. */
export function normaliseCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

function validCode(code: string): boolean {
  return /^[A-Z0-9-]{4,32}$/.test(code);
}

function usable(code: Doc<"accessCodes">, now: number): string | null {
  if (!code.active) return "That code is no longer active.";
  if (code.expiresAt !== undefined && code.expiresAt <= now) return "That code has expired.";
  if (code.uses >= code.maxUses) return "That code has been used up.";
  return null;
}

/** A learner enters a code: the plan starts now. */
export const redeem = mutation({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const { profile } = await requireLearner(ctx);
    const now = Date.now();
    const day = today(now);
    const attempts = await ctx.db.query("codeAttempts").withIndex("by_profile_day", (q) => q.eq("profileId", profile._id).eq("day", day)).unique();
    if ((attempts?.fails ?? 0) >= MAX_FAILS_A_DAY) throw new ConvexError("Too many codes tried today. Try again tomorrow.");
    const code = normaliseCode(args.code);
    const found = validCode(code) ? await ctx.db.query("accessCodes").withIndex("by_code", (q) => q.eq("code", code)).unique() : null;
    if (found === null) {
      if (attempts === null) await ctx.db.insert("codeAttempts", { profileId: profile._id, day, fails: 1 });
      else await ctx.db.patch(attempts._id, { fails: attempts.fails + 1 });
      throw new ConvexError("That code was not found. Check it and try again.");
    }
    const problem = usable(found, now);
    if (problem !== null) throw new ConvexError(problem);
    const before = await ctx.db.query("codeRedemptions").withIndex("by_profile", (q) => q.eq("profileId", profile._id).eq("codeId", found._id)).first();
    if (before !== null) throw new ConvexError("You have already used this code.");
    const endsAt = now + found.days * DAY_MS;
    await ctx.db.insert("subscriptions", { profileId: profile._id, plan: found.plan, startsAt: now, endsAt, source: "code", codeId: found._id, createdAt: now });
    await ctx.db.insert("codeRedemptions", { codeId: found._id, profileId: profile._id, redeemedAt: now });
    await ctx.db.patch(found._id, { uses: found.uses + 1 });
    return { plan: found.plan, planName: PLANS[found.plan].name, days: found.days, endsAt };
  },
});

/** The plans this learner has from codes, still running, for the Upgrade screen. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const { profile } = await requireProfile(ctx);
    const now = Date.now();
    const subs = await ctx.db.query("subscriptions").withIndex("by_profile", (q) => q.eq("profileId", profile._id).gt("endsAt", now)).collect();
    return subs.filter((s) => s.source === "code").map((s) => ({ plan: s.plan, planName: PLANS[s.plan].name, endsAt: s.endsAt }));
  },
});

/** Whether to show the owner's codes link: a verified email on ADMIN_EMAILS. */
export const isOwner = query({
  args: {},
  handler: async (ctx) => isAdminUser(await requireUser(ctx)),
});

/** The owner's list of codes, newest first. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const codes = await ctx.db.query("accessCodes").order("desc").take(200);
    return codes.map((c) => ({ _id: c._id, code: c.code, label: c.label, plan: c.plan, days: c.days, maxUses: c.maxUses, uses: c.uses, expiresAt: c.expiresAt ?? null, active: c.active, createdAt: c.createdAt }));
  },
});

/** The owner makes a code. */
export const create = mutation({
  args: { code: v.string(), label: v.string(), plan: planValidator, days: v.number(), maxUses: v.number(), expiresAt: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const code = normaliseCode(args.code);
    if (!validCode(code)) throw new ConvexError("Use 4 to 32 letters, numbers or dashes.");
    const days = Math.floor(args.days);
    const maxUses = Math.floor(args.maxUses);
    if (days < 1 || days > 365) throw new ConvexError("Days must be between 1 and 365.");
    if (maxUses < 1 || maxUses > 10000) throw new ConvexError("People must be between 1 and 10,000.");
    if ((await ctx.db.query("accessCodes").withIndex("by_code", (q) => q.eq("code", code)).first()) !== null) throw new ConvexError("That code already exists.");
    await ctx.db.insert("accessCodes", { code, label: args.label.trim().slice(0, 80), plan: args.plan, days, maxUses, uses: 0, ...(args.expiresAt === undefined ? {} : { expiresAt: args.expiresAt }), active: true, createdAt: Date.now() });
    return null;
  },
});

/** The owner turns a code off or back on. Plans already started keep running. */
export const setActive = mutation({
  args: { codeId: v.id("accessCodes"), active: v.boolean() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await ctx.db.patch(args.codeId, { active: args.active });
    return null;
  },
});

/**
 * One time set up from the command line: makes the codes listed in the
 * STARTER_CODES env var, so the owner need not type them in. Format:
 * CODE:plan:days:people:name, comma between codes. Codes that exist are left.
 * npx convex run plans/codes:seedFromEnv
 */
export const seedFromEnv = internalMutation({
  args: {},
  handler: async (ctx) => {
    const raw = process.env.STARTER_CODES ?? "";
    const made: string[] = [];
    const skipped: string[] = [];
    for (const entry of raw.split(",").map((e) => e.trim()).filter((e) => e !== "")) {
      const [rawCode = "", rawPlan = "", rawDays = "", rawPeople = "", ...name] = entry.split(":").map((x) => x.trim());
      const code = normaliseCode(rawCode);
      const plan = CODE_PLANS.find((p) => p === rawPlan.toLowerCase());
      const days = Math.floor(Number(rawDays));
      const maxUses = Math.floor(Number(rawPeople));
      if (!validCode(code) || plan === undefined || !(days >= 1 && days <= 365) || !(maxUses >= 1 && maxUses <= 10000)) {
        skipped.push(`${rawCode} (not valid)`);
        continue;
      }
      if ((await ctx.db.query("accessCodes").withIndex("by_code", (q) => q.eq("code", code)).first()) !== null) {
        skipped.push(`${code} (already there)`);
        continue;
      }
      await ctx.db.insert("accessCodes", { code, label: name.join(" ").trim() || code, plan, days, maxUses, uses: 0, active: true, createdAt: Date.now() });
      made.push(code);
    }
    return { made, skipped };
  },
});
