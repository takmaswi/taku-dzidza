/**
 * Plans, modes and limits (DECISIONS.md, 28 November 2026), in one place.
 * Payments are a demo: subscribing records a plan and takes no money.
 *
 * Learners see three modes, never model names: Fast, Smart and Deep study.
 * Each maps to a model through the Convex env (convex/ai/models.ts):
 *   MODEL_FAST  anthropic/claude-haiku-5.5
 *   MODEL_SMART anthropic/claude-sonnet-5.5
 *   MODEL_DEEP  anthropic/claude-opus-5.5
 *
 * Every limit below is what a learner may use. The spend caps are internal:
 * a learner never sees dollars or tokens, only the friendly messages at the
 * end of this file. Pure data and functions, so it is unit testable.
 */

export const DEPTHS = ["fast", "smart", "deep"] as const;
export type Depth = (typeof DEPTHS)[number];

export const PLAN_IDS = ["trial", "taster", "daypass", "weekly", "standard", "pro"] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export const PAID_PLANS = ["weekly", "standard", "pro"] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];
/** Small plans only an access code gives (convex/plans/codes.ts): never on sale, never on the plan cards. */
export const CODE_ONLY_PLANS = ["taster", "daypass"] as const;
/** Every plan an access code can give, smallest first. */
export const CODE_PLANS = [...CODE_ONLY_PLANS, ...PAID_PLANS] as const;
export type CodePlan = (typeof CODE_PLANS)[number];

/** What a plan counts. fast, smart and deep are questions; tools are study tools made; pages are pages read into notebooks. */
export const METERS = ["fast", "smart", "deep", "tools", "pages", "audio", "notebooks"] as const;
export type Meter = (typeof METERS)[number];
export type Limits = Record<Meter, number>;

export type PlanConfig = {
  name: string;
  /** US cents per period. 0 for the trial. */
  priceCents: number;
  /** Days in one period. */
  days: number;
  /** Most of each meter in one period. */
  period: Limits;
  /** Most fast questions and study tools in one UTC day: generous, so a normal day never meets them. */
  daily: { fast: number; tools: number };
  /** Internal AI spend caps in US dollars, per period and per UTC day. Never shown. */
  spendUsd: { period: number; daily: number };
};

const UNLIMITED_NOTEBOOKS = 1000;

export const PLANS: Record<PlanId, PlanConfig> = {
  // 14 days or until used, whichever comes first.
  trial: {
    name: "Trial",
    priceCents: 0,
    days: 14,
    period: { fast: 50, smart: 0, deep: 0, tools: 3, pages: 20, audio: 0, notebooks: 1 },
    daily: { fast: 50, tools: 3 },
    spendUsd: { period: 0.05, daily: 0.05 },
  },
  // Access codes only: a few questions to try Taku properly, then it ends.
  taster: {
    name: "Taster",
    priceCents: 0,
    days: 3,
    period: { fast: 10, smart: 2, deep: 0, tools: 2, pages: 10, audio: 0, notebooks: 1 },
    daily: { fast: 10, tools: 2 },
    spendUsd: { period: 0.06, daily: 0.06 },
  },
  daypass: {
    name: "Day pass",
    priceCents: 0,
    days: 1,
    period: { fast: 30, smart: 5, deep: 0, tools: 5, pages: 20, audio: 0, notebooks: 2 },
    daily: { fast: 30, tools: 5 },
    spendUsd: { period: 0.15, daily: 0.15 },
  },
  weekly: {
    name: "Weekly",
    priceCents: 300,
    days: 7,
    period: { fast: 2100, smart: 15, deep: 0, tools: 140, pages: 300, audio: 0, notebooks: UNLIMITED_NOTEBOOKS },
    daily: { fast: 300, tools: 20 },
    spendUsd: { period: 0.9, daily: 0.3 },
  },
  standard: {
    name: "Standard",
    priceCents: 1000,
    days: 30,
    period: { fast: 9000, smart: 100, deep: 0, tools: 900, pages: 300, audio: 10, notebooks: UNLIMITED_NOTEBOOKS },
    daily: { fast: 300, tools: 30 },
    spendUsd: { period: 3, daily: 0.6 },
  },
  pro: {
    name: "Pro",
    priceCents: 2000,
    days: 30,
    period: { fast: 15000, smart: 600, deep: 20, tools: 1800, pages: 1000, audio: 60, notebooks: UNLIMITED_NOTEBOOKS },
    daily: { fast: 500, tools: 60 },
    spendUsd: { period: 9, daily: 1.5 },
  },
};

/** The free try before signing up (the /try page): Fast only, held per device and per network. */
export const GUEST = {
  fast: 3,
  /** Guest questions from one network in a UTC day, for a school or a shared phone line. */
  perNetworkDaily: 30,
  /** All guests together, US dollars per UTC day. Never shown. */
  spendDailyUsd: 0.5,
} as const;

/** The longest question, in characters, on every plan and for guests. Longer is cut in the box and refused on the server. */
export const QUESTION_MAX_CHARS = 6000;

