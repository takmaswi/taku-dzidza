import { describe, expect, test } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { MARKET_OFF } from "../../convex/market/access";
import { DELETED_ACCOUNT, MONEY_ERRORS } from "../../convex/market/money";
import { CHECKOUT_ERRORS } from "../../convex/market/purchases";
import { examPaperFlag, freeChapterCount, pricingOf, sellerReceives, split } from "../../convex/market/rules";
import { SELLER_ERRORS } from "../../convex/market/sellers";
import { addConsent, makeLearner, makeT, settle, type Person, type T } from "./people";

/** Step 9: the notes marketplace with demo payments, behind MARKETPLACE_MODE (DECISIONS.md, Notes marketplace). */

const NOTES = "Photosynthesis\nGreen plants make glucose from carbon dioxide and water using light energy.\nChlorophyll in the chloroplasts absorbs the light.\nOxygen is released as a by product.";
const DESCRIPTION = "Clear notes on photosynthesis for Form 4, with worked examples.";
const DAY = 24 * 60 * 60 * 1000;

async function withEnv<R>(values: Record<string, string | undefined>, run: () => Promise<R>): Promise<R> {
  const before = Object.fromEntries(Object.keys(values).map((k) => [k, process.env[k]]));
  for (const [k, val] of Object.entries(values)) {
    if (val === undefined) delete process.env[k];
    else process.env[k] = val;
  }
  try {
    return await run();
  } finally {
    for (const [k, val] of Object.entries(before)) {
      if (val === undefined) delete process.env[k];
      else process.env[k] = val;
    }
  }
}

async function verify(t: T, p: Person): Promise<void> {
  await t.run(async (ctx) => await ctx.db.patch(p.userId, { emailVerificationTime: Date.now() }));
}

/** An adult seller with a notebook of notes made into a draft listing. */
async function draftListing(t: T, title = "Form 4 Biology notes", text = NOTES, prices: { buyCents?: number; rentCents?: { d7?: number; d30?: number; d90?: number } } = { buyCents: 500, rentCents: { d7: 100, d30: 250 } }) {
  const seller = await makeLearner(t, 30, "Chipo Dube");
  await seller.as.mutation(api.market.sellers.become, { realName: "Chipo Dube", payoutNumber: "077 123 4567", rights: true });
  const notebookId = await seller.as.mutation(api.notebooks.notebooks.create, { title: "My biology" });
  await seller.as.mutation(api.notebooks.sources.addText, { notebookId, title: "Leaf notes", text });
  await settle(t);
  const listingId = await seller.as.mutation(api.market.listings.create, { notebookId, title, subject: "Biology", level: "O Level", exam: "ZIMSEC O Level Biology", description: DESCRIPTION, previewCount: 1, ...prices });
  return { seller, notebookId, listingId };
}

/** The owner: on ADMIN_EMAILS, verified. The caller sets ADMIN_EMAILS. */
async function owner(t: T): Promise<Person> {
  const o = await makeLearner(t, 40, "Owner");
  await verify(t, o);
  return o;
}

/** A listing that is live: sent, then approved by the owner. */
async function liveListing(t: T, o: Person, title?: string, text?: string, prices?: Parameters<typeof draftListing>[3]) {
  const d = await draftListing(t, title, text, prices);
  expect(await d.seller.as.action(api.market.publish.submit, { listingId: d.listingId, rights: true })).toEqual({ ok: true });
  const approved = await o.as.action(api.market.publish.approve, { listingId: d.listingId });
  expect(approved.ok).toBe(true);
  return d;
}

async function buy(buyer: Person, listingId: Id<"listings">, kind: "buy" | "rent" = "buy", days?: number) {
  const checkoutId = await buyer.as.mutation(api.market.purchases.checkout, { listingId, kind, ...(days === undefined ? {} : { days }) });
  const paid = await buyer.as.mutation(api.market.purchases.pay, { checkoutId, method: "ecocash", succeed: true });
  if (!paid.ok) throw new Error(paid.message);
  return paid.notebookId;
}

describe("MARKETPLACE_MODE and TEACHER_MODE take off, admins or on", () => {
  test("off refuses everyone, admins lets only a verified ADMIN_EMAILS account in, on lets everyone in", async () => {
    const t = makeT();
    const learner = await makeLearner(t, 25);
    const admin = await makeLearner(t, 40);
    await withEnv({ ADMIN_EMAILS: admin.email, MARKETPLACE_MODE: undefined, TEACHER_MODE: "off" }, async () => {
      await expect(learner.as.query(api.market.listings.browse, {})).rejects.toThrow(MARKET_OFF);
      await expect(admin.as.query(api.market.listings.browse, {})).rejects.toThrow(MARKET_OFF);
      expect(await admin.as.query(api.flags.get, {})).toMatchObject({ teacher: false, market: false });
      await expect(learner.as.query(api.organisations.organisations.mine, {})).rejects.toThrow(/not on yet/);
    });
    await withEnv({ ADMIN_EMAILS: admin.email, MARKETPLACE_MODE: "admins", TEACHER_MODE: "admins" }, async () => {
      // An address on the list counts only once it is verified.
      await expect(admin.as.query(api.market.listings.browse, {})).rejects.toThrow(MARKET_OFF);
      await verify(t, admin);
      expect(await admin.as.query(api.market.listings.browse, {})).toMatchObject({ results: null });
      expect(await admin.as.query(api.flags.get, {})).toMatchObject({ teacher: true, market: true });
      await expect(learner.as.query(api.market.listings.browse, {})).rejects.toThrow(MARKET_OFF);
      expect(await learner.as.query(api.flags.get, {})).toMatchObject({ teacher: false, market: false });
      await expect(learner.as.query(api.organisations.organisations.mine, {})).rejects.toThrow(/not on yet/);
      expect(await admin.as.query(api.organisations.organisations.mine, {})).toBeDefined();
      // Signed out pages see the feature as off.
      expect(await t.query(api.flags.get, {})).toMatchObject({ teacher: false, market: false });
    });
    await withEnv({ MARKETPLACE_MODE: "on", TEACHER_MODE: "on" }, async () => {
      expect(await learner.as.query(api.market.listings.browse, {})).toMatchObject({ results: null });
      expect(await learner.as.query(api.flags.get, {})).toMatchObject({ teacher: true, market: true });
    });
  });
});

