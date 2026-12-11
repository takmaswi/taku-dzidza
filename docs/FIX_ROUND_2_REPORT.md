# Fix round 2 report

11 December 2026

Sections 1 to 9 of docs/FIX_ROUND_2.md are done, each in its own commit on main, and pushed. Cloudflare builds main on every push; the build of 96bd764 finished with success. No Convex functions changed, so Convex needs no deploy.
After the sections, the standing rule of thin 1px borders only was applied across the app in one more commit.
After each section: build, typecheck, unit tests, and the e2e specs for the pages touched. Then screenshots of every changed page at 390x844 and 1366x768 in Daylight and Obsidian, and the six review answers below. Unit tests now: 699 of 699.

## Commits

- be17af3 fix: no drop shadows anywhere, depth from surface and a 1px hairline
- 9060828 feat: Today is its own page, flashcards are one small last line
- bb02b12 fix: notebook flashcards clutter
- 3195853 fix: phone keyboard and forms
- b84b147 fix: the topics exam box is the only field in its form, so Enter reads Done
- d7e264d feat: Home on phones greets with Hi and the name
- c2bb825 feat: Progress setup in one card, two columns, honey pressed chips, no repeated titles
- aaf8b82 feat: Marketplace built to convert
- 320b596 fix: the dock comes back after the tap that left a field has landed
- 674f9e2 fix: main actions are buttons, not underlined text
- 96bd764 fix: the saved look paints first, with no cream loading screen
- a71c5ec fix: thin 1px borders only, no thick coloured strips

## 1. No drop shadows anywhere

Commit: be17af3

- Every depth shadow is gone: the shadow tokens are none, the peeking stack under the next move card and the exam card is removed, and hover lifts move without a shadow.
- Inset rings that drew edges became 1px outlines. Focus rings stay (2 to 3px, no blur).
- A unit test reads every stylesheet and fails on any box shadow that is not none or a focus ring, including shadows hidden in a custom property.

Checks: New unit test, build, typecheck, unit tests, and screenshots of every page in both looks.

Review:

1. Can you see where every card ends? Yes, 1px hairline on every card in both looks; Obsidian cards keep a lighter surface.
2. Is anything cut at the fold? No; Home next move sits below the dock on a phone by design and scrolls.
3. Is there one clear focal point? Yes, greeting and ask box on Home, page heading elsewhere.
4. Is the spacing even? Yes, the peek stack margin under the next move card is gone.
5. Any stuck states? None.
6. Would a senior product designer ship it? Yes.

Screenshots (before and after) are in the PDF: Progress, Obsidian, 1366x768; Home, Daylight, 390x844.

## 2. Today is its own page, flashcards demoted

Commit: 9060828

- New page at /today: the exam countdown, then today's crash plan topics with a tick (or up to three weak then todo topics), then one small line for flashcards at the very end.
- With no exam and no topics, /today shows one setup card that leads to Progress setup.
- The Today tile on Home links to /today. The hidden Today panel on Home is gone. Your next move uses the top Today item and never leads with flashcards.
- The Today tile count is now topics only; flashcards no longer add to it.

Checks: Today unit tests updated (11). Kyoto, progress and home fold e2e: 6 of 6 passed.

Review:

1. Can you see where every card ends? Yes, countdown, topics and setup cards all have a hairline.
2. Is anything cut at the fold? Today fits above the fold at both sizes; Home next move sits below the dock on a phone and scrolls.
3. Is there one clear focal point? The countdown, or the setup card when empty.
4. Is the spacing even? Even; the flashcards line sits small and last.
5. Any stuck states? None.
6. Would a senior product designer ship it? Yes. The top bar repeats the page title; fixed in section 6.

Screenshots (before and after) are in the PDF: Before: Home, with Today as a panel further down. After: /today. Daylight, 390x844; After: /today with nothing set up, Obsidian, 390x844; After: /today, Daylight, 1366x768.

## 3. Notebook flashcards clutter

Commit: bb02b12

- The separate due cards card is gone. When the Flashcards tool is open, one line shows how many cards are due with a Start review button.
- Under an answer the actions are Quiz me on this and Explain it simpler; the five flashcards chip is gone.

