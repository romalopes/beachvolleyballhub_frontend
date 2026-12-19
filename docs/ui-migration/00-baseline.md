# Phase 0 — Repository Safety & Baseline

**Date:** 19 December 2026  
**Status:** Complete  
**Related issue:** https://github.com/romalopes/beachvolleyballhub_api/issues/278  
**Migration plan:** `beachvolleyballhub_api/docs/IDENTITY_287_UI Design migration V2/beachvolleyballhub_ui_design_migration_plan_V2.md`  
**Execution plan:** `beachvolleyballhub_api/docs/IDENTITY_287_UI Design migration V2/beachvolleyballhub_detailed_ui_design_migration_execution_plan_v3.md`

---

## 1. Repository State (Verified)

| Repository | Path | HEAD SHA | Branch | Last Commit | Remote | Working Tree |
|------------|------|----------|--------|-------------|--------|--------------|
| Frontend | `beachvolleyballhub/` | `c1a88a2464f71d14d1e20f51c041ce3f30981b51` | `main` | `people suggested` (2026-12-19 20:13:46 +1100) | `https://github.com/romalopes/beachvolleyballproject.git` | Clean |
| API | `beachvolleyballhub_api/` | `9099973d782d120a424cb49dd059bbd7b67c24c3` | `main` | `people suggested` (2026-12-19 20:13:58 +1100) | `https://github.com/romalopes/beachvolleyballproject_api.git` | Clean |

### Repository inconsistencies identified

1. **Remote name mismatch:** Issue #278 references `romalopes/beachvolleyballhub_api`, but both remotes are actually `romalopes/beachvolleyballproject` (frontend) and `romalopes/beachvolleyballproject_api` (API). The issue URL must be treated as a reference only; the actual remote is `beachvolleyballproject_api`.

2. **Frontend `main` is 1 commit ahead of `origin/main`:** Local HEAD `c1a88a2` ("people suggested") vs `origin/main` `c6e4983` ("Country"). This commit is **unpushed**. No push will be performed per migration rules.

3. **Plan filename mismatch:** The execution plan references `beachvolleyballhub_ui_design_migration_plan.md`, but the actual file is `beachvolleyballhub_ui_design_migration_plan_V2.md`.

4. **Issue #278 not implemented:** The issue comment claims a "Beach Volleyball Theme Implementation Complete" with `--sunset-*`/`--ocean-*` tokens, Bebas Neue, custom SVG icons, gradients, and animations. **None of this exists in the current code.** No `src/assets/icons/` directory, no SVG type declarations, no `--sunset-*`/`--ocean-*`/`--text-deep` tokens. The current codebase has a different, more professional primitive palette already in place.

---

## 2. Tooling & Environment (Verified)

| Tool | Version |
|------|---------|
| Node | v24.6.0 |
| npm | 11.6.0 |
| TypeScript (tsc) | 6.0.3 |
| Vitest | 5.0.5 |
| Ruby | 3.4.2 (arm64-darwin24) |
| Rails | 8.1.4.1 |

### Frontend scripts (`package.json`)

| Script | Command |
|--------|---------|
| `dev` | `vite --port 5174` |
| `build` | `tsc -b && vite build` |
| `lint` | `eslint .` |
| `test` | `vitest run` |
| `test:coverage` | `vitest run --coverage` |
| `preview` | `vite preview` |

### API test command

`bundle exec rails test`

---

## 3. Baseline Build / Lint / Test Results

All results below are **pre-existing** and must be distinguished from migration-introduced failures throughout the project.

### Frontend TypeScript (`tsc -b --noEmit`)

**Result: PASS** (exit code 0) — no type errors.

### Frontend ESLint (`eslint .`)

**Result: 92 problems (70 errors, 22 warnings)** — **PRE-EXISTING**

Notable error categories:
- `@typescript-eslint/no-explicit-any` (e.g., `src/services/capacitor.ts:119`, `src/utils/tournaments.ts:220`)
- `react-hooks/set-state-in-effect` (e.g., `src/utils/locationOptions.ts:68`)
- `react-hooks/exhaustive-deps` warnings

### Frontend Vitest (`vitest run`)

**Result: 69 failed tests** — **PRE-EXISTING**

Notable failure patterns:
- Port mismatch: tests expect `http://localhost:3001/...` but receive `http://localhost:3000/...` (e.g., `ProfileManagementDashboard.test.tsx`, `ClaimInvitationPanel.test.tsx`)
- `App.test.tsx`: mobile sidebar, desktop collapse preference, overlay, organisations visibility
- `Sidebar.test.tsx`: Contact messages inbox, Organisations link visibility, collapsible groups
- `src/utils/people.test.ts`, `src/utils/weatherAdvisorPreferences.test.ts`

### API Tests (`bundle exec rails test`)

