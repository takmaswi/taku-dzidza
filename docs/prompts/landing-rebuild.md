# Claude Code prompt: rebuild the Takudzidza landing page

Paste everything below into Claude Code in the `taku-dzidza` repo. One batch, staged commits onto `main`, each one pushed so it shows on Vercel.

---

You are rebuilding the signed out landing page of Takudzidza (`src/pages/Landing.tsx`, copy in `src/copy/en.ts` under `landing`, styles in `src/styles/pages.css` and `src/styles/base.css`). Read `SPEC.md`, `DECISIONS.md`, `HANDOFF.md`, `art/STYLE.md`, `art/BRIEF-batch-4.md` and `art/BRIEF-batch-5-landing.md` before you touch anything.

## The problem

The page sells a Zimbabwean children's homework app. It says Form 1, Form 3 Biology, ZIMSEC and Built for Zimbabwe, it opens on a child, and its main feature section is a 3D CSS ring (`.tool-ring`) that is broken on phones: wider than the screen, mirrored back faces showing through, hover only pause, no swipe, no tap, no focus, no pause control. Most of the product (marketplace, institutions, teacher mode, offline, read aloud, study modes in action) is not shown at all.

## The goal

An international, mobile first landing page for learners aged 15 to 40, anywhere, that shows the product working instead of describing it. Warm light theme (white, cream, butter, honey), textured surfaces, no flat gradients, no browns, motion everywhere it helps, and nothing hidden. Show every real feature, even ones still in demo.

## Hard rules

- No em dashes, en dashes or hyphens in any text a visitor reads. Rewrite the sentence instead.
- Logo is the three pill T mark, Education family, via the existing `BrandMark` component. Never the teal squircle mark.
- People images only as cutouts or scenes through the existing `Cutout` and `Scene` components. No arch, circle or box photo frames (`e2e/design.spec.ts` checks this). Never text on a photo.
- No new heavy dependencies. CSS and small React components. Respect `prefers-reduced-motion` and the app's `data-motion="off"`: every animation must have a designed still state.
- Anything that loops or moves for more than 5 seconds gets a visible pause button (WCAG 2.2.2).
- Nothing moves while off screen or while the tab is hidden (IntersectionObserver plus `visibilitychange`).
- Keep the CSP as is. No new inline scripts. Everything runs from the bundle.
- The prerender (`scripts/prerender.mjs`, `src/prerender.tsx`) must still render the full global page for crawlers. Update the two copy checks at the bottom of `prerender.mjs` to strings from the new copy.
- Performance budget: first screen under 400 KB, landing JS under 60 KB compressed on top of the shared shell, hero image under 120 KB, LCP under 2.5 s on a mid range Android over 4G. No video. Audio uses `preload="none"` and loads only when tapped.
- Do not delete art files. Remove only the code that used them on the landing.

## Art slots (batch 5 may or may not have landed)

Define every landing image slug in one constant at the top of `Landing.tsx`. For each new batch 5 slug (`landing-ensemble`, `learner-snap-notes`, `learner-listening`, `learner-flashcards`, `seller-notes`, `lecturer-class`, objects `sun`, `moon`, `open-book`, `headphones`, `highlighter`, `index-cards`, covers `cover-*`) use it if it exists in the generated art manifests, otherwise fall back:
- `landing-ensemble` falls back to the `home-dashboard` scene
- `learner-snap-notes` to `onboarding-2-senior-student`
- `learner-listening` to `audio-overview`
- `learner-flashcards` to `study-planner`
- `seller-notes` to `exam-coach`
- `lecturer-class` to `class-share-teacher`
- objects fall back to the drawn SVG in `ObjectArt` (already how it works)
- covers fall back to a CSS bookcloth cover using the `bookcloth-honey` texture tinted per colour
Remove `landing-hero`, `landing-form1` and `guardian-consent` from the landing.

## Page structure, top to bottom

1. **Header.** Mark plus "Takudzidza by Taku". Links: Learners, Institutions, Marketplace (anchor links on this page), Sign in. Amber pill: Start free. Becomes compact and gains a soft shadow after 40 px of scroll. On mobile, links collapse into a simple sheet menu.

