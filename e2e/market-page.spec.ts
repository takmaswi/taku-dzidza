import { expect, test } from "@playwright/test";
import { adultOnHome } from "./helpers";

/**
 * docs/FIX_ROUND_2.md section 7: the marketplace tab opens with a pitch to
 * sell (facts from convex/market/rules.ts) and its main button, then search.
 * A search with no notes invites the learner to be the first seller, and the
 * questions about selling sit behind one small button at the bottom.
 */
test("the marketplace pitches selling, invites a first seller and keeps the questions in a sheet", async ({ page }, info) => {
  await adultOnHome(page, info, "e2e-market-page", "Rudo");
  await page.goto("/market");
  await expect(page.getByRole("heading", { name: "Marketplace", level: 1 })).toBeVisible();

  // The pitch, with what a seller keeps, and the primary button to sell.
  const pitch = page.getByRole("region", { name: "Your notes can earn for you" });
  await expect(pitch).toContainText("You keep 80 percent of every sale and rental");
  await expect(pitch.getByRole("link", { name: "Sell your notes" })).toHaveAttribute("href", "/market/sell");

  // Search is on the first screen, under the pitch.
  const search = page.getByLabel("Search by subject, exam or level");
  await expect(search).toBeInViewport();
  await expect(search).toHaveAttribute("placeholder", "Search notes");

  // The questions are not on the main view; one button opens them in a sheet.
  await expect(page.getByText("How much does Takudzidza keep?")).toHaveCount(0);
  await page.getByRole("button", { name: "Questions about selling" }).click();
  const faq = page.getByTestId("market-faq");
  await expect(faq).toContainText("How much does Takudzidza keep?");
  await faq.getByRole("button", { name: "Done" }).click();
  await expect(faq).toHaveCount(0);

  // A subject nobody sells yet: an invitation with a button, not plain text.
  await search.fill("Astronomyzq");
  await search.press("Enter");
  const first = page.getByTestId("market-first");
  await expect(first.getByRole("heading", { name: "Be the first to sell Astronomyzq notes" })).toBeVisible();
  await first.getByRole("link", { name: "Sell your notes" }).click();
  await expect(page).toHaveURL(/\/market\/sell$/);
});
