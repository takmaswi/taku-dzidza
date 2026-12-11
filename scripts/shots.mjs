// node scripts/shots.mjs <set> [viewports] [looks] [pages]
//
// The UI rescue screenshot set (docs/UI_RESCUE_PLAN.md section 10). Needs the
// local Convex backend (pnpm dev:convex) running; everything runs in mock
// mode, so no AI is spent. One learner is seeded per run: an exam date,
// topics on Progress (one weak), a notebook with notes, an answer and five
// flashcards, and one Ask Taku chat. A second account stops at onboarding.
//
// Every page at 1366x768, 1920x1080 and 390x844 in Daylight, Obsidian, Paper,
// Linen and high contrast, plus hover and focus states for the rail, the cards
// and the composer at 1366x768. Files: shots/<set>/<page>/<look>-<viewport>.png
// Filters are comma lists, for example: node scripts/shots.mjs after 1366 daylight,obsidian home,chat
//
// Each shot also looks for anything drawn in the bottom centre of the screen
// that is not the phone dock (the grey pill hunt, plan section 0) and prints it.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
/* global document, window, getComputedStyle, innerHeight, innerWidth, requestAnimationFrame, MutationObserver -- used inside page.evaluate, which runs in the browser */
import { chromium } from "@playwright/test";
import { requireLocalDeployment } from "./lib/convex-target.mjs";
import { convexDevEnv } from "./lib/local-backend.mjs";

const set = process.argv[2] ?? "after";
const pick = (arg) => (arg === undefined || arg === "all" ? null : new Set(arg.split(",")));
const onlyViewports = pick(process.argv[3]);
const onlyLooks = pick(process.argv[4]);
const onlyPages = pick(process.argv[5]);
const out = join("shots", set);
const port = Number(process.env.SHOTS_PORT ?? 5195);
const base = `http://localhost:${port}`;
const win = process.platform === "win32";
const target = requireLocalDeployment("shots");
const NOTES = "Photosynthesis\nGreen plants make glucose from carbon dioxide and water using light energy.\nChlorophyll in the chloroplasts absorbs the light.\nOxygen is released as a by product.";
const PASSWORD = "studyhard2026";

const VIEWPORTS = [
  { name: "1366", viewport: { width: 1366, height: 768 }, scale: 1, mobile: false },
  { name: "1920", viewport: { width: 1920, height: 1080 }, scale: 1, mobile: false },
  { name: "390", viewport: { width: 390, height: 844 }, scale: 2, mobile: true },
];
const LOOKS = [
  { name: "daylight", theme: "light", surface: "clean", contrast: false },
  { name: "obsidian", theme: "dark", surface: "clean", contrast: false },
  { name: "paper", theme: "light", surface: "textured", contrast: false },
  { name: "linen", theme: "dark", surface: "textured", contrast: false },
  { name: "contrast", theme: "light", surface: "clean", contrast: true },
];

// A git worktree has no local Convex state of its own: SHOTS_CONVEX_CWD points the CLI at the folder that runs the backend.
const convexCwd = process.env.SHOTS_CONVEX_CWD ?? process.cwd();
function convex(args) {
  return spawnSync(process.execPath, ["node_modules/convex/bin/main.js", ...args], { encoding: "utf8", env: convexDevEnv(), cwd: convexCwd });
}
spawnSync("node", ["scripts/setup-env.mjs", "--mode", "mock", "--site-url", base], { stdio: "inherit", shell: win, env: convexDevEnv(), cwd: convexCwd });
// Production runs with plans on, which puts the trial strip on Home. The e2e journeys expect it off, so the old value comes back at the end.
const plansBefore = convex(["env", "get", "PLANS_MODE"]).stdout.trim().split("\n").pop() ?? "";
convex(["env", "set", "PLANS_MODE", "on"]);
const restorePlans = () => (plansBefore === "" ? convex(["env", "remove", "PLANS_MODE"]) : convex(["env", "set", "PLANS_MODE", plansBefore]));
const web = spawn("npx", ["vite", "--port", String(port), "--strictPort"], { stdio: "ignore", shell: win, detached: !win, env: { ...convexDevEnv(), VITE_CONVEX_URL: target.url } });