describe("becoming a seller and listing notes", () => {
  test("sellers give a real name and the rights tick; under 18s may sell too", async () => {
    const t = makeT();
    const teen = await makeLearner(t, 16);
    await addConsent(t, teen);
    expect(await teen.as.query(api.market.sellers.me, {})).toMatchObject({ canSell: true, minor: true, commissionPercent: 20, seller: null });
    await teen.as.mutation(api.market.sellers.become, { realName: "Tino Moyo", payoutNumber: "", rights: true });
    expect(await teen.as.query(api.market.sellers.me, {})).toMatchObject({ seller: { realName: "Tino Moyo", payoutNumber: "", payoutsAllowed: false } });
    const adult = await makeLearner(t, 22);
    await expect(adult.as.mutation(api.market.sellers.become, { realName: "Tino", payoutNumber: "0771234567", rights: true })).rejects.toThrow(SELLER_ERRORS.name);
    await expect(adult.as.mutation(api.market.sellers.become, { realName: "Tino Moyo", payoutNumber: "12", rights: true })).rejects.toThrow(SELLER_ERRORS.number);
    await expect(adult.as.mutation(api.market.sellers.become, { realName: "Tino Moyo", payoutNumber: "0771234567", rights: false })).rejects.toThrow(SELLER_ERRORS.rights);
    await adult.as.mutation(api.market.sellers.become, { realName: "Tino Moyo", payoutNumber: "077 123 4567", rights: true });
    expect(await adult.as.query(api.market.sellers.me, {})).toMatchObject({ canSell: true, seller: { realName: "Tino Moyo", payoutNumber: "+263771234567" } });
  });

  test("a listing waits for approval, is checked for under 18s then, and only then can be found", async () => {
    const t = makeT();
    const o = await owner(t);
    await withEnv({ ADMIN_EMAILS: o.email }, async () => {
      const { seller, notebookId, listingId } = await draftListing(t);
      const buyer = await makeLearner(t, 20);
      expect((await buyer.as.query(api.market.listings.browse, { text: "biology" })).results).toEqual([]);
      await expect(seller.as.action(api.market.publish.submit, { listingId, rights: false })).resolves.toMatchObject({ ok: false });
      expect(await seller.as.action(api.market.publish.submit, { listingId, rights: true })).toEqual({ ok: true });
      // Waiting: in the owner's queue, still not for sale.
      expect(await o.as.query(api.market.publish.queue, {})).toEqual([expect.objectContaining({ title: "Form 4 Biology notes", seller: "Chipo Dube", newVersion: false, flag: null })]);
      await expect(seller.as.query(api.market.publish.queue, {})).rejects.toThrow(/Only the owner/);
      expect((await buyer.as.query(api.market.listings.browse, { text: "biology" })).results).toEqual([]);
      // The seller's notebook stays while the listing does.
      await expect(seller.as.mutation(api.notebooks.notebooks.remove, { notebookId })).rejects.toThrow(/marketplace/);

      expect(await o.as.action(api.market.publish.approve, { listingId })).toEqual({ ok: true, adultsOnly: false });
      const listing = (await t.run(async (ctx) => await ctx.db.get(listingId)))!;
      expect(listing).toMatchObject({ status: "live", version: 1 });
      expect(listing.outputIds).toHaveLength(3);
      await t.run(async (ctx) => {
        const copy = (await ctx.db.get(listing.notebookId!))!;
        expect(copy.profileId).toBeUndefined();
        expect(copy.organisationId).toBeUndefined();
        for (const id of listing.outputIds) expect((await ctx.db.get(id))!.minorCheck).toBe("allowed");
      });
      expect(await o.as.query(api.market.publish.queue, {})).toEqual([]);
      const found = await buyer.as.query(api.market.listings.browse, { text: "zimsec biology" });
      expect(found.results).toEqual([expect.objectContaining({ title: "Form 4 Biology notes", author: "Chipo Dube", from: 100, buy: true, rent: true })]);
      expect((await buyer.as.query(api.market.listings.browse, { text: "chemistry" })).results).toEqual([]);
      expect((await buyer.as.query(api.market.listings.browse, { offer: "rent", maxCents: 100 })).results).toHaveLength(1);
      expect((await buyer.as.query(api.market.listings.browse, { maxCents: 50 })).results).toEqual([]);
      expect((await buyer.as.query(api.market.listings.browse, { minStars: 4 })).results).toEqual([]);
      const page = await buyer.as.query(api.market.listings.page, { listingId });
      expect(page).toMatchObject({ author: "Chipo Dube", paperLabel: "Written by Chipo Dube, not an exam board paper", buyCents: 500, rent: [{ days: 7, cents: 100 }, { days: 30, cents: 250 }], forSale: true, access: null, canReview: false });
      expect(page.previews).toEqual([expect.objectContaining({ title: "Leaf notes", page: 1 })]);
    });
  });

  test("a version that fails the under 18 checks is shown to adults only, and the seller is told", async () => {
    const t = makeT();
    const o = await owner(t);
    await withEnv({ ADMIN_EMAILS: o.email }, async () => {
      const { seller, listingId } = await draftListing(t, "Biology for grown ups");
      await seller.as.action(api.market.publish.submit, { listingId, rights: true });
      expect(await o.as.action(api.market.publish.approve, { listingId })).toEqual({ ok: true, adultsOnly: true });
      const mine = await seller.as.query(api.market.listings.mine, {});
      expect(mine.listings[0]).toMatchObject({ adultsOnly: true, note: expect.stringMatching(/^Shown to adults only, because this did not pass the check for learners under 18: Summary/) });
      const adult = await makeLearner(t, 20);
      expect((await adult.as.query(api.market.listings.browse, { text: "grown" })).results).toHaveLength(1);
      const teen = await makeLearner(t, 15);
      await addConsent(t, teen);
      expect((await teen.as.query(api.market.listings.browse, { text: "grown" })).results).toEqual([]);
      await expect(teen.as.mutation(api.market.purchases.checkout, { listingId, kind: "buy" })).rejects.toThrow(CHECKOUT_ERRORS.gone);
    });
  });

  test("notes naming an exam board with a mark scheme or a session are flagged; the owner can turn a version down", async () => {
    expect(examPaperFlag("ZIMSEC Biology marking scheme for paper 2")).toMatch(/ZIMSEC/);
    expect(examPaperFlag("Cambridge IGCSE Physics, May/June 2019")).toMatch(/session/);
    expect(examPaperFlag("ACCA TX past papers with answers")).toMatch(/past paper/);
    expect(examPaperFlag("My own ZIMSEC revision notes on cells")).toBeNull();
    expect(examPaperFlag("A mark scheme I wrote for my class")).toBeNull();
    const t = makeT();
    const o = await owner(t);
    await withEnv({ ADMIN_EMAILS: o.email }, async () => {
      const { seller, listingId } = await draftListing(t, "Form 4 Biology notes", `${NOTES}\nZIMSEC November 2023 question paper`);
      await seller.as.action(api.market.publish.submit, { listingId, rights: true });
      expect((await o.as.query(api.market.publish.queue, {}))[0].flag).toMatch(/ZIMSEC/);
      await expect(o.as.mutation(api.market.publish.reject, { listingId, reason: "no" })).rejects.toThrow(/Say why/);
      await o.as.mutation(api.market.publish.reject, { listingId, reason: "This looks like a ZIMSEC question paper." });
      expect((await seller.as.query(api.market.listings.mine, {})).listings[0]).toMatchObject({ status: "draft", waiting: false, note: "Not approved: This looks like a ZIMSEC question paper." });
      const listing = (await t.run(async (ctx) => await ctx.db.get(listingId)))!;
      expect(listing.pending).toBeUndefined();
      await t.run(async (ctx) => {
        expect(await ctx.db.query("outputs").collect()).toHaveLength(0);
      });
    });
  });
});

