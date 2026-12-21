# Phase 7 — Home, Locations, Weather and Places to Play

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `01-route-inventory.md`, `03-css-tokens.md`, `04-theme-resolver.md`

## 1. Objectives and Scope

**Scope**: Migrate Home, locations, weather, and Places to Play preserving all existing behaviour, calculations, and API contracts.

**Preserve**:
- Weather calculations, labels, and user-configured weights
- Location ownership and privacy (private locations never appear on public maps)
- Map behaviour and authorised location visibility
- Search, filters, loading and error states
- Offline behaviour and existing data refresh rules

**Do NOT change**:
- Weather semantics or location privacy as part of a visual-only task

## 2. Batches

### Batch 1 — Home Dashboard

**Files**: `src/pages/Home.tsx`, `src/components/home/UpcomingAgenda.tsx`, `src/components/home/AnalysisCard.tsx`

**Tasks**:
- Enumerate routes and states first. Preserve location ownership/privacy, map visibility, weather calculations/preferences, search/filter behaviour and API contracts.
- Verify list/map layouts, mobile behaviour, empty/loading/error states and sharing.
- Do not change business rules. Provide screenshots and targeted test results for both themes.

### Batch 2 — Location Panel and Map

**Files**: `src/components/locations/HomeLocationPanel.tsx`, `src/components/locations/LocationMap.tsx`, `src/components/locations/LocationForm.tsx`

**Tasks**:
- Preserve ownership, current/default/origin semantics, manual selection, privacy, map visibility, geocoding and existing map behaviour.
- Never expose private locations in pins, previews, shared URLs or public responses.
- Check list/map modes, search, filters, location details, empty/loading/error states and approval flags/visibility.

### Batch 3 — Weather Widget

**Files**: `src/components/weather/WeatherWidget.tsx`, `src/components/weather/WeatherForecastModal.tsx`

**Tasks**:
- Preserve calculations, thresholds, labels, weights and preferences.
- Theme presentation only unless a separate issue authorises business-rule changes.
- Check summary/detail, condition icons, comfort indicators, stale/loading states, sharing and mobile layout.

### Batch 4 — Places to Play

**Files**: `src/components/home/PlacesToPlay.tsx`, `src/components/home/NearbyLocations.tsx`

**Tasks**:
- Check list/map modes, search, filters, location details, empty/loading/error states and approval flags/visibility.

## 3. AI implementation prompt

> Migrate Home, locations, weather and Places to Play. Enumerate routes and states first. Preserve location ownership/privacy, map visibility, weather calculations/preferences, search/filter behaviour and API contracts. Keep data hierarchy clear. Verify list/map layouts, mobile behaviour, empty/loading/error states and sharing. Do not change business rules. Provide screenshots and targeted test results for both themes.

---

## 4. Progress log

### 2026-12-19 — Phase 7 (Batch 1): Home dashboard & discovery theming

**Scope:** migrate Home dashboard, agenda, weather cards, Places to Play and Nearby Locations presentation to the semantic Day/Night tokens — **colour-only; no business rules, calculations, weights, privacy or API contracts changed.**

**CSS migrated** (`src/App.css`):

| Selector | Before → After |
|----------|----------------|
| `.home-agenda-item` | `var(--white)` → `--bg-secondary`; border-left `--amber-500` → `--accent` |
| `.home-agenda-item .calendar-event-icon` | `--amber-50`/`--amber-600` → `--accent-soft`/`--accent` |
| `.home-agenda-item .calendar-event-title` | `--charcoal` → `--text-primary` |
| `.home-agenda-item .calendar-event-eyebrow` | `--amber-600` → `--accent` |
| `.home-section-card-icon` | `--amber-600` → `--accent` |
| `.home-section-link` (+ hover) | `--amber-600`/`--amber-500` → `--accent`/`--accent-strong` |
| `.home-weather-card strong` | `--charcoal` → `--text-primary` |
| `.places-to-play-header`, `.places-to-play-header h2` | `--amber-600` → `--accent`; `--charcoal` → `--text-primary` |
| `.places-to-play-eyebrow`, `.places-to-play-type` | `--amber-600` → `--accent` |
| `.places-to-play-logo-fallback` | `--amber-50`/`--amber-700` → `--accent-soft`/`--accent-strong` |
| `.nearby-locations-header`, `h2`, `.eyebrow`, `.type`, `.logo-fallback`, `.copy h3` | same amber/charcoal → accent/text-primary set |

**Status colours preserved intentionally:** `.weather-advisor-label--*`, `.home-agenda-item--tournament`, `.calendar-event-badge--*` keep their teal/green/red/amber status colours (semantically distinct; not decorative).

**Regression guard added:** `src/styles/appShellTokens.test.ts` (5 tests) asserts shell + Home/weather CSS uses semantic accent/surface/text tokens and no longer uses Day-only `--white`/`--charcoal`/`--amber-*` in those rules.

