import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { isAdult } from "../classes/access";
import { featureOn } from "../lib/features";
import { requireSeller } from "./access";
import { badgesOf, type BadgeView } from "./badges";
import { BADGES, badgeImage, type BadgeSlug } from "./badgeRules";
import { freeChapterCount, lowestPrice, pricingOf } from "./rules";

/**
 * Public seller profiles and share links (DECISIONS.md, 28 November 2026).
 * A profile has a public name, a bio, subjects, institutions, the seller's
 * notebooks (free and paid), badges and a rating summary, at /u/<handle>.
 * Every notebook has /notes/<listingId>. Both pages open without an account,
 * and the Cloudflare Worker (worker/index.ts) gives them an Open Graph preview
 * from `og` below.
 *
 * Under 18s show only their first name and the initial of their last name:
 * no photo, no school or institution and no contact details, and they cannot
 * choose another public name. Profiles have no photos for anyone yet.
 * The real name stays private: it is for paying the seller.
 */

export const MAX_BIO = 300;
export const MAX_TAGS = 8;
const MAX_TAG = 60;
const MAX_LISTINGS = 50;

export const PROFILE_ERRORS = {
  name: "Keep your public name between 2 and 40 characters.",
  bio: `Keep your bio under ${MAX_BIO} characters.`,
  tags: `Add up to ${MAX_TAGS} subjects and ${MAX_TAGS} institutions, each under ${MAX_TAG} characters.`,
} as const;

/** "Tinashe Moyo" becomes "Tinashe M". */
export function firstAndInitial(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter((p) => p.length > 0);
  if (parts.length === 0) return "";
  const last = parts.length > 1 ? parts[parts.length - 1] : "";
  return last === "" ? parts[0] : `${parts[0]} ${last[0].toUpperCase()}`;
}

/** The name buyers and visitors see. Under 18s, and anyone whose age is no longer known, get first name and initial only. */
export function publicName(seller: Pick<Doc<"sellers">, "realName" | "displayName" | "deletedAt">, profile: Doc<"profiles"> | null): string {
  if (seller.deletedAt !== undefined) return "Deleted seller";
  if (profile === null || !isAdult(profile)) return firstAndInitial(seller.realName);
  return seller.displayName ?? seller.realName;
}

export async function publicNameOf(ctx: QueryCtx, sellerId: Id<"sellers">): Promise<string> {
  const seller = await ctx.db.get(sellerId);
  if (seller === null) return "";
  return publicName(seller, seller.profileId === undefined ? null : await ctx.db.get(seller.profileId));
}

/** A handle from a name: lower case letters and digits only, 3 to 24 long. */
export function handleBase(name: string): string {
  const base = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 24);
  return base.length >= 3 ? base : `seller${base}`;
}

/** Gives the seller a handle if they have none: the name's base, or the base with a number when taken. */
export async function ensureHandle(ctx: MutationCtx, seller: Doc<"sellers">): Promise<string> {
  if (seller.handle !== undefined) return seller.handle;
  const profile = seller.profileId === undefined ? null : await ctx.db.get(seller.profileId);
  const base = handleBase(publicName(seller, profile));
  let handle = base;
  for (let i = 0; i < 20; i++) {
    const taken = await ctx.db.query("sellers").withIndex("by_handle", (q) => q.eq("handle", handle)).first();
    if (taken === null) break;
    handle = `${base}${Math.floor(100 + Math.random() * 9900)}`;
  }
  await ctx.db.patch(seller._id, { handle });
  return handle;
}

function cleanTags(raw: readonly string[]): string[] {
  const out: string[] = [];
  for (const t of raw) {
    const tag = t.trim().replace(/\s+/g, " ");
    if (tag === "") continue;
    if (tag.length > MAX_TAG) throw new ConvexError(PROFILE_ERRORS.tags);
    if (!out.some((o) => o.toLowerCase() === tag.toLowerCase())) out.push(tag);
  }
  if (out.length > MAX_TAGS) throw new ConvexError(PROFILE_ERRORS.tags);
  return out;
}