describe("buying, reading and renting", () => {
  test("a demo payment can fail; a paid one links the listing into the buyer's notebooks, split 80 and 20", async () => {
    const t = makeT();
    const o = await owner(t);
    await withEnv({ ADMIN_EMAILS: o.email }, async () => {
      const { seller, listingId } = await liveListing(t, o);
      await expect(seller.as.mutation(api.market.purchases.checkout, { listingId, kind: "buy" })).rejects.toThrow(CHECKOUT_ERRORS.own);
      const buyer = await makeLearner(t, 21, "Kuda Banda");
      await expect(buyer.as.mutation(api.market.purchases.checkout, { listingId, kind: "rent", days: 90 })).rejects.toThrow(CHECKOUT_ERRORS.option);
      const checkoutId = await buyer.as.mutation(api.market.purchases.checkout, { listingId, kind: "buy" });
      expect(await buyer.as.query(api.market.purchases.checkoutInfo, { checkoutId })).toMatchObject({ demo: true, amountCents: 500, methods: ["ecocash", "onemoney", "innbucks", "card"], status: "open" });
      expect(await buyer.as.mutation(api.market.purchases.pay, { checkoutId, method: "onemoney", succeed: false })).toEqual({ ok: false, message: expect.stringMatching(/No money was taken/) });
      await t.run(async (ctx) => {
        expect(await ctx.db.query("purchases").collect()).toEqual([]);
      });
      await expect(buyer.as.mutation(api.market.purchases.pay, { checkoutId, method: "onemoney", succeed: true })).rejects.toThrow(/finished/);

      const notebookId = await buy(buyer, listingId);
      await expect(buyer.as.mutation(api.market.purchases.checkout, { listingId, kind: "buy" })).rejects.toThrow(CHECKOUT_ERRORS.have);
      expect(split(500)).toEqual({ commissionCents: 100, sellerCents: 400 });
      await t.run(async (ctx) => {
        expect(await ctx.db.query("ledger").collect()).toEqual([expect.objectContaining({ amountCents: 500, commissionCents: 100, sellerCents: 400, provider: "demo", status: "paid" })]);
      });

      const nb = await buyer.as.query(api.notebooks.notebooks.get, { notebookId });
      expect(nb.bought).toMatchObject({ title: "Form 4 Biology notes", author: "Chipo Dube", access: "bought", endsAt: null, watermark: `Kuda Banda · ${buyer.email}` });
      expect(nb.sources).toEqual([expect.objectContaining({ title: "Leaf notes", fromPack: true })]);
      const tools = await buyer.as.query(api.study.tools.list, { notebookId });
      expect(tools.filter((x) => x.fromPack).map((x) => x.kind).sort()).toEqual(["cards", "quiz", "summary"]);
      // Review cards are the buyer's own.
      await t.run(async (ctx) => {
        expect((await ctx.db.query("cards").withIndex("by_notebook_due", (q) => q.eq("notebookId", notebookId)).collect()).length).toBeGreaterThan(0);
      });
      // In Ask Taku's notebook picker, marked Bought.
      expect(await buyer.as.query(api.chat.fromNotebooks.pickable, {})).toEqual(expect.arrayContaining([expect.objectContaining({ notebookId, kind: "bought" })]));
      expect((await buyer.as.query(api.market.purchases.mine, {}))[0]).toMatchObject({ title: "Form 4 Biology notes", kind: "buy", amountCents: 500, method: "ecocash", state: "active", notebookId, reference: expect.stringMatching(/^DEMO-/) });
      expect(await buyer.as.query(api.market.listings.page, { listingId })).toMatchObject({ access: { kind: "buy", endsAt: null }, notebookId, canReview: true });
      // A stranger cannot read the listing's pages.
      const stranger = await makeLearner(t, 30);
      const sourceId = nb.sources[0]._id;
      await expect(stranger.as.query(api.notebooks.sources.page, { sourceId, page: 1 })).rejects.toThrow();
      expect(await buyer.as.query(api.notebooks.sources.page, { sourceId, page: 1 })).toBeDefined();
    });
  });

  test("a rental reads until it ends, exactly, and can be renewed", async () => {
    const t = makeT();
    const o = await owner(t);
    await withEnv({ ADMIN_EMAILS: o.email }, async () => {
      const { listingId } = await liveListing(t, o);
      const teen = await makeLearner(t, 16, "Rufaro");
      await addConsent(t, teen);
      // Under 18s can buy and rent.
      const notebookId = await buy(teen, listingId, "rent", 7);
      const nb = await teen.as.query(api.notebooks.notebooks.get, { notebookId });
      expect(nb.bought).toMatchObject({ access: "rented" });
      expect(nb.bought!.endsAt! - Date.now()).toBeGreaterThan(7 * DAY - 60_000);
      await expect(teen.as.mutation(api.market.purchases.checkout, { listingId, kind: "rent", days: 7 })).rejects.toThrow(CHECKOUT_ERRORS.have);
      // The rental's end: reading stops at endsAt even before the scheduled step runs.
      const purchase = await t.run(async (ctx) => (await ctx.db.query("purchases").collect())[0]);
      await t.run(async (ctx) => await ctx.db.patch(purchase._id, { endsAt: Date.now() - 1 }));
      const ended = await teen.as.query(api.notebooks.notebooks.get, { notebookId });
      expect(ended.bought).toMatchObject({ access: "ended" });
      expect(ended.sources).toEqual([]);
      await t.mutation(internal.market.purchases.expire, { purchaseId: purchase._id });
      expect((await t.run(async (ctx) => await ctx.db.get(purchase._id)))!.status).toBe("ended");
      expect((await teen.as.query(api.market.purchases.mine, {}))[0].state).toBe("ended");
      // Renew: the same notebook reads again.
      expect(await buy(teen, listingId, "rent", 30)).toBe(notebookId);
      expect((await teen.as.query(api.notebooks.notebooks.get, { notebookId })).sources).toHaveLength(1);
    });
  });

  test("buyers review once; a report hides the listing from new buyers until the owner decides", async () => {
    const t = makeT();
    const o = await owner(t);
    await withEnv({ ADMIN_EMAILS: o.email }, async () => {
      const { listingId } = await liveListing(t, o);
      const buyer = await makeLearner(t, 21);
      const other = await makeLearner(t, 22);
      await expect(other.as.mutation(api.market.reports.review, { listingId, stars: 5, text: "Great" })).rejects.toThrow(/Only learners who bought/);
      const notebookId = await buy(buyer, listingId);
      await buyer.as.mutation(api.market.reports.review, { listingId, stars: 4, text: "Clear and short." });
      await expect(buyer.as.mutation(api.market.reports.review, { listingId, stars: 5, text: "Again" })).rejects.toThrow(/already/);
      expect(await other.as.query(api.market.listings.page, { listingId })).toMatchObject({ stars: 4, ratingCount: 1, reviews: [expect.objectContaining({ stars: 4, text: "Clear and short." })] });
      expect((await other.as.query(api.market.listings.browse, { minStars: 4 })).results).toHaveLength(1);

      await other.as.mutation(api.market.reports.report, { listingId, reason: "copyright", note: "Copied from my book." });
      // The reporter still sees the page, marked hidden, with no previews; nobody else new does.
      expect(await other.as.query(api.market.listings.page, { listingId })).toMatchObject({ hidden: true, forSale: false, previews: [] });
      const newcomer = await makeLearner(t, 26);
      await expect(newcomer.as.query(api.market.listings.page, { listingId })).rejects.toThrow(/not found/);
      expect((await other.as.query(api.market.listings.browse, { text: "biology" })).results).toEqual([]);
      await expect(other.as.mutation(api.market.purchases.checkout, { listingId, kind: "buy" })).rejects.toThrow(CHECKOUT_ERRORS.gone);
      // The buyer keeps reading while the owner decides.
      expect((await buyer.as.query(api.notebooks.notebooks.get, { notebookId })).sources).toHaveLength(1);
      expect(await o.as.query(api.market.reports.open, {})).toEqual([expect.objectContaining({ title: "Form 4 Biology notes", reports: [expect.objectContaining({ reason: "copyright", note: "Copied from my book." })] })]);
      await o.as.mutation(api.market.reports.decide, { listingId, decision: "restored" });
      expect((await other.as.query(api.market.listings.browse, { text: "biology" })).results).toHaveLength(1);
      await other.as.mutation(api.market.reports.report, { listingId, reason: "exam_paper", note: "" });
      await o.as.mutation(api.market.reports.decide, { listingId, decision: "removed" });
      // Removed: nobody reads it any more; the reports and decisions stay.
      expect((await buyer.as.query(api.notebooks.notebooks.get, { notebookId })).sources).toEqual([]);
      await t.run(async (ctx) => {
        expect((await ctx.db.query("reports").collect()).map((r) => r.decision)).toEqual(["restored", "removed"]);
      });
    });
  });
});

