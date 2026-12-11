# Kyoto UI progress: Step B Batch 1, Phase 1 and Phase 2

11 December 2026. Branch `feat/kyoto_ui`, four code commits on top of `main` at b61b26c. Nothing is pushed or merged, so nothing has deployed. Phase 3 has not started.

## Summary

* **Virtual Lab links.** Ask Taku, notebooks and Progress weak topics now show a quiet "Open in Virtual Lab" pill when the text clearly fits one of the six starter labs. Closing the lab returns to where the learner came from.
* **Four looks.** Kyoto Light (the new default), Kyoto Obsidian, Paper and Linen. High contrast is now its own accessibility switch and works on top of any look.
* **Kyoto shell and pages.** A floating rail on computers, a floating pill dock on phones, and redesigned Home, Notebooks and Progress pages with the drawings in art/kyoto.
* **Green.** Build, typecheck and all 641 unit tests pass. The e2e journeys these changes touch pass, apart from one flaky test that also fails on `main`.

## Commits

| Commit | What |
|---|---|
| 1686bae | test: turn the demo checkout on for the demo plan test |
| 4494e35 | feat: Open in Virtual Lab pills from Ask Taku, notebooks and weak topics |
| f7fcb5e | feat: Kyoto UI phase 1, four looks, display type and motion primitives |
| d6752c3 | feat: Kyoto UI phase 2, floating rail and dock, Home, Notebooks and Progress |

This report and its PDF are in a fifth commit, with docs/KYOTO_UI_HANDOFF.md, which the code comments point to.

## 1. Step B, Batch 1: Virtual Lab matcher and links

* **src/labs/match.ts.** A keyword scorer with no model call and no cost. Strong terms (for example osmosis, titration, refraction, quadratic) count 3 and are enough on their own. Weak terms (for example graph, angle, cell) count 1 and need company. Longer phrases are matched first and use their words up, so "concentration gradient" counts for osmosis and never as a graph gradient. If two labs tie, nothing is shown: the pill stays quiet when unsure.
* **src/labs/links.ts.** `safeFrom` accepts only a path inside the app: it must start with one slash, contain no backslash or control character, stay under 512 characters, and stay on the same origin once parsed. Anything else is ignored and the lab exits to the Labs hub.
* **src/labs/LabPill.tsx.** The pill, linking to the lab with a from value.
  * Ask Taku: on the latest answer, matched from the question and the chat title.
  * Notebooks: in the notebook bar, matched from the notebook title and its source titles. On a phone it shows the flask icon only.
  * Progress: beside each weak topic.
* **LabShell and LabPage.** Both read the from value. The exit button, the "back" link for signed out visitors and the link on the finished challenges screen all go back there.
* **Tests.** tests/unit/labMatch.test.ts has 56 cases: matches for all six labs, 13 texts that must not match, ties, every lab reachable by its own title, and the from guard against external, protocol relative, backslash, control character and overlong values.
* **A test that was already failing.** The demo plan test in tests/convex/plans.test.ts failed on `main` before any change, because commit defa55b made the demo checkout opt in. The test now turns DEMO_CHECKOUT on for itself and restores it afterwards. Nothing in the product changed.

## 2. Kyoto UI Phase 1: looks, type and motion

* **Four looks.** Two attributes on the page root: the existing theme attribute (light or dark, still never taken from the device setting) and a new surface attribute (clean or textured, kept on the device, clean by default).
  * Kyoto Light is light on clean.
  * Kyoto Obsidian is dark on clean.
  * Paper and Linen are the existing warm looks on textured, unchanged.
* **Scope.** The Kyoto token blocks apply only inside the signed in app shell, so the landing page and other public pages look exactly as before. Every Kyoto block steps aside when high contrast is on.
* **Picker and Settings.** The picker in Settings and the first run dialog show the four looks. High contrast moved to the Reading and accessibility list as a switch and shows at once when tapped.
* **Display type.** Plus Jakarta Sans 300 and 800, installed locally from Fontsource, with no CDN. Kyoto page titles use it with tight tracking, and the Home greeting pairs light and heavy weights.
* **Elevation.** Kyoto Light panels are borderless with the cloud shadow from the handoff. Obsidian uses crisp hairlines instead of shadows.
* **Motion.** src/styles/motion.css and src/motion.ts add:
  * springs on press and hover;
  * a click ripple from the pointer on pills, chips, rail and dock items;
  * the honey brush stroke that draws in under an accent word;
  * gently floating art;
  * an orbital ring call to action.

  All of it is behind both the learner's own motion setting and the device's reduced motion setting. With motion off, every part shows its finished state.
* **Tests.**
  * The palette test now allows the Kyoto Ultramarine, Cobalt, sumi navy, mist and Matcha values by name, and only inside tokens.css. It checks that every allowed value really exists there, still bans the old charcoal and slate, and still catches any other blue.
  * The contrast test checks 19 Kyoto Light pairs and 21 Obsidian pairs at AA.
  * The theme test checks the new defaults, that high contrast wins over every Kyoto block, and that nothing moves outside the motion gate.

## 3. Kyoto UI Phase 2: shell, Home, Notebooks, Progress