Checks: Study e2e: 2 of 2 passed, with a new step for the review line. Notebooks e2e passed on desktop; its phone citation journey fails at the Taku uses chip, as it did before this round.

Review:

1. Can you see where every card ends? Yes; the review line has a hairline inside the tools panel.
2. Is anything cut at the fold? The Flashcards form and review line fit at 1366; on a phone the sheet scrolls to Made from this notebook.
3. Is there one clear focal point? The open tool's primary button.
4. Is the spacing even? Even; chips under an answer now fit on one row at 1366.
5. Any stuck states? None.
6. Would a senior product designer ship it? Yes.

Screenshots (before and after) are in the PDF: Study tools with Flashcards open, Daylight, 390x844; Study tools with Flashcards open, Obsidian, 1366x768.

## 4. Phone keyboard and forms

Commit: 3195853, b84b147, 320b596

- While a text field has focus the bottom dock steps aside, and on a phone the field is brought to the middle of the space the keyboard leaves.
- Every field has the right Enter key label (Next, Done, Search or a new line), and Next moves to the next field.
- Placeholders are short enough to fit at 360px. The date field matches the text fields' height and lines up left.
- Found later in section 8 and fixed: the dock came back the moment a tap left a field, which moved a button near the bottom out from under the tap. It now comes back 250 ms later.

Checks: New keyboard e2e on a 390x844 phone with the keyboard open: 2 of 2 passed. Progress e2e passed. The journeys e2e for an adult who signs up and deletes the account fails on both screens while looking for a Contact us link on Home, as it did before this round.

Review:

1. Can you see where every card ends? Yes.
2. Is anything cut at the fold? With the keyboard up the focused field sits in the visible space and the dock is gone.
3. Is there one clear focal point? The focused field.
4. Is the spacing even? Even; placeholders are no longer cut with dots.
5. Any stuck states? None; the dock returns on blur (checked in e2e).
6. Would a senior product designer ship it? Yes. Date fields open the phone's picker, not a keyboard, so the dock stays while a date is picked.

Screenshots (before and after) are in the PDF: Settings, subject box focused with a 300px keyboard, Daylight, 390x844; Onboarding, Daylight, 390x844.

## 5. Home on phones says Hi and the name

Commit: d7e264d

- Below 900px Home opens with Hi and the learner's name, without the sky art, so the tiles and the next move start higher. Desktop is unchanged.

Checks: Design, kyoto, home fold and hardening e2e passed, except the hardening phone test Guide me in chat, which waits for the How Taku answers chip and failed before this round too.

Review:

1. Can you see where every card ends? Yes.
2. Is anything cut at the fold? Better; on a phone the next move card now starts above the dock.
3. Is there one clear focal point? Hi and the name, then the ask box.
4. Is the spacing even? Even; the hero no longer pushes the tiles down.
5. Any stuck states? None.
6. Would a senior product designer ship it? Yes. Desktop is unchanged.

Screenshots (before and after) are in the PDF: Home, Daylight, 390x844; Home, Obsidian, 390x844.

## 6. Progress

Commit: c2bb825

- A pressed chip is honey with ink text. A unit test checks it reaches 4.5:1 in every look; the old Obsidian pressed chip was below 1.5:1.
- Setup is one card with two steps: the exam date and the topics. It fits above the fold at 1366x768.
- Beta shows once. From 1200px wide Progress has two columns.
- A page title shows once: the top bar title hides wherever the page has its own heading.

Checks: Contrast unit test for chips. Progress, kyoto and keyboard e2e all passed, including the fold check at 1366x768.

Review:

1. Can you see where every card ends? Yes.
2. Is anything cut at the fold? The setup card fits at 1366x768 (checked in e2e); with topics, both columns start above the fold.
3. Is there one clear focal point? The setup card, or the exam countdown once set up.
4. Is the spacing even? Even; the setup steps share one divider line.
5. Any stuck states? Pressed chip is honey with ink, no low contrast state left.
6. Would a senior product designer ship it? Yes.

