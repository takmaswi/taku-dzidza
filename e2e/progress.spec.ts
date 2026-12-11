import { expect, test } from "@playwright/test";
import { adultOnHome } from "./helpers";

/**
 * Progress, full version (docs/prompts/progress-page.md): typed topics, a
 * tick, a weak topic and its Practise this link into Test me, and the Home
 * snapshot. No AI: Taku's drafts and the crash plan are unit tested.
 */
test("a learner types topics, ticks one, marks one weak and practises it", async ({ page }, info) => {
  await adultOnHome(page, info, "progress");
  // Today with nothing set up: one setup card into Progress.
  await page.goto("/today");
  await expect(page.getByTestId("today-setup")).toContainText("Add your exam and topics so Taku can plan your days");
  await page.getByRole("link", { name: "Set up on Progress" }).click();
  await expect(page).toHaveURL(/\/progress/);
  await expect(page.getByRole("heading", { name: "Progress", level: 1 })).toBeVisible();
  // Nothing set up: one card with two steps, and one small Beta tag in the header (docs/FIX_ROUND_2.md section 6).
  const setup = page.getByTestId("progress-setup");
  await expect(setup.getByRole("heading", { name: "Your exam date" })).toBeVisible();
  await expect(setup.getByRole("heading", { name: "Your topics" })).toBeVisible();
  await expect(page.locator(".app-main .panel")).toHaveCount(3);
  await expect(page.getByText("Beta", { exact: true })).toHaveCount(1);
  // At 1366 by 768: the two steps side by side and the whole setup card above the fold. The top bar does not repeat "Progress".
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 1366, height: 768 });
  const box = (await setup.boundingBox())!;
  expect(box.y + box.height, "setup above the fold").toBeLessThanOrEqual(768);
  const steps = setup.locator(".setup-step");
  const [first, second] = [(await steps.nth(0).boundingBox())!, (await steps.nth(1).boundingBox())!];
  expect(second.x, "step 2 beside step 1").toBeGreaterThanOrEqual(first.x + first.width);
  await expect(page.locator(".topbar-title")).toBeHidden();
  await page.setViewportSize(size);

  await page.getByRole("button", { name: "Type or paste your topics" }).click();
  await page.getByLabel("Subject").fill("Finance");
  await page.getByLabel("Topics", { exact: true }).fill("1. Present value\n- Risk and return\nCost of capital");
  await page.getByRole("button", { name: "Add topics" }).click();
  await expect(page.getByText("3 topics added.")).toBeVisible();
  await page.setViewportSize({ width: 1366, height: 768 });
  const [left, right] = [(await page.locator(".progress-col").nth(0).boundingBox())!, (await page.locator(".progress-col").nth(1).boundingBox())!];
  expect(right.x, "two columns once topics exist").toBeGreaterThanOrEqual(left.x + left.width);
  await page.setViewportSize(size);
  await expect(page.getByText("0 of 3 topics covered")).toBeVisible();

  await page.getByRole("button", { name: "Mark Present value as covered" }).click();
  await expect(page.getByText("1 of 3 topics covered")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark Present value as to do" })).toBeVisible();

  await page.getByRole("button", { name: "More for Risk and return" }).click();
  await page.getByRole("menuitem", { name: "Mark as weak" }).click();
  const weak = page.locator(".weak-list");
  await expect(weak.getByText("Risk and return")).toBeVisible();
  await expect(page.getByRole("link", { name: "Quiz me on my gaps" })).toBeVisible();

  await weak.getByRole("link", { name: "Practise this" }).click();
  await expect(page).toHaveURL(/\/chat\?mode=test/);
  await expect(page.locator("#chat-input")).toHaveValue("Test me on Risk and return, one question at a time.");

  // Home: the next move is the top of today's list, and the honey tile opens /today (src/pages/Today.tsx).
  await page.goto("/");
  const card = page.getByTestId("next-move");
  await expect(card.getByText("Start with Risk and return, your weakest topic")).toBeVisible();
  await expect(card.getByRole("link", { name: /Practise/ })).toBeVisible();
  await page.getByTestId("today-tile").click();
  await expect(page).toHaveURL(/\/today$/);
  const today = page.getByTestId("today-list");
  await expect(today.getByText("Risk and return")).toBeVisible();
  await expect(today.getByText("Weak spot")).toBeVisible();
  await expect(today.getByText("Present value")).toHaveCount(0);
});