2. **Hero.** Surface is the `paper-cotton` texture, never a gradient. The `sun` object sits top right (the `moon` in dark mode).
   - Eyebrow: "Takudzidza by Taku" and "Any subject. Any exam."
   - H1: "Turn your notes into a tutor that shows its working."
   - Lead: "Add your notes, a PDF, slides or a photo of your exercise book. Taku answers from your material, points to the exact page, and turns it into flashcards, practice papers and revision you can listen to."
   - Buttons: "Start free" (to `/signin?mode=signUp`) and "See it work" (smooth scrolls to the demo on mobile).
   - Under the buttons, a quiet line: "Free to start. No adverts. Your uploads never train AI."
   - **Live demo** (`src/components/landing/HeroDemo.tsx`): a phone frame built in HTML and CSS, playing a 12 second loop. (a) A photo of handwritten notes drops in and settles like paper. (b) The question "Why do leaves look green?" types itself into a composer. (c) Taku's answer streams in with a citation marker. (d) The citation pulses, the source page slides up with the line highlighted using the highlighter stroke. (e) The answer folds into a flashcard that flips to its back. (f) A small listen bar appears with a pulsing waveform. Then it loops. Pause and play button in the corner of the frame. Reduced motion shows step (d) as a still. Tapping the citation inside the demo plays step (d) on demand.
   - People: the `landing-ensemble` scene sits behind and beside the phone on desktop (left 42% stays clear for text), and below the demo on mobile, fading into the page on every edge.

3. **Curriculum strip** (`CurriculumStrip.tsx`). A slow marquee of text chips: IGCSE, A Level, IB Diploma, ZIMSEC, NSC, IEB, KCSE, WAEC, ACCA, CIMA, CFA, university courses, professional exams. Pause button, stops on hover and focus, still list for reduced motion. Text only, no exam board logos. Line above it: "Built for the exams you are actually sitting."

4. **Drop anything in** (`DropAnything.tsx`). Five tappable chips: Photo of notes, PDF, Slides, Web link, Audio. Each swaps an input card on the left and shows what Taku makes on the right (summary, flashcards, practice paper, mind map). First chip active by default. Uses `learner-snap-notes`.

5. **Every answer points to the page** (keep and upgrade the current section). The visitor taps the citation number in the sample answer and the source page slides up with the line highlighted. Second tap closes it. Keep the existing "Only my material" explanation.

6. **Study tools** (`ToolBento.tsx`). Delete `.tool-ring` and its keyframes completely. Six tiles: Flashcards, Practice papers, Scroll, Summaries, Mind maps, Study guides, each with a micro animation that only runs while visible (card flip, red marks appearing with marks in brackets, cards stacking like a feed, a summary writing itself with citation dots, a mind map growing branches, key terms ticking in). Desktop: a 3 by 2 bento grid, the Flashcards tile larger. Mobile: horizontal `scroll-snap` scroller, cards about 82% of the viewport wide so the next card clearly peeks in, dot indicator under it that tracks position, arrow buttons for keyboard users, no autorotation. Uses `learner-flashcards`.

7. **One question, four ways** (`ModeSwitcher.tsx`). A segmented control using the real modes from `STUDY_MODES` and `copy.study.modes`. Same question each time; the answer below changes shape with a smooth height transition: Learn gives a worked explanation, Test me gives a two question quiz with tappable options, Sprint gives three bullet facts with a small countdown ring, Exam prep gives a marked exam style answer with marks in brackets. This must make the modes look clearly different.

8. **Marketplace** (`MarketShelf.tsx`, section id `marketplace`). Heading: "Notes from people who passed." Line: "Buy or rent notebooks from top students and tutors, read them in the app, and let Taku answer from them. Selling your own notes? You keep 80%." A horizontal shelf of six notebook covers (batch 5 covers or the CSS fallback) with title, seller first name, subject and price in USD, each carrying a small "Sample" label. Subjects: ACCA Taxation, A Level Chemistry, Contract Law, IGCSE Mathematics, Anatomy, ZIMSEC Accounts. Buttons: "Browse the marketplace" and "Sell your notes", both to sign up. Uses `seller-notes`. Covers tilt slightly toward the cursor on desktop.

