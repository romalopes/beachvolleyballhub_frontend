# Phase 6 — Application Shell and Navigation

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `02-design-specification.md`, `03-css-tokens.md`, `04-theme-resolver.md`, `05-shared-components.md`

## 1. Goals and Scope

**Objective**: Migrate the global application frame — desktop sidebar, mobile navigation, and all associated accessibility and regression guarantees.

### Desktop

- **Sidebar**: collapsed width, logo placement, navigation groups, active state, hover/focus, expand/collapse, notifications, account menu, content offset/width and sticky header
- **Mobile**: header, drawer lifecycle, bottom navigation, safe areas, scroll, touch targets, keyboard overlap, active state and long labels

### Regression

- All routes reachable
- Role visibility preserved
- Nested active states correct
- Deep links and browser history work
- Collapsed preference persists
- Drawer lifecycle correct
- Focus managed on open/close

## 2. relevant files

- `src/App.tsx`
- `src/components/Sidebar.tsx`
- `src/components/MobileBottomNav.tsx`
- `src/components/NotificationBell.tsx`
- `src/components/OfflineStatus.tsx`
- `src/nav-config.ts`

## 4. Dependencies

- **Depends on**: Phase 5 shared components (`05-shared-components.md`)
- **Precedes**: Phase 7 feature migration (Home, locations, weather, Places to Play)

## 5. AI implementation prompt

> Migrate the BVBH application shell to the approved design system. Inspect route configuration, `nav-config.ts`, sidebar and mobile navigation before editing. Preserve routes, role visibility, permissions, nested active states, deep links, collapsed groups and browser history. Implement desktop, tablet and mobile layouts in both themes. Check keyboard focus, drawer lifecycle, safe areas and touch targets. Keep the existing logo unchanged. Add navigation regression tests.

---
*This document is a draft and will be updated after Phase 1 review.*