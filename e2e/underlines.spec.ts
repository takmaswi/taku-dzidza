import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { adultOnHome, newNotebook, pasteNotes } from "./helpers";

/**
 * docs/FIX_ROUND_2.md section 8: underlined text is for links inside a
 * sentence or in the footer. A main action is a real button (a pill), so
 * this lists every underlined link or button on each page, signed out and
 * signed in, and fails on any that is not inside a paragraph of prose or
 * the footer. Production runs with plans on, so the signed in sweep turns
 * PLANS_MODE on for its run (the plan links and prompts show) and puts the
 * old value back after.
 */

function convex(args: string[]) {
  return spawnSync(process.execPath, ["node_modules/convex/bin/main.js", ...args], { encoding: "utf8" });
}

/** Every visible underlined link or button that is not part of a sentence in a paragraph, or in a footer. */
async function underlinedActions(page: Page): Promise<string[]> {
  return await page.evaluate(() => {
    const underlined = (el: Element) => [el, ...Array.from(el.querySelectorAll("*"))].some((e) => getComputedStyle(e).textDecorationLine.includes("underline"));
    const words = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim();
    const inProse = (el: Element) => {
      const p = el.closest("p");
      if (p === null) return false;
      // A link in a sentence: the paragraph has words of its own around its links and buttons.
      const own = Array.from(p.querySelectorAll("a, button")).reduce((text, a) => text.replace(words(a.textContent), ""), words(p.textContent));
      return words(own).length >= 12;
    };
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll("a, button, [role=button], [role=link]"))) {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0 || getComputedStyle(el).visibility === "hidden") continue;
      // A logo or icon link has no text to draw a line under.
      if (words(el.textContent) === "" || !underlined(el)) continue;
      if (el.closest("footer") !== null || inProse(el)) continue;
      out.push(`${el.tagName.toLowerCase()}${el.className ? "." + String(el.className).trim().split(/\s+/).join(".") : ""} "${words(el.textContent).slice(0, 50)}"`);
    }
    return out;
  });
}

async function check(page: Page, path: string, found: string[], ready?: (p: Page) => Promise<void>) {
  await page.goto(path);
  await page.locator("main, .app-main, #root > *").first().waitFor();
  if (ready) await ready(page);
  else await page.waitForLoadState("networkidle").catch(() => undefined);
  for (const line of await underlinedActions(page)) found.push(`${path}: ${line}`);
}

test("signed out pages use buttons, not underlined text, for their actions", async ({ page }) => {
  const found: string[] = [];
  for (const path of ["/", "/signin", "/pricing", "/contact", "/privacy", "/terms", "/try", "/labs"]) await check(page, path, found);
  // The sign in page's other steps: create an account and forgot password.
  await page.goto("/signin");
  for (const name of [/Create (an )?account/, /Forgot/]) {
    const b = page.getByRole("button", { name }).first();
    if (await b.isVisible().catch(() => false)) {
      await b.click();
      for (const line of await underlinedActions(page)) found.push(`/signin after ${name}: ${line}`);
      await page.goto("/signin");
    }
  }
  expect(found.join("\n")).toBe("");
});

test("signed in pages use buttons, not underlined text, for their actions", async ({ page }, info) => {
  test.setTimeout(240_000);
  const plansBefore = convex(["env", "get", "PLANS_MODE"]).stdout.trim().split("\n").pop() ?? "";
  convex(["env", "set", "PLANS_MODE", "on"]);
  try {
    await signedInSweep(page, info);
  } finally {
    if (plansBefore === "") convex(["env", "remove", "PLANS_MODE"]);
    else convex(["env", "set", "PLANS_MODE", plansBefore]);
  }
});

async function signedInSweep(page: Page, info: TestInfo) {
  await adultOnHome(page, info, "e2e-underlines", "Rudo");
  await newNotebook(page, "Leaves");
  await pasteNotes(page, info);
  const notebook = new URL(page.url()).pathname;
  const found: string[] = [];
  for (const path of ["/", "/notebooks", notebook, "/today", "/progress", "/settings", "/chat", "/market", "/market/sell", "/market/terms", "/family", "/teach", "/upgrade", "/pricing"]) await check(page, path, found);
  expect(found.join("\n")).toBe("");
}
