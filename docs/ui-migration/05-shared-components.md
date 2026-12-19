# Phase 5 — Shared Components

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `02-design-specification.md`, `03-css-tokens.md`, `04-theme-resolver.md`

## 1. Objectives and Scope

**Objective**: Standardise existing shared BVBH components against the approved design system, ensuring consistency across both Day and Night themes.

**Recommended order** (critical — do not reorder):

1. Buttons, icon buttons, links and navigation items
2. Form controls, field wrappers and validation
3. Typography and page/section headings
4. Cards and panels
5. Badges, alerts and status indicators
6. Avatars and identity rows
7. Tabs and segmented controls
8. Menus, popovers and tooltips
9. Modals, drawers and confirmations
10. Tables, compact rows and pagination
11. Filters and search
12. Loading, empty, error and success patterns
13. Metrics and chart containers

## 2. Implementation Standards

**For each component document**: purpose, props/variants, semantic markup, accessibility, theme/responsive behaviour, states, tests and examples.

**Avoid**: universal components with dozens of flags; force feature-specific UI into generic abstractions.

**Keep**: domain-specific components near their feature.

## 3. Relevant Files

- `src/components/Sidebar.tsx`, `src/components/MobileBottomNav.tsx`
- `src/components/social/AccountCard.tsx`, `src/components/social/SocialSection.tsx`, `src/components/social/SocialSkeleton.tsx`
- `src/components/home/`, `src/components/weather/`, `src/components/calendar/`, `src/components/profile/`
- `src/components/buttons/`, `src/components/forms/`, `src/components/cards/`, etc.

## 4. Dependencies

- **Depends on**: Phase 3 CSS tokens (`03-css-tokens.md`), Phase 4 theme resolver (`04-theme-resolver.md`)
- **Precedes**: Phase 6 application shell and navigation (`06-shell-navigation.md`)

## 5. AI implementation prompt

> Audit and standardise existing BVBH components using the approved design system. Inspect current components and consumers before creating anything. Implement small, clear component contracts with documented variants and states. Do not create universal components with excessive flags or force feature-specific UI into generic abstractions. Verify Day/Night, keyboard, focus, disabled, loading, validation and responsive behaviour. Add component tests and a concise usage guide.

---

## 6. Progress log

### 2026-12-19 — Phase 5 (Batch A): state components + segmented control

**Tokens extended** (`src/index.css`, additive, Day + Night): `--surface-hover`, `--accent`, `--accent-strong`, `--accent-soft`, `--accent-border`, `--accent-contrast`, `--focus-ring` — so shared chrome/components stop borrowing raw primitives (`--amber-*`, `--sand-*`, `--charcoal`) that don't adapt to Night.

**New shared component:** `src/components/AppearanceToggle.tsx`
- Contracts: accessible `role="radiogroup"` with four `role="radio"` options (Light / Dark / System / Auto); `collapsed` prop renders icons-only for the sidebar icon rail (each option keeps an `aria-label`).
- Uses `useTheme()` (single entry point `setPreference`); shows a short note when Automatic falls back to System because no location is available.
- Tests: `src/components/AppearanceToggle.test.tsx` (5) — radio group + names, stored preference checked, selecting Dark persists raw preference and sets `data-theme=night`, selecting Light, collapsed accessibly-named icons.

**Standardised state components to semantic tokens** (`src/App.css`):
- `.error-state` / `.error-message` / `.error-retry-button` → `--text-primary`, `--accent-soft`, `--accent`, `--accent-border`.
- `.empty-state h3` → `--text-primary`; `.loader` spinner → `--accent`.

**Context robustness:** `ThemeContext` gained a safe default value so `useTheme()` never throws when a component (e.g. `Sidebar`, `AppearanceToggle`) is mounted outside `ThemeProvider` (isolated tests / pre-provider render). This kept `Sidebar.test.tsx` at its baseline (8 failed / 17 passed — pre-existing) instead of regressing it.

**Verification:**

| Check | Result |
|-------|--------|
| `npm run build` | PASS (`✓ built in 364ms`) |
| `npx eslint .` | 92 problems / 70 errors / 22 warnings — **matches baseline** |
| `npx vitest run src/theme/ src/styles/designTokens.test.ts src/components/AppearanceToggle.test.tsx` | 40 passed (40) |
| `Sidebar.test.tsx` / `App.test.tsx` | identical counts to baseline (pre-existing failures only) |

**Known remaining (Phase 5 full):** other shared patterns (buttons/links/tables/menus/modals/metrics) not yet migrated; many feature-level CSS declarations still use raw primitives — tracked for later batches per the phase order.

---
*This document is a draft and will be updated after Phase 1 review.*