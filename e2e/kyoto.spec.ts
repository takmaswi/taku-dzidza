import { expect, test, type Page } from "@playwright/test";
import { adultOnHome } from "./helpers";

/**
 * Kyoto UI phase 2 (docs/KYOTO_UI_HANDOFF.md): the default Daylight look
 * and Obsidian on Home, Notebooks and Progress. The drawings meet the
 * page through mix-blend-mode (multiply on light, screen on dark) and never
 * sit inside a card; the rail and the phone dock float. Screenshots go to
 * test-results/kyoto for review.
 */

const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

async function shot(page: Page, name: string) {
  await page.waitForLoadState("load");
  await expect(page.locator(".app-main h1:visible").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // Let a theme crossfade finish; "disabled" then ends the draw in and stills the floating art.
  await page.waitForTimeout(500);
  await page.screenshot({ path: `test-results/kyoto/${name}.png`, fullPage: false, animations: "disabled" });
}

/** Every Kyoto drawing on the page: its blend mode, and whether any ancestor is a panel or card. */
async function artPlacement(page: Page) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLImageElement>("img.kyoto-art")).map((img) => ({
      src: img.currentSrc || img.src,
      blend: getComputedStyle(img).mixBlendMode,
      boxed: img.closest(".panel, .raised, .nb-card, .queue-tile") !== null,
      // An ancestor that forms a stacking context cuts the blend off from the page.
      isolatedBy: (() => {
        for (let el = img.parentElement; el !== null && el !== document.body; el = el.parentElement) {
          const s = getComputedStyle(el);
          const sc = s.isolation === "isolate" || s.opacity !== "1" || s.transform !== "none" || s.filter !== "none" || (s.position !== "static" && s.zIndex !== "auto");
          if (sc) return el.className;
        }
        return null;
      })(),
    })),
  );
}

