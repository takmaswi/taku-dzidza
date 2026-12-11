# Kyoto Light + Kyoto Obsidian UI Handoff

This document captures the finalized visual direction, exact design tokens, bespoke artwork assets, fluid motion specs, and execution order agreed during our UI/UX design exploration so Claude Code can implement everything cleanly while image generation is already complete.

---

## 1. Recommended Execution Order

1. **First — Step B, Batch 1 (Virtual Labs Matcher & Links)**
   - Implement `src/labs/match.ts` ($0 pure TypeScript keyword/topic matcher mapping text to at most one of the 6 starter labs) + unit tests (including non-matching cases).
   - Add `"Open in Virtual Lab"` quiet pills inside Ask Taku (`src/pages/Chat.tsx`), Notebooks (`src/pages/Notebook.tsx`), and Progress weak topics (`src/pages/Progress.tsx`) linking to `/labs/<slug>?from=...`.
   - Handle the `from` query param in `src/pages/LabPage.tsx` / `src/labs/LabShell.tsx` so the exit link returns cleanly to that chat, notebook, or Progress.
   - **Why first:** Gets the new `"Open in Virtual Lab"` pills into `Progress.tsx` *before* `Progress.tsx` is restyled in Phase 2, avoiding duplicate styling work.

2. **Second — Kyoto UI Phase 1 (Design System & Theme Engine)**
   - Wire the 4-look theme system (`Kyoto Light`, `Kyoto Obsidian`, `Paper`, `Linen`) into `src/styles/tokens.css`, `src/theme.ts`, and `src/components/ThemePicker.tsx`.
   - Move High Contrast (`data-contrast="true"`) to an independent Accessibility toggle in Settings (`src/pages/Settings.tsx`) so it layers orthogonally on top of Light/Dark without occupying theme slots.
   - Add fluid motion primitives and display typography pairing.
   - Update `tests/unit/palette.test.ts`, `tests/unit/theme.test.ts`, and `tests/unit/contrast.test.ts`.

3. **Third — Kyoto UI Phase 2 (Shell + Home + Notebooks + Progress)**
   - Restyle desktop Left Rail + mobile Floating Pill Dock in `src/styles/shell.css` and `src/components/Layout.tsx`.
   - Redesign `src/pages/Home.tsx`, `src/pages/Notebooks.tsx`, and `src/pages/Progress.tsx` using the Kyoto Light & Obsidian token system and the pre-generated artwork in `public/art/kyoto/`.

4. **Fourth — Kyoto UI Phase 3 (Remaining Pages)**
   - Extend the same visual polish to `Chat.tsx`, `Notebook.tsx`, `Labs.tsx`, `LabPage.tsx`, `Review.tsx`, `Settings.tsx`, and `SignIn.tsx` / `Onboarding.tsx`.

---

## 2. Locked-In 4-Look Theme Architecture

