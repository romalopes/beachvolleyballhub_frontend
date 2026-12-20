# Phase 4 — Theme Preference and Resolver

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `02-design-specification.md`, `03-css-tokens.md`

## 1. Goals and Scope

**Goal**: Implement a central appearance preference system that supports Light, Dark, System, and Automatic modes, with the raw preference persisted separately from the resolved Day/Night theme.

**Critical — Investigate location architecture first**: Before implementing Automatic mode, investigate the existing location architecture (`HomeLocationPanel`, detected location, IP lookup, Coogee fallback, browser geolocation) to respect location privacy and avoid unnecessary GPS requests.

## 2. Preference Model

Four appearance choices:

| Preference | Behaviour |
|-----------|-----------|
| `light` | Always use the Day theme |
| `dark` | Always use the Night theme |
| `system` | Follow `prefers-color-scheme` OS/browser setting |
| `automatic` | Switch using local sunrise and sunset |

**Recommended default**: `Automatic`, subject to product-owner confirmation.

## 3. Behaviour Requirements

- **Fixed Light and Dark settings always override other signals.**
- **System responds to operating-system preference changes.**
- **Automatic uses sunrise/sunset calculations** for the relevant local date and location. Do not hardcode clock hours or assume a particular city.
- **Reuse the existing selected/default location mechanism** where appropriate and permitted.
- **Do not request precise location permission solely to choose a theme.**
- **If location or sunrise/sunset calculation is unavailable, fall back to System** and make the behaviour understandable.
- **Recalculate when the local date changes**, the selected location changes, or the application resumes.
- **Persist the raw preference** (`light`, `dark`, `system`, `automatic`), not just the currently resolved theme (`day` or `night`).
- **The preference must work on offline startup.**
- **Cross-device synchronisation is optional** and requires an API audit and explicit approval.
- **Public and logged-out pages must have predictable theme behaviour.**

## 4. Semantic Palette Direction

| Semantic role | Day | Night |
|---|---|---|
| Application background | Warm sand/off-white | Deep ocean blue |
| Primary surface | Warm white | Raised ocean-blue surface |
| Secondary surface | Light sand | Slightly lighter ocean tone |
| Primary text | Deep navy | Warm near-white |
| Secondary text | Muted blue-grey | Soft blue-grey |
| Primary action | Ocean blue | Brighter ocean blue |
| Accent | Restrained sunset/amber | Restrained turquoise or muted gold |
| Border | Warm sand-grey | Blue-grey |
| Focus indicator | High-contrast accessible colour | High-contrast accessible colour |

Status colours must remain semantically distinct from decorative accents.

## 4. Resolver Architecture

**Keep separate**:

- **Preference**: `light`, `dark`, `system`, `automatic`
- **Resolved theme**: `day`, `night`
- **Location/time input**: only needed for `Automatic`

**Use one central resolver**. Components consume semantic tokens and must not independently calculate the theme.

**Automatic mode**: Use an appropriate existing location and local sunrise/sunset. Handle unavailable data and unusual latitude conditions gracefully. Never hardcode hours or assume a city. Do not request precise location permission solely for theme. Recalculate after date/location changes and app resume. Provide a System fallback.

**Persist the raw preference locally** and apply it early to avoid flashing. Handle malformed/obsolete values. Support offline startup. If account sync is approved, define local/remote precedence and network-failure behaviour. Prevent accidental preference leakage when switching accounts.

## 5. Test Matrix

| Scenario | Expected result |
|---|---|
| Light/Dark selected | Fixed Day/Night regardless of OS |
| System + OS light/dark | Follows OS |
| OS changes in System mode | Theme updates |
| Automatic before sunrise | Night |
| Automatic after sunrise | Day |
| Automatic after sunset | Night |
| Automatic data unavailable | Documented System fallback |
| Offline reload | Stored preference applies |
| App resumes on new date | Automatic recalculates |
| Location changes | Automatic recalculates |
| Invalid stored value | Safe fallback |