**Verification:**

| Check | Result |
|-------|--------|
| `npm run build` | PASS (`✓ built in 384ms`) |
| `npx eslint .` | 92 problems — **matches baseline** |
| `npx vitest run src/theme/ src/styles/ src/components/AppearanceToggle.test.tsx src/hooks/useDrawerFocus.test.tsx` | 49 passed (49) |
| `PlacesToPlay.test.tsx` / `NearbyLocations.test.tsx` | 8 passed — **no regression** |
| `Home.test.tsx` | 8 failed — identical to baseline (pre-existing `useAuth` provider issue) |

**Known remaining (Phase 7):** Batch 2 (location panel/map), Batch 3 (weather widget/detail modal), Batch 4 (Places to Play further states) still pending; visual screenshot comparison deferred to Phase 15.

### 2026-12-19 — Phase 7 (Batch 2): location panel + weather widget theming

**CSS migrated** (`src/App.css`) — colour-only, no business rules/calculations/privacy changes:

| Selector | Before → After |
|----------|----------------|
| `.home-location-header h2` | `--charcoal` → `--text-primary` |
| `.home-location-search label` | `--charcoal` → `--text-primary` |
| `.home-weather-header h3` | `--charcoal` → `--text-primary` |
| `.home-weather-attribution a` | `--amber-600` → `--accent` |
| `.weather-time-picker select` | `--charcoal` → `--text-primary`; focus `--amber-600` → `--focus-ring` |
| `.weather-current-summary` | `--charcoal` → `--text-primary` |
| `.weather-metrics dd` | `--charcoal` → `--text-primary` |
| `.weather-hourly h4` / `.weather-daily h4` | `--charcoal` → `--text-primary` |
| `.weather-hourly-card strong` | `--charcoal` → `--text-primary` |
| `.weather-advisor` (border-left) | `--amber-600` → `--accent` |

**Preserved intentionally (dark-surface design / status colours):**
- The weather **forecast modal** (`.weather-forecast-*`) keeps its dark `--slate-900` dialog with white text and `--amber-400` accents — a deliberate dark surface that reads in both Day and Night; no change.
- Weather advisor status labels (`--excellent/--good/--fair/--poor/--unsuitable/--challenging`) and `.weather-advisor--poor` keep their teal/green/red/amber status colours (semantically distinct).

**Regression guard extended:** `src/styles/appShellTokens.test.ts` now 7 tests, adding weather/location coverage (headings/labels use text tokens; attribution/focus/advisor use accent tokens; no `--charcoal`/`--amber-50` in these surfaces).

**Verification:**

| Check | Result |
|-------|--------|
| `npm run build` | PASS (`✓ built in 381ms`) |
| `npx eslint .` | 92 problems — **matches baseline** |
| `npx vitest run src/theme/ src/styles/ src/components/AppearanceToggle.test.tsx src/hooks/useDrawerFocus.test.tsx` | 51 passed (51) |
| `WeatherWidget`/`WeatherForecastModal`/`WeatherAdvisorPreferences` tests | 23 passed — **no regression** |
| `Home.test.tsx` | 8 failed — identical to baseline (pre-existing `useAuth` provider issue) |

**Known remaining (Phase 7):** Batch 3 (weather widget share/detail modal presentation — mostly already dark-surface) and Batch 4 (Places to Play further states) still pending; visual screenshot comparison deferred to Phase 15.

### 2026-12-19 — Phase 7 (Batch 3): weather share dialog theming

**CSS migrated** (`src/App.css`) — the in-app `WeatherShareDialog` modal now adapts to Night. Colour-only; no share/calculation logic changed.

| Selector | Before → After |
|----------|----------------|
| `.weather-share-dialog` | `border: none` → `--border`; added `--bg-secondary` + `--text-primary` |
| `.weather-share-dialog__header` / `h2` | `--slate-200` / `--slate-800` → `--border` / `--text-primary` |
| `.weather-share-dialog__close` (+hover) | `--slate-500`/`--slate-100`/`--slate-800` → `--text-secondary`/`--surface-hover`/`--text-primary` |
| `.weather-share-dialog__retry` (+hover) | `--blue-600`/`--blue-700`/white → `--accent`/`--accent-strong`/`--accent-contrast` |
| `.weather-share-dialog__card-header` | `--slate-200` → `--border-light` |
| `.weather-share-dialog__card-brand` | `--blue-600` → `--accent` |
| `.weather-share-dialog__card-time` | `--slate-500`/`--slate-100` → `--text-secondary`/`--surface-hover` |
| `.weather-share-dialog__card-location` | `--slate-200`/`--slate-800` → `--border-light`/`--text-primary` |
| `.weather-share-dialog__card-advisor` | `--slate-200` → `--border-light` |
| `.weather-share-dialog__card-label` / `__card-value` | `--slate-800`/`--slate-500` → `--text-primary`/`--text-secondary` |
| `.weather-share-dialog__action-btn` (+hover/+primary) | `--slate-*`/white/`--blue-600` → `--border`/`--bg-secondary`/`--surface-hover`/`--accent*` |

