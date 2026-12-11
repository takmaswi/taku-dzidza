import { expect, test, type Page } from "@playwright/test";
import { adultOnHome, newNotebook } from "./helpers";

/**
 * People stand on the page as cutouts and scenes melt into it. No photo sits
 * in an arch, a circle or a clipped box: neither the image nor anything around
 * it may round or clip it.
 */

async function framedImages(page: Page): Promise<string[]> {
  await page.waitForLoadState("load");
  return page.evaluate(() => {
    const framed: string[] = [];
    for (const img of Array.from(document.querySelectorAll("img"))) {
      const box = img.getBoundingClientRect();
      if (box.width < 40 || box.height < 40) continue;
      for (let el: Element | null = img; el !== null && el !== document.body; el = el.parentElement) {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const radius = Math.max(...[s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomLeftRadius, s.borderBottomRightRadius].map((v) => (v.endsWith("%") ? (parseFloat(v) / 100) * Math.min(r.width, r.height) : parseFloat(v) || 0)));
        const clips = el === img || s.overflow !== "visible" || s.overflowX !== "visible";
        const rounded = clips && radius >= 0.2 * Math.min(r.width, r.height);
        const clipped = s.clipPath !== "none" && /circle|ellipse|round|path/.test(s.clipPath);
        // Only a frame if the image fills most of the shape, so a rounded card with a small picture inside does not count.
        const fills = box.width * box.height >= 0.5 * r.width * r.height;
        if ((rounded || clipped) && fills) {
          framed.push(`${img.currentSrc || img.src} inside ${el.tagName.toLowerCase()}.${(el.getAttribute("class") ?? "").replace(/\s+/g, ".")}`);
          break;
        }
      }
    }
    return framed;
  });
}

test("no image sits inside an arch, a circle or a box frame", async ({ page }, info) => {
  await page.goto("/");
  await page.locator("a, button", { hasText: "Start studying" }).first().waitFor();
  for (let y = 0; y < 8; y++) await page.mouse.wheel(0, 900);
  expect(await framedImages(page)).toEqual([]);

  await page.goto("/signin");
  expect(await framedImages(page)).toEqual([]);

  await adultOnHome(page, info, "frames");
  expect(await framedImages(page)).toEqual([]);

  await page.goto("/chat");
  await expect(page.getByRole("heading", { name: "Ask anything you are studying" })).toBeVisible();
  expect(await framedImages(page)).toEqual([]);

  await page.goto("/");
  await newNotebook(page, "Biology");
  await expect(page.getByRole("heading", { name: "Give Taku something to study from" })).toBeVisible();
  expect(await framedImages(page)).toEqual([]);
});

/** The Paper look (data-surface="textured"), where the warm design's rules below still hold. Kyoto is the default; see e2e/kyoto.spec.ts. */
async function usePaperLook(page: Page) {
  await page.addInitScript(() => localStorage.setItem("takudzidza-surface", "textured"));
}

/**
 * People belong to Landing, SignIn and Setup. In the Paper and Linen looks the
 * art inside the signed in app is objects (src/components/ObjectArt.tsx). The
 * Kyoto looks add the drawn learner from docs/KYOTO_UI_HANDOFF.md on Home
 * (e2e/kyoto.spec.ts), but never photo cutouts or scenes.
 */
async function peopleInApp(page: Page): Promise<string[]> {
  await page.waitForLoadState("load");
  return page.evaluate(() =>
    Array.from(document.querySelectorAll(".app .cutout, .app img.scene, .focus .cutout, .focus img.scene, .app img[src*='/art/cutouts/'], .app img[src*='/art/scenes/']")).map((el) =>
      el instanceof HTMLImageElement ? el.src : (el.querySelector("img")?.src ?? el.className),
    ),
  );
}

test("no person is drawn anywhere in the signed in app in the Paper look", async ({ page }, info) => {
  await usePaperLook(page);
  await adultOnHome(page, info, "people");
  await expect(page.locator(".home .object-art").first()).toBeVisible();
  expect(await peopleInApp(page)).toEqual([]);

  for (const [path, heading] of [
    ["/chat", "Ask anything you are studying"],
    ["/notebooks", "Notebooks"],
    ["/settings", "Settings"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading, exact: true }).first()).toBeVisible();
    expect(await peopleInApp(page), path).toEqual([]);
  }

  await page.goto("/");
  await newNotebook(page, "Biology");
  await expect(page.getByRole("heading", { name: "Give Taku something to study from" })).toBeVisible();
  expect(await peopleInApp(page)).toEqual([]);
});

test("the sky on Home is hero size beside the greeting on a computer, and small beside it on a phone (Paper look)", async ({ page }, info) => {
  await usePaperLook(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await adultOnHome(page, info, "sky");
  const sky = page.locator(".home-sky .object-art");
  const greeting = page.locator(".home-head h1");
  const composer = page.locator(".home-hero .composer");
  await expect(sky).toBeVisible();
  let [s, g] = [await sky.boundingBox(), await greeting.boundingBox()];
  expect(s!.width).toBeGreaterThanOrEqual(160);
  expect(s!.width).toBeLessThanOrEqual(200);
  expect(s!.x, "to the right of the greeting").toBeGreaterThan(g!.x + g!.width);

  await page.setViewportSize({ width: 390, height: 844 });
  [s, g] = [await sky.boundingBox(), await greeting.boundingBox()];
  const c = await composer.boundingBox();
  expect(s!.width).toBeGreaterThanOrEqual(64);
  expect(s!.width).toBeLessThanOrEqual(80);
  expect(s!.x, "beside the greeting").toBeGreaterThanOrEqual(g!.x + g!.width - 2);
  expect(s!.y + s!.height, "above the question box").toBeLessThanOrEqual(c!.y);
  expect(s!.x + s!.width).toBeLessThanOrEqual(390);
});