**Result: 2514 runs, 9701 assertions, 21 failures, 2 errors, 1 skip** — **PRE-EXISTING**

Notable failure:
- `Weather::VolleyballAdvisorTest#test_multiple_violations_are_returned_in_factor_order` — expects `["temperature","wind","rain","uv","humidity"]`, got `["temperature"]`

---

## 4. Current CSS Architecture (Verified)

### `src/index.css` (~320 lines)

**Primitive color scales already defined:** sand (`--sand-50` to `--sand-900`), charcoal, ink, slate (`--slate-50` to `--slate-950`), amber, orange, green, teal, blue, red, sky, lime, purple, white.

**Semantic aliases already defined:**
- `--border: var(--sand-300)`, `--border-light: var(--sand-200)`, `--border-dark: var(--sand-400)`
- `--font-sans: 'Inter', system-ui, -apple-system, sans-serif`
- `--text-primary: var(--charcoal)`, `--text-secondary: var(--slate-500)`, `--text-muted: var(--slate-400)`
- `--bg-primary: var(--sand-50)`, `--bg-secondary: var(--white)`, `--bg-tertiary: var(--sand-100)`
- `--radius-sm: 6px`, `--radius-md: 10px`, `--radius-lg: 14px`, `--radius-xl: 20px`
- `--shadow-sm/md/lg`, `--transition: 180ms cubic-bezier(0.4, 0, 0.2, 1)`

### Identified cleanup candidates (from existing code)

| Candidate | File(s) | Investigation required |
|-----------|---------|----------------------|
| `App.css` and `src/styles/modules/*` overlap | `src/App.css`, `src/styles/modules/_*.css` | Trace imports, selector overlap, cascade ownership |
| Hardcoded slate/blue/white values | `PublicProfileEditPage.css`, `TestAccess.css` | Map to semantic tokens |
| PWA manifest colours | `vite.config.ts:30-31` | `theme_color: #D97706`, `background_color: #FDFBF7` |
| Capacitor status bar color | `src/services/capacitor.ts:228` | `#FDFBF7`, `Style.Light` — hardcoded light-only |
| Inline colours in TSX/SVG/charts | Various | Replace with semantic tokens |
| Duplicate components | `src/components/` | Map consumers before merging |

---

## 5. Current Theme / Appearance State

**No appearance preference system exists.**

- No dark mode toggle
- No `light | dark | system | automatic` preference model
- No `prefers-color-scheme` handling
- No account appearance-preference endpoint in the API
- API preference models: `notification_preference`, `weather_advisor_preference`, `weather_advisor_location_preference`, `AppSetting` (logs_enabled, test_email, public_profiles_enabled, bank details) — **none are appearance-related**
- Capacitor status bar is hardcoded to light style and `#FDFBF7` background
- PWA manifest `theme_color` is `#D97706` (amber-600), `background_color` is `#FDFBF7` (sand-50) — both light-only

### Existing location architecture (relevant for Phase 4 Automatic mode)

- `src/components/locations/HomeLocationPanel.tsx` — location search/detection
- `src/pages/Home.tsx` — browser geolocation + IP lookup (`extreme-ip-lookup.com/json/`) + Coogee Beach fallback
- `src/services/capacitor.ts` — `getCurrentLocation()` uses `navigator.geolocation` on web, `Geolocation` plugin on native
- No sunrise/sunset calculation exists anywhere in the codebase

---

## 6. Issue #278 Review (Historical Context Only)

**Issue:** "Change Visual Identity - Cline suggestion 1"  
**URL:** https://github.com/romalopes/beachvolleyballhub_api/issues/278  
**State:** Open  
**Created:** 2026-12-04  
**Updated:** 2026-12-15  
**Comments:** 1 (per API response; issue reports 8 — investigate discrepancy in Phase 1)

