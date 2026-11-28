# Open items

Features promised in the app, on the landing page or on plan cards that are not built yet. Work through them in this order unless Takunda says otherwise: highest impact first, then the quickest wins. Remove an item only when it is live in production. Labels in the UI stay "Coming soon" or "Beta" until then.

## High impact
1. Audio summaries (plan cards: Standard 10 a month, Pro 60 a month; landing "Listen to your notes"). Natural voices (ElevenLabs key available from Takunda), narrated answers in different voice styles, and a 10 minute two voice overview of a notebook. Count against the audio meter in convex/plans/config.ts.
2. Weak topic spotting, out of Beta. It leads the landing page ("It learns with you"), so it must work well from the first week of use.
3. Real payments: EcoCash and Stripe for the Weekly pass ($3), Standard ($10), Pro ($20), marketplace purchases and seller payouts (guardian permission for under 18 payouts). Payments are demo only today.
4. Verified email for trials: set RESEND_API_KEY in production Convex so one trial per verified email is enforced.

## Quick wins
5. Guest upload on /try: guests can ask 3 Fast questions but cannot yet upload their 5 pages.
6. Contact email: set VITE_CONTACT_EMAIL as a Cloudflare build variable so the Contact page shows email buttons (TODO in src/pages/GetHelp.tsx).
7. Hero Listen tab: replace the device voice with a recorded ElevenLabs clip for a non science demo. Archive the unused photosynthesis mp3s in public/audio/landing/.
8. e2e specs: e2e/landing.spec.ts hero tests are out of date; bring them in line with the current landing.

## Coming soon on the landing page
9. Live study groups: learners online together sharing notebooks, with reporting and background monitoring (no age gate).
10. Paid study groups.
11. Tutoring and extra lessons booked through the app: sessions inside the app only, no private contact exchange with under 18s, everything reportable.

## Later
12. Public course pages (for example "UZ, Taxation 2, notes") that search engines can index, filled by free notebooks.
13. Verified by institution badge.
14. Teacher mode and institution plans (schools pay for their learners).
15. Fable 5.2 as a pay per use extra above Deep study, if Pro users ask for more power.