Screenshots (before and after) are in the PDF: Progress with nothing set up, Daylight, 1366x768; Progress, Obsidian, 1366x768; Progress, Daylight, 390x844.

## 7. Marketplace built to convert

Commit: aaf8b82

- The top of the page is a honey pitch with facts from the code: sellers keep 80 percent of every sale and rental, their share is ready to pay out to their mobile money number 7 days after each sale, notes can be sold outright or rented for 7, 30 or 90 days, and the first chapters can be free. The primary button is Sell your notes. On phones the pitch keeps the first two facts so search stays on the first screen.
- Search, then subject chips built from the notes listed now.
- An empty search or subject shows an invitation to be its first seller, with a Sell your notes button.
- The questions about selling moved into a sheet behind one Questions about selling button at the bottom, next to Seller terms.
- A search on a phone now closes the keyboard so the results show.

Checks: New marketplace e2e (pitch, search on the first screen, questions sheet, first seller invitation): 2 of 2 passed. The older seller journey e2e has been out of date since 28 November, when the listing form changed, and was not rewritten this round.

Review:

1. Can you see where every card ends? Yes. The pitch is a solid honey band; listing cards and the first seller panel have 1px lines; the FAQ sheet has its own panel.
2. Is anything cut at the fold? No. On phones the pitch keeps the two money facts and puts both buttons on one row, so search and subject chips sit on the first screen above the dock. At 1366 the pitch, search, subjects and filters all fit with the first listings showing.
3. Is there one clear focal point? The honey pitch with the ink "Sell your notes" button. Search is the second thing the eye meets.
4. Is the spacing even? Even page stack gaps; facts share one hairline rhythm; the footer buttons are centred under a line.
5. Any stuck states? None. An empty search or subject shows the first seller invitation with a button; All subjects returns to browsing; the FAQ sheet closes with Done. Found and fixed: on phones the search box kept focus after Enter, so the keyboard stayed up; submitting now closes it on touch screens.
6. Would a senior product designer ship it? Yes.

Screenshots (before and after) are in the PDF: Marketplace, Daylight, 390x844; Marketplace, Obsidian, 1366x768; After: a subject nobody sells yet, and the questions sheet, Obsidian, 390x844.

## 8. Text links doing button jobs

Commit: 674f9e2

- Now ghost pills: Settings Your plan, Access code, Contact us, Privacy notice and Terms of use; Not listed? Add it; Home See all; Read the seller terms; the cross link on the privacy and terms pages; Skip in onboarding; Sign out on the guardian and too young screens; Show older chats; Send a new code and Back when signing in; Not now; Skip to explore in labs; a class's shared outputs.
- Create account and Start for free: Start for free is no longer in the code (it was removed before this round), and Create account is a tab and a button. The underlined text Takunda most likely saw is the start dialog's Not ready? Ask 3 questions without an account, which shows when guest mode is on, as in production. It is now a quiet button with no underline.
- A new e2e lists every underlined link or button on each page, signed out and signed in, on phone and desktop, with plans on as in production, and fails on any outside a paragraph of prose or the footer.

Checks: Underline e2e: 4 of 4 passed. Orgs, home fold and kyoto e2e: one orgs phone failure led to the dock fix in section 4; after it orgs and keyboard passed 8 of 8.

Review:

1. Can you see where every card ends? Yes, every card keeps its 1px line; the new pills have their own 1px ghost border.
2. Is anything cut at the fold? No. The Settings row wraps onto two lines on phones with Sign out under it; See all sits at the end of the Your notebooks heading.
3. Is there one clear focal point? Unchanged on each page. The new pills are small ghost pills, so they read as secondary to each page's main button.
4. Is the spacing even? Pill rows use the shared .actions gap; Not listed? Add it and Set up my school stack with the same gap.
5. Any stuck states? None. Found and fixed: on phones the dock came back the moment a tap left a text field, so the page got shorter and a button near the bottom slid away from the tap (Not listed? Add it, the marketplace invitation). The dock now returns 250 ms later.
6. Would a senior product designer ship it? Yes.