/** Waits for an element and scrolls it to the middle of the screen. */
async function centreOn(p, locator) {
  await locator.first().waitFor();
  await locator.first().evaluate((el) => el.scrollIntoView({ block: "center" }));
  await p.waitForTimeout(300);
}

function outbox(to) {
  const r = convex(["run", "accounts/outbox:latest", JSON.stringify({ to })]);
  return JSON.parse(r.stdout.trim().split("\n").pop() || "null");
}
async function code(to) {
  for (let i = 0; i < 60; i++) {
    const c = outbox(to);
    if (c !== null) return c;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("no code");
}

/** Keeps the look fixed for the whole visit: theme and surface in storage, high contrast held on <html>. */
async function lookContext(browser, look, vp, email) {
  const context = await browser.newContext({ viewport: vp.viewport, deviceScaleFactor: vp.scale, isMobile: vp.mobile, hasTouch: vp.mobile });
  await context.addInitScript((l) => {
    localStorage.setItem("takudzidza-theme", l.theme);
    localStorage.setItem("takudzidza-surface", l.surface);
    // The first run look dialog shows only when a shot asks for it (the look-dialog page below).
    if (sessionStorage.getItem("shots-look-dialog") === null) localStorage.setItem("takudzidza-look-chosen", "yes");
    if (!l.contrast) return;
    const hold = () => {
      if (document.documentElement.dataset.contrast !== "true") document.documentElement.dataset.contrast = "true";
    };
    // Init scripts run before the page's own <html> exists, so the watch starts once the document is parsed.
    document.addEventListener("DOMContentLoaded", () => {
      new MutationObserver(hold).observe(document.documentElement, { attributes: true, attributeFilter: ["data-contrast"] });
      hold();
    });
  }, look);
  if (email !== undefined) {
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    await page.goto(`${base}/signin`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByLabel("Email").waitFor({ state: "detached" });
    await page.waitForTimeout(1500);
  }
  return context;
}

async function signUp(page, email, name, skip = true) {
  await page.goto(`${base}/signin?mode=signUp`, { timeout: 240_000 });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Code from the email").fill(await code(email));
  await page.getByRole("button", { name: "Confirm" }).click();
  await page.getByLabel("What should Taku call you?").fill(name);
  await page.getByLabel("Month").selectOption({ label: "January" });
  await page.getByLabel("Year").selectOption(String(new Date().getFullYear() - 22));
  await page.getByRole("button", { name: "Continue" }).click();
  if (skip) await page.getByRole("button", { name: "Skip" }).first().click();
}

const iso = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

/**
 * One learner with something on every page. Returns the two accounts and the
 * notebook and chat paths. Convex Auth turns its refresh token over on use, so
 * a saved session works once: every context signs in with the password instead.
 */
async function seed(browser) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await context.addInitScript(() => localStorage.setItem("takudzidza-look-chosen", "yes"));
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  const email = `shots-${Date.now()}@example.com`;
  await signUp(page, email, "Farai");
  await page.getByRole("heading", { name: /Farai/ }).waitFor();
  console.log("seed: signed up");

  await page.goto(`${base}/notebooks`);
  await page.getByRole("button", { name: "New notebook" }).first().click();
  await page.getByLabel("What is this notebook for?").fill("Form 4 Biology");
  await page.getByRole("button", { name: "Create notebook" }).click();
  await page.waitForURL(/\/n\//);
  const notebook = new URL(page.url()).pathname;
  await page.getByRole("button", { name: /^Paste text/ }).first().click();
  await page.getByLabel("Your text").fill(NOTES);
  await page.getByRole("button", { name: "Add text" }).click();
  await page.getByText("1 page").first().waitFor();
  await page.getByLabel("Ask Taku about your notes").fill("What does chlorophyll do?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.getByText("Chlorophyll absorbs the light").last().waitFor();
  await page.getByRole("button", { name: /^Flashcards/ }).click();
  await page.getByLabel("How many").fill("5");
  await page.getByRole("button", { name: "Make flashcards" }).click();
  await page.getByTestId("flashcard").waitFor();
  console.log("seed: notebook and flashcards");

  await page.goto(`${base}/chat`);
  await page.getByRole("button", { name: "Explain osmosis simply" }).first().click();
  await page.getByText("partially permeable membrane").last().waitFor();
  const chat = new URL(page.url()).pathname;
  console.log("seed: chat");

  await page.goto(`${base}/settings#studies`);
  await page.locator("#exam-label-0").fill("Physics Paper 2");
  await page.locator("#exam-date-0").fill(iso(12));
  await page.locator("#studies").getByRole("button", { name: "Save" }).click();
  await page.locator("#studies").getByRole("button", { name: /Saved/ }).waitFor();
  console.log("seed: exam date");

  await page.goto(`${base}/progress`);
  await page.getByRole("button", { name: "Type or paste your topics" }).click();
  await page.getByLabel("Subject").fill("Physics");
  await page.getByLabel("Topics", { exact: true }).fill("Refraction\nLenses\nForces on a ramp\nCircle theorems\nMoments");
  await page.getByRole("button", { name: "Add topics" }).click();
  await page.getByText("5 topics added.").waitFor();
  await page.getByRole("button", { name: "More for Circle theorems" }).click();
  await page.getByRole("menuitem", { name: "Mark as weak" }).click();
  await page.getByText("Topics to work on").first().waitFor();
  await page.getByRole("button", { name: "Mark Refraction as covered" }).click();
  // Wait for both saves, or the next page load drops them.
  await page.getByText("1 of 5 topics covered").first().waitFor();
  console.log("seed: topics");

  await context.close();

  // A second account that stops at onboarding.
  const fresh = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const fp = await fresh.newPage();
  fp.setDefaultTimeout(60_000);
  const onboardingEmail = `shots-onboarding-${Date.now()}@example.com`;
  await signUp(fp, onboardingEmail, "Rudo", false);
  await fp.getByRole("button", { name: "Skip" }).first().waitFor();
  await fresh.close();
  console.log("seed: onboarding account");

  // A third account past onboarding with nothing set up: the empty states.
  const blank = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await blank.addInitScript(() => localStorage.setItem("takudzidza-look-chosen", "yes"));
  const bp = await blank.newPage();
  bp.setDefaultTimeout(60_000);
  const emptyEmail = `shots-empty-${Date.now()}@example.com`;
  await signUp(bp, emptyEmail, "Tendai");
  await bp.getByRole("heading", { name: /Tendai/ }).waitFor();
  await blank.close();
  console.log("seed: empty account");
  return { email, onboardingEmail, emptyEmail, notebook, chat };
}

/** The seeded accounts live on in the local backend, so a run reuses them (shots/seed.json) unless SHOTS_RESEED is set. */
async function seedOnce(browser) {
  const file = join("shots", "seed.json");
  if (process.env.SHOTS_RESEED === undefined && existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const seeded = await seed(browser);
  mkdirSync("shots", { recursive: true });
  writeFileSync(file, JSON.stringify(seeded, null, 2));
  return seeded;
}

/** Anything painted in the bottom centre that is not the dock, a sheet or the page content flow. */
async function bottomCentre(page) {
  return page.evaluate(() => {
    const W = innerWidth;
    const H = innerHeight;
    const hits = [];
    for (const el of document.querySelectorAll("body *")) {
      if (el.closest(".tabbar, .sheet, .app-main, .focus-main, .public-main, .look-dialog, [class^='lab-']")) continue;
      const s = getComputedStyle(el);
      if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0") continue;
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8 || r.width > W * 0.6) continue;
      if (r.bottom < H - 140 || r.top > H || Math.abs(r.left + r.width / 2 - W / 2) > W * 0.2) continue;
      hits.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} ${Math.round(r.width)}x${Math.round(r.height)} at ${Math.round(r.left)},${Math.round(r.top)}`);
    }
    return hits;
  });
}

const report = [];

async function shoot(page, dir, file) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, file) });
  const pill = await bottomCentre(page);
  if (pill.length > 0) {
    report.push({ file: join(dir, file), pill });
    console.log(`  bottom centre in ${file}: ${pill.join(" | ")}`);
  }
}

function pages(seeded) {
  return [
    { name: "home", path: "/", ready: (p) => p.locator(".app-main h1:visible").first().waitFor() },
    { name: "chat-empty", path: "/chat", ready: (p) => p.locator(".app-main textarea").first().waitFor() },
    { name: "chat", path: seeded.chat, ready: (p) => p.getByText("partially permeable membrane").last().waitFor() },
    { name: "notebooks", path: "/notebooks", ready: (p) => p.getByText("Form 4 Biology").first().waitFor() },
    { name: "notebook", path: seeded.notebook, ready: (p) => p.getByText("Chlorophyll absorbs the light").last().waitFor() },
    {
      name: "notebook-tools",
      path: `${seeded.notebook}?tab=tools`,
      ready: async (p) => {
        await p.locator(".tool-tile", { hasText: "Flashcards" }).first().click();
        await p.getByRole("button", { name: "Make flashcards" }).first().waitFor();
      },
    },
    { name: "progress", path: "/progress", ready: (p) => p.locator(".app-main h1:visible").first().waitFor() },
    { name: "review", path: `${seeded.notebook}/review`, ready: (p) => p.locator("main").first().waitFor() },
    { name: "settings", path: "/settings", ready: (p) => p.locator(".app-main h1:visible").first().waitFor() },
    { name: "labs", path: "/labs", ready: (p) => p.locator("h1").first().waitFor() },
    { name: "lab", path: "/labs/circle-theorems", ready: (p) => p.locator("main svg").first().waitFor() },
    {
      name: "look-dialog",
      path: "/",
      ready: async (p) => {
        await p.evaluate(() => (sessionStorage.setItem("shots-look-dialog", "1"), localStorage.removeItem("takudzidza-look-chosen")));
        await p.reload();
        await p.getByTestId("look-dialog").waitFor();
      },
      after: (p) => p.evaluate(() => (sessionStorage.removeItem("shots-look-dialog"), localStorage.setItem("takudzidza-look-chosen", "yes"))),
    },
    { name: "signin", path: "/signin", signedOut: true, ready: (p) => p.getByLabel("Email").waitFor() },
    { name: "landing", path: "/", signedOut: true, ready: (p) => p.locator("h1").first().waitFor() },
    { name: "privacy", path: "/privacy", signedOut: true, ready: (p) => p.locator("h1").first().waitFor() },
    { name: "market-sell", path: "/market/sell", ready: (p) => p.locator(".app-main h1:visible").first().waitFor() },
    { name: "market", path: "/market", ready: (p) => p.locator(".app-main h1:visible, .app-main h2:visible").first().waitFor() },
    {
      // A subject nobody sells yet: the invitation to be its first seller.
      name: "market-first",
      path: "/market",
      ready: async (p) => {
        await p.locator("#market-search").fill("Astronomy");
        await p.locator("#market-search").press("Enter");
        await p.getByTestId("market-first").waitFor();
        await p.locator("#market-search").blur();
      },
    },
    {
      name: "market-faq",
      path: "/market",
      ready: async (p) => {
        await p.getByRole("button", { name: "Questions about selling" }).click();
        await p.getByTestId("market-faq").waitFor();
      },
    },
    { name: "today", path: "/today", ready: (p) => p.locator(".app-main h1:visible, .app-main h2:visible").first().waitFor() },
    { name: "settings-studies", path: "/settings#studies", ready: (p) => p.locator("#studies").first().waitFor() },
    {
      // Section 9: the loading screen, held on screen by holding back the Progress page's code.
      name: "loading",
      path: "/progress",
      before: (p) => p.route("**/src/pages/Progress.tsx*", () => new Promise(() => undefined)),
      ready: (p) => p.locator(".app-loading:visible").first().waitFor(),
      after: (p) => p.unrouteAll({ behavior: "ignoreErrors" }),
    },
    // Section 8: the buttons that were underlined text, scrolled to the middle of the screen.
    { name: "settings-links", path: "/settings", ready: (p) => centreOn(p, p.getByRole("link", { name: "Your plan" })) },
    { name: "settings-orgs", path: "/settings", ready: (p) => centreOn(p, p.getByRole("button", { name: "Not listed? Add it" })) },
    { name: "home-notebooks", path: "/", ready: (p) => centreOn(p, p.getByRole("link", { name: "See all" })) },
    {
      // A 300px keyboard on a phone: the subject box focused in Settings, Your studies.
      name: "typing",
      path: "/settings",
      ready: async (p) => {
        const box = p.locator("#settings-subjects");
        await box.scrollIntoViewIfNeeded();
        await box.focus();
        const vp = p.viewportSize();
        if (vp !== null) await p.setViewportSize({ width: vp.width, height: vp.height - 300 });
        await p.waitForTimeout(700);
      },
      after: async (p) => {
        await p.locator("#settings-subjects").blur();
        const vp = p.viewportSize();
        if (vp !== null) await p.setViewportSize({ width: vp.width, height: vp.height + 300 });
      },
    },
    { name: "home-empty", path: "/", empty: true, ready: (p) => p.locator(".app-main h1:visible").first().waitFor() },
    { name: "today-empty", path: "/today", empty: true, ready: (p) => p.locator(".app-main h1:visible, .app-main h2:visible").first().waitFor() },
    { name: "progress-empty", path: "/progress", empty: true, ready: (p) => p.locator(".app-main h1:visible, .app-main h2:visible").first().waitFor() },
    { name: "onboarding", path: "/", onboarding: true, ready: (p) => p.getByRole("button", { name: "Skip" }).first().waitFor() },
  ];
}

/** Hover and focus states at 1366: the rail, a Home tile, a notebook card, a lab card and the Home composer. */
async function states(page, look) {
  const dir = join(out, "states");
  const file = (n) => `${n}-${look.name}-1366.png`;
  await page.goto(`${base}/`);
  await page.locator(".app-main h1:visible").first().waitFor();
  await page.waitForTimeout(700);
  const rail = page.locator("nav.rail a, nav.rail button").filter({ hasText: "Notebooks" }).first();
  if (await rail.isVisible()) {
    await rail.hover();
    await shoot(page, dir, file("rail-hover"));
  }
  const tile = page.locator(".app-main a[class*='tile'], .app-main [class*='tile'] a").first();
  if ((await tile.count()) > 0) {
    await tile.hover();
    await shoot(page, dir, file("tile-hover"));
  }
  const field = page.locator(".app-main textarea").first();
  if ((await field.count()) > 0) {
    await page.mouse.move(5, 5);
    await field.focus();
    await shoot(page, dir, file("composer-focus"));
    await field.blur();
  }
  await page.goto(`${base}/notebooks`);
  await page.getByText("Form 4 Biology").first().waitFor();
  const card = page.locator(".app-main a").filter({ hasText: "Form 4 Biology" }).first();
  await card.hover();
  await shoot(page, dir, file("notebook-card-hover"));
  await page.goto(`${base}/labs`);
  await page.locator("h1").first().waitFor();
  const lab = page.locator("main a[href^='/labs/']").first();
  if ((await lab.count()) > 0) {
    await lab.hover();
    await page.waitForTimeout(400);
    await shoot(page, dir, file("lab-card-hover"));
  }
}

/**
 * Motion frames at 1366: a press with its ripple, the beam on See plans, the circle that opens when the look
 * changes. Then the gate: with reduced motion asked for, or motion off on the account, nothing may still be
 * running a second after the page settles (logged, and written to motion-gate.json).
 */
async function motionStates(browser, page, look, email) {
  const dir = join(out, "motion");
  const file = (n) => `${n}-${look.name}-1366.png`;
  // A tenth of normal speed, so a frame lands mid animation.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  const slow = (rate) => cdp.send("Animation.setPlaybackRate", { playbackRate: rate });
  await slow(0.1);
  await page.goto(`${base}/`);
  await page.locator(".app-main h1:visible").first().waitFor();
  await page.waitForTimeout(3500);
  await shoot(page, dir, file("beam"));
  if (process.env.SHOTS_PROBE) console.log("PROBE beam", await page.evaluate(() => {
    const b = document.querySelector(".beam");
    if (!b) return "no .beam";
    const cs = getComputedStyle(b);
    return JSON.stringify({ cls: b.className, op: cs.opacity, anim: cs.animationName, pos: getComputedStyle(b.parentElement).position, rect: b.getBoundingClientRect().toJSON(), anims: b.getAnimations().map((x) => [x.animationName, x.playState, x.currentTime]), motion: document.documentElement.dataset.motion, mask: cs.maskComposite ?? cs.webkitMaskComposite });
  }));
  const tile = page.locator(".queue-tile").first();
  if ((await tile.count()) > 0) {
    await tile.scrollIntoViewIfNeeded();
    const box = await tile.boundingBox();
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4);
    await page.mouse.down();
    await page.waitForTimeout(1500);
    await shoot(page, dir, file("press-ripple"));
    if (process.env.SHOTS_PROBE) console.log("PROBE ripple", await page.evaluate(() => {
      const t = document.querySelector(".queue-tile");
      const r = t?.querySelector(".ripple");
      return JSON.stringify({ layer: !!t?.querySelector(".ripple-layer"), ripple: r ? [getComputedStyle(r).opacity, getComputedStyle(r).transform, getComputedStyle(r).backgroundColor, r.getAnimations().map((x) => [x.animationName, x.playState])] : null, tileTransform: t ? getComputedStyle(t).transform : null, active: t?.matches(":active"), hover: t?.matches(":hover") });
    }));
    await page.mouse.move(2, 400);
    await page.mouse.up();
    await page.evaluate(() => document.querySelector(".app-main")?.scrollTo(0, 0));
  }
  const toggle = page.locator("nav.rail button[aria-label^='Switch']").first();
  if ((await toggle.count()) > 0) {
    await toggle.click();
    await page.waitForTimeout(1600);
    if (process.env.SHOTS_PROBE) console.log("PROBE circle", await page.evaluate(() => JSON.stringify({ cls: document.documentElement.className, x: document.documentElement.style.getPropertyValue("--look-x"), anims: document.getAnimations().map((a) => [a.animationName, a.playState, a.currentTime, a.effect?.pseudoElement]) })));
    await shoot(page, dir, file("look-circle"));
    await page.waitForTimeout(5000);
    await slow(1);
    await toggle.click();
    await page.waitForTimeout(800);
  }
  await slow(1);
  // The rail's honey pill should slide to the new item across a route change: sample its top every frame.
  await page.goto(`${base}/`);
  await page.locator(".app-main h1:visible").first().waitFor();
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const tops = [];
    window.__pillTops = tops;
    const t0 = performance.now();
    const tick = () => {
      const pill = document.querySelector(".rail-items .slide-pill");
      if (pill) tops.push(Math.round(pill.getBoundingClientRect().top));
      if (performance.now() - t0 < 1200) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.locator("nav.rail a[href='/progress']").click();
  await page.waitForTimeout(1300);
  const tops = await page.evaluate(() => [...new Set(window.__pillTops)]);
  console.log(`  rail pill tops while moving Home to Progress: ${tops.join(" ")}`);

  const gate = {};
  for (const [name, options] of [["reduced", { reducedMotion: "reduce" }], ["off", {}]]) {
    const ctx = await lookContext(browser, look, VIEWPORTS[0], email);
    const p = ctx.pages()[0];
    await p.emulateMedia(options.reducedMotion ? { reducedMotion: "reduce" } : { reducedMotion: "no-preference" });
    if (name === "off") await p.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
      const hold = () => { if (document.documentElement.dataset.motion !== "off") document.documentElement.dataset.motion = "off"; };
      new MutationObserver(hold).observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
      hold();
    }));
    const found = [];
    for (const path of ["/", "/notebooks", "/progress", "/labs"]) {
      await p.goto(`${base}${path}`);
      await p.locator(".app-main h1:visible, main h1:visible").first().waitFor();
      await p.waitForTimeout(1200);
      const running = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").map((a) => {
        const el = a.effect && a.effect.target;
        return `${a.animationName ?? a.constructor.name} on ${el ? el.tagName.toLowerCase() + "." + String(el.className.baseVal ?? el.className).split(" ").slice(0, 2).join(".") : "?"}`;
      }));
      found.push(...running.map((r) => `${path}: ${r}`));
    }
    gate[name] = found;
    console.log(`  motion gate ${name}: ${found.length === 0 ? "still" : found.join("; ")}`);
    await ctx.close();
  }
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `motion-gate-${look.name}.json`), JSON.stringify(gate, null, 2));
}

/** Home fold (docs/UI_RESCUE_PLAN.md section 3): greeting, composer, tiles and next move all end above the bottom of 1366 by 768. */
async function foldCheck(page, look) {
  await page.goto(`${base}/`);
  await page.getByTestId("next-move").waitFor();
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => {
    const bottom = (sel) => { const el = document.querySelector(sel); return el ? Math.round(el.getBoundingClientRect().bottom) : null; };
    return { height: window.innerHeight, greeting: bottom(".home-head h1"), composer: bottom(".home .composer"), tiles: bottom("[data-testid='study-queue']"), nextMove: bottom("[data-testid='next-move']") };
  });
  const ok = [r.greeting, r.composer, r.tiles, r.nextMove].every((b) => b !== null && b <= r.height);
  console.log(`  fold ${look.name}: ${ok ? "pass" : "FAIL"} ${JSON.stringify(r)}`);
}

/**
 * Today on Home (docs/UI_RESCUE_PLAN.md section 3): the list opened from the honey tile without a crash plan, then,
 * when the pages include "crash", with a crash plan built on Progress, and with today ticked done from Home.
 * Run "crash" last: it gives the shared learner a plan.
 */
async function todayStates(page, look, crash) {
  const dir = join(out, "today");
  const file = (n) => `${n}-${look.name}-1366.png`;
  const open = async () => {
    await page.goto(`${base}/`);
    await page.getByTestId("next-move").waitFor();
    await page.getByTestId("today-tile").click();
    await page.getByTestId("today-list").waitFor();
    await page.waitForTimeout(700);
    await page.getByTestId("today-list").scrollIntoViewIfNeeded();
  };
  await open();
  await shoot(page, dir, file(crash ? "plan" : "open"));
  if (!crash) return;
  await page.getByRole("button", { name: "Mark today done" }).click();
  await page.getByRole("button", { name: "Not done yet" }).waitFor();
  await page.waitForTimeout(300);
  await shoot(page, dir, file("plan-done"));
  await page.getByRole("button", { name: "Not done yet" }).click();
  await page.getByRole("button", { name: "Mark today done" }).waitFor();
}

async function buildCrashPlan(page) {
  await page.goto(`${base}/progress`);
  await page.getByText("topics covered").first().waitFor();
  const build = page.getByRole("button", { name: "Build me a crash plan" });
  if ((await build.count()) > 0) await build.click();
  await page.getByText("Your crash plan").first().waitFor({ timeout: 120_000 });
}

/** Ask Taku (docs/UI_RESCUE_PLAN.md section 5): the welcome, the focus beam, send when ready, and the box gliding down. */
async function askStates(page, look) {
  const dir = join(out, "ask");
  const file = (n) => `${n}-${look.name}-1366.png`;
  await page.goto(`${base}/chat`);
  const box = page.locator("#chat-input");
  await box.waitFor();
  await page.waitForTimeout(900);
  await shoot(page, dir, file("welcome"));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0.1 });
  await box.focus();
  await page.waitForTimeout(3000);
  await shoot(page, dir, file("focus-beam"));
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 });
  await box.fill("Explain osmosis simply");
  await page.waitForTimeout(400);
  await shoot(page, dir, file("send-ready"));
  await page.evaluate(() => {
    const tops = [];
    window.__dockTops = tops;
    const t0 = performance.now();
    const tick = () => {
      const dock = document.querySelector(".chat-pane .dock");
      if (dock) tops.push(Math.round(dock.getBoundingClientRect().top));
      if (performance.now() - t0 < 1200) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await box.press("Enter");
  await page.waitForTimeout(1300);
  const tops = await page.evaluate(() => [...new Set(window.__dockTops)]);
  console.log(`  ask box tops while the first message goes: ${tops.join(" ")}`);
  await page.getByText("partially permeable membrane").last().waitFor();
  await page.waitForTimeout(800);
  await shoot(page, dir, file("answered"));
}

async function run() {
  const browser = await chromium.launch();
  try {
    const seeded = await seedOnce(browser).catch(async (e) => {
      for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: join("shots", `seed-error-${Date.now()}.png`) }).catch(() => undefined);
      throw e;
    });
    for (const vp of VIEWPORTS) {
      if (onlyViewports !== null && !onlyViewports.has(vp.name)) continue;
      for (const look of LOOKS) {
        if (onlyLooks !== null && !onlyLooks.has(look.name)) continue;
        console.log(`${look.name} ${vp.name}`);
        const contexts = {
          main: await lookContext(browser, look, vp, seeded.email),
          onboarding: await lookContext(browser, look, vp, seeded.onboardingEmail),
          signedOut: await lookContext(browser, look, vp, undefined),
          empty: await lookContext(browser, look, vp, seeded.emptyEmail),
        };
        try {
          for (const pg of pages(seeded)) {
            if (onlyPages !== null && !onlyPages.has(pg.name)) continue;
            const ctx = pg.signedOut ? contexts.signedOut : pg.onboarding ? contexts.onboarding : pg.empty ? contexts.empty : contexts.main;
            const page = ctx.pages()[0] ?? (await ctx.newPage());
            page.setDefaultTimeout(45_000);
            try {
              if (pg.before !== undefined) await pg.before(page);
              await page.goto(`${base}${pg.path}`);
              await pg.ready(page);
              await shoot(page, join(out, pg.name), `${look.name}-${vp.name}.png`);
              if (pg.after !== undefined) await pg.after(page);
            } catch (e) {
              console.log(`  ${pg.name} failed: ${String(e).split("\n")[0]}`);
              await shoot(page, join(out, pg.name), `${look.name}-${vp.name}-error.png`).catch(() => undefined);
            }
          }
          if (vp.name === "1366" && (onlyPages === null || onlyPages.has("states"))) {
            const page = contexts.main.pages()[0] ?? (await contexts.main.newPage());
            await states(page, look).catch((e) => console.log(`  states failed: ${String(e).split("\n")[0]}`));
          }
          if (vp.name === "1366" && onlyPages !== null && (onlyPages.has("today") || onlyPages.has("crash"))) {
            const page = contexts.main.pages()[0] ?? (await contexts.main.newPage());
            const crash = onlyPages.has("crash");
            try {
              if (crash) await buildCrashPlan(page);
              await todayStates(page, look, crash);
            } catch (e) {
              console.log(`  today failed: ${String(e).split("\n")[0]}`);
              await shoot(page, join(out, "today"), `error-${look.name}.png`).catch(() => undefined);
            }
          }
          if (vp.name === "1366" && onlyPages !== null && onlyPages.has("ask")) {
            const page = contexts.main.pages()[0] ?? (await contexts.main.newPage());
            await askStates(page, look).catch(async (e) => {
              console.log(`  ask failed: ${String(e).split("\n")[0]}`);
              await shoot(page, join(out, "ask"), `error-${look.name}.png`).catch(() => undefined);
            });
          }
          if (vp.name === "1366" && onlyPages !== null && onlyPages.has("fold")) {
            const page = contexts.main.pages()[0] ?? (await contexts.main.newPage());
            await foldCheck(page, look).catch((e) => console.log(`  fold failed: ${String(e).split("\n")[0]}`));
          }
          if (vp.name === "1366" && onlyPages !== null && onlyPages.has("motion")) {
            const page = contexts.main.pages()[0] ?? (await contexts.main.newPage());
            await motionStates(browser, page, look, seeded.email).catch((e) => console.log(`  motion failed: ${String(e).split("\n")[0]}`));
          }
        } finally {
          for (const c of Object.values(contexts)) await c.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "bottom-centre.json"), JSON.stringify(report, null, 2));
  console.log(`done: ${out} (${report.length} shots with something in the bottom centre)`);
}

try {
  for (let i = 0; i < 240; i++) {
    try {
      if ((await fetch(base)).ok) break;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  await run();
} finally {
  restorePlans();
  if (win) spawnSync("taskkill", ["/pid", String(web.pid), "/T", "/F"], { stdio: "ignore" });
  else process.kill(-web.pid);
}