/** The seller's own profile, to edit on the sell screen. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const { profile, seller } = await requireSeller(ctx);
    const adult = isAdult(profile);
    return {
      handle: seller.handle ?? null,
      publicName: publicName(seller, profile),
      displayName: adult ? (seller.displayName ?? seller.realName) : null,
      bio: seller.bio ?? "",
      subjects: seller.subjects ?? [],
      institutions: adult ? (seller.institutions ?? []) : [],
      minor: !adult,
    };
  },
});

export const update = mutation({
  args: { displayName: v.optional(v.string()), bio: v.string(), subjects: v.array(v.string()), institutions: v.array(v.string()) },
  handler: async (ctx, args) => {
    const { profile, seller } = await requireSeller(ctx);
    const adult = isAdult(profile);
    const bio = args.bio.trim().replace(/[ \t]+/g, " ");
    if (bio.length > MAX_BIO) throw new ConvexError(PROFILE_ERRORS.bio);
    let displayName: string | undefined = undefined;
    if (adult && args.displayName !== undefined) {
      displayName = args.displayName.trim().replace(/\s+/g, " ");
      if (displayName.length < 2 || displayName.length > 40) throw new ConvexError(PROFILE_ERRORS.name);
    }
    await ctx.db.patch(seller._id, {
      bio,
      subjects: cleanTags(args.subjects),
      // Under 18s never show a school or institution publicly, so none is kept.
      institutions: adult ? cleanTags(args.institutions) : [],
      displayName,
    });
    const fresh = await ctx.db.get(seller._id);
    return fresh === null ? null : await ensureHandle(ctx, fresh);
  },
});

/** Sellers from before profiles get a handle (run once after deploy: npx convex run market/profiles:backfillHandles). */
export const backfillHandles = internalMutation({
  args: {},
  handler: async (ctx) => {
    let n = 0;
    for (const s of await ctx.db.query("sellers").take(2000)) {
      if (s.handle !== undefined || s.deletedAt !== undefined) continue;
      await ensureHandle(ctx, s);
      n += 1;
    }
    return n;
  },
});

// ---------- Public pages: no account needed ----------

/** A listing anyone may see on a public page: live, for sale, and never one kept for adults only. */
export function publicListing(l: Doc<"listings">): boolean {
  return l.status === "live" && l.version > 0 && l.hiddenAt === undefined && l.sellerGoneAt === undefined && l.closedAt === undefined && l.adultsOnly !== true;
}

function stars(l: { ratingSum: number; ratingCount: number }): number | null {
  return l.ratingCount === 0 ? null : Math.round((l.ratingSum / l.ratingCount) * 10) / 10;
}

export type PublicCard = { _id: Id<"listings">; title: string; subject: string; level: string; exam: string; stars: number | null; reviews: number; free: boolean; freeChapters: number; from: number | null };

function publicCard(l: Doc<"listings">): PublicCard {
  return { _id: l._id, title: l.title, subject: l.subject, level: l.level, exam: l.exam, stars: stars(l), reviews: l.ratingCount, free: pricingOf(l) === "free", freeChapters: freeChapterCount(l, l.sourceIds.length), from: lowestPrice(l) };
}

export type PublicProfile = {
  handle: string;
  name: string;
  bio: string;
  subjects: string[];
  institutions: string[];
  listings: PublicCard[];
  badges: BadgeView[];
  rating: { stars: number | null; reviews: number };
  sales: number;
};

async function profileView(ctx: QueryCtx, seller: Doc<"sellers">): Promise<PublicProfile | null> {
  if (seller.deletedAt !== undefined || seller.handle === undefined) return null;
  const profile = seller.profileId === undefined ? null : await ctx.db.get(seller.profileId);
  if (profile === null || profile.deletingAt !== undefined) return null;
  const adult = isAdult(profile);
  const rows = (await ctx.db.query("listings").withIndex("by_seller", (q) => q.eq("sellerId", seller._id)).order("desc").take(MAX_LISTINGS)).filter(publicListing);
  const ratingSum = rows.reduce((n, l) => n + l.ratingSum, 0);
  const ratingCount = rows.reduce((n, l) => n + l.ratingCount, 0);
  return {
    handle: seller.handle,
    name: publicName(seller, profile),
    bio: seller.bio ?? "",
    subjects: seller.subjects ?? [],
    institutions: adult ? (seller.institutions ?? []) : [],
    listings: rows.map(publicCard),
    badges: await badgesOf(ctx, seller._id),
    rating: { stars: stars({ ratingSum, ratingCount }), reviews: ratingCount },
    sales: rows.reduce((n, l) => n + l.sales, 0),
  };
}