Screenshots (before and after) are in the PDF: Settings link row, Daylight, 390x844; Not listed? Add it, Daylight, 390x844; Home See all, Obsidian, 390x844.

## 9. Loading screen flash

Commit: 96bd764

- A small script in the head of index.html puts the look saved on the device on the page before the first paint: light or dark, clean or textured, and high contrast as the account last had it (the device now keeps a copy).
- For a signed in visit the loading screen paints from the same tokens as the app. A public page drops the app look before it paints. The Loading text is centred.
- The security policy allows the script by its hash, in vercel.json, public/_headers and the Worker.

Checks: New boot e2e (the look is on the page before the app script runs, the loading screen and the page after it share one background, a public page drops the app look): 4 of 4 passed. Header unit tests updated. The production security check passed with no console errors and no policy violations. Looks, home fold and progress e2e: 9 of 10, and the chats panel Ctrl B test passed when run again.

Review:

1. Can you see where every card ends? Not applicable to the loading screen; Progress after it is unchanged.
2. Is anything cut at the fold? No.
3. Is there one clear focal point? The word Loading, centred, in the look's soft text colour. Before it sat a quarter of the way across on wide screens because paragraphs have a reading width; it is centred now.
4. Is the spacing even? The same 3rem top space as before.
5. Any stuck states? None. A signed in visit to a public page (privacy) drops the app mark before it paints; a signed out visit keeps the public look. e2e/boot.spec.ts checks both, and that the loading screen and the page after it share one background.
6. Would a senior product designer ship it? Yes. Before, Daylight and Obsidian both showed the cream Paper loading screen; now each shows its own.

Screenshots (before and after) are in the PDF: Loading screen, Obsidian, 390x844; Loading screen, Daylight, 390x844; Loading screen, Obsidian, 1366x768.

## Also: thin 1px borders only

Commit: a71c5ec

- The standing rule says thin 1px borders only and no thick coloured strips. Pills, fields, chips and dashed tiles went from 1.5px to 1px, and the honey strips on quotes and added notes, the picked plan, the picked composer choice, the drop zone and the practice paper rule went to 1px.
- A unit test fails on any border wider than 1px, except three drawn objects: the lab slider knob, the badge medal and a tick drawn with two border sides.

Checks: Unit tests 699 of 699. Keyboard, design and progress e2e passed after the date field height was tied to the line height.

Screenshots (before and after) are in the PDF: A notebook answer with Taku's idea, Obsidian, 390x844; Settings, Your studies, Daylight, 390x844.

## Not done or kept

- Section 10, Explore and Make a document, was not started, as asked.
- The marketplace seller journey e2e has been out of date since 28 November (the listing form now starts from a notebook with paid or free). It was not rewritten this round; the new marketplace page e2e covers what section 7 changed.
- These e2e tests failed before this round and still fail: the adult sign up and delete journey (no Contact us link on Home when signed in), the phone citation journey in notebooks and the phone Guide me in chat test (both wait for a composer chip). The chats panel Ctrl B test failed once and passed when run again.
- The clipped buttons under the marketplace header did not show at 390x844 or 1366x768 in either look. The buttons now sit inside the pitch, away from the header. If Takunda still sees it, a screenshot from his phone would pin it down.
- Forgot your password? and I have an access code on the sign up form are text buttons that underline only on hover. They are secondary and were left as they are.
- The phone status bar colour (theme colour in index.html) stays cream while the page loads. It was not part of section 9.
- Kept on purpose: the soft paper shadow drawn inside the object illustrations (an SVG drawing filter, not a box shadow), the ring on the lab slider knob and the ring on the badge medal.

## Open questions

1. Marketplace payments: the code has one payment provider, demo, with Paynow planned. When should real mobile money payments go live?
2. Phone status bar: should it follow the look (white for Daylight, near black for Obsidian) while the app loads?
3. Marketplace on phones: the pitch shows two of the four facts so search stays on the first screen. Is that the right pair (what sellers keep, and when it is ready to pay out)?
4. Should the out of date seller journey e2e be rewritten in the next round, with the notebook based listing form?
5. The Today tile now counts topics only. Should flashcards due show anywhere on Home, or only as the small line on /today?