* **Shell.** The rail and the phone dock now read their colours from tokens in every look.
  * Kyoto floats the rail: rounded, inset from the window edge, a sumi active item in Light and a cobalt outlined one in Obsidian.
  * Kyoto turns the phone tab bar into a sumi pill dock with a honey active item, and the Ask Taku button stays raised in the middle.
  * The dock stays in the page flow, so content never hides under it.
  * Paper, Linen and high contrast keep the flat rail and bar.
* **Home.**
  * The greeting is in display type, with the brush stroke under "studying".
  * In the Kyoto looks the drawn learner sits on the page beside the greeting. Paper and Linen keep the sky object for the time of day.
  * Below that is a 2x2 study queue: All notes, Due today, Active this week, Weak spots. Each tile opens the place to act on it.
  * Beside the queue, the next move is a sumi anchor card with a peeking stack card under it.
* **Notebooks.** A display title with the notebooks doodle floating on the page, and notebook cards in four tones.
* **Progress.**
  * The exam countdown is an anchor card with a very large number.
  * Covered, Left and Weak are toned tiles.
  * A new "Covered by subject" chart: soft bars on a quiet track, the strongest subject in ink with its value on a honey cap, and every bar named with its count in text as well as colour. It shows only when there are two or more subjects.
* **Art.** The drawings meet the page through blend modes: multiply on light, screen on dark. They are never inside a card or box.
  * The generic entrance animation and a z index on the Home hero had made it its own layer, so the drawing blended with nothing and showed its white or black square. The art heroes now drop the animation, the z index and the isolation, and e2e checks for it.
* **Art files.** public/art is generated by the gen data script and ignored by git, so the six drawings in public/art/kyoto were never in the repository and would not have reached a deploy.
  * They are now tracked in art/kyoto, with 800 pixel WebP copies (24 to 35 KB each, down from about 300 KB) that the gen data script copies on every build.
  * The original JPEGs in public/art/kyoto are untouched.

## Test results

| Check | Result |
|---|---|
| pnpm build | Pass, built in 16.9 s, landing prerender written (45 KB) |
| pnpm typecheck | Pass, no errors |
| pnpm test | Pass, 40 files, 641 tests |
| eslint | 0 errors, 8 warnings, all the existing fast refresh kind. One more in ThemeToggle.tsx, which now exports two hooks |
| e2e, the 4 specs this work touches | 15 of 16 pass on phone and desktop: kyoto, looks, design, progress |

The one failure is "the chats panel folds away" in looks.spec.ts, where Ctrl B sometimes does not reopen the panel. It already failed on `main`: I ran it from a clean worktree of b61b26c against the same backend and it failed 1 time in 6. On this branch it failed 1 time in 6 on the full run, and 2 times in 4 in a repeat. The new kyoto spec passed 4 times out of 4. The full e2e suite was not run.

## Decisions taken, and handoff values changed

* **Soft text in Kyoto Light is #626977, not #6B7280.** The handoff grey is 4.47 to 1 on mist, under AA.
* **Coral carries sumi text, not white.** White on coral is 2.8 to 1.
* **Obsidian primary buttons are Warm Honey with carbon text.** White on Cobalt is 4 to 1. Cobalt marks what is active instead.
* **People inside the app.** The earlier rule was no people inside the signed in app. The handoff puts the drawn learner on Home in the Kyoto looks, so it is there. Paper and Linen keep objects, and the e2e people check now runs in the Paper look.
* **Shadows.** The earlier rule was no drop shadows. The handoff asks for cloud elevation, so Kyoto Light uses it. Paper and Linen keep their borders.
* **Due today panel.** It folded into the Due today tile, which opens the review.
* **Active this week** counts notebooks updated in the last seven days.
* **Default look for existing learners.** They now see Kyoto Light, because their old choice of Warm light was never stored as a surface. Anyone can pick Paper again in Settings.

## Skipped or uncertain

* **Avatars.** The two learner avatars are not used. The only avatar slot shows the learner's own initial, and a stock face there would misrepresent them.
* **The Home bar chart from the handoff is not built.** There is no per day study data to chart truthfully. The bar style is used on Progress for topics covered by subject instead.
* **The orbital ring call to action is built but not placed** (src/components/OrbitCta.tsx). It is ready for Phase 3, for example on Labs.
* **Hover detail on the bars** uses the native tooltip. The values are also printed under each bar, so nothing depends on hover.
* **The Lab Studio keeps its own dark and light switch**, as before. Matching it to the Kyoto looks is Phase 3 work.
* **Not reviewed with a real device or a screen reader.** Checked with Playwright on Chromium at 390 and 1280 pixels wide, in both Kyoto looks.

## Open questions

1. **Merge.** Merge `feat/kyoto_ui` into `main`? A push to `main` deploys through Workers Builds.
2. **Look names.** The marketing rules say the product should not feel tied to one country. "Kyoto Light" and "Kyoto Obsidian" appear in Settings. Keep them, or rename to something like Porcelain and Obsidian?
3. **DECISIONS.md.** It has an uncommitted edit of yours (the 9 December entry), so I did not touch it. Should I add the decisions above as a new entry once yours is committed?
4. **The flaky Ctrl B test.** Fix it as a separate task?
5. **Avatars.** Where would you like them, if anywhere?
6. **Rail label.** In the rail, "Ask Taku" wraps onto two lines. It did before this work too. Shorten it to "Ask" in the rail only?