describe("money", () => {
  test("pending for 7 days then owed; the owner marks it paid, refunds within 7 days, and downloads the ledger", async () => {
    const t = makeT();
    const o = await owner(t);
    await withEnv({ ADMIN_EMAILS: o.email }, async () => {
      const { seller, listingId } = await liveListing(t, o);
      const buyer = await makeLearner(t, 21, "Kuda Banda");
      const second = await makeLearner(t, 23, "Nyasha");
      await buy(buyer, listingId);
      await buy(second, listingId, "rent", 7);
      expect(await seller.as.query(api.market.money.seller, {})).toMatchObject({ pendingCents: 480, owedCents: 0, paidCents: 0 });
      expect((await seller.as.query(api.market.money.seller, {}))!.sales).toHaveLength(2);

      // The rental is refunded: its access ends and the seller's pending share drops.
      const [rental] = await t.run(async (ctx) => (await ctx.db.query("purchases").collect()).filter((p) => p.kind === "rent"));
      expect((await o.as.query(api.market.money.refundable, {})).map((r) => r.purchaseId)).toContain(rental._id);
      await expect(seller.as.mutation(api.market.money.refund, { purchaseId: rental._id })).rejects.toThrow(/Only the owner/);
      await o.as.mutation(api.market.money.refund, { purchaseId: rental._id });
      expect(await seller.as.query(api.market.money.seller, {})).toMatchObject({ pendingCents: 400 });
      expect((await second.as.query(api.market.purchases.mine, {}))[0].state).toBe("refunded");

      // Eight days on: the sale is owed, and too old to refund.
      await t.run(async (ctx) => {
        for (const r of await ctx.db.query("ledger").collect()) await ctx.db.patch(r._id, { createdAt: r.createdAt - 8 * DAY });
        for (const p of await ctx.db.query("purchases").collect()) await ctx.db.patch(p._id, { createdAt: p.createdAt - 8 * DAY });
      });
      const [sale] = await t.run(async (ctx) => (await ctx.db.query("purchases").collect()).filter((p) => p.kind === "buy"));
      await expect(o.as.mutation(api.market.money.refund, { purchaseId: sale._id })).rejects.toThrow(MONEY_ERRORS.window);
      expect(await seller.as.query(api.market.money.seller, {})).toMatchObject({ pendingCents: 0, owedCents: 400 });
      const [row] = await o.as.query(api.market.money.owed, {});
      expect(row).toMatchObject({ name: "Chipo Dube", payoutNumber: "+263771234567", owedCents: 400 });
      await expect(o.as.mutation(api.market.money.markPaid, { sellerId: row.sellerId, amountCents: 500, paidOn: "2026-11-21", reference: "EC123" })).rejects.toThrow(MONEY_ERRORS.amount);
      await expect(o.as.mutation(api.market.money.markPaid, { sellerId: row.sellerId, amountCents: 400, paidOn: "21 Nov", reference: "EC123" })).rejects.toThrow(MONEY_ERRORS.date);
      await o.as.mutation(api.market.money.markPaid, { sellerId: row.sellerId, amountCents: 400, paidOn: "2026-11-21", reference: "EC123" });
      expect(await seller.as.query(api.market.money.seller, {})).toMatchObject({ owedCents: 0, paidCents: 400, payouts: [expect.objectContaining({ amountCents: 400, reference: "EC123" })] });

      const ledger = await o.as.query(api.market.money.ledger, {});
      expect(ledger.map((r) => [r.status, r.amountCents, r.sellerCents]).sort()).toEqual([["paid", 100, 80], ["paid", 500, 400], ["refund", -100, -80]].sort());
      expect(ledger.every((r) => r.provider === "demo" && r.listing === "Form 4 Biology notes" && r.seller === "Chipo Dube")).toBe(true);
    });
  });
});

