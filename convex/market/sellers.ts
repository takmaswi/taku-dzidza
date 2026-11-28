import { ConvexError, v } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { mutation, query } from "../_generated/server";
import { normalisePhone } from "../accounts/sms";
import { isAdult, requireGuardian } from "../classes/access";
import { decidesFor } from "../classes/guardians";
import { requireMarket, sellerOf } from "./access";
import { ensureHandle } from "./profiles";
import { COMMISSION_PERCENT, SELLER_TERMS_VERSION } from "./rules";

/**
 * Becoming a seller (Step 9). Anyone in the marketplace can sell or share
 * notes, under 18s included (DECISIONS.md, 28 November 2026). The real name is
 * for paying the seller; buyers see the public name (convex/market/profiles.ts).
 * A mobile money number is needed only before a paid listing. An under 18
 * seller's money is owed but not paid out until a guardian who gave their
 * consent allows payouts.
 */

export const SELLER_ERRORS = {
  name: "Enter your full real name.",
  number: "Enter the mobile money number to pay you on, like 077 123 4567.",
  numberForPaid: "Add a mobile money number for payouts before you list paid notes.",
  rights: "Tick the box to confirm the notes are your own work, or that you have the right to share them.",
  guardian: "Only the parent or guardian who gave consent can allow payouts.",
} as const;

/** Whether this seller can be paid out: adults always; under 18s once a guardian allowed it. */
export function payoutsAllowed(seller: Doc<"sellers">, profile: Doc<"profiles"> | null): boolean {
  if (profile === null || isAdult(profile)) return true;
  return seller.payoutsAllowedAt !== undefined;
}

/** For Settings > Money and the marketplace: whether this account sells, and what it still needs. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const { profile } = await requireMarket(ctx);
    const seller = await sellerOf(ctx, profile);
    return {
      canSell: true,
      minor: !isAdult(profile),
      commissionPercent: COMMISSION_PERCENT,
      seller: seller === null ? null : { realName: seller.realName, payoutNumber: seller.payoutNumber, since: seller.createdAt, payoutsAllowed: payoutsAllowed(seller, profile) },
    };
  },
});

/** Becoming a seller, or changing the name or number a seller is paid on. The number may be left empty to share free notebooks only. */
export const become = mutation({
  args: { realName: v.string(), payoutNumber: v.string(), rights: v.boolean() },
  handler: async (ctx, args) => {
    const { profile } = await requireMarket(ctx);
    const realName = args.realName.trim().replace(/\s+/g, " ");
    if (realName.length < 3 || realName.length > 80 || !realName.includes(" ")) throw new ConvexError(SELLER_ERRORS.name);
    let payoutNumber = "";
    if (args.payoutNumber.trim() !== "") {
      const normal = normalisePhone(args.payoutNumber);
      if (normal === null) throw new ConvexError(SELLER_ERRORS.number);
      payoutNumber = normal;
    }
    if (!args.rights) throw new ConvexError(SELLER_ERRORS.rights);
    const existing = await sellerOf(ctx, profile);
    if (existing !== null) {
      await ctx.db.patch(existing._id, { realName, payoutNumber });
      return existing._id;
    }
    const now = Date.now();
    const id = await ctx.db.insert("sellers", { profileId: profile._id, realName, payoutNumber, rightsAgreedAt: now, termsVersion: SELLER_TERMS_VERSION, createdAt: now });
    const row = await ctx.db.get(id);
    if (row !== null) await ensureHandle(ctx, row);
    return id;
  },
});

/** A guardian allows, or stops, payouts for a child who sells notes. Only the guardian whose consent stands may decide. */
export const allowPayouts = mutation({
  args: { childProfileId: v.id("profiles"), allow: v.boolean() },
  handler: async (ctx, args) => {
    const { profile } = await requireGuardian(ctx);
    if (!(await decidesFor(ctx, profile, args.childProfileId))) throw new ConvexError(SELLER_ERRORS.guardian);
    const seller = await ctx.db.query("sellers").withIndex("by_profile", (q) => q.eq("profileId", args.childProfileId)).first();
    if (seller === null || seller.deletedAt !== undefined) throw new ConvexError("This learner does not sell notes.");
    await ctx.db.patch(seller._id, args.allow ? { payoutsAllowedAt: Date.now(), payoutsAllowedBy: profile._id } : { payoutsAllowedAt: undefined, payoutsAllowedBy: undefined });
    return null;
  },
});
