import { expect, test, type Page } from "@playwright/test";
import { adultOnHome } from "./helpers";

/**
 * Home is one screen (docs/UI_RESCUE_PLAN.md section 3): at 1366 by 768 the
 * greeting, the composer, the study tiles and the next move card all end
 * above the bottom of the window, in Daylight and in Obsidian.
 */

const VIEW = { width: 1366, height: 768 };

async function bottoms(page: Page) {
  return page.evaluate(() => {
    const bottom = (sel: string) => {
      const el = document.querySelector(sel);
      return el === null ? Number.POSITIVE_INFINITY : el.getBoundingClientRect().bottom;
    };
    return {
      greeting: bottom(".home-head h1"),
      composer: bottom(".home .composer"),
      tiles: bottom("[data-testid='study-queue']"),
      nextMove: bottom("[data-testid='next-move']"),
    };
  });
}

test("Home fits one screen at 1366 by 768 in Daylight and Obsidian", async ({ page }, info) => {
  await page.setViewportSize(VIEW);
  await adultOnHome(page, info, "fold");
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((t) => localStorage.setItem("takudzidza-theme", t), theme);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.getByTestId("next-move")).toBeVisible();
    const b = await bottoms(page);
    for (const [part, y] of Object.entries(b)) expect(y, `${part} in ${theme}`).toBeLessThanOrEqual(VIEW.height);
  }
});