describe("deleting accounts", () => {
  test("a buyer's ledger rows show a deleted account; a deleted seller's listing stops selling but buyers keep it", async () => {
    const t = makeT();
    const o = await owner(t);
    await withEnv({ ADMIN_EMAILS: o.email }, async () => {
      const { seller, listingId } = await liveListing(t, o);
      const buyer = await makeLearner(t, 21, "Kuda Banda");
      const keeper = await makeLearner(t, 24, "Tsitsi");
      await buy(buyer, listingId);
      const keeperNotebook = await buy(keeper, listingId);
      await buyer.as.mutation(api.market.reports.review, { listingId, stars: 5, text: "Good" });

      await buyer.as.mutation(api.accounts.deletion.deleteMyAccount, { confirmEmail: buyer.email });
      await settle(t);
      const rows = await o.as.query(api.market.money.ledger, {});
      expect(rows.map((r) => r.buyer).sort()).toEqual([DELETED_ACCOUNT, "Tsitsi"].sort());
      expect((await t.run(async (ctx) => await ctx.db.get(listingId)))!).toMatchObject({ ratingCount: 0, ratingSum: 0 });
      await t.run(async (ctx) => {
        expect(await ctx.db.query("reviews").collect()).toEqual([]);
      });

      await seller.as.mutation(api.accounts.deletion.deleteMyAccount, { confirmEmail: seller.email });
      await settle(t);
      const other = await makeLearner(t, 30);
      expect((await other.as.query(api.market.listings.browse, { text: "biology" })).results).toEqual([]);
      expect((await keeper.as.query(api.notebooks.notebooks.get, { notebookId: keeperNotebook })).sources).toHaveLength(1);
      // Money is still owed, so the owner page keeps the seller's payout details.
      expect((await o.as.query(api.market.money.owed, {}))[0]).toMatchObject({ name: "Chipo Dube", deleted: true });
    });
  });
});

