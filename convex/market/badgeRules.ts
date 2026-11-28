/**
 * Trust in the marketplace, in one config file (DECISIONS.md, 28 November
 * 2026): when a read counts, who may review, the badges and their thresholds,
 * contributor rewards and the fraud guards. Plain TypeScript, shared with the
 * browser and unit tested. Change a number here and nowhere else.
 *
 * Badges are few and hard to earn. Every count below already leaves out
 * refunds, free claims (for sales), the seller's own devices and accounts
 * that share a device with the seller, and reviews held back as a burst.
 */

/** A free notebook is "read" by a learner once they have studied in it this long, in seconds of the page open and in view. */
export const READ_QUALIFY_SECONDS = 10 * 60;
/** The most study time one progress call can add, so a tab left open does not count for hours at once. */
export const MAX_PROGRESS_SECONDS = 60;

/** More reviews than this on one listing within the window are held back: they do not count and are not shown. */
export const REVIEW_BURST = { max: 5, windowMs: 60 * 60 * 1000 } as const;

export type BadgeSlug = "top_seller" | "highly_rated" | "open_contributor" | "rising_star" | "top_contributor" | "verified_institution";

export type SellerStats = {
  /** Paid sales and rentals, counted. */
  sales: number;
  /** Learners who studied past READ_QUALIFY_SECONDS in this seller's free notebooks, counted. */
  freeReads: number;
  /** Counted reviews across all the seller's notebooks, and their average. */
  reviews: number;
  stars: number | null;
  /** Counted reviews of free notebooks only, and their average. */
  freeReviews: number;
  freeStars: number | null;
  /** Live free notebooks. */
  freeNotebooks: number;
  /** When the seller's first notebook went live. */
  firstLiveAt: number | null;
};

type Badge = { name: string; line: string; reserved?: boolean; earned: (s: SellerStats, now: number) => boolean };

const DAY_MS = 24 * 60 * 60 * 1000;
const atLeast = (stars: number | null, min: number) => stars !== null && stars >= min;

export const BADGES: Record<BadgeSlug, Badge> = {
  top_seller: {
    name: "Top seller",
    line: "Sold notes to at least 50 learners, with an average rating of 4 stars or more",
    earned: (s) => s.sales >= 50 && s.reviews >= 10 && atLeast(s.stars, 4),
  },
  highly_rated: {
    name: "Highly rated",
    line: "At least 20 reviews from real readers, averaging 4.6 stars or more",
    earned: (s) => s.reviews >= 20 && atLeast(s.stars, 4.6),
  },
  open_contributor: {
    name: "Open contributor",
    line: "Shared at least 2 free notebooks that 250 learners studied, rated 4.2 stars or more",
    earned: (s) => s.freeNotebooks >= 2 && s.freeReads >= 250 && s.freeReviews >= 10 && atLeast(s.freeStars, 4.2),
  },
  rising_star: {
    name: "Rising star",
    line: "In the first 90 days, 20 learners bought or studied these notes, rated 4.3 stars or more",
    earned: (s, now) => s.firstLiveAt !== null && now - s.firstLiveAt <= 90 * DAY_MS && s.sales + s.freeReads >= 20 && s.reviews >= 5 && atLeast(s.stars, 4.3),
  },
  top_contributor: {
    name: "Top contributor",
    line: "Free notebooks that 1,000 learners studied, rated 4.5 stars or more",
    earned: (s) => s.freeReads >= 1000 && s.freeReviews >= 25 && atLeast(s.freeStars, 4.5),
  },
  verified_institution: {
    name: "Verified by institution",
    line: "Notes confirmed by a school, college or university",
    // Reserved for later: no rule awards it yet.
    reserved: true,
    earned: () => false,
  },
};

export const BADGE_ORDER: readonly BadgeSlug[] = ["top_seller", "highly_rated", "open_contributor", "rising_star", "top_contributor", "verified_institution"];

/** The badges a seller has earned now, in display order. */
export function earnedBadges(s: SellerStats, now: number): BadgeSlug[] {
  return BADGE_ORDER.filter((slug) => BADGES[slug].reserved !== true && BADGES[slug].earned(s, now));
}

/** The image of a badge's share preview: public/og/badge-<slug with hyphens>.png (scripts/og-images.py). */
export function badgeImage(slug: BadgeSlug): string {
  return `badge-${slug.replace(/_/g, "-")}`;
}

export type RewardKind = "reads_100" | "top_contributor";

/**
 * Contributor rewards, tied to quality and not volume: free months of the
 * Standard plan (convex/plans/config.ts), each granted once per learner.
 */
export const REWARDS: Record<RewardKind, { months: number; earned: (s: SellerStats, badges: readonly BadgeSlug[]) => boolean }> = {
  // Free notebooks reach 100 reads with an average of 4 stars or more (from at least 5 reviews, so one friend's rating is not enough).
  reads_100: { months: 1, earned: (s) => s.freeReads >= 100 && s.freeReviews >= 5 && atLeast(s.freeStars, 4) },
  top_contributor: { months: 2, earned: (_s, badges) => badges.includes("top_contributor") },
};

export const REWARD_ORDER: readonly RewardKind[] = ["reads_100", "top_contributor"];
