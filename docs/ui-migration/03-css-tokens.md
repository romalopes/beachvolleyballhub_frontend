# Phase 3 — CSS Foundation and Tokens

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `02-design-specification.md`

## 1. Goals and Scope

**Goal**: Establish a maintainable styling foundation in `src/index.css` with one clear global entry point, clear ownership, and no broad unintended selectors.

**Scope**: 
- Define canonical primitive palette and semantic Day/Night tokens
- Migrate base typography, layout and focus styles
- Do NOT add Bootstrap, Tailwind, or another UI framework
- Do NOT broadly convert to CSS Modules without evidence

## 2. Tasks

### 2.1 Identify Global Stylesheet Entry Point and Import Order
- Confirm `src/index.css` as the canonical entry point
- Verify import order does not cause cascade conflicts
- Confirm stylesheet ownership (which files own which styles)

### 2.2 Consolidate Primitive Palette Definitions
- Identify all primitive colour values in `src/index.css` and `src/App.css`
- Consolidate duplicate definitions into single semantic tokens
- Map all primitive values to their semantic purpose

### 2.3 Define Semantic Day and Night Tokens
- **Primitive → Semantic mapping**:
  - `bg-primary`: `--sand-cream` (Day) / `--ocean-blue` (Night)
  - `bg-card`: `--sand-warm` (Day) / `--ocean-blue` (Night) (raised surface)
  - `text-primary`: `--text-deep` (Day) / `--text-on-night` (Night)
  - `text-secondary`: `--text-secondary` (Day) / `--text-on-night-secondary` (Night)
  - `border`: `--border` (Day) / `--border-night` (Night)
  - etc. for all semantic categories

### 2.4 Define Typography/Layout Tokens
- Font family: `Inter`
- Line heights, content widths, gutters, spacing, control heights
- Breakpoints, radii, borders, elevation, z-index, motion

### 2.5 Migrate Shell and Representative Shared Components
- Migrate `src/components/Sidebar.tsx`, `src/components/MobileBottomNav.tsx`
- Migrate representative shared components to use semantic tokens
- Hunt for remaining primitive-value usage in feature components

### 2.5 Remove Obsolete Aliases
- Only after all consumers are migrated

## 3. Architecture Requirements

- One clear global entry point
- Clear shell/shared/feature ownership
- No broad unintended selectors
- No duplicate semantic variables
- No pile of one-off overrides
- No unnecessary `!important`
- No new framework

## 4. For Each Hardcoded Value

- Identify its semantic purpose
- Choose the appropriate token
- Check both themes and interactive states
- Check status meaning and contrast
- Search for similar declarations

## 5. Tests

- Verify tokens in both themes
- No missing variables
- Usable base controls
- No layout regressions
- No global style leakage
- Passing build/lint

## 4. relevant files

- `src/index.css` (primary)
- `src/App.css`
- `src/components/Sidebar.tsx`
- `src/components/MobileBottomNav.tsx`

## 5. AI implementation prompt

> Implement the approved CSS foundation in small, reviewable changes. Follow the audited stylesheet ownership map. Establish canonical primitive and semantic Day/Night tokens, then migrate base typography, layout and focus styles. Do not add Bootstrap, Tailwind or another framework. Avoid broad selectors and unnecessary CSS Modules conversion. Map hardcoded values by semantic purpose and verify both themes and states. Remove old styles only after proving there are no consumers. Add focused tests and report the stylesheet structure before and after.

---

## 6. Progress log

### 2026-12-19 — Phase 3 Batch A: canonical Day/Night tokens (in progress)

**Changed** `src/index.css` (additive only — no existing declarations removed, so zero regression risk):

- Added the **Ocean / Navy primitive scale** (`--ocean-50` … `--ocean-950`) inside `:root`, alongside the existing sand, slate, amber, etc. scales.
- Added `--bg-card` (Day: `var(--sand-50)`).
- Added the **Night theme override block** (`html[data-theme="night"] { … }`), mapping semantic tokens to the ocean scale:
  - `--bg-primary: var(--ocean-950)`, `--bg-secondary: var(--ocean-800)`, `--bg-tertiary: var(--ocean-700)`, `--bg-card: var(--ocean-900)`
  - `--text-primary: var(--ocean-50)`, `--text-secondary: var(--slate-400)`, `--text-muted: var(--slate-500)`
  - `--border: var(--ocean-500)`, `--border-light: var(--ocean-400)`, `--border-dark: var(--ocean-600)`

The Day semantic layer in `:root` is unchanged and remains the default; the Night block only activates when `html[data-theme="night"]` is set (applied by the Phase 4 resolver).

**Tests added:** `src/styles/designTokens.test.ts` — 6 tests verifying:
- Day and Night primitive scales exist in `:root`
- Day semantic tokens exist in `:root`
- Night semantic tokens exist in the `html[data-theme="night"]` block
- Day layer remains the `:root` default (e.g. `--bg-primary: var(--sand-50)`)
- No `var(--x)` reference resolves to an undefined property within the theme blocks
- Shared layout contracts (`--sidebar-width`, `--sidebar-collapsed-width`, `--header-height`) unchanged

**Verification:**

| Check | Result |
|-------|--------|
| `npx tsc -b --noEmit` | PASS (exit 0) |
| `npm run build` | PASS (`✓ built in 377ms`) |
| `npx eslint .` | 92 problems / 70 errors / 22 warnings — **matches baseline** (no new issues) |
| `npx vitest run src/styles/designTokens.test.ts` | 6 passed (6) |

**Tokens not yet added (deferred to later batches):** brand semantic tokens (`--text-on-primary`, `--border-focus`, `--border-disabled`), `--focus-ring`, `--radius-full`, `--line-height-*`, `--max-width-*`, `--gutter-*`, `--breakpoint-*`, `--control-height`, `--z-index-*`. These are additive and will be introduced when the consumers that need them are migrated, to keep changes reviewable per the plan's ordering.

**Next batches (TODO):**
- Migrate shell styles (`App.css`) and shared components (`Sidebar.tsx`, `MobileBottomNav.tsx`) from primitive values to semantic tokens.
- Map remaining hardcoded values (`PublicProfileEditPage.css`, `TestAccess.css`, `hire-analysis.css`, inline colours) to semantic tokens.
- Remove obsolete aliases only after proving there are no consumers.

---
*This document is a draft and will be updated after Phase 2 review.*