async function profileIdOf(t: T, p: Person): Promise<Id<"profiles">> {
  return await t.run(async (ctx) => (await ctx.db.query("profiles").withIndex("by_user", (q) => q.eq("userId", p.userId)).unique())!._id);
}

describe("paid or free, free chapters and the seller's cut (28 November 2026)", () => {
  test("rules: what a seller receives, paid or free, and how many chapters can be free", () => {
    expect(sellerReceives(500)).toBe(400);
    expect(sellerReceives(299)).toBe(239);
    expect(pricingOf({ buyCents: 0 })).toBe("free");
    expect(pricingOf({ buyCents: 0, rentCents: { d7: 100 } })).toBe("paid");
    expect(pricingOf({ pricing: "free", buyCents: 0 })).toBe("free");
    expect(freeChapterCount({ pricing: "paid", buyCents: 500, freeChapters: 2 }, 5)).toBe(2);
    // At least one chapter always stays paid.
    expect(freeChapterCount({ pricing: "paid", buyCents: 500, freeChapters: 4 }, 3)).toBe(2);
    expect(freeChapterCount({ pricing: "free", buyCents: 0, freeChapters: 4 }, 3)).toBe(0);
  });

  test("a free listing costs nothing; a paid one needs prices above zero and a payout number", async () => {
    const t = makeT();
    await withEnv({ MARKETPLACE_MODE: "on" }, async () => {
      const seller = await makeLearner(t, 30, "Chipo Dube");
      await seller.as.mutation(api.market.sellers.become, { realName: "Chipo Dube", payoutNumber: "", rights: true });
      const notebookId = await seller.as.mutation(api.notebooks.notebooks.create, { title: "My biology" });
      await seller.as.mutation(api.notebooks.sources.addText, { notebookId, title: "Leaf notes", text: NOTES });
      await settle(t);
      const words = { title: "Free biology", subject: "Biology", level: "O Level", exam: "", description: DESCRIPTION, previewCount: 1 };
      const base = { notebookId, ...words };
      await expect(seller.as.mutation(api.market.listings.create, { ...base, pricing: "paid", buyCents: 500 })).rejects.toThrow(SELLER_ERRORS.numberForPaid);
      const id = await seller.as.mutation(api.market.listings.create, { ...base, pricing: "free", buyCents: 900 });
      const row = await t.run(async (ctx) => await ctx.db.get(id));
      expect(row).toMatchObject({ pricing: "free", buyCents: 0, freeChapters: 0 });
      expect(row?.rentCents).toBeUndefined();
      await seller.as.mutation(api.market.sellers.become, { realName: "Chipo Dube", payoutNumber: "077 123 4567", rights: true });
      await expect(seller.as.mutation(api.market.listings.edit, { listingId: id, ...words, pricing: "paid", buyCents: 0 })).rejects.toThrow(/above \$0/);
      await seller.as.mutation(api.market.listings.edit, { listingId: id, ...words, pricing: "paid", freeChapters: 1, buyCents: 500 });
      expect(await t.run(async (ctx) => await ctx.db.get(id))).toMatchObject({ pricing: "paid", freeChapters: 1, buyCents: 500 });
    });
  });

  test("an under 18 seller is owed money but is paid out only once their guardian allows it", async () => {
    const t = makeT();
    const o = await owner(t);
    await withEnv({ ADMIN_EMAILS: o.email, MARKETPLACE_MODE: "on", TEACHER_MODE: "on" }, async () => {
      const teen = await makeLearner(t, 16, "Tino");
      await addConsent(t, teen);
      await teen.as.mutation(api.market.sellers.become, { realName: "Tino Moyo", payoutNumber: "077 123 4567", rights: true });
      const sellerId = await t.run(async (ctx) => (await ctx.db.query("sellers").collect())[0]._id);
      await expect(o.as.mutation(api.market.money.markPaid, { sellerId, amountCents: 100, paidOn: "2026-11-28", reference: "EC1" })).rejects.toThrow(MONEY_ERRORS.guardian);
      // A guardian who did not give the consent cannot decide.
      const stranger = await makeLearner(t, 45, "Stranger");
      await expect(stranger.as.mutation(api.market.sellers.allowPayouts, { childProfileId: await profileIdOf(t, teen), allow: true })).rejects.toThrow(SELLER_ERRORS.guardian);
      // The guardian whose consent stands allows payouts.
      const mum = await makeLearner(t, 44, "Rudo");
      const mumId = await profileIdOf(t, mum);
      await t.run(async (ctx) => {
        const consent = (await ctx.db.query("consents").collect())[0];
        await ctx.db.patch(consent._id, { guardianProfileId: mumId });
      });
      await mum.as.mutation(api.market.sellers.allowPayouts, { childProfileId: await profileIdOf(t, teen), allow: true });
      expect(await teen.as.query(api.market.sellers.me, {})).toMatchObject({ seller: { payoutsAllowed: true } });
      // Now the only thing stopping a payout is the balance.
      await expect(o.as.mutation(api.market.money.markPaid, { sellerId, amountCents: 100, paidOn: "2026-11-28", reference: "EC1" })).rejects.toThrow(MONEY_ERRORS.amount);
    });
  });
});

