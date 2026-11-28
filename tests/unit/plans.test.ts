import { afterEach, describe, expect, test } from "vitest";
import { modelChain, seedPrice, UNKNOWN_MODEL_PER_MILLION } from "../../convex/ai/models";
import { cheapestWith, isDisposable, mailboxOf, PAID_PLANS, PLAN_MESSAGES, planHasDepth, PLANS, refusalMessage } from "../../convex/plans/config";
import { guestPolicy, guestReady } from "../../worker/guest";

describe("plan config", () => {
  test("the plans hold the numbers the spec sets", () => {
    expect(PLANS.trial.period).toMatchObject({ fast: 50, notebooks: 1, pages: 20, tools: 3, smart: 0, deep: 0 });
    expect(PLANS.trial.days).toBe(14);
    expect([PLANS.weekly.priceCents, PLANS.standard.priceCents, PLANS.pro.priceCents]).toEqual([300, 1000, 2000]);
    expect([PLANS.weekly.period.smart, PLANS.standard.period.smart, PLANS.pro.period.smart, PLANS.pro.period.deep]).toEqual([15, 100, 600, 20]);
    expect([PLANS.weekly.period.pages, PLANS.standard.period.pages, PLANS.pro.period.pages]).toEqual([300, 300, 1000]);
    expect([PLANS.trial.spendUsd.period, PLANS.weekly.spendUsd.period, PLANS.standard.spendUsd.period, PLANS.pro.spendUsd.period]).toEqual([0.05, 0.9, 3, 9]);
    for (const p of PAID_PLANS) expect(PLANS[p].daily.fast).toBeGreaterThan(0);
  });

  test("modes by plan", () => {
    expect(planHasDepth("trial", "smart")).toBe(false);
    expect(planHasDepth("weekly", "smart")).toBe(true);
    expect(planHasDepth("standard", "deep")).toBe(false);
    expect(planHasDepth("pro", "deep")).toBe(true);
    expect(cheapestWith("smart")).toBe("weekly");
    expect(cheapestWith("deep")).toBe("pro");
  });

  test("one mailbox however it is written", () => {
    expect(mailboxOf("Tendai.Moyo+notes@Gmail.com")).toBe("tendaimoyo@gmail.com");
    expect(mailboxOf("tendai.moyo@googlemail.com")).toBe("tendaimoyo@gmail.com");
    expect(mailboxOf("tendai.moyo+x@uz.ac.zw")).toBe("tendai.moyo@uz.ac.zw");
  });

  test("throwaway domains, and their subdomains", () => {
    expect(isDisposable("a@mailinator.com")).toBe(true);
    expect(isDisposable("a@x.yopmail.com")).toBe(true);
    expect(isDisposable("a@gmail.com")).toBe(false);
    expect(isDisposable("nobody")).toBe(true);
  });

  test("messages are friendly: no money, tokens, models or dashes", () => {
    const all = [refusalMessage("not_in_plan", "smart"), refusalMessage("period_limit", "pages"), refusalMessage("daily_limit", "tools"), PLAN_MESSAGES.spend_period, PLAN_MESSAGES.trial_over];
    for (const m of all) expect(m).not.toMatch(/\$|token|usd|haiku|sonnet|opus|claude|[–—-]/i);
  });
});

describe("model tiers", () => {
  const saved = { ...process.env };
  afterEach(() => {
    for (const k of ["MODEL_FAST", "MODEL_SMART", "MODEL_DEEP", "MODEL_MAIN"]) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  test("Fast, Smart and Deep study map through the env, with defaults", () => {
    for (const k of ["MODEL_FAST", "MODEL_SMART", "MODEL_DEEP", "MODEL_MAIN"]) delete process.env[k];
    expect(modelChain("fast")).toEqual(["anthropic/claude-haiku-5.5"]);
    expect(modelChain("smart")).toEqual(["anthropic/claude-sonnet-5.5"]);
    expect(modelChain("deep")).toEqual(["anthropic/claude-opus-5.5"]);
    process.env.MODEL_FAST = "x/fast";
    expect(modelChain("main")).toEqual(["x/fast"]);
    process.env.MODEL_MAIN = "x/main";
    expect(modelChain("main")).toEqual(["x/main"]);
  });

  test("Smart and Deep study have seed prices, so they are not priced as unknown", () => {
    expect(seedPrice("anthropic/claude-sonnet-5.5").completionUsdPerToken).toBeCloseTo(10 / 1e6);
    expect(seedPrice("anthropic/claude-opus-5.5").completionUsdPerToken).toBeCloseTo(20 / 1e6);
    expect(seedPrice("nobody/knows").completionUsdPerToken).toBeCloseTo(UNKNOWN_MODEL_PER_MILLION.completion / 1e6);
  });
});

describe("guest try page", () => {
  test("only /try may load Turnstile", () => {
    const policy = guestPolicy();
    expect(policy).toContain("script-src 'self' https://challenges.cloudflare.com");
    expect(policy).toContain("frame-src https://challenges.cloudflare.com");
    expect(policy).toContain("frame-ancestors 'none'");
  });

  test("stays shut without its keys", () => {
    expect(guestReady({ CONVEX_SITE_URL: "https://x.convex.site" })).toBe(false);
    expect(guestReady({ CONVEX_SITE_URL: "https://x.convex.site", TURNSTILE_SECRET_KEY: "s", GUEST_PROXY_SECRET: "p" })).toBe(true);
  });
});
