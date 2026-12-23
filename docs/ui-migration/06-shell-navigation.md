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

## 6. Progress log

### 2026-12-19 — Phase 6 (Batch A): shell themed via semantic tokens + appearance control

**Shell CSS migrated to semantic tokens** (`src/App.css`) — bust the Day-only primitives that broke in Night:

| Selector | Before → After |
|----------|----------------|
| `.sidebar-link:hover` | `--sand-100`/`--charcoal` → `--surface-hover`/`--text-primary` |
| `.sidebar-link.active` | `--amber-50`/`--amber-600` → `--accent-soft`/`--accent` |
| `.sidebar-group-toggle:hover` / `.active` | sand/amber → `--surface-hover`/`--accent` |
| `.sidebar-group-toggle:focus-visible`, `.sidebar-collapse-btn:focus-visible` | `--amber-500` → `--focus-ring` |
| `.sidebar-collapse-btn:hover` | sand/charcoal → `--surface-hover`/`--text-primary` |
| `.sidebar-logo`, `.mobile-logo`, `.mobile-menu-btn` | `--charcoal` → `--text-primary` |
| `.mobile-menu-btn:hover` | `--sand-100` → `--surface-hover` |
| `.mobile-bottom-nav` | hardcoded `rgba(255,255,255,0.97)` → `--bg-secondary` |
| `.mobile-bottom-nav-link.active` | `--amber-50`/`--amber-700` → `--accent-soft`/`--accent` |
| `.sidebar-user a` / `.sidebar-login` | `--amber-600` → `--accent` |
| `.role-badge` | `--amber-*` → `--accent-soft`/`--accent`/`--accent-border` |

**Appearance control wired into the shell:** `Sidebar.tsx` renders `<AppearanceToggle collapsed={menuCollapsed} />` in the `.sidebar-user` region — visible in the expanded sidebar and as accessibly-named icon buttons in the collapsed rail. This closes the Phase 4 "deferred UI toggle".

**No route/role/navigation behaviour changed:** only CSS token swaps + the additive toggle; `nav-config.ts`, guards, collapsed-groups persistence, deep links and mobile drawer are untouched.

**Verification:**

| Check | Result |
|-------|--------|
| `npm run build` | PASS (`✓ built in 364ms`) |
| `npx eslint .` | 92 problems — **matches baseline** |
| `npx vitest run src/theme/ src/styles/designTokens.test.ts src/components/AppearanceToggle.test.tsx` | 40 passed (40) |
| `Sidebar.test.tsx` (8 failed / 17 passed), `App.test.tsx` (8 failed), `NotificationBell` (6) | identical to baseline — no navigation regressions introduced |

**Known remaining (Phase 6 full):** mobile drawer focus management and full navigation-regression tests are not added yet (the existing Sidebar/App tests are pre-existing failures and need a provider-aware rewrite in a later batch); deep-link/history behaviour unchanged.

### 2026-12-19 — Phase 6 (Batch B): accessible drawer focus management

Added `src/hooks/useDrawerFocus.ts` and wired it into `Layout()` in `src/App.tsx`:

- **On open:** remembers the previously focused element and moves focus to the first focusable control inside the drawer.
- **While open:** traps Tab within the drawer (wraps first↔last) and closes on Escape.
- **On close:** returns focus to the element that had focus before opening.
- `Layout()` now attaches `sidebarRef` (from the hook) to the `<aside id="sidebar">` and `menuToggleRef` to the mobile menu button.

**Regression:** `menuToggleRef` is retained for a future explicit focus-return to the trigger (the hook already restores focus via `lastFocusedRef`); no route, role-visibility, collapsed-groups, deep-link or history behaviour changed.

**Tests added:** `src/hooks/useDrawerFocus.test.tsx` (4) — focus moves into drawer on open, focus returns to trigger on close, Escape closes + calls onClose, Tab traps within the drawer.

**Verification:**

| Check | Result |
|-------|--------|
| `npm run build` | PASS (`✓ built in 373ms`) |
| `npx eslint .` | 92 problems — **matches baseline** |
| `npx vitest run src/theme/ src/styles/designTokens.test.ts src/components/AppearanceToggle.test.tsx src/hooks/useDrawerFocus.test.tsx` | 44 passed (44) |
| `App.test.tsx` / `Sidebar.test.tsx` | 16 failed / 17 passed — identical to baseline (pre-existing) |

**Known remaining (Phase 6 full):** ~~the pre-existing Sidebar/App navigation tests are still failing at baseline and are not provider-aware~~ — **closed (2026-12-22).** All 69 baseline test failures were remediated (see `test-strategy.md` §7); the full suite is now `173 files / 1537 tests passed`.

While remediating those tests, two shell/navigation defects surfaced and were fixed:

- **`window.matchMedia` was called unguarded in `OfflineStatus.tsx`.** Every `App.test.tsx` test crashed at mount (`window.matchMedia is not a function`), so none of the shell tests (`open/close drawer`, `collapse preference`, `signed-out route visibility`) had ever actually asserted anything. Guarded the same way as `ThemeProvider`/`applyEarlyTheme`; all 8 `App.test.tsx` tests now pass.
- **The sidebar disagreed with the route gates.** `Players` / `Coaches` were `platformStaffOnly` (curator+admin) while their routes are `ManagerRoute` (coach+), and `Contact Messages` (a `PlatformStaffRoute` inbox at `/settings/contact-messages`) had no sidebar entry at all. Added an item-level `staffOnly` flag to `SidebarLink`/`Sidebar` and wired `Players`/`Coaches` to it; added the `Contact Messages` link under the user group (`platformStaffOnly`). `Sidebar.test.tsx` grew a "staff catalogue links" group covering both. Also corrected the tests that assumed `/organisations` was staff-only — route inventory #31 records it as **Public**.

---
*This document is a draft and will be updated after Phase 1 review.*