/** Throwaway email domains that never get a trial. Not complete: it stops the common ones. */
export const DISPOSABLE_DOMAINS: readonly string[] = [
  "10minutemail.com", "10minutemail.net", "20minutemail.com", "33mail.com", "anonaddy.me", "burnermail.io",
  "byom.de", "discard.email", "dispostable.com", "dropmail.me", "emailondeck.com", "fakeinbox.com",
  "fakemail.net", "getairmail.com", "getnada.com", "guerrillamail.biz", "guerrillamail.com", "guerrillamail.de",
  "guerrillamail.net", "guerrillamail.org", "guerrillamailblock.com", "harakirimail.com", "inboxbear.com",
  "jetable.org", "mail.tm", "mail7.io", "maildrop.cc", "mailinator.com", "mailinator.net", "mailnesia.com",
  "mailpoof.com", "mintemail.com", "moakt.com", "mohmal.com", "mytemp.email", "nada.email", "sharklasers.com",
  "spam4.me", "spamgourmet.com", "temp-mail.io", "temp-mail.org", "tempail.com", "tempmail.com", "tempmail.dev",
  "tempmail.net", "tempmailo.com", "tempr.email", "throwawaymail.com", "trashmail.com", "trashmail.de",
  "yopmail.com", "yopmail.fr", "yopmail.net",
];

export function emailDomain(email: string): string {
  return email.trim().toLowerCase().split("@")[1] ?? "";
}

/** True for a throwaway domain, including its subdomains. */
export function isDisposable(email: string): boolean {
  const domain = emailDomain(email);
  return domain === "" || DISPOSABLE_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
}

/**
 * One mailbox, however it is written, for one trial per email: lower case,
 * anything after a plus taken off, and for Gmail the dots too (Gmail ignores
 * both, so a.b+1@gmail.com and ab@gmail.com reach the same person).
 */
export function mailboxOf(email: string): string {
  const [rawLocal = "", rawDomain = ""] = email.trim().toLowerCase().split("@");
  const domain = rawDomain === "googlemail.com" ? "gmail.com" : rawDomain;
  const plain = rawLocal.split("+")[0] ?? "";
  return `${domain === "gmail.com" ? plain.replace(/\./g, "") : plain}@${domain}`;
}

/** The meter a question in this mode uses. */
export function meterOf(depth: Depth): Meter {
  return depth;
}

/** Whether a plan includes a mode at all. */
export function planHasDepth(plan: PlanId, depth: Depth): boolean {
  return PLANS[plan].period[meterOf(depth)] > 0;
}

/** The most a learner on this plan has of one meter today and this period. */
export function limitsFor(plan: PlanId, meter: Meter): { period: number; daily: number | null } {
  const p = PLANS[plan];
  const daily = meter === "fast" ? p.daily.fast : meter === "tools" ? p.daily.tools : null;
  return { period: p.period[meter], daily };
}

export type Refusal = "no_plan" | "trial_used" | "trial_over" | "plan_over" | "not_in_plan" | "period_limit" | "daily_limit" | "spend_period";

/**
 * The friendly words for each refusal, by meter where it matters. No dollars,
 * no tokens, no model names. "See plans" is a link the app adds beside them.
 */
export const PLAN_MESSAGES = {
  no_plan: "Your trial is not active on this account. Pick a plan to keep studying with Taku.",
  trial_used: "This email or device has already had a trial. Pick a plan to keep studying with Taku.",
  trial_over: "Your trial has ended. Pick a plan to keep studying with Taku. Your notebooks and notes stay as they are.",
  plan_over: "Your plan has ended. Pick a plan to keep studying with Taku. Your notebooks and notes stay as they are.",
  not_in_plan: {
    smart: "Smart is on the Weekly, Standard and Pro plans. Switch to Fast, or see plans.",
    deep: "Deep study is on the Pro plan. Switch to Fast or Smart, or see plans.",
    audio: "Audio summaries are on the Standard and Pro plans.",
    other: "That is not on your plan. See plans for what each one includes.",
  },
  period_limit: {
    fast: "You have used the Fast questions on your plan. See plans to keep going.",
    smart: "You have used this period's Smart questions. Switch to Fast, or see plans for more.",
    deep: "You have used this period's Deep study questions. Switch to Smart or Fast, or see plans for more.",
    tools: "You have made all the study tools on your plan. See plans to make more.",
    pages: "Your notebooks are full for this plan's pages. See plans to add more.",
    audio: "You have used this period's audio summaries.",
    notebooks: "Your trial includes one notebook. See plans to make more.",
  },
  daily_limit: {
    fast: "You have asked a lot today. Take a break, and Taku will be ready again tomorrow.",
    tools: "You have made a lot of study tools today. Study the ones you have, and make more tomorrow.",
  },
  spend_period: "You have used most of what your plan includes this period. See plans to keep going.",
} as const;

export function refusalMessage(reason: Refusal, meter: Meter): string {
  const m = PLAN_MESSAGES[reason];
  if (typeof m === "string") return m;
  if (reason === "not_in_plan") {
    const n = PLAN_MESSAGES.not_in_plan;
    return meter === "smart" || meter === "deep" || meter === "audio" ? n[meter] : n.other;
  }
  if (reason === "daily_limit") return meter === "tools" ? PLAN_MESSAGES.daily_limit.tools : PLAN_MESSAGES.daily_limit.fast;
  return PLAN_MESSAGES.period_limit[meter];
}

/** The plan that includes a mode, cheapest first, for the Upgrade screen's hint. */
export function cheapestWith(depth: Depth): PaidPlan {
  return PAID_PLANS.find((p) => planHasDepth(p, depth)) ?? "pro";
}

export const DAY_MS = 24 * 60 * 60 * 1000;
