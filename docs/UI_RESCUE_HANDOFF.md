# UI rescue handoff

11 December 2026. Read this before touching the UI. The full picture, with before and after screenshots of every page, is in docs/UI_RESCUE_REPORT.pdf.

## Where things stand

- The UI rescue (docs/UI_RESCUE_PLAN.md, all ten steps) is merged to main and live at https://taku-dzidza.takmaswi.workers.dev.
- Takunda asked for it to go live now, to test with a real account on the live site. Anything Takunda dislikes comes back in a later run.
- No Convex changes in this work, so no Convex deploy was needed.
- Before the push: build, typecheck, lint (0 errors), the 688 unit tests and the 24 red team tests all passed locally.

## What changed

1. The looks are now called Daylight (light) and Obsidian (dark). Paper and Linen are unchanged.
2. Every card has a visible edge in Daylight and real depth in Obsidian. A unit test checks the edge contrast for every look.
3. One motion system: the motion library loaded lazily, shared easing tokens, press, hover lift, ripple, spotlight, a one time border beam, a sliding pill, the page entrance, and a circle that opens when the look changes. All of it switches off with reduced motion or with motion off in Settings.
4. Rail and phone dock: a honey pill slides between items, and Ask Taku is a round orbital button.
5. Home fits one screen at 1366 by 768: a compact hero, the question box as a command bar, a slim trial line, a bento of tiles with the next move card, and a Today list (src/pages/home/today.ts, unit tested).
6. Ask Taku: a centred welcome with starter cards, and the question box glides to the bottom after the first message.
7. Labs: signed in, the hub and lab follow the chosen look, and the separate Dark studio theme is gone. Cards play their diagram once on hover. Confetti plays when a lab is finished.
8. Remaining pages: grids rise in on their first view, Progress totals count up and its bars grow, and Onboarding opens in the chosen look.

## Decisions Takunda made (11 December 2026)

- Ship the rescue to main and live now. Fix anything disliked in follow up runs.
- The motion library adds 8.8 KB gzip to the first load. Accepted.

## Decisions still open (bring these to the next run)

1. **The grey pill.** Step 1 asked to remove a grey pill at the bottom centre of every page. No trace of it was found on any page, look or size. Ask Takunda for a screenshot or the page where it shows.
2. **Data router.** Plain version for Takunda: pages currently change with a simple fade and rise. Browsers can do a smoother change where the old page morphs into the new one, but the routing library only offers that if the app registers its pages in a newer way, which means touching every page. Recommendation: leave it unless Takunda wants that morph.
3. **Onboarding placeholder.** On a phone the example text in the first Onboarding field ("For example A Level, BCom Accounting or ACCA") is cut off with dots. A shorter example such as "For example A Level or ACCA" would fit. Small copy choice.
4. **Sign in look.** Sign in stays in the light brand look even for someone who uses Obsidian, like the landing page. Keep, or make it follow the chosen look?
5. **Six phone test journeys.** See the end to end section below. Update them now or in a separate test pass?

## End to end tests

- Passed: the Home fold, Kyoto shell and Progress journeys on desktop and phone, plus 45 of the design, polish, hardening, modes and looks journeys.
- Failing, and older than this work: six journeys (seven runs) on the phone project still expect the phone composer and chats list from before 30 November, when chips sat in a row instead of the Options sheet. This work did not change the composer (apart from the focus beam) or the chats list.
- Updated but not rerun: the Home sky check now measures the question box in the command bar (commit a8f5817).
- A side by side run against the starting commit (7e101ce), to prove the six were already failing, was stopped when the machine ran low on memory. Rerun it when there is room.
- CI on GitHub does not run end to end tests. It runs lint, typecheck, unit tests, red team and build.

## Known small things left as they are

- In the circle theorems lab, the Drag C label overlaps the C (55°) label. It is drawn by the lab and predates this work.
- Changing the Labs subject filter replays the card rise. It stays, as feedback for the filter.
- The look change circle and Today with a crash plan could not be screenshotted (the circle runs on a browser snapshot; the mock AI has no crash plan data). Both are covered by a probe or unit tests.

## Testing on the local server

The local Convex backend runs in mock mode. Sign up codes are not emailed; they go to a local outbox. To read one, from the repo folder:

```
node node_modules/convex/bin/main.js run accounts/outbox:latest '{"to":"you@example.com"}'
```

On the live site, codes are emailed as normal.

## Useful tools from this work

- scripts/shots.mjs takes the screenshot sets: every page in every look at 1366, 1920 and 390, plus hover, motion and fold checks. Usage is in its header comment. The BEFORE set is in shots/before and the AFTER set in shots/after (both gitignored, in the working folders).
- The work was done in a second working folder beside the main one (the rescue folder), on branch wip/ui_rescue. That folder can be removed once nothing else is needed from it.