describe("seller profiles and share links (28 November 2026)", () => {
  test("names: under 18s show first name and initial only, and handles are letters and digits", async () => {
    const { firstAndInitial, handleBase } = await import("../../convex/market/profiles");
    expect(firstAndInitial("Tinashe  Moyo")).toBe("Tinashe M");
    expect(firstAndInitial("Rudo")).toBe("Rudo");
    expect(handleBase("Chipo Dube")).toBe("chipodube");
    expect(handleBase("Al")).toBe("selleral");
  });

  test("a public profile and notebook open without an account and feed the share preview", async () => {
    const t = makeT();
    const o = await owner(t);
    await withEnv({ ADMIN_EMAILS: o.email, MARKETPLACE_MODE: "on" }, async () => {
      const { seller, listingId } = await liveListing(t, o);
      await seller.as.mutation(api.market.profiles.update, { displayName: "Chipo D", bio: "Biology notes from Harare.", subjects: ["Biology", "biology", "Chemistry"], institutions: ["UZ"] });
      const mine = await seller.as.query(api.market.profiles.mine, {});
      expect(mine).toMatchObject({ handle: "chipodube", publicName: "Chipo D", subjects: ["Biology", "Chemistry"], institutions: ["UZ"], minor: false });
      const p = await t.query(api.market.profiles.byHandle, { handle: "ChipoDube" });
      expect(p).toMatchObject({ name: "Chipo D", bio: "Biology notes from Harare.", institutions: ["UZ"], listings: [expect.objectContaining({ _id: listingId })] });
      const n = await t.query(api.market.profiles.listing, { listingId });
      expect(n).toMatchObject({ author: "Chipo D", handle: "chipodube", pricing: "paid" });
      expect(await t.query(api.market.profiles.listing, { listingId: "nonsense" })).toBeNull();
      const og = await t.query(internal.market.profiles.og, { path: `/notes/${listingId}` });
      expect(og).toMatchObject({ title: "Form 4 Biology notes by Chipo D", image: "notebook" });
      expect(await t.query(internal.market.profiles.og, { path: "/u/chipodube" })).toMatchObject({ title: "Chipo D on Takudzidza", image: "profile" });
      // Kept for adults only: never on a public page.
      await t.run(async (ctx) => await ctx.db.patch(listingId, { adultsOnly: true }));
      expect(await t.query(api.market.profiles.listing, { listingId })).toBeNull();
      expect((await t.query(api.market.profiles.byHandle, { handle: "chipodube" }))?.listings).toEqual([]);
    });
    // With the marketplace off nothing is public.
    await withEnv({ MARKETPLACE_MODE: "off" }, async () => {
      expect(await t.query(api.market.profiles.byHandle, { handle: "chipodube" })).toBeNull();
    });
  });

  test("an under 18 seller's profile shows first name and initial, and no school", async () => {
    const t = makeT();
    await withEnv({ MARKETPLACE_MODE: "on" }, async () => {
      const teen = await makeLearner(t, 16, "Tino");
      await addConsent(t, teen);
      await teen.as.mutation(api.market.sellers.become, { realName: "Tinashe Moyo", payoutNumber: "", rights: true });
      await teen.as.mutation(api.market.profiles.update, { displayName: "Tinashe Moyo the Great", bio: "Maths notes", subjects: ["Maths"], institutions: ["Prince Edward School"] });
      expect(await teen.as.query(api.market.profiles.mine, {})).toMatchObject({ handle: "tinashem", publicName: "Tinashe M", displayName: null, institutions: [], minor: true });
      expect(await t.query(api.market.profiles.byHandle, { handle: "tinashem" })).toMatchObject({ name: "Tinashe M", institutions: [] });
    });
  });
});

