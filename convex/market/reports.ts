import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { deviceHashOf, noteDevice, sameCluster } from "../accounts/devices";
import { requireMarket, requireMarketOwner } from "./access";
import { REVIEW_BURST } from "./badgeRules";
import { refundPurchase } from "./money";
import { pricingOf } from "./rules";

/**
 * Reports and reviews (Step 9, and 28 November 2026). Anyone in the
 * marketplace can report a listing: it is hidden from new buyers at once,
 * until the owner decides; the owner restores it or takes it down, which ends
 * reading for everyone. A buyer can also say a paid notebook does not match
 * its preview: that report asks for a refund, goes to the owner's queue with a
 * refund decision, and does not hide the listing. Reports and decisions are
 * kept.
 *
 * Reviews come only from learners who bought a paid notebook (and were not
 * refunded) or, for a free one, studied it past READ_QUALIFY_SECONDS. One each;
 * never the seller. A review from the seller's own device or an account that
 * shares one, or one past REVIEW_BURST on the listing, is held back: it is not
 * counted and not shown.
 */

export const reasonValidator = v.union(v.literal("copyright"), v.literal("exam_paper"), v.literal("wrong"), v.literal("harmful"), v.literal("not_as_described"));

export const REVIEW_ERRORS = {
  own: "You cannot review your own notes.",
  bought: "Only learners who bought these notes can review them.",
  studied: "Study these notes for a while first, then you can review them.",
  twice: "You reviewed this already.",
  stars: "Pick 1 to 5 stars.",
  long: "Keep the review under 300 characters.",
} as const;

export const MISMATCH_ERRORS = {
  buyer: "Only learners who bought these notes can ask for a refund.",
  free: "Free notes cannot be refunded. Report them instead if something is wrong.",
  twice: "You asked already. We will tell you what we decide.",
} as const;

/** The buyer's purchase that a refund report is about: paid, not refunded, newest first. */
async function paidPurchase(ctx: QueryCtx, listingId: Id<"listings">, profileId: Id<"profiles">): Promise<Doc<"purchases"> | null> {
  const rows = await ctx.db.query("purchases").withIndex("by_listing_buyer", (q) => q.eq("listingId", listingId).eq("buyerProfileId", profileId)).take(20);
  return rows.filter((p) => p.status !== "refunded" && p.amountCents > 0).sort((a, b) => b.createdAt - a.createdAt)[0] ?? null;
}

/** Whether this learner may review the listing now, and if not, why. */
export async function reviewVerdict(ctx: QueryCtx, listing: Doc<"listings">, profileId: Id<"profiles">): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (listing.profileId === profileId) return { ok: false, reason: REVIEW_ERRORS.own };
  if ((await ctx.db.query("reviews").withIndex("by_profile", (q) => q.eq("profileId", profileId).eq("listingId", listing._id)).first()) !== null) return { ok: false, reason: REVIEW_ERRORS.twice };
  if (pricingOf(listing) === "free") {
    const read = await ctx.db.query("listingReads").withIndex("by_listing_profile", (q) => q.eq("listingId", listing._id).eq("profileId", profileId)).unique();
    return read?.qualifiedAt !== undefined ? { ok: true } : { ok: false, reason: REVIEW_ERRORS.studied };
  }
  return (await paidPurchase(ctx, listing._id, profileId)) !== null ? { ok: true } : { ok: false, reason: REVIEW_ERRORS.bought };
}

export const report = mutation({
  args: { listingId: v.id("listings"), reason: reasonValidator, note: v.string() },
  handler: async (ctx, args) => {
    const { profile } = await requireMarket(ctx);
    const listing = await ctx.db.get(args.listingId);
    if (listing === null || listing.status !== "live") throw new ConvexError("Listing not found.");
    const mine = await ctx.db.query("reports").withIndex("by_profile", (q) => q.eq("profileId", profile._id)).take(200);
    const now = Date.now();
    const note = args.note.trim().slice(0, 600);
    if (args.reason === "not_as_described") {
      if (pricingOf(listing) === "free") throw new ConvexError(MISMATCH_ERRORS.free);
      const purchase = await paidPurchase(ctx, listing._id, profile._id);
      if (purchase === null) throw new ConvexError(MISMATCH_ERRORS.buyer);
      if (mine.some((r) => r.purchaseId === purchase._id)) throw new ConvexError(MISMATCH_ERRORS.twice);
      await ctx.db.insert("reports", { listingId: listing._id, profileId: profile._id, reason: "not_as_described", note, purchaseId: purchase._id, createdAt: now });
      return null;
    }
    if (mine.some((r) => r.listingId === listing._id && r.decidedAt === undefined && r.reason !== "not_as_described")) return null;
    await ctx.db.insert("reports", { listingId: listing._id, profileId: profile._id, reason: args.reason, note, createdAt: now });
    if (listing.hiddenAt === undefined) await ctx.db.patch(listing._id, { hiddenAt: now });
    return null;
  },
});

type OpenReport = { reason: string; note: string; createdAt: number };
type RefundAsk = { reportId: Id<"reports">; listingId: Id<"listings">; title: string; buyer: string; amountCents: number; boughtAt: number; note: string; createdAt: number };