Use two orthogonal data attributes on `:root` (`document.documentElement`) alongside existing `data-contrast="true"` and `data-motion="off"`:
- `data-theme="light" | "dark"` (learners' explicit choice; never auto-follow OS `prefers-color-scheme: dark` per `tests/unit/theme.test.ts`).
- `data-surface="clean" | "textured"` (`clean` is the new default!).

| Look Name | `data-theme` | `data-surface` | Role |
| :--- | :--- | :--- | :--- |
| **Kyoto Light** *(Default)* | `light` | `clean` | Crisp porcelain white, borderless cloud depth, Ultramarine + Warm Honey + Soft Matcha |
| **Kyoto Obsidian** *(OLED HD)* | `dark` | `clean` | Pitch-black OLED carbon (`#07080A`), crisp specular hairlines, Cobalt + Warm Honey + Mint |
| **Paper** *(Warm Textured)* | `light` | `textured` | Existing cotton-paper + honey bookcloth look (preserved as option 3) |
| **Linen** *(Dark Textured)* | `dark` | `textured` | Existing charcoal-linen dark look (preserved as option 4) |

> **Accessibility:** Keep `data-contrast="true"` working on top of both `light` and `dark` as an Accessibility switch in Settings, rather than spending 2 of the 4 `ThemePicker` slots on it.

---

## 3. Exact Color Tokens (Sanzo Wada Informed)

### Kyoto Light (`data-theme="light"` + `data-surface="clean"`, Default)
- **Canvas:** `#FFFFFF` (Porcelain)
- **Surface / Cloud:** `#F4F6F9` (Cool Mist)
- **Raised Card:** `#FFFFFF` with borderless ambient shadow (`0 12px 32px -12px rgba(16, 20, 32, 0.10), 0 2px 6px -1px rgba(16, 20, 32, 0.04)`)
- **Primary Ink / Anchor Cards / Dock:** `#101420` (Sumi Navy)
- **Peeking Stack Card:** `#1C2336`
- **Hairline:** `rgba(16, 20, 32, 0.08)`
- **Text:** `#101420` (primary), `#6B7280` (soft/secondary)
- **Primary Action / Cobalt:** `#3A5BFF` (Ultramarine; text on it `#FFFFFF`; soft tint `#DCE5FF`, text on tint `#1D35B5`)
- **Brand Signature / Accent:** `#F5C04E` (Warm Honey; text on it `#101420`)
- **Matcha Mint:** `#D2EED9` (soft fill, text on it `#101420`)
- **Coral Pop / Urgent:** `#FF6B4A` (text on it `#FFFFFF`)
- **2x2 Study Queue Tiles (Home):**
  - All Notes: `#F4F6F9` (text `#101420`)
  - Due Today: `#F5C04E` (text `#101420`)
  - Active: `#DCE5FF` (text `#101420`)
  - Weak Spots: `#D2EED9` (text `#101420`)
- **Bar Chart:** Track `#F4F6F9`, soft bars `#DCE5FF`, peak bar `#101420` with `#F5C04E` value cap pill.

### Kyoto Obsidian (`data-theme="dark"` + `data-surface="clean"`, OLED HD)
- **Canvas:** `#07080A` (OLED Carbon)
- **Surface / Rail:** `#111216` (Obsidian Surface)
- **Raised Card:** `#181A20` (Raised Graphite) with `1px solid rgba(255, 255, 255, 0.09)` hairline
- **Peeking Stack Card:** `#21242C`
- **Text:** `#FFFFFF` (primary), `#9CA3AF` (soft/secondary)
- **Cobalt:** `#4D73FF` (soft tint `rgba(77, 115, 255, 0.20)`, text `#93B0FF`)
- **Warm Honey:** `#F5C04E` (text on it `#07080A`)
- **Mint:** `#4FE3B5` (text on it `#07080A`)
- **Coral Pop:** `#FF6B4A` (text on it `#FFFFFF`)
- **2x2 Study Queue Tiles (Home):**
  - All Notes: `#14161B` (text/num `#FFFFFF`)
  - Due Today: `#F5C04E` solid Warm Honey (text/num `#07080A` — focal OLED pop!)
  - Active: `#151D38` (text `#DCE5FF`, num `#7DA0FF`)
  - Weak Spots: `#102620` (text `#A7F3D0`, num `#4FE3B5`)
- **Bar Chart:** Track `#111216`, soft bars `#283254`, peak bar `#4D73FF` with `#F5C04E` value cap pill (`#07080A` text).

---

## 4. Bespoke Artwork in `public/art/kyoto/`

All 6 illustrations are already generated, placed in `public/art/kyoto/`, and feature Black student characters and 3D avatars:

| File | Usage | Blending Rule (CRITICAL: No boxes/frames!) |
| :--- | :--- | :--- |
| `/art/kyoto/hero-learner-light.jpg` | Light Mode hero / Welcome / Home | Render directly on `#FFFFFF` with `mix-blend-mode: multiply` |
| `/art/kyoto/hero-learner-dark.jpg` | Dark Mode hero / Welcome / Home | Render directly on `#07080A` / dark canvas with `mix-blend-mode: screen` |
| `/art/kyoto/doodle-notebooks-light.jpg` | Light Mode Notebooks spot doodle | Render directly on `#FFFFFF` with `mix-blend-mode: multiply` |
| `/art/kyoto/doodle-notebooks-dark.jpg` | Dark Mode Notebooks spot doodle | Render directly on `#07080A` with `mix-blend-mode: screen` |
| `/art/kyoto/avatar-learner-1.jpg` | 3D Black male learner avatar | Circular `rounded-full object-cover` |
| `/art/kyoto/avatar-learner-2.jpg` | 3D Black female learner avatar | Circular `rounded-full object-cover` |

> **Rule:** Never trap the hero or doodle illustrations inside rounded boxes, cards, or arches. Let them float directly against the page background using `mix-blend-mode: multiply` (Light) and `mix-blend-mode: screen` (Dark).

---

## 5. Typography, Fluid Motion & Craft Details

- **Typography:**
  - Display headings & oversized tabular stat numbers: `Plus Jakarta Sans` (or `Satoshi` if self-hosted; keep local `@fontsource` imports so no external CDN dependency breaks offline/CSP). Use **mixed-weight editorial contrast** (`font-weight: 300` paired with `font-weight: 800`, `-0.03em` tracking) on hero lines like `"Turn Notes Into Top Results."`.
  - Body text: `Inter` (`400`, `500`, `600`).
  - Lab readouts & tabular badges: `JetBrains Mono` (`tabular-nums`).
- **Fluid Motion (Strictly gated on `:root:not([data-motion="off"])` and `@media (prefers-reduced-motion: no-preference)`):**
  - **Animated Honey Brush-Stroke Underline:** Curved SVG path under key accent words (`stroke-dasharray` / `stroke-dashoffset` draw-in + subtle honey shimmer).
  - **Tactile Spring & Click Ripples:** Interactive cards, rail buttons, and dock pills get `cubic-bezier(0.34, 1.56, 0.64, 1)` hover/press springs plus a lightweight radial click ripple from pointer coordinates.
  - **Floating Art:** Gentle `6s ease-in-out infinite` `translateY(-6px)` bob on standalone hero illustrations.
  - **Orbital Ring CTA:** Circular ink/honey CTA button surrounded by an asymmetric SVG orbital arc that rotates `52deg` on hover.

---

## 6. Repo Constraints & Test Guardrails

- **Do NOT edit `CLAUDE.md` or anything inside `.claude/`.**
- **Copy rule (`tests/unit/copy.test.ts`):** All user-facing strings in `src/copy/en.ts` must avoid hyphens, en dashes, and em dashes. Use original Takudzidza copy (e.g., `"Turn Notes Into Top Results."`, `"Ask Taku, drill weak spots, walk in ready."`, `"You're smarter than your marks"` — do NOT copy `"Your brain called, it wants more"` into the product).
- **Marketing rules (`AGENTS.md`):** Positive outcome framing, no clichés, no tribal/chevron motifs, every claim true in code.
- **Palette & Theme tests:**
  - `tests/unit/palette.test.ts` currently forbids any CSS color with `b > r` ("no colour in the styles leans blue") and bans `#2b2d42` / `#5c677d`. Update `palette.test.ts` so the intentional Kyoto Ultramarine/Cobalt/Periwinkle tokens (`#3a5bff`, `#4d73ff`, `#dce5ff`, etc.) are explicitly permitted while keeping the old banned colors blocked.
  - Keep `tests/unit/theme.test.ts` passing: Light remains default, dark mode never follows OS `prefers-color-scheme: dark`, and `tokens.css` preserves `--ink: #111111` light-mode rules where expected (or update tests intentionally if token structure shifts while preserving Light-default / Dark-opt-in invariants).
  - Keep `tests/unit/contrast.test.ts` passing with WCAG AA contrast on every light and dark text/background pair.
