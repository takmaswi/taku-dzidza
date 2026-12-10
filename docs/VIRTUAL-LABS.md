# Takudzidza Virtual Lab: Step A Status & Step B Integration Spec

## 1. What Shipped in Step A
- **Library hub (`/labs`):** Subject filter chips (`All`, `Maths`, `Physics`, `Chemistry`, `Biology`), local completion progress bar (`takudzidza-labs-progress` in `localStorage`), dark instrument preview cards (`src/pages/Labs.tsx`).
- **Dark Studio Workbench (`src/labs/LabShell.tsx`, `src/styles/labs.css`):** Defaults to warm Dark Studio (`#121212` linen background, `#1B1A18` panels, `#161513` stage, `#FFF8EC` cream ink, `#F2C766` honey lines/rays, `#BCCBA8` sage handles, zero drop shadows, zero coloured edge strips) with a 1-tap Light paper toggle (`takudzidza-lab-theme`).
- **Guided 3-step UX:**
  1. **Predict first (optional):** 1-question gut check before touching controls, with a 1-tap `Skip to explore` option and automatic reveal once the learner interacts.
  2. **What this shows + Try this:** Mode-aware 1-sentence explanation plus a concrete action cue that ticks off automatically when the learner drags a point or changes a slider, paired with `"Drag"` cues on canvas handles.
  3. **3-step Challenge:** Deterministic checks (`state`, `number`, `choice`) backed by pure models in `src/labs/mathModel.ts` with hints, explanations, and local completion dots.
- **6 Starter O Level Labs (lazy-loaded 1.8–2.7 KB gz each + `Mafs` 15.9 KB gz only on Maths labs):**
  1. `graph-explorer` (`GraphExplorerLab.tsx`, accepts `GraphPreset`)
  2. `circle-theorems` (`CircleTheoremsLab.tsx`, accepts `CirclePreset`, includes live `90°` corner square in semicircle mode)
  3. `ray-optics` (`RayOpticsLab.tsx`, accepts `OpticsPreset`)
  4. `ramp-forces` (`RampForcesLab.tsx`, accepts `RampPreset`)
  5. `acid-base-titration` (`TitrationLab.tsx`, accepts `TitrationPreset`)
  6. `osmosis-diffusion` (`OsmosisLab.tsx`, accepts `OsmosisPreset`)

---

## 2. Step B Roadmap (Next Fresh Chat)
Every lab already accepts an optional `preset` prop so Step B plugs straight in without rewriting lab engines:

1. **\$0 "Try it in Labs" Recommender:**
   - Pure TypeScript keyword/topic matcher (`convex/labs/match.ts` or `src/labs/match.ts`, following `convex/study/topicRules.ts` pattern) scanning:
     - Notebook pages (`Notebook.tsx`)
     - Ask Taku replies (`Chat.tsx`)
     - Progress weak topics (`Progress.tsx`)
   - Shows a quiet `"Open in Virtual Lab"` pill linking straight to `/labs/<slug>`.
2. **AI-Tailored Presets & "Snap a Problem → Live Lab" (~\$0.001/session):**
   - When a learner snaps a photo or clicks **"Practise this in Lab"** from a notebook or Ask Taku message, `MODEL_FAST` extracts a tiny `zod`-validated JSON `preset` (e.g. `{ angleDeg: 28, massKg: 4, mu: 0.25 }`) plus optional tailored numeric challenge targets.
   - **Rule:** AI never computes challenge answers — `src/labs/mathModel.ts` calculates all expected values deterministically.
   - Pass presets via URL query or Convex `labSessions` record.
3. **"Save takeaway to flashcards / Quick notes":**
   - At the end of a lab (or on completion), offer a 1-tap button calling existing flashcards/Quick notes mutations so what the learner saw enters spaced repetition (`ts-fsrs`).
4. **Schools, Classes & Marketplace Notebooks:**
   - Teachers can attach a standard or note-tailored lab to a Class assignment (`src/pages/teach/`), writing lab challenge completion & score to `MarkSheet.tsx`.
   - Marketplace sellers can tag labs included with a paid notebook.
5. **Expand Library (V2):**
   - Grow from 6 starter labs to ~20–24 O Level labs (adding simultaneous equations, trig waves, DC circuits, electrolysis, reaction rates, photosynthesis, genetics).

---

## 3. Future Note: Amayi Learn (Grades 6 & 7)
- Reuse `LabShell` and `mathModel.ts` with a `level="primary"` flag:
  - Plain everyday words (never `coefficient`, `mu`, `cos`, `subtended`, `hypertonic`, or `equivalence`).
  - More playful, game-like interactions (e.g., *"Can you slide the block safely without hitting the bumper?"*, *"Balance the see-saw"*, *"Grow the plant cell with water drops"*, fraction bars, symmetry puzzles).