/** The owner's open reports that hide a listing, grouped by listing. Refund asks are in refundAsks. */
export const open = query({
  args: {},
  handler: async (ctx) => {
    await requireMarketOwner(ctx);
    const rows = await ctx.db.query("reports").withIndex("by_decided", (q) => q.eq("decidedAt", undefined)).order("desc").take(200);
    const byListing = new Map<string, { listingId: Id<"listings">; title: string; seller: string; reports: OpenReport[] }>();
    for (const r of rows) {
      if (r.reason === "not_as_described") continue;
      const listing = await ctx.db.get(r.listingId);
      let entry = byListing.get(r.listingId);
      if (entry === undefined) {
        const seller = listing === null ? null : await ctx.db.get(listing.sellerId);
        entry = { listingId: r.listingId, title: listing?.title ?? "", seller: seller?.realName ?? "", reports: [] };
        byListing.set(r.listingId, entry);
      }
      entry.reports.push({ reason: r.reason, note: r.note, createdAt: r.createdAt });
    }
    return [...byListing.values()];
  },
});

/** The owner's refund asks (notes that do not match their preview). */
export const refundAsks = query({
  args: {},
  handler: async (ctx): Promise<RefundAsk[]> => {
    await requireMarketOwner(ctx);
    const rows = (await ctx.db.query("reports").withIndex("by_decided", (q) => q.eq("decidedAt", undefined)).order("desc").take(200)).filter((r) => r.reason === "not_as_described");
    const out: RefundAsk[] = [];
    for (const r of rows) {
      const p = r.purchaseId === undefined ? null : await ctx.db.get(r.purchaseId);
      if (p === null) continue;
      const listing = await ctx.db.get(r.listingId);
      const buyer = p.buyerProfileId === undefined ? null : await ctx.db.get(p.buyerProfileId);
      out.push({ reportId: r._id, listingId: r.listingId, title: listing?.title ?? "", buyer: buyer?.displayName ?? "deleted account", amountCents: p.amountCents, boughtAt: p.createdAt, note: r.note, createdAt: r.createdAt });
    }
    return out;
  },
});

export const decide = mutation({
  args: { listingId: v.id("listings"), decision: v.union(v.literal("restored"), v.literal("removed")) },
  handler: async (ctx, args) => {
    await requireMarketOwner(ctx);
    const listing = await ctx.db.get(args.listingId);
    if (listing === null) throw new ConvexError("Listing not found.");
    const now = Date.now();
    for (const r of await ctx.db.query("reports").withIndex("by_listing", (q) => q.eq("listingId", listing._id)).take(500)) {
      if (r.decidedAt === undefined && r.reason !== "not_as_described") await ctx.db.patch(r._id, { decidedAt: now, decision: args.decision });
    }
    if (args.decision === "restored") await ctx.db.patch(listing._id, { hiddenAt: undefined });
    else await ctx.db.patch(listing._id, { status: "removed", hiddenAt: undefined, pending: undefined, pendingAt: undefined, sellerNote: "Taken down after a report." });
    return null;
  },
});

/** The owner's refund decision on notes that do not match their preview. A refund ends access and takes the sale off, at any time (demo payments for now). */
export const decideRefund = mutation({
  args: { reportId: v.id("reports"), refund: v.boolean() },
  handler: async (ctx, args) => {
    await requireMarketOwner(ctx);
    const r = await ctx.db.get(args.reportId);
    if (r === null || r.reason !== "not_as_described" || r.decidedAt !== undefined) throw new ConvexError("Report not found.");
    const p = r.purchaseId === undefined ? null : await ctx.db.get(r.purchaseId);
    if (args.refund && p !== null && p.status !== "refunded") await refundPurchase(ctx, p);
    await ctx.db.patch(r._id, { decidedAt: Date.now(), decision: args.refund ? "refunded" : "declined" });
    return null;
  },
});

export const review = mutation({
  args: { listingId: v.id("listings"), stars: v.number(), text: v.string(), device: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { profile } = await requireMarket(ctx);
    const listing = await ctx.db.get(args.listingId);
    if (listing === null) throw new ConvexError("Listing not found.");
    const verdict = await reviewVerdict(ctx, listing, profile._id);
    if (!verdict.ok) throw new ConvexError(verdict.reason);
    if (!Number.isInteger(args.stars) || args.stars < 1 || args.stars > 5) throw new ConvexError(REVIEW_ERRORS.stars);
    const text = args.text.trim().replace(/\s+/g, " ");
    if (text.length > 300) throw new ConvexError(REVIEW_ERRORS.long);
    const deviceHash = await deviceHashOf(args.device);
    await noteDevice(ctx, profile._id, deviceHash);
    const now = Date.now();
    const seller = await ctx.db.get(listing.sellerId);
    const recent = (await ctx.db.query("reviews").withIndex("by_listing", (q) => q.eq("listingId", listing._id).gt("createdAt", now - REVIEW_BURST.windowMs)).take(REVIEW_BURST.max + 1)).filter((x) => x.ignored === undefined);
    const ignored = seller?.profileId !== undefined && (await sameCluster(ctx, seller.profileId, profile._id)) ? "cluster" : recent.length >= REVIEW_BURST.max ? "burst" : undefined;
    await ctx.db.insert("reviews", { listingId: listing._id, profileId: profile._id, stars: args.stars, text, ...(ignored === undefined ? {} : { ignored }), ...(deviceHash === null ? {} : { deviceHash }), createdAt: now });
    if (ignored === undefined) await ctx.db.patch(listing._id, { ratingSum: listing.ratingSum + args.stars, ratingCount: listing.ratingCount + 1 });
    await ctx.scheduler.runAfter(0, internal.market.badges.recompute, { sellerId: listing.sellerId });
    return null;
  },
});