## 5. relevant files

- `src/index.css` (semantic tokens)
- `src/main.tsx` (PWA/Capacitor config)
- `src/App.tsx` (route guards)
- `src/components/Sidebar.tsx` (theme toggle location TBD)

## 6. API dependencies

Investigate whether a generic account preference endpoint exists per plan §4: "Inspect whether a generic account preference endpoint exists before proposing API work." Currently none — `notification_preference`, `weather_advisor_preference` are domain-specific; do not repurpose.

## 7. Dependencies

- **Depends on**: Phase 3 CSS tokens (`03-css-tokens.md`)
- **Precedes**: Phase 5 shared components (`05-shared-components.md`), Phase 6 application shell (`06-shell-navigation.md`)

## 7. AI implementation prompt

> Implement one central appearance preference system. Support Light, Dark, System and Automatic. Keep the stored preference separate from the resolved Day/Night value. Automatic must use local sunrise/sunset based on an appropriate existing location; do not hardcode hours or a city. Do not request precise location permission solely for theme selection. Provide a documented System fallback and ensure offline startup, date changes, location changes and app resume are handled. Do not repurpose weather or notification preference models. Add focused tests for the scenario matrix.

---

## 8. Progress log

### 2026-12-19 — Phase 4: theme preference & resolver (implemented)

New `src/theme/` module set — one central preference model and resolver, no API changes:

| File | Purpose |
|------|---------|
| `src/theme/sunTimes.ts` | Pure NOAA sunrise/sunset + `isDaylight(date, {lat,lon})`. No clock-hour hardcoding, no city assumption. Returns an explicit `normal` / `polar-day` / `polar-night` discriminated result so high-latitude cases never produce `NaN` dates. |
| `src/theme/appearance.ts` | Preference model `light｜dark｜system｜automatic`, default `automatic`; localStorage persistence (`bvb.appearance.preference`) of the **raw** preference; `resolveTheme({preference, osPrefersDark, now, location})` — the single central resolver returning `day｜night`. Malformed/blocked storage → safe default; Automatic without a usable location → System fallback. |
| `src/theme/appearanceLocation.ts` | Shared coordinates store (`bvb.appearance.location`) + change event. The theming code only *reads* coordinates that other features already resolved — it never calls geolocation. |
| `src/theme/ThemeContext.ts` | Context + `useTheme()` hook (`preference`, `resolvedTheme`, `setPreference`, `automaticFellBackToSystem`). |
| `src/theme/ThemeProvider.tsx` | Applies `<html data-theme="night">` (removed for Day); reacts to `prefers-color-scheme` changes, `visibilitychange` / `bvb-app-foreground` / `online` resume signals, a 1-minute pulse (midnight rollover), preference changes, and location-store updates. |
| `src/theme/applyEarlyTheme.ts` | Applies the stored preference before first paint (System fallback since location is unknown that early) to avoid a flash. Called at the top of `src/main.tsx`. |

**Wiring (minimal, no behaviour change to existing features):**
- `src/main.tsx` — calls `applyEarlyTheme()` before render.
- `src/App.tsx` — wraps the app in `<ThemeProvider>`.
- `src/pages/Home.tsx` — publishes its **already-detected** location to the shared store so Automatic can resolve without any new geolocation permission (fallback venue is not published).

**API dependencies:** re-checked — none of `notification_preference` / `weather_advisor_preference` are repurposed. No cross-device sync was implemented (optional, needs approval).

**Tests added (scenario matrix §5 + more):**
- `src/theme/sunTimes.test.ts` (5) — Sydney summer daylight length, Reykjavik seasonal comparison, polar day/night, midday/midnight daylight.
- `src/theme/appearance.test.ts` (16) — the full 11-scenario matrix: fixed Light/Dark, System follows OS, Automatic before/after sunrise/sunset, Automatic unavailable → System, invalid location → System, invalid stored value, date-change recalc, location-change recalc, offline reload, malformed + blocked-storage fallbacks.
- `src/theme/ThemeProvider.test.tsx` (7) — `data-theme` applied/removed, System follows live OS change, preference persists + re-resolves, Automatic with/without location (fallback flag), location-store reaction.

