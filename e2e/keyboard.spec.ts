import { expect, test, type Locator, type Page } from "@playwright/test";
import { freshEmail, setUp, signUp } from "./helpers";

/**
 * Phone keyboard and forms (docs/FIX_ROUND_2.md section 4). On a 390 by 844
 * phone each field is focused, then the screen shrinks by 300px as a keyboard
 * would. The dock (and the round Ask Taku button in it) must step aside, and
 * the whole field must sit inside what is left of the screen. Placeholders
 * must fit a 360px phone without being cut. A date field opens the phone's
 * picker rather than a keyboard, so it only has to match the other fields.
 */

const FULL = { width: 390, height: 844 };
const KEYBOARD = { width: 390, height: 544 };

async function typeInto(page: Page, field: Locator, name: string, dock = true) {
  await page.setViewportSize(FULL);
  await field.scrollIntoViewIfNeeded();
  if (dock) await expect(page.locator(".tabbar"), `${name}: dock before focus`).toBeVisible();
  await field.focus();
  await page.setViewportSize(KEYBOARD);
  await expect(page.locator(".tabbar"), `${name}: dock hidden while typing`).toBeHidden();
  await expect
    .poll(
      async () => {
        const box = await field.boundingBox();
        return box !== null && box.y >= 0 && box.y + box.height <= KEYBOARD.height;
      },
      { message: `${name}: the whole field is above the keyboard` },
    )
    .toBe(true);
  await field.blur();
  await page.setViewportSize(FULL);
  if (dock) await expect(page.locator(".tabbar"), `${name}: dock back after typing`).toBeVisible();
}

/** The placeholder's text fits inside the field at 360px, so nothing is cut off. */
async function placeholderFits(page: Page, field: Locator, name: string) {
  await page.setViewportSize({ width: 360, height: 780 });
  const room = await field.evaluate((el) => {
    const input = el as HTMLInputElement;
    const s = getComputedStyle(input);
    const ctx = document.createElement("canvas").getContext("2d");
    if (ctx === null) return 0;
    ctx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const inner = input.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    return inner - ctx.measureText(input.placeholder).width;
  });
  expect(room, `${name}: placeholder fits at 360px`).toBeGreaterThanOrEqual(0);
  await page.setViewportSize(FULL);
}

test("phone keyboard: the dock steps aside and every field stays on screen", async ({ page }, info) => {
  await page.setViewportSize(FULL);
  await signUp(page, freshEmail(info.project.name, "keys"));
  await setUp(page, "Farai", new Date().getFullYear() - 22);

  // Onboarding: what you study, then subjects. Enter adds a subject, clears the box and keeps focus.
  const studying = page.locator("#studying");
  await expect(studying).toHaveAttribute("placeholder", "For example A Level or ACCA");
  await expect(studying).toHaveAttribute("enterkeyhint", "next");
  await placeholderFits(page, studying, "onboarding studying");
  await typeInto(page, studying, "onboarding studying", false);
  const subjects = page.locator("#subjects");
  await placeholderFits(page, subjects, "onboarding subjects");
  await typeInto(page, subjects, "onboarding subjects", false);
  await subjects.fill("Chemistry");
  await subjects.press("Enter");
  await expect(page.getByRole("button", { name: "Remove Chemistry" })).toBeVisible();
  await expect(subjects).toHaveValue("");
  await expect(subjects).toBeFocused();
  await subjects.fill("Physics");
  await subjects.press("Enter");
  await expect(page.getByRole("button", { name: "Remove Physics" })).toBeVisible();
  await page.getByRole("button", { name: "Skip" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // Settings: name, what you study, subjects, the exam and its date.
  await page.goto("/settings");
  await typeInto(page, page.locator("#name"), "settings name");
  for (const id of ["settings-studying", "settings-subjects", "exam-label-0"]) {
    await placeholderFits(page, page.locator(`#${id}`), id);
    await typeInto(page, page.locator(`#${id}`), id);
  }
  // The exam date opens the phone's date picker, not a keyboard, so the dock stays. It matches the text field above it in height.
  const date = page.locator("#exam-date-0");
  await date.scrollIntoViewIfNeeded();
  await expect(date).toBeInViewport({ ratio: 1 });
  const [label, day] = [await page.locator("#exam-label-0").boundingBox(), await date.boundingBox()];
  expect(Math.round(day!.height)).toBe(Math.round(label!.height));

  // Progress: add topics by typing.
  await page.goto("/progress");
  await page.getByRole("button", { name: "Type or paste your topics" }).click();
  await typeInto(page, page.locator("#topics-subject"), "topic subject");
  await typeInto(page, page.locator("#topics-typed"), "topics");

  // A new notebook's title.
  await page.goto("/notebooks");
  await page.getByRole("button", { name: "New notebook" }).first().click();
  // The title box opens focused, so the dock is already out of the way; start from a blurred box.
  await expect(page.locator(".tabbar")).toBeHidden();
  await page.locator("#title").blur();
  await typeInto(page, page.locator("#title"), "notebook title");

  // The Ask Taku question box. Ask Taku has no dock on a phone, so only the box itself is checked.
  await page.goto("/chat");
  const box = page.locator("#chat-input");
  await expect(box).toHaveAttribute("enterkeyhint", "send");
  await expect(page.locator(".tabbar")).toHaveCount(0);
  await typeInto(page, box, "Ask Taku", false);
});