describe("reviews, badges, rewards and refund asks (28 November 2026)", () => {
  test("badge and reward rules are hard to meet and read from one config", async () => {
    const { earnedBadges, REWARDS } = await import("../../convex/market/badgeRules");
    const base = { sales: 0, freeReads: 0, reviews: 0, stars: null, freeReviews: 0, freeStars: null, freeNotebooks: 0, firstLiveAt: null };
    const now = Date.now();
    expect(earnedBadges(base, now)).toEqual([]);
    expect(earnedBadges({ ...base, sales: 60, reviews: 12, stars: 4.2 }, now)).toEqual(["top_seller"]);
    expect(earnedBadges({ ...base, sales: 60, reviews: 12, stars: 3.9 }, now)).toEqual([]);
    expect(earnedBadges({ ...base, reviews: 25, stars: 4.7, sales: 25, firstLiveAt: now - DAY }, now)).toEqual(["highly_rated", "rising_star"]);
    expect(earnedBadges({ ...base, freeNotebooks: 2, freeReads: 1200, freeReviews: 30, freeStars: 4.6, reviews: 30, stars: 4.6 }, now)).toEqual(["highly_rated", "open_contributor", "top_contributor"]);
    expect(REWARDS.reads_100.earned({ ...base, freeReads: 100, freeReviews: 5, freeStars: 4 }, [])).toBe(true);
    expect(REWARDS.reads_100.earned({ ...base, freeReads: 100, freeReviews: 2, freeStars: 5 }, [])).toBe(false);
  });

  test("free notebooks are reviewed only after real study; the seller never reviews their own", async () => {
    const t = makeT();
    const o = await owner(t);
    await withEnv({ ADMIN_EMAILS: o.email, MARKETPLACE_MODE: "on" }, async () => {
      const { seller, listingId } = await liveListing(t, o, undefined, undefined, { buyCents: 0 });
      const reader = await makeLearner(t, 21);
      const notebookId = await buy(reader, listingId);
      await expect(reader.as.mutation(api.market.reports.review, { listingId, stars: 5, text: "" })).rejects.toThrow(/Study these notes/);
      await expect(seller.as.mutation(api.market.reports.review, { listingId, stars: 5, text: "" })).rejects.toThrow(/your own notes/);
      // Ten minutes of study, reported the way the page does.
      await reader.as.mutation(api.market.reads.progress, { notebookId, seconds: 30, device: "readerdevice0000001" });
      await t.run(async (ctx) => {
        const row = (await ctx.db.query("listingReads").collect())[0];
        await ctx.db.patch(row._id, { activeSeconds: 599, lastAt: Date.now() - 60_000 });
      });
      await reader.as.mutation(api.market.reads.progress, { notebookId, seconds: 30, device: "readerdevice0000001" });
      await settle(t);
      await reader.as.mutation(api.market.reports.review, { listingId, stars: 4, text: "Clear", device: "readerdevice0000001" });
      expect(await t.run(async (ctx) => await ctx.db.get(listingId))).toMatchObject({ ratingSum: 4, ratingCount: 1 });
      expect((await t.run(async (ctx) => await ctx.db.query("readStats").collect())).map((r) => r.dim).sort()).toEqual(["course", "subject"]);
    });
  });

  test("a review from a device the seller used is held back, and a refund ask goes to the owner", async () => {
    const t = makeT();
    const o = await owner(t);
    await withEnv({ ADMIN_EMAILS: o.email, MARKETPLACE_MODE: "on" }, async () => {
      const { seller, listingId } = await liveListing(t, o);
      const sellerProfile = await profileIdOf(t, seller);
      await t.run(async (ctx) => await ctx.db.insert("devices", { profileId: sellerProfile, deviceHash: "shared", firstAt: Date.now(), lastAt: Date.now() }));
      const sock = await makeLearner(t, 25);
      await buy(sock, listingId);
      const sockProfile = await profileIdOf(t, sock);
      await t.run(async (ctx) => await ctx.db.insert("devices", { profileId: sockProfile, deviceHash: "shared", firstAt: Date.now(), lastAt: Date.now() }));
      await sock.as.mutation(api.market.reports.review, { listingId, stars: 5, text: "Best ever" });
      expect(await t.run(async (ctx) => await ctx.db.get(listingId))).toMatchObject({ ratingCount: 0 });
      expect((await sock.as.query(api.market.listings.page, { listingId })).reviews).toEqual([]);

      // An honest buyer says the notes do not match the preview.
      const buyer = await makeLearner(t, 30);
      await buy(buyer, listingId);
      expect((await buyer.as.query(api.market.listings.page, { listingId })).canAskRefund).toBe(true);
      await buyer.as.mutation(api.market.reports.report, { listingId, reason: "not_as_described", note: "Only two pages" });
      await expect(buyer.as.mutation(api.market.reports.report, { listingId, reason: "not_as_described", note: "" })).rejects.toThrow(/asked already/);
      // The listing stays up for others.
      expect(await t.run(async (ctx) => (await ctx.db.get(listingId))?.hiddenAt === undefined)).toBe(true);
      const [ask] = await o.as.query(api.market.reports.refundAsks, {});
      expect(ask).toMatchObject({ note: "Only two pages", amountCents: 500 });
      expect(await o.as.query(api.market.reports.open, {})).toEqual([]);
      await o.as.mutation(api.market.reports.decideRefund, { reportId: ask.reportId, refund: true });
      expect(await o.as.query(api.market.reports.refundAsks, {})).toEqual([]);
      expect((await buyer.as.query(api.market.purchases.mine, {}))[0].state).toBe("refunded");
    });
  });

  test("badges have their own share page, are taken back when unearned, and rewards are granted once", async () => {
    const t = makeT();
    const o = await owner(t);
    await withEnv({ ADMIN_EMAILS: o.email, MARKETPLACE_MODE: "on" }, async () => {
      const { listingId } = await liveListing(t, o, undefined, undefined, { buyCents: 0 });
      const sellerId = await t.run(async (ctx) => (await ctx.db.get(listingId))!.sellerId);
      // 120 readers who studied it, and 6 reviews averaging 4.5.
      await t.run(async (ctx) => {
        const now = Date.now();
        for (let i = 0; i < 120; i++) {
          const userId = await ctx.db.insert("users", { email: `r${i}@example.com` });
          const profileId = await ctx.db.insert("profiles", { userId, displayName: `R${i}`, birthYear: 1990, birthMonth: 1, styleChosen: true, accessibility: { dyslexia: false, largeText: false, readAloud: false, shortChunks: false, highContrast: false, reducedMotion: false }, answerMode: "answer", language: "en", consentState: "not_needed", createdAt: now });
          await ctx.db.insert("listingReads", { listingId, sellerId, profileId, activeSeconds: 700, lastAt: now, qualifiedAt: now, createdAt: now });
          if (i < 6) await ctx.db.insert("reviews", { listingId, profileId, stars: i % 2 === 0 ? 5 : 4, text: "", createdAt: now });
        }
      });
      await t.mutation(internal.market.badges.recompute, { sellerId });
      await t.mutation(internal.market.badges.recompute, { sellerId });
      const rewards = await t.run(async (ctx) => await ctx.db.query("rewards").collect());
      expect(rewards.map((r) => [r.kind, r.months])).toEqual([["reads_100", 1]]);
      // New, read by 120 learners at 4.5 stars: Rising star, and nothing harder.
      expect((await t.query(api.market.profiles.byHandle, { handle: "chipodube" }))?.badges.map((b) => b.slug)).toEqual(["rising_star"]);
      const award = await t.run(async (ctx) => await ctx.db.insert("badgeAwards", { sellerId, badge: "open_contributor", earnedAt: Date.now() }));
      expect(await t.query(api.market.badges.award, { awardId: award })).toMatchObject({ name: "Open contributor", holder: "Chipo Dube", handle: "chipodube" });
      expect(await t.query(internal.market.profiles.og, { path: `/badge/${award}` })).toMatchObject({ title: "Chipo Dube earned Open contributor on Takudzidza", image: "badge-open-contributor" });
      await t.mutation(internal.market.badges.recompute, { sellerId });
      expect(await t.query(api.market.badges.award, { awardId: award })).toBeNull();
    });
  });
});
