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
*This document is a draft and will be updated after Phase 1 review.*