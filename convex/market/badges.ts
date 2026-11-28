import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, query, type QueryCtx } from "../_generated/server";
import { devicesOf, sameCluster } from "../accounts/devices";
import { featureOn } from "../lib/features";
import { requireMarketOwner } from "./access";
import { BADGE_ORDER, BADGES, earnedBadges, REWARD_ORDER, REWARDS, type BadgeSlug, type SellerStats } from "./badgeRules";
import { publicName } from "./profiles";
import { DAY_MS, pricingOf } from "./rules";

/**
 * Badges and contributor rewards (DECISIONS.md, 28 November 2026). After a
 * sale, refund, read or review, `recompute` counts the seller's numbers with
 * the fraud guards applied, awards or takes back badges by the rules in
 * badgeRules.ts, and grants any reward earned (free Standard months, used by
 * convex/plans). Each badge has a public page at /badge/<awardId>.
 */

const MAX_LISTINGS = 50;
const MAX_ROWS = 5000;

export type BadgeView = { awardId: Id<"badgeAwards">; slug: BadgeSlug; name: string; line: string; earnedAt: number };

function average(sum: number, count: number): number | null {
  return count === 0 ? null : Math.round((sum / count) * 10) / 10;
}

/** The seller's numbers, leaving out refunds, free claims, their own devices and accounts that share one with them, and held back reviews. */
export async function sellerStats(ctx: QueryCtx, seller: Doc<"sellers">): Promise<SellerStats> {
  const owner = seller.profileId;
  const ownDevices = owner === undefined ? new Set<string>() : await devicesOf(ctx, owner);
  const clustered = new Map<string, boolean>();
  const inCluster = async (profileId: Id<"profiles"> | undefined, deviceHash: string | undefined): Promise<boolean> => {
    if (owner === undefined || profileId === undefined) return false;
    if (deviceHash !== undefined && ownDevices.has(deviceHash)) return true;
    const hit = clustered.get(profileId);
    if (hit !== undefined) return hit;
    const result = await sameCluster(ctx, owner, profileId, ownDevices);
    clustered.set(profileId, result);
    return result;
  };
  const listings = (await ctx.db.query("listings").withIndex("by_seller", (q) => q.eq("sellerId", seller._id)).take(MAX_LISTINGS)).filter((l) => l.version > 0 && l.status !== "removed");
  let sales = 0;
  let reviewSum = 0;
  let reviews = 0;
  let freeSum = 0;
  let freeReviews = 0;
  let freeNotebooks = 0;
  let firstLiveAt: number | null = null;
  for (const l of listings) {
    const free = pricingOf(l) === "free";
    if (l.liveAt !== undefined) firstLiveAt = firstLiveAt === null ? l.liveAt : Math.min(firstLiveAt, l.liveAt);
    if (free && l.status === "live" && l.closedAt === undefined) freeNotebooks += 1;
    if (!free) {
      for (const p of await ctx.db.query("purchases").withIndex("by_listing_buyer", (q) => q.eq("listingId", l._id)).take(MAX_ROWS)) {
        if (p.status === "refunded" || p.amountCents === 0) continue;
        if (await inCluster(p.buyerProfileId, p.deviceHash)) continue;
        sales += 1;
      }
    }
    for (const r of await ctx.db.query("reviews").withIndex("by_listing", (q) => q.eq("listingId", l._id)).take(MAX_ROWS)) {
      if (r.ignored !== undefined) continue;
      reviewSum += r.stars;
      reviews += 1;
      if (free) {
        freeSum += r.stars;
        freeReviews += 1;
      }
    }
  }
  const freeIds = new Set(listings.filter((l) => pricingOf(l) === "free").map((l) => l._id as string));
  let freeReads = 0;
  for (const r of await ctx.db.query("listingReads").withIndex("by_seller", (q) => q.eq("sellerId", seller._id).gt("qualifiedAt", 0)).take(MAX_ROWS)) {
    if (!freeIds.has(r.listingId)) continue;
    if (await inCluster(r.profileId, r.deviceHash)) continue;
    freeReads += 1;
  }
  return { sales, freeReads, reviews, stars: average(reviewSum, reviews), freeReviews, freeStars: average(freeSum, freeReviews), freeNotebooks, firstLiveAt };
}