**Proposal summary ("Balanced Beach Volleyball Theme"):**
- Color palette: `--sand-cream` (#FFF8E7), `--sand-warm` (#F5E6D3), `--sunset-500` (#FF8C38), `--ocean-500` (#00B4D8), `--text-deep` (#1B2A4A)
- Typography: Bebas Neue display + Inter body
- Custom SVG icons: volleyball, beach-court, wave, palm-tree, sunset, scoreboard, player-serve, trophy-sand
- Sidebar: volleyball SVG logo, sunset→ocean gradient accent bar
- Home: gradient text hero, sand texture overlay, beach cards
- Animations: volleyball-bounce, sand-burst, wave-ripple, fade-in-up, pulse-glow
- Claimed files modified: `index.css`, `App.css`, `Home.tsx`, `Sidebar.tsx`, `vite-env.d.ts`, `src/assets/icons/*.svg`
- Claimed verification: `npm run build` succeeds (528ms)

**Verification against actual code: NONE of the proposed changes are present.**
- `src/assets/icons/` — does not exist
- `src/vite-env.d.ts` — no SVG declarations
- `src/index.css` — no `--sunset-*`, `--ocean-*`, `--text-deep`, `--bg-card`, `.beach-card`, or animations
- No Bebas Neue import
- No gradient backgrounds or animations beyond `fadeIn`

**Relationship to migration plan V2:** The plan explicitly states issue #278 is "historical context, not an unquestionable implementation specification." The plan's decision table rejects: Bebas Neue/uppercase typography, palm-tree/beach-court illustrations, sand textures, pervasive gradients/glow/animations, replacing the logo. **The migration will follow the plan's Ocean Performance direction, not issue #278's proposals.**


---

## 7. Pre-Existing Failures Register (Must Not Be Counted as Migration Regressions)

| Area | Test/File | Issue | Status |
|------|-----------|-------|--------|
| Frontend lint | `src/services/capacitor.ts:119` | `no-explicit-any` | Pre-existing |
| Frontend lint | `src/utils/tournaments.ts:220` | `no-explicit-any` (×2) | Pre-existing |
| Frontend lint | `src/utils/locationOptions.ts:68` | `set-state-in-effect` | Pre-existing |
| Frontend lint | Overall | 70 errors, 22 warnings | Pre-existing |
| Frontend test | `ProfileManagementDashboard.test.tsx` | Port 3001 vs 3000 mismatch | Pre-existing |

---

## 8. Screenshots

**Not captured in this session.** No screenshot tooling available in this environment. Per Phase 0 exit criteria, representative screenshots should be captured at desktop/tablet/mobile for: Home, navigation, complex form, dense grid/table, public profile, organisation tree, weather/map, admin. This is noted as a deferred baseline task to be completed when browser/screenshot tooling is available.

---

## 9. PWA & Capacitor Test Process (Documented, Not Executed)

**PWA:**
- `vite.config.ts` configures `VitePWA` with `registerType: "autoUpdate"`, `navigateFallback: "/index.html"`, API runtime caching (NetworkFirst, 1 min max age)
- PWA enabled via `VITE_PWA_ENABLED=true` env var
- Test: `npm run build` then `npm run preview`, verify service worker registration and offline shell

**Capacitor:**
- `src/services/capacitor.ts` initializes StatusBar, SplashScreen, PushNotifications, LocalNotifications, deep links
- Test: `npx cap add android/ios`, `npx cap open android/ios`, verify status bar color, splash screen, keyboard handling

---

## 10. Phase 0 Exit Criteria

- [x] Repository remotes, default branches, SHAs recorded
- [x] Working-tree status checked (both clean)
- [x] Issue #278 reviewed and its relationship to the plan documented
- [x] Frontend build (`tsc -b`) — PASS
- [x] Frontend lint (`eslint`) — 92 pre-existing problems documented
- [x] Frontend tests (`vitest`) — 69 pre-existing failures documented
- [x] API tests (`rails test`) — 21 pre-existing failures, 2 errors documented
- [x] Existing failures separated from potential migration failures
- [ ] Representative screenshots captured — **DEFERRED** (no tooling available)
- [x] PWA/Capacitor test process documented

---

## 11. Risks Identified in Baseline

| Risk | Impact | Mitigation |
|------|--------|------------|
| ESLint 70 pre-existing errors may mask new lint issues | Medium | Run lint on changed files only; compare against baseline count |
| Vitest 69 pre-existing failures may mask regressions | Medium | Run vitest on changed test files only; diff failure list against baseline |
| API 21 pre-existing failures | Medium | Run specific API test files relevant to any API changes |
| `main` is 1 commit ahead of `origin/main` (unpushed) | Low | Document; do not push per migration rules |
| Issue #278 proposes changes that contradict plan V2 | High | Follow plan V2 decisions; document deviation rationale |
| No screenshot tooling | Low | Defer visual baseline; capture during Phase 13/15 if tooling becomes available |

---

## 12. Recommended Next Steps

1. Proceed to **Phase 1 — Complete Application Audit** (route inventory, component inventory, CSS audit, theme/preference report, accessibility/test gaps, risk register)
2. Capture baseline screenshots when tooling is available
3. Review baseline findings with product owner before Phase 2 (design specification)

---

**Baseline recorded. No application code was modified during Phase 0.**
| Frontend test | `ClaimInvitationPanel.test.tsx` | Port 3001 vs 3000 mismatch | Pre-existing |
| Frontend test | `App.test.tsx` | 9 sidebar/mobile/collapse tests | Pre-existing |
| Frontend test | `Sidebar.test.tsx` | 7 visibility/group tests | Pre-existing |
| API test | `Weather::VolleyballAdvisorTest` | Factor order assertion | Pre-existing |
| API tests | Overall | 21 failures, 2 errors | Pre-existing |