# Open items

Features promised in the app, on the landing page or on plan cards that are not built yet. Work through them in this order unless Takunda says otherwise: highest impact first, then the quickest wins. Remove an item only when it is live in production. Labels in the UI stay "Coming soon" or "Beta" until then.

## High impact
1. Audio summaries (plan cards: Standard 10 a month, Pro 60 a month; landing "Listen to your notes"). Natural voices (ElevenLabs key available from Takunda), narrated answers in different voice styles, and a 10 minute two voice overview of a notebook. Count against the audio meter in convex/plans/config.ts.
2. Weak topic spotting, out of Beta. It leads the landing page ("It learns with you"), so it must work well from the first week of use.
3. Real payments: EcoCash and Stripe for the Weekly pass ($3), Standard ($10), Pro ($20), marketplace purchases and seller payouts (guardian permission for under 18 payouts). Payments are demo only today.
4. Verified email for trials: set RESEND_API_KEY in production Convex so one trial per verified email is enforced.

## Quick wins
5. Contact email: set VITE_CONTACT_EMAIL as a Cloudflare build variable so the Contact page shows email buttons (TODO in src/pages/GetHelp.tsx).
6. Hero Listen tab: replace the device voice with a recorded ElevenLabs clip for a non science demo. Archive the unused photosynthesis mp3s in public/audio/landing/.
7. e2e specs: e2e/landing.spec.ts hero tests are out of date; bring them in line with the current landing.

## Coming soon on the landing page
8. Live study groups: learners online together sharing notebooks, with reporting and background monitoring (no age gate).
9. Paid study groups.
10. Tutoring and extra lessons booked through the app: sessions inside the app only, no private contact exchange with under 18s, everything reportable.

## Later
11. Public course pages (for example "UZ, Taxation 2, notes") that search engines can index, filled by free notebooks.
12. Verified by institution badge.
13. Teacher mode and institution plans (schools pay for their learners).
14. Fable 5.2 as a pay per use extra above Deep study, if Pro users ask for more power.

## Polish found in the 29 November screen check
15. Answer mode menu (Fast, Smart, Deep study) on Home opens upward and is cut off at the top of the screen, hiding Fast and Smart. Open it downward or flip when there is no room.
16. Upgrade screen shows only "Plans are not open yet" while PLANS_MODE is off. Testers should still see the plan cards with demo checkout; only the limits should be switched off.
17. Onboarding image on "Tell us about you" is a secondary school learner in uniform. Use an image that fits every learner (adult or neutral), since the app is for anyone.
18. Onboarding counts "Step 1 of 2" and then restarts at "Step 1 of 5". Use one continuous count.
19. Deadlines step placeholder says "Biology Paper 1" even after picking ACCA. Base it on what the learner picked (for example "Financial Reporting exam"). Style the date field to match the other inputs.
20. Accessibility step uses small unstyled browser checkboxes; style them like the study style cards.
21. Home composer placeholder says "Paste a homework question"; use wording that fits adults too, for example "Paste a question or ask for an explanation".
22. Home sun object looks like the clay style Takunda rejected; replace with a batch 7 style photographed object or remove it.
23. Pricing: mark Pro as the recommended plan, say "Everything in Standard, plus" on Pro, and list study tools on paid cards.

## Found while building attachments and guest mode (29 November 2026)
24. The other composer chips (study mode, answer mode, depth) still open upward on Home; only the paperclip opens downward there. Same cause as the answer mode menu item above.
25. Home has both the paperclip and the older "Add notes" button (which makes a notebook) side by side. Decide whether Add notes stays.
26. e2e specs for attaching in Ask Taku and for the guest app on /try (only unit and Convex tests so far).
27. A one page photo from an under 18 goes to the model without a check of the image itself; only the answer is checked. Decide whether to screen images first (costs a model call per photo).

## Found while building Progress (30 November 2026)
- Topic tracking is Beta until testers have used it. Check that Taku's drafted topic lists for common exams (CISA, ACCA papers, ZIMSEC O Level) match the syllabus well enough.
- Quizzes and flashcards find their topic by matching words. Questions that never use the topic's own words are not counted. If that misses too much, tag questions with a topic when the quiz is made.
- Ask Taku with notebooks picked does not get the plan block yet, only general chat does. Test me marks still count on topics either way.
- The crash plan covers at most 60 days and is built for the next exam only.
- Exam dates spotted in chat need an exam word and a date ("14 December", "2026-12-14", "14/12/2026"). Phrases like "in two weeks" are not spotted.
- tests/convex/plans.test.ts "a demo Weekly plan opens Smart" fails because the test does not set DEMO_CHECKOUT=on (demo checkout went off by default on 29 November). Not caused by this work.
- The local `convex dev` watchers on this machine had stopped pushing. The new functions reached the local backend by a direct push. Restart `pnpm dev:convex` if local changes stop showing.