test("Daylight and Obsidian: Home, Notebooks and Progress", async ({ page }, info) => {
  await page.setViewportSize(DESKTOP);
  await adultOnHome(page, info, "kyoto");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-surface", "clean");
  await expect(html).toHaveAttribute("data-theme", "light");

  // Home: the drawn learner beside the greeting, multiplied into the white page.
  const hero = page.locator(".home-sky img.kyoto-art");
  await expect(hero).toBeVisible();
  await expect(hero).toHaveAttribute("src", /hero-learner-light\.webp$/);
  const [h, g] = [await hero.boundingBox(), await page.locator(".home-head h1.home-title").boundingBox()];
  expect(h!.x, "to the right of the greeting").toBeGreaterThan(g!.x + g!.width - 2);
  await expect.poll(() => artPlacement(page)).toEqual([expect.objectContaining({ blend: "multiply", boxed: false, isolatedBy: null })]);
  // Every tile opens a page; the honey Today tile opens /today. With nothing set up the next move asks for the exam and topics.
  await expect(page.getByTestId("study-queue").getByRole("link")).toHaveCount(4);
  await expect(page.getByTestId("today-tile")).toHaveAttribute("href", "/today");
  await expect(page.getByTestId("next-move").getByText("Add your exam and topics so Taku can plan your days")).toBeVisible();
  await expect(page.getByTestId("next-move")).not.toContainText("flashcard");
  await expect(page.getByTestId("study-queue").getByRole("link", { name: "All notes: 0" })).toBeVisible();
  // The rail floats: rounded, inset from the window edge.
  const rail = page.locator("nav.rail");
  expect(parseFloat(await rail.evaluate((el) => getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThanOrEqual(20);
  expect((await rail.boundingBox())!.x).toBeGreaterThan(4);
  await shot(page, "home-light-desktop");

  await page.goto("/notebooks");
  await expect(page.locator(".nb-hero img.kyoto-art")).toBeVisible();
  await expect.poll(() => artPlacement(page)).toEqual([expect.objectContaining({ blend: "multiply", boxed: false, isolatedBy: null })]);
  await shot(page, "notebooks-light-desktop");

  await page.goto("/progress");
  await page.getByRole("button", { name: "Type or paste your topics" }).click();
  await page.getByLabel("Subject").fill("Physics");
  await page.getByLabel("Topics", { exact: true }).fill("Refraction\nLenses\nForces on a ramp");
  await page.getByRole("button", { name: "Add topics" }).click();
  await expect(page.getByText("3 topics added.")).toBeVisible();
  await page.getByLabel("Subject").fill("Biology");
  await page.getByLabel("Topics", { exact: true }).fill("Osmosis\nDiffusion");
  await page.getByRole("button", { name: "Add topics" }).click();
  await expect(page.getByText("2 topics added.")).toBeVisible();
  await page.getByRole("button", { name: "Mark Refraction as covered" }).click();
  await page.getByRole("button", { name: "Mark Lenses as covered" }).click();
  await page.getByRole("button", { name: "Mark Osmosis as covered" }).click();
  await expect(page.getByText("3 of 5 topics covered")).toBeVisible();
  // Covered by subject: two bars, Physics leads at 67 percent with the honey cap.
  const bars = page.locator(".subject-bars");
  await expect(bars.getByText("Physics: 67 percent covered, 2 of 3 topics")).toBeAttached();
  await expect(bars.locator(".sb-col.peak .sb-cap")).toHaveText("67%");
  // A weak topic that fits a lab gets the quiet pill, which comes back to Progress.
  await page.getByRole("button", { name: "More for Osmosis" }).click();
  await page.getByRole("menuitem", { name: "Mark as weak" }).click();
  const pill = page.locator(".weak-list").getByTestId("lab-pill");
  await expect(pill).toHaveAttribute("href", "/labs/osmosis-diffusion?from=%2Fprogress");
  await page.locator(".progress-overview").scrollIntoViewIfNeeded();
  await shot(page, "progress-light-desktop");
  await pill.click();
  await expect(page).toHaveURL(/\/labs\/osmosis-diffusion\?from=%2Fprogress$/);
  await page.getByTestId("lab-exit").click();
  await expect(page).toHaveURL(/\/progress$/);

  // Obsidian: the dark drawing screens into the carbon page.
  await page.getByRole("button", { name: "Switch to dark mode" }).first().click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  // Osmosis moved from covered to weak.
  await expect(page.getByText("2 of 5 topics covered")).toBeVisible();
  await page.locator(".progress-overview").scrollIntoViewIfNeeded();
  await shot(page, "progress-dark-desktop");
  await page.goto("/");
  await expect(hero).toHaveAttribute("src", /hero-learner-dark\.webp$/);
  await expect.poll(() => artPlacement(page)).toEqual([expect.objectContaining({ blend: "screen", boxed: false, isolatedBy: null })]);
  await shot(page, "home-dark-desktop");
  await page.goto("/notebooks");
  await expect(page.locator(".nb-hero img.kyoto-art")).toHaveAttribute("src", /doodle-notebooks-dark\.webp$/);
  await expect.poll(() => artPlacement(page)).toEqual([expect.objectContaining({ blend: "screen", boxed: false, isolatedBy: null })]);
  await shot(page, "notebooks-dark-desktop");

  // Phones: a floating pill dock, rounded and inset from the screen edges, still in the page flow.
  await page.setViewportSize(PHONE);
  await page.goto("/");
  const dock = page.locator("nav.tabbar");
  await expect(dock).toBeVisible();
  const d = (await dock.boundingBox())!;
  expect(d.x).toBeGreaterThan(4);
  expect(d.x + d.width).toBeLessThan(PHONE.width - 4);
  expect(parseFloat(await dock.evaluate((el) => getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThanOrEqual(20);
  await shot(page, "home-dark-phone");
  await page.getByRole("button", { name: "Switch to light mode" }).first().click();
  await shot(page, "home-light-phone");
  await page.goto("/progress");
  await expect(page.getByText("2 of 5 topics covered")).toBeVisible();
  await page.locator(".progress-overview").scrollIntoViewIfNeeded();
  await shot(page, "progress-light-phone");
  await page.goto("/notebooks");
  await shot(page, "notebooks-light-phone");
});
