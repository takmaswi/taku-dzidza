# Build: Progress, the study planner (Takudzidza)

You are working in the Takudzidza repo on Takunda's machine. Read claude/takudzidza-handoff.md context below first, then build everything in this file as one batch with staged commits onto main. Takunda wants it working on the live site at the end, with no back and forth.

## Context you need

- Stack: React + Vite front end (src/), Convex backend (convex/), Cloudflare Worker hosting that deploys from GitHub main. Cloudflare does NOT deploy Convex.
- Production Convex: `$env:CONVEX_DEPLOYMENT = "prod:disciplined-condor-946"` then `npx convex deploy` (answer n if asked to link "anonymous-agent"). Addresses must include the region (disciplined-condor-946.eu-west-1.convex.cloud). Deploy Convex BEFORE pushing a front end that calls new Convex functions.
- PLANS_MODE is on in production. Access codes and the 14 day trial exist (convex/plans/codes.ts, convex/plans/gate.ts). Study tools count against the plan with `internal.plans.gate.take` and meter "tools".
- AI calls go through convex/ai/router.ts (OpenRouter, tiers fast, smart, deep; jsonSchema for structured replies; spend caps in convex/ai/usage.ts). Follow how convex/study/tools.ts calls it, including `admit` and `take` before the call.
- Already built (30 Nov), do not undo:
  - src/pages/Progress.tsx, first version: exam countdown from `profile.examDates` (convex/accounts/personal.ts, nextExam), flashcards due (`api.study.cards.dueCount`), three Ask Taku buttons that open `/chat?ask=<question>` (Chat.tsx puts that text in the box), and a "Topics covered and topics to work on" panel marked Coming soon. Route `/progress`, tab "Progress" in the bottom bar (Layout.tsx), five tabs with Ask Taku raised in the middle, Settings is the initial in the top bar.
  - Exam dates and subjects are asked at sign up and edited in Settings, section id "studies" (src/components/SettingsStudies.tsx).
  - Stop button in Ask Taku (chatMessages.stopped, chats.stop).

## Takunda's design and copy rules (break none of these)

- No drop shadows anywhere. No thick coloured strips on the edge of cards. Edges come from thin 1px borders.
- No em dashes, en dashes or hyphens in any text a user sees. All UI copy lives in src/copy/en.ts (tests check it for dashes and hyphens).
- No decorative dots: no separator dots, no bullet or status dots, no full stops on headings or labels.
- Plain names people understand. Light mode first, warm white and yellow, not brown.
- Features not finished are labelled Beta or Coming soon, never hidden.
- Keep testing lean: typecheck, lint, unit tests and one check of the result. No repeated e2e runs.

## What to build

1. **Topics store.** A `studyTopics` table: profileId, subject, title, status ("todo" | "covered" | "weak"), source ("draft" | "notes" | "mine"), right and wrong counts, lastStudiedAt, order, optional examLabel. Queries and mutations scoped to the signed in learner (use requireLearner): list, add, rename, delete, reorder, set status. Cap topics per learner sensibly (for example 300).

2. **Getting a topic list, three ways, all editable afterwards:**
   - Taku drafts it from the exam and subjects (for example "CISA" or "ACCA Financial Reporting"). Structured JSON from the router. Shown clearly as "Taku's draft, check it against your syllabus". Counts as one study tool.
   - Taku drafts it from one of the learner's notebooks (its sources). Counts as one study tool.
   - The learner types topics or pastes a course outline, which is split into topics without AI.

3. **Evidence, so "covered" and "weak" are honest.**
   - A topic becomes covered when the learner ticks it, or when they answer questions on it correctly (Test me in Ask Taku, practice papers, quizzes, flashcards).
   - A topic becomes weak when the learner keeps getting it wrong (for example wrong at least 2 times and more wrong than right).
   - Tagging: where answers are already marked (convex/chat/testTurns.ts, convex/study/quizzes.ts, flashcard reviews), attach the topic. Prefer asking the model to return the topic title from the learner's list in the marking it already does, rather than an extra AI call.

4. **The Progress page, full version.** Replace the Coming soon panel with:
   - Covered, left and weak counts, with a simple progress bar for the next exam.
   - A pace line from days left and topics left, in plain words. When the maths does not work, say so kindly and offer "Build me a crash plan".
   - Weak topics, each with "Practise this" (opens Ask Taku in Test me with that topic) and the topic list, grouped by subject, tickable and editable.
   - Mark topic tracking as Beta until testers have used it.

5. **Crash plan and gap quiz.**
   - "Build me a crash plan": a day by day plan to the exam date, weak topics first, saved so the learner can come back to it and tick days off. Counts as one study tool. Full crash plans on paid plans; the trial gets one.
   - "Quiz me on my gaps": opens Ask Taku in Test me with the weak topics loaded.

6. **Ask Taku knows the plan.** Add the next exam, days left, topics left and weak topics to the context Ask Taku already builds (convex/chat/chats.ts, context and the prompt), short and only when the learner has a plan, so answers like "what should I study today" use it.

7. **Exam dates from conversation (stretch, do last).** When a learner tells Ask Taku an exam date ("my CISA exam is on 14 December"), show a small "Add to Progress" button under the answer that saves it to examDates. Never save without the tap.

8. **Home snapshot.** One small card on Home: the next exam countdown and today's single best move (one weak topic with "Practise this", or flashcards due). Thin border, no shadow, closable is not needed.

9. **Under 18s.** Keep every existing safety rule. Nothing here changes what under 18s can see or send.

## Finish

- Typecheck, lint, unit tests once. Add unit tests for the pace maths and the covered and weak rules.
- Run the app against a local Convex once and click through Progress with a test account.
- `npx convex deploy` to production, then commit in stages (backend, page, Home card, docs) and push to main.
- Update claude/takudzidza-handoff.md is a claude.ai project doc you cannot reach; instead add a short section to HANDOFF.md and OPEN_ITEMS.md in the repo describing what was built and anything left.
- End by telling Takunda in plain words what to test on his phone.
