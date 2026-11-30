# Landing copy v3 (for Claude Code)

Apply to `src/copy/en.ts` under `landing` and the components that render it. Keys are `section.key`. Keep any key not listed unchanged. Rules for all visible text: no full stop at the end of headings, eyebrows, buttons, tabs, chips, labels, list points or one line captions; body paragraphs keep normal punctuation; no hyphens, en dashes or em dashes. Never mention adverts, ads or AI training anywhere on the landing page.

## nav
Unchanged: Learners, Institutions, Marketplace, Sign in, Start free.

## hero
- Remove the eyebrow line and its element.
- `hero.title`: The AI that studies with you
- `hero.lead`: Not another chatbot. Takudzidza learns from your own notes, shows you the page behind every answer, adapts to how you learn and finds the topics you keep missing.
- `hero.start`: Start free
- `hero.see`: See how it works
- `hero.quiet`: three items, each with a small check icon, no full stops: Free to start | Works on any phone | Every subject, every level

## demo
- `demo.steps`: Tutor | Practise | Listen | Marketplace | Class
- `demo.tapStep`: Tap to explore

## strip
- `strip.line`: Made for the exam you are actually sitting

## drop
- `drop.eyebrow`: Bring your own notes
- `drop.title`: Snap it, upload it, paste it. Your AI takes it from there
- `drop.body`: Exercise book photos, lecture PDFs, slides, web pages. Whatever you study from becomes something you can study with.
- `drop.inputLabel`: You add
- `drop.outputLabel`: You get

## cite
- `cite.eyebrow`: AI that shows its working
- `cite.title`: No guesses. Just the page it came from
- `cite.body`: Every answer links straight to the line in your notes, so you can check it in a second. Turn on Only my notes and your AI sticks to your material and nothing else.
- `cite.hint`: Tap the number

## tools
- `tools.eyebrow`: Study tools
- `tools.title`: Six ways to make it stick
- add `tools.body`: Your AI builds the revision. You just learn.
- `tools.items.cards.line`: They come back right before you would forget
- `tools.items.paper.line`: Exam style questions, marked like the real thing
- `tools.items.scroll.line`: Revision you can swipe through like your feed
- `tools.items.summary.line`: A whole chapter in a minute, every point sourced
- `tools.items.mindmap.line`: See how a whole topic fits together
- `tools.items.guide.line`: Key terms and the mistakes examiners love to catch

## progress (NEW section, after tools)
- `progress.eyebrow`: Your progress
- `progress.tag`: Beta
- `progress.title`: Knows where you struggle
- `progress.body`: Your AI keeps track of every quiz, flashcard and practice paper, spots the topics you keep missing, and builds practice around them. Before your exam, it brings them back so nothing slips.
- Visual: a card with four topic bars: Photosynthesis (strong), Cell structure (good), Respiration (needs work), Enzymes (needs work), each with a short label, and a honey "Practise this" button beside the weakest. Bars fill in when the card comes into view.
- `progress.cta`: Practise this

## modes
- `modes.eyebrow`: Study modes
- `modes.title`: Study the way today needs
- `modes.body`: New topic? Learn it. Think you know it? Get tested. Ten minutes before class? Sprint. Paper next week? Exam prep. Same AI, four very different ways to teach.
- `modes.exam.note`: Marked point by point, the way examiners do

## groups (NEW section, after modes)
- `groups.eyebrow`: Study together
- `groups.tag`: Coming soon
- `groups.title`: Revise with friends, live
- `groups.body`: Start a session, invite your friends with a link, and share a notebook. Your AI quizzes the whole group and the scores update as you answer.
- Visual: a card showing a session named "Biology revision", four avatar initials with green online rings, one live quiz question, and a small live scoreboard with four names and points.

## market
- `market.eyebrow`: Marketplace
- `market.title`: Study from the people who aced it
- `market.body`: Rent or buy notes from top students and tutors, then ask your AI anything about them. Got great notes yourself? Sell them and keep 80%.
- `market.browse`: Browse notes
- `market.sell`: Sell your notes
- `market.note`: Sample listings. Payments are a demo for now, so no real money changes hands.

## listen
- `listen.eyebrow`: Listen
- `listen.title`: Revise on the bus, at the gym, on the walk home
- add `listen.body`: Your notes, read out in voices that sound human, or turned into a short conversation between two hosts.
- `listen.honest`: A preview of audio overviews, coming to every notebook
- `listen.overviewTitle`: Two voices talk you through your notes

## institutions
- `institutions.eyebrow`: For schools and universities
- `institutions.title`: Give every learner an AI tutor that knows your course
- `institutions.points`: One invite code and the whole class is in | Your notebooks, ready for every learner from day one | Set work, see who handed in, and mark faster
- `institutions.cta`: Bring Takudzidza to your school

## safe (becomes the privacy section)
- `safe.eyebrow`: Private by default
- `safe.title`: Your notes stay yours
- `safe.points`: We never sell your notes | Delete a file, a notebook or your whole account any time | Runs smoothly on budget phones and slow connections
- Remove the help line point and the region based help line from the landing page (helpZW, helpOther and their links). Keep those strings for the Help page.

## faq
- `faq.title`: Good questions
- items, in this order:
  1. How is this different from ChatGPT? | ChatGPT answers from the whole internet and can make things up. Takudzidza answers from your own notes, shows you the exact page, and builds your revision from it.
  2. Is it free to start? | Yes. Creating an account and studying is free, with no card needed. There is a fair daily limit on how much the AI answers. Paid plans are coming.
  3. Which subjects and exams does it cover? | Any subject you have notes for. School exams, university courses and professional exams all work, and Exam prep marks answers point by point.
  4. Is my data safe? | Your notes are yours. We never sell them, and you can delete anything in Settings at any time. Our Privacy page explains exactly how your information is used.
  5. Can younger learners use it? | Yes, from Form 1. Learners under 18 need a parent or guardian to say yes from their own phone, and help is always one tap away in the app.
  6. Can my school or university use it? | Yes. Institutions get invite codes, can load their own notebooks for every learner, and teachers get classes, assignments and marking.
  7. How does the marketplace work? | Sellers aged 18 or over list notebooks to rent or buy, and every listing is checked before it goes live. Buyers read in the app and ask the AI about them. Sellers keep 80%. Payments are a demo for now.
  8. Does it work offline? | Partly. The app opens without a connection, but notebooks and the AI need one for now. Offline notebooks are planned.

## final
- `final.title`: Ready when you are
- add `final.body`: Add your first notes in under a minute. It is free.
- `final.cta`: Start free

## footer
Unchanged.

## Outside the landing page
- `src/copy/legal.ts` (Privacy page): replace "We do not show adverts. Your material is not used to train AI models." with "We use what you add to run and improve Takudzidza. We will never sell your notes, and if we ever use them to train AI models, we will ask you first."
- Help page: make sure the Childline 116 line and the "find a help line" link appear there (move them if they only existed on the landing page).