/** The public profile at /u/<handle>, or null when there is none (or the marketplace is off). */
export const byHandle = query({
  args: { handle: v.string() },
  handler: async (ctx, args): Promise<PublicProfile | null> => {
    if (!(await featureOn(ctx, "MARKETPLACE_MODE"))) return null;
    const seller = await ctx.db.query("sellers").withIndex("by_handle", (q) => q.eq("handle", args.handle.toLowerCase())).first();
    return seller === null ? null : await profileView(ctx, seller);
  },
});

export type PublicNotebook = PublicCard & {
  description: string;
  author: string;
  handle: string | null;
  sales: number;
  pricing: "paid" | "free";
  previews: { title: string; page: number; text: string }[];
};

/** The public notebook page at /notes/<listingId>: the card, the description, the preview pages and the author. */
export const listing = query({
  args: { listingId: v.string() },
  handler: async (ctx, args): Promise<PublicNotebook | null> => {
    if (!(await featureOn(ctx, "MARKETPLACE_MODE"))) return null;
    const id = ctx.db.normalizeId("listings", args.listingId);
    const l = id === null ? null : await ctx.db.get(id);
    if (l === null || !publicListing(l)) return null;
    const seller = await ctx.db.get(l.sellerId);
    const profile = seller?.profileId === undefined ? null : await ctx.db.get(seller.profileId);
    const previews = [];
    for (const sid of l.sourceIds) {
      if (previews.length >= l.previewCount) break;
      const s = await ctx.db.get(sid);
      if (s === null || s.deletingAt !== undefined) continue;
      for (const p of await ctx.db.query("pages").withIndex("by_source_page", (q) => q.eq("sourceId", s._id)).take(l.previewCount - previews.length)) previews.push({ title: s.title, page: p.page, text: p.text });
    }
    return {
      ...publicCard(l),
      description: l.description,
      author: seller === null ? "" : publicName(seller, profile),
      handle: seller?.deletedAt === undefined ? (seller?.handle ?? null) : null,
      sales: l.sales,
      pricing: pricingOf(l),
      previews,
    };
  },
});

export type OgData = { title: string; description: string; image: string };

function starsLine(s: number | null, n: number): string {
  return s === null ? "No reviews yet" : `${s} stars from ${n === 1 ? "1 review" : `${n} reviews`}`;
}

/** The words and image of a share preview, for the Worker (convex/http.ts, GET /og). Null when the page is not public. */
export const og = internalQuery({
  args: { path: v.string() },
  handler: async (ctx, args): Promise<OgData | null> => {
    if (!(await featureOn(ctx, "MARKETPLACE_MODE"))) return null;
    const [, kind, key] = args.path.split("/");
    if (kind === "u" && key !== undefined) {
      const seller = await ctx.db.query("sellers").withIndex("by_handle", (q) => q.eq("handle", key.toLowerCase())).first();
      const p = seller === null ? null : await profileView(ctx, seller);
      if (p === null) return null;
      const what = p.listings.length === 1 ? "1 notebook" : `${p.listings.length} notebooks`;
      return { title: `${p.name} on Takudzidza`, description: `${what}. ${starsLine(p.rating.stars, p.rating.reviews)}.${p.bio === "" ? "" : ` ${p.bio}`}`.slice(0, 280), image: "profile" };
    }
    if (kind === "notes" && key !== undefined) {
      const id = ctx.db.normalizeId("listings", key);
      const l = id === null ? null : await ctx.db.get(id);
      if (l === null || !publicListing(l)) return null;
      const author = await publicNameOf(ctx, l.sellerId);
      const price = pricingOf(l) === "free" ? "Free" : "Paid notes";
      return { title: `${l.title} by ${author}`, description: `${[l.subject, l.level].filter((s) => s !== "").join(", ")}. ${price}. ${starsLine(stars(l), l.ratingCount)}.`, image: "notebook" };
    }
    if (kind === "badge" && key !== undefined) {
      const id = ctx.db.normalizeId("badgeAwards", key);
      const award = id === null ? null : await ctx.db.get(id);
      if (award === null || award.revokedAt !== undefined || !(award.badge in BADGES)) return null;
      const seller = await ctx.db.get(award.sellerId);
      if (seller === null || seller.deletedAt !== undefined) return null;
      const slug = award.badge as BadgeSlug;
      return { title: `${await publicNameOf(ctx, seller._id)} earned ${BADGES[slug].name} on Takudzidza`, description: BADGES[slug].line, image: badgeImage(slug) };
    }
    return null;
  },
});
