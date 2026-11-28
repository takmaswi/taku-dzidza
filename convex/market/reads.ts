import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { deviceHashOf, noteDevice, sameCluster } from "../accounts/devices";
import { today } from "../ai/usage";
import { isAdult } from "../classes/access";
import { requireMarket } from "./access";
import { MAX_PROGRESS_SECONDS, READ_QUALIFY_SECONDS } from "./badgeRules";

/**
 * Reads (DECISIONS.md, 28 November 2026). While a learner has a bought or
 * free notebook open and in view, the page reports study time every half
 * minute. Past READ_QUALIFY_SECONDS it becomes a read: the learner may then
 * review a free notebook, it counts towards the seller's badges and rewards
 * (unless the reader shares a device with the seller), and it adds to the
 * owner's counts of reads by subject, course and institution.
 */

async function countRead(ctx: MutationCtx, listing: Doc<"listings">): Promise<void> {
  const day = today();
  const seller = await ctx.db.get(listing.sellerId);
  const owner = seller?.profileId === undefined ? null : await ctx.db.get(seller.profileId);
  const keys: { dim: Doc<"readStats">["dim"]; key: string }[] = [{ dim: "subject", key: listing.subject }];
  const course = (listing.exam !== "" ? listing.exam : `${listing.subject} ${listing.level}`).trim();
  keys.push({ dim: "course", key: course });
  // An under 18's institution is never kept (convex/market/profiles.ts), so only adults' count here.
  if (owner !== null && isAdult(owner)) for (const inst of seller?.institutions ?? []) keys.push({ dim: "institution", key: inst });
  for (const { dim, key } of keys) {
    const k = key.slice(0, 80);
    if (k === "") continue;
    const row = await ctx.db.query("readStats").withIndex("by_day_dim_key", (q) => q.eq("day", day).eq("dim", dim).eq("key", k)).unique();
    if (row === null) await ctx.db.insert("readStats", { day, dim, key: k, reads: 1 });
    else await ctx.db.patch(row._id, { reads: row.reads + 1 });
  }
}

export const progress = mutation({
  args: { notebookId: v.id("notebooks"), seconds: v.number(), device: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { profile } = await requireMarket(ctx);
    const notebook = await ctx.db.get(args.notebookId);
    if (notebook === null || notebook.profileId !== profile._id || notebook.listingId === undefined) throw new ConvexError("Notebook not found.");
    const listing = await ctx.db.get(notebook.listingId);
    if (listing === null) return null;
    const deviceHash = await deviceHashOf(args.device);
    await noteDevice(ctx, profile._id, deviceHash);
    const now = Date.now();
    const row = await ctx.db.query("listingReads").withIndex("by_listing_profile", (q) => q.eq("listingId", listing._id).eq("profileId", profile._id)).unique();
    if (row === null) {
      await ctx.db.insert("listingReads", { listingId: listing._id, sellerId: listing.sellerId, profileId: profile._id, activeSeconds: 0, lastAt: now, ...(deviceHash === null ? {} : { deviceHash }), createdAt: now });
      return null;
    }
    // Never more than the time since the last report, and never more than a minute at once.
    const add = Math.max(0, Math.min(args.seconds, (now - row.lastAt) / 1000 + 5, MAX_PROGRESS_SECONDS));
    const activeSeconds = row.activeSeconds + add;
    const qualifies = row.qualifiedAt === undefined && activeSeconds >= READ_QUALIFY_SECONDS;
    await ctx.db.patch(row._id, { activeSeconds, lastAt: now, ...(qualifies ? { qualifiedAt: now } : {}) });
    if (qualifies) {
      const seller = await ctx.db.get(listing.sellerId);
      if (seller?.profileId !== undefined && !(await sameCluster(ctx, seller.profileId, profile._id))) await countRead(ctx, listing);
      await ctx.scheduler.runAfter(0, internal.market.badges.recompute, { sellerId: listing.sellerId });
    }
    return null;
  },
});