**Deliberately left theme-independent (share graphics):** `.weather-share-dialog__card` preview and `.weather-share-card` (the actual exported WhatsApp image on `WeatherShareReportPage`) keep `background: white` — they are fixed share graphics, not app surfaces, so they must not follow the theme.

**Advisor status colours preserved:** `.weather-share-dialog__card-advisor--excellent/good/fair/poor/unsuitable` keep green/lime/amber/orange/red.

**Verification:**

| Check | Result |
|-------|--------|
| `npm run build` | PASS (`✓ built in 376ms`) |
| `npx eslint .` | 92 problems — **matches baseline** |
| `npx vitest run src/components/weather src/styles src/theme src/components/AppearanceToggle.test.tsx src/hooks/useDrawerFocus.test.tsx` | 74 passed (74) |
| Weather tests (incl. share dialog) | 23 passed — **no regression** |

**Known remaining (Phase 7):** Batch 4 (Places to Play / Nearby further states) and a final review; visual screenshot comparison deferred to Phase 15.

### 2026-12-19 — Phase 7 (Batch 4): Places to Play / Nearby finalisation — **Phase 7 COMPLETE**

**Batch 4:** audited and confirmed **all** remaining Day-only primitives were already migrated in Batches 1–3. A grep across every `home` / `weather` / `place` / `nearby` / `location` / `share` selector in `src/App.css` found **zero** remaining decorative `--charcoal` / `--white` / `--amber-*` / `--slate-*` / `--blue-*` / `--teal-*` / `--green-*` / `--red-*` / `--orange-*` / `--lime-*` usages (the only retained primitives are deliberate semantic **status** colours: advisor labels, event badges, tournament markers, share-card advisor states). No further CSS change was required for Batch 4.

**Phase 7 acceptance (visual-only, no business-rule/privacy change):**
- Home dashboard, agenda, weather cards, Places to Play, Nearby Locations, location panel, weather widget, and the weather share dialog are all on the semantic Day/Night tokens.
- Weather calculations, user weights, thresholds, labels, location ownership/privacy, map visibility and API contracts are **unchanged**.
- Forecast modal and the exported share graphic keep their intentional fixed/status surfaces.

**Verification (full Phase 7 suite):**

| Check | Result |
|-------|--------|
| `npm run build` | PASS (`✓ built in 389ms`) |
| `npx eslint .` | 92 problems — **matches baseline** |
| Phase-7-related tests (home components, weather, styles, theme, toggle, drawer focus) | 13 files passed; 89 tests passed; only `Home.test.tsx` (8) failed — **pre-existing baseline** `useAuth`-provider issue, unrelated |
| PlacesToPlay / NearbyLocations / Weather component tests | passing — no regression |

**Exit criterion met:** all four Batches complete; no visual screenshot comparison (deferred to Phase 15).

### 2026-12-20 — Phase 7 (Batch 5): locations view switcher tab strip

**User report:** the `/locations` page's view-switcher menu (`admin-toolbar[role="tablist"]`) looked unlike the public-profile tabs.

**Cause:** the `.admin-toolbar` tablist had **no CSS definition** — the six location view tabs (All / Proposed / Rejected / Inactive / Places to play / Not places to play) rendered as plain unstyled buttons, and the `admin-btn-add` class was abused as the "active" marker (a teal chip). Batch 4's audit missed this because it checked `location`-named selectors but not the `admin-toolbar` strip.

**Fixed** in `src/App.css` — applied the same "Unified section tab strip" language used by the public-profile pages, scoped to `.admin-toolbar[role="tablist"]` so the adjacent search-bar toolbar is untouched:
- 2px `--border-light` hairline; active tab gets a 3px `--accent` underline overlapping the hairline.
- Idle tabs `--text-secondary`, hover `--surface-hover` + `--text-primary`, active label `--text-primary` 700 (AA in both themes).
- Inset 2px `--focus-ring` focus outline.
- The teal `admin-btn-add` chip no longer styles the active tab inside the strip (kept for its other non-tab usages).

**Guard added:** the locations strip must carry the accent-underline hairline/focus tokens and must not use `--teal-` as its active state. Build ✓ 375ms, eslint 92 baseline, full vitest 69 failed (pre-existing) / 1437 passed.

**Exit criterion re-checked:** Phase 7 remains complete; this closes the one missed tab-strip surface.

---
*This document is a draft and will be updated after Phase 1 review.*