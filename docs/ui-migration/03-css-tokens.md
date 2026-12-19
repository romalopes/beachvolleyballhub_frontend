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
*This document is a draft and will be updated after Phase 2 review.*