import { expect, test, type Page } from "@playwright/test";
import { adultOnHome } from "./helpers";

/**
 * docs/FIX_ROUND_2.md section 9: no cream flash before the learner's look.
 * The look script in index.html puts the saved look on <html> before the
 * first paint, so with the app's own script held back the page already
 * paints in Obsidian, the same colour it has once the app is up.
 */

type Boot = { theme?: string; surface?: string; shell?: string; boot?: string; background: string; page: string };

const state = (page: Page) =>
  page.evaluate((): Boot => {
    const d = document.documentElement.dataset;
    const behind = getComputedStyle(document.body, "::before");
    return { theme: d.theme, surface: d.surface, shell: d.shell, boot: d.boot, background: getComputedStyle(document.body).backgroundColor, page: `${behind.backgroundColor} ${behind.backgroundImage}` };
  });

/** Opens a page with the app script held back, and returns <html> as it is before the app runs. */
async function beforeTheApp(page: Page, path: string): Promise<Boot> {
  return await holding(page, "**/src/main.tsx*", path, () => page.waitForFunction(() => document.getElementById("root") !== null));
}

/** Opens a page with one module held back until `ready` has run, and returns the state then. */
async function holding(page: Page, module: string, path: string, ready: () => Promise<unknown>): Promise<Boot> {
  let release = () => undefined as void;
  const held = new Promise<void>((resolve) => (release = resolve));
  // Once released the route lets the module through, now and on later visits.
  await page.route(module, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(path, { waitUntil: "commit" });
  await ready();
  const now = await state(page);
  release();
  return now;
}

test("a signed in page paints in the saved look before the app loads, and a public page drops the app mark", async ({ page }, info) => {
  await adultOnHome(page, info, "e2e-boot", "Rudo");
  await page.evaluate(() => {
    localStorage.setItem("takudzidza-theme", "dark");
    localStorage.setItem("takudzidza-surface", "clean");
  });

  // Before the app script runs, <html> already carries the saved look and the app mark.
  const first = await beforeTheApp(page, "/progress");
  expect(first).toMatchObject({ theme: "dark", surface: "clean", shell: "app", boot: "app" });
  await expect(page.locator(".app-main h1:visible").first()).toBeVisible();

  // The loading screen (the page's code held back) paints in the same Obsidian colour as the page after it.
  const loading = await holding(page, "**/src/pages/Today.tsx*", "/today", () => page.locator(".app-loading:visible").first().waitFor());
  expect(loading).toMatchObject({ theme: "dark", shell: "app", boot: "app" });
  await expect(page.locator(".app-main h1:visible").first()).toBeVisible();
  const after = await state(page);
  expect(after).toMatchObject({ theme: "dark", surface: "clean", shell: "app" });
  expect(after.boot).toBeUndefined();
  expect(loading.background).toBe(after.background);
  expect(loading.page).toBe(after.page);

  // A public page signed in: the app mark comes off once it shows.
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "Privacy notice", level: 1 })).toBeVisible();
  expect(await state(page)).toMatchObject({ shell: undefined, boot: undefined });
});

test("a signed out visit keeps the public look while it loads", async ({ page }) => {
  const before = await beforeTheApp(page, "/signin");
  expect(before.shell).toBeUndefined();
  expect(before.theme).toBe("light");
  await expect(page.getByLabel("Email")).toBeVisible();
});