9. **Listen to your notes** (`ListenDemo.tsx`). Uses `learner-listening`. Audio comes from `public/audio/landing/` (batch 5, read `manifest.json`): `summary-calm.mp3`, `summary-upbeat.mp3` and `overview-duo.mp3`. A sample summary card with a voice toggle (Calm, Upbeat) and a play button, plus a second card "Audio overview: two voices talk through your notes" playing `overview-duo.mp3`. Use `<audio preload="none">` so nothing downloads until tapped. Show a progress ring and waveform bars that move only while playing, and the script as live captions under the player. Only one clip plays at a time. Label the section honestly: "Preview of audio overviews. Coming to every notebook." If the files are missing, fall back to the browser's own voice reading the same script (reuse `src/components/ReadAloud.tsx`).

10. **For schools, universities and institutes** (section id `institutions`). Uses `lecturer-class`. Three points: "Invite codes put a whole class in one place", "Your institution's notebooks, preloaded for every learner", "Teacher mode for classes, assignments and marking". Button: "Bring Takudzidza to your institution" (to sign up for now).

11. **Safe, private, light.** Four points: "Under 18? A parent or guardian says yes first, from their own phone." "No adverts. Nothing you upload is used to train AI." "Works on budget Android phones and slow connections, installs like an app and works offline." The fourth is the local help line (see local layer). Use the `open-book` or `highlighter` object as the art here, not a person.

12. **FAQ** (`<details>` accordion, animated open). Is it free to start? Which subjects and exams does it cover? Is my data safe? Can my school or university use it? How does the marketplace work? Does it work offline? Write short, true answers from what the code actually does today. Where something is demo only (payments), say so plainly.

13. **Final call to action.** "Open your notes. Taku is ready when you are." Button: Start free.

14. **Footer.** "Takudzidza by Taku. Takudzidza means we are learning." Help, Privacy, Terms, and a region picker (see below).

## Local layer

`src/components/landing/useRegion.ts`. Default region is Global (also what the prerender shows). On the client, guess a country from `Intl.DateTimeFormat().resolvedOptions().timeZone` (Africa/Harare to ZW, Africa/Johannesburg to ZA, Africa/Nairobi to KE, Africa/Lagos to NG, Europe/London to GB, otherwise Global). The footer picker overrides the guess and is remembered in `localStorage` (wrap in try/catch). The region only changes:
- the order of the curriculum strip (ZW: ZIMSEC first; ZA: NSC and IEB first; KE: KCSE first; NG: WAEC first; GB: GCSE and A Level first; Global: IGCSE first)
- the help line point: ZW shows "Childline 116 is one tap away, any time." with a `tel:116` link. Every other region shows "Need to talk to someone? Find a help line near you." linking to `/help`. Do not add other numbers unless they are already verified in the repo.
No layout shift when the region resolves: reserve space.

## Motion system

Add tokens to `base.css`: `--dur-tap: 180ms`, `--dur-card: 420ms`, `--dur-story: 900ms`, one shared `--ease`. Use CSS scroll driven animations (`animation-timeline: view()`) for section entrances inside `@supports`, falling back to the existing `useReveal`. Add a small `useInView` hook for starting and stopping section animations.

## Staged commits (push after each so Vercel shows it)

1. `landing: new copy and section skeleton` (copy in `en.ts`, new structure with placeholders, ring removed, prerender checks updated)
2. `landing: hero with live demo and textured surface`
3. `landing: curriculum strip and region layer`
4. `landing: drop anything in and tappable citations`
5. `landing: study tools bento and mobile scroller`
6. `landing: one question four ways`
7. `landing: marketplace shelf, listen demo, institutions`
8. `landing: safety, FAQ, final call, header and footer`
9. `landing: motion tokens, performance and accessibility pass`

Before each push run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`. Before the last push also add Playwright checks in `e2e/` at 375x812 and 1440x900: no horizontal scroll on the page, the tools scroller swipes and its dots follow, every looping element has a working pause button, the citation tap opens the source page, the mode switcher changes the answer, and reduced motion shows still states. Run `pnpm e2e`.

## When you finish

Append a dated entry to `DECISIONS.md` (landing rebuilt for an international audience, ring removed, region layer, art slots with fallbacks) and update `HANDOFF.md`. Then reply with the Vercel URL, a phone screenshot and a desktop screenshot of the first screen, and a list of anything you could not do.