**Verification:**

| Check | Result |
|-------|--------|
| `npx tsc -b --noEmit` | PASS (no errors in new code; one pre-existing error in `Sidebar.tsx` — an unused `Link` import from an uncommitted refactor — fixed by removing the import) |
| `npm run build` | PASS (`✓ built in 347ms`) |
| `npx eslint .` | 92 problems / 70 errors / 22 warnings — **matches baseline** (no new issues) |
| `npx vitest run src/theme/ src/styles/designTokens.test.ts` | 34 passed (34) |
| Home / App / Sidebar tests | Identical pass/fail counts to baseline (all at-baseline failures are pre-existing) |

**Still open / follow-ups:**
- A **UI control** to change the appearance preference (light/dark/system/automatic) has not been added yet — deferred to Phase 5/6 (shared components / shell) so it lands with the standardised toggle. The resolver + provider are functional and ready for it; `useTheme().setPreference` is the single entry point.
- Cross-device account sync (optional) not started (needs API audit + approval).
- Capacitor `StatusBar` colours still hard-coded light (`src/services/capacitor.ts`) — belongs to Phase 14 (PWA/Capacitor).

### 2026-12-20 — Admin-defined allowed appearance preferences

An admin can now restrict which appearance options users may pick (e.g. only **Light** → every user is locked to the Day theme).

**Backend (Rails API):**
- `AppSetting` — new `allowed_appearances` default (comma-separated subset of `light,dark,system,automatic`), `APPEARANCE_PREFERENCES` canonical order, `allowed_appearances` reader and `normalize_appearances` normaliser (invalid/empty falls back to all four).
- `Api::V1::Admin::ConfigurationsController` — exposes `allowed_appearances` in `configuration_json`; `update` validates a non-empty subset and persists it (422 on empty/unknown).
- New public endpoint `GET /api/v1/appearance` → `{ allowed: [...] }` (`Api::V1::AppearanceController`), readable by guests and normal users (no admin/auth guard).

**Frontend:**
- `src/api.ts` — `AppConfiguration.allowed_appearances` + public `api.appearanceOptions()`.
- `src/theme/appearance.ts` — `normalizeAllowedAppearances`, `effectiveAppearancePreference`, cached allowed list (`bvb.appearance.allowed`), `APPEARANCE_ALLOWED_CHANGED_EVENT`.
- `ThemeProvider` — seeds allowed list from cache, fetches `/appearance` on mount (failure keeps cache/all), re-resolves using the **effective** preference, ignores `setPreference` for disallowed values, refetches on the allowed-changed event. `ThemeContext` exposes `allowedPreferences`.
- `applyEarlyTheme` — uses the cached allowed list + effective preference before first paint.
- `AppearanceToggle` — only renders admin-allowed options; hidden entirely when just one is allowed.
- Settings → Configuration page — new **Appearance** section with a checkbox per option (at least one must remain checked); saves via `updateConfiguration` and dispatches the allowed-changed event.

**Tests:**
- Rails: `app_setting_test.rb` (+4), `configurations_controller_test.rb` (+3), new `appearance_controller_test.rb` (2) — 32 pass, RuboCop clean.
- Vitest: `appearance.test.ts` (+5 → 21), `ThemeProvider.test.tsx` (+3 → 10), `AppearanceToggle.test.tsx` (+2 → 7), `ConfigurationSettings.test.tsx` (+2 → 8) — 51 pass.
- `npm run build` ✓, `npx eslint .` matches baseline (92 problems).

---
*This document is a draft and will be updated after Phase 1 review.*