/** Awards and takes back badges, and grants rewards, for one seller. Scheduled after anything that can change their numbers. */
export const recompute = internalMutation({
  args: { sellerId: v.id("sellers") },
  handler: async (ctx, args) => {
    const seller = await ctx.db.get(args.sellerId);
    if (seller === null || seller.deletedAt !== undefined) return null;
    const now = Date.now();
    const stats = await sellerStats(ctx, seller);
    const earned = earnedBadges(stats, now);
    const rows = await ctx.db.query("badgeAwards").withIndex("by_seller", (q) => q.eq("sellerId", seller._id)).take(50);
    for (const slug of BADGE_ORDER) {
      const row = rows.find((r) => r.badge === slug);
      const has = earned.includes(slug);
      if (has && row === undefined) await ctx.db.insert("badgeAwards", { sellerId: seller._id, badge: slug, earnedAt: now });
      else if (has && row?.revokedAt !== undefined) await ctx.db.patch(row._id, { revokedAt: undefined, earnedAt: now });
      else if (!has && row !== undefined && row.revokedAt === undefined) await ctx.db.patch(row._id, { revokedAt: now });
    }
    if (seller.profileId !== undefined) {
      const profileId = seller.profileId;
      for (const kind of REWARD_ORDER) {
        if (!REWARDS[kind].earned(stats, earned)) continue;
        const got = await ctx.db.query("rewards").withIndex("by_profile", (q) => q.eq("profileId", profileId).eq("kind", kind)).first();
        if (got === null) await ctx.db.insert("rewards", { profileId, kind, months: REWARDS[kind].months, grantedAt: now });
      }
    }
    return null;
  },
});

/** A seller's current badges, for their profile. */
export async function badgesOf(ctx: QueryCtx, sellerId: Id<"sellers">): Promise<BadgeView[]> {
  const rows = (await ctx.db.query("badgeAwards").withIndex("by_seller", (q) => q.eq("sellerId", sellerId)).take(50)).filter((r) => r.revokedAt === undefined && r.badge in BADGES);
  return rows
    .map((r) => {
      const slug = r.badge as BadgeSlug;
      return { awardId: r._id, slug, name: BADGES[slug].name, line: BADGES[slug].line, earnedAt: r.earnedAt };
    })
    .sort((a, b) => BADGE_ORDER.indexOf(a.slug) - BADGE_ORDER.indexOf(b.slug));
}

export type BadgePage = { slug: BadgeSlug; name: string; line: string; holder: string; handle: string | null; earnedAt: number };

/** The public badge page at /badge/<awardId>. Null when it was taken back, the seller is gone, or the marketplace is off. */
export const award = query({
  args: { awardId: v.string() },
  handler: async (ctx, args): Promise<BadgePage | null> => {
    if (!(await featureOn(ctx, "MARKETPLACE_MODE"))) return null;
    const id = ctx.db.normalizeId("badgeAwards", args.awardId);
    const row = id === null ? null : await ctx.db.get(id);
    if (row === null || row.revokedAt !== undefined || !(row.badge in BADGES)) return null;
    const seller = await ctx.db.get(row.sellerId);
    if (seller === null || seller.deletedAt !== undefined) return null;
    const profile = seller.profileId === undefined ? null : await ctx.db.get(seller.profileId);
    const slug = row.badge as BadgeSlug;
    return { slug, name: BADGES[slug].name, line: BADGES[slug].line, holder: publicName(seller, profile), handle: seller.handle ?? null, earnedAt: row.earnedAt };
  },
});

/** For the owner: the subjects, courses and institutions with the most reads in the last 30 days. */
export const readInsights = query({
  args: {},
  handler: async (ctx) => {
    await requireMarketOwner(ctx);
    const since = new Date(Date.now() - 30 * DAY_MS).toISOString().slice(0, 10);
    const top = async (dim: Doc<"readStats">["dim"]) => {
      const totals = new Map<string, number>();
      for (const r of await ctx.db.query("readStats").withIndex("by_dim_day", (q) => q.eq("dim", dim).gte("day", since)).take(MAX_ROWS)) totals.set(r.key, (totals.get(r.key) ?? 0) + r.reads);
      return [...totals.entries()].map(([key, reads]) => ({ key, reads })).sort((a, b) => b.reads - a.reads).slice(0, 10);
    };
    return { subjects: await top("subject"), courses: await top("course"), institutions: await top("institution") };
  },
});
