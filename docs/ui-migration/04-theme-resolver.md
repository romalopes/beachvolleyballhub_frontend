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

### 2026-12-20 — Night palette correction + raw-primitive sweep (readability fixes)

User-reported Night defects: background read as **dark green**, some text stayed **black**, and the **sidebar items were invisible gray**. Root causes and fixes:

**1. The ocean primitive scale was teal/cyan, not navy.** `--ocean-800: #00838F` is bright teal (and was mapped to `--bg-secondary`, i.e. the sidebar/cards) and `--ocean-950: #002B36` is dark teal — both read green. Replaced the whole ramp with a **deep-navy blue scale** (`ocean-50 #EAF2FB … ocean-500 #3F6FBA … ocean-900 #16294A … ocean-950 #0D1B33`); dark-end values now have blue ≫ green.

**2. Night semantic remap for contrast** (`html[data-theme="night"]`):
- Surfaces: `bg-primary ocean-950`, `bg-secondary ocean-900` (sidebar/cards raised but dark), `bg-tertiary`/`surface-hover ocean-800`, `bg-card ocean-900`.
- Text: `text-primary ocean-50` (near-white), `text-secondary slate-300` (sidebar links ≈9:1 on ocean-900 — was slate-400 gray on bright teal ≈2.5:1), `text-muted slate-400`.
- Borders: `border ocean-700`, `border-light ocean-800`, `border-dark ocean-500` (muted blue-grey; was bright cyan `ocean-500`).
- Accent stays muted gold (`amber-400`); `accent-soft ocean-800` (navy chip), `accent-border amber-500`, `accent-contrast`/`text-on-primary ocean-950`.

**3. Raw-primitive sweep (role-preserving; Day rendering unchanged because every target token resolves to the same Day value)** — 684 replacements across `App.css` / `index.css` / `hire-analysis.css`:
- `color: var(--charcoal)` → `--text-primary` (220) — kills the black-text-on-dark defect.
- `color: var(--slate-500/400)` → `--text-secondary/--text-muted` (Day-identical); `slate-600` → `--text-secondary`; `slate-700/800/900`, `sand-700` → `--text-primary`/`--text-secondary`.
- `background(-color): var(--white)` → `--bg-secondary` (73) — white cards become raised navy instead of white-with-light-text.
- `background: var(--sand-100/sand-50/amber-50)` → `--surface-hover/--bg-primary/--accent-soft`; `color: var(--amber-600/700)` → `--accent/--accent-strong`; `border-color: var(--amber-500)` → `--focus-ring` (all Day-identical).

**Deliberately untouched:** literal `white` share graphics (WhatsApp export), `color: var(--white)` on fixed dark surfaces (41), `background: var(--charcoal)` dark surfaces (7, e.g. `.weather-now`), semantic status colours, blue links.

**Regression guards added** (`designTokens.test.ts` +3, `appShellTokens.test.ts` +2): palette hexes must be navy (blue ≫ green in the dark end), `--bg-secondary` must map to `ocean-900`, `--text-secondary` to `slate-300`, and **no** `color: var(--charcoal)` / `background: var(--white)` may reappear.

**Capacitor:** status-bar night colour `#002B36` → `#0D1B33` to match.

**Verification:** build ✓, eslint 92 (baseline), full suite 69 failed / 1423 passed — identical pre-existing baseline, +4 passing guards. Pre-existing issue noted: `.form-group input:focus` references an undefined `--charcoal-rgb` (invalid declaration, dropped — harmless, predates this work).

### 2026-12-20 — Night hero fix + remaining light/dark mismatches

User report: heroes were **light yellow / light green with white text** in Night.

**Cause:** heroes use light tinted gradients (amber-50→amber-200→amber-400, teal/blue/purple/green variants) that never adapted to Night, while the heading had been swept to `--text-primary` (near-white in Night) — white text on a light gradient.

**Fix — `html[data-theme="night"]` hero overrides (appended to `App.css`):**
- All 14 `.library-hero--*` variants + the base: `--hero-gradient` flips to a dark hue-tinted ramp (`{hue}-950 → {hue}-900 → {hue}-800`), `--hero-border`/`--hero-chip-border` → `{hue}-700`, `--hero-chip-text` → `{hue}-300`, `--hero-copy-text` → `--text-secondary`. Hue identity is preserved per variant (amber/base+drills+ranking+tournaments, blue/groups+account+schedule, purple/skills+admin+videos, teal/assessments+locations, slate/identity+settings, green/training).
- Chip background `rgba(255,255,255,0.48)` → `0.06` and decorative ring borders → white-alpha on dark.
- Standalone heroes: `.organisations-library-hero` (teal, was the "light green" hero — its copy text was `teal-700`, invisible) and `.analysis-library-hero` (amber) get the same dark treatment.

**Contrast audit (scripted) of every block pairing background with text** found 16 further light/dark mismatches created or exposed by the sweep; all fixed with Night-scoped overrides:
- Light panels → raised dark surfaces (`--bg-tertiary`/`--surface-hover`): `.drill-legend`, `.drill-json-preview`, `.drill-definition-panel-tab:hover`, `.health-infra-subtitle code`, `.health-neutral`, `.drill-builder-remove/add-btn`, `.drill-orientation-btn`, `.assessment-inline-score-table thead th`, `.assessment-definition-order`, `.billing-status-badge`, `.account-card__avatar--placeholder`, `.weather-share-report__back`, hover states for `.weather-share-report__action-btn`, `.friends-page .search-clear`, `.analysis-participant-remove`.
- Light chips with now-light text → dark chips (`--accent-soft`): `.drill-builder-chip.selected`, `.plan-badge`.
- `.location-editor-hero-action`: teal-800 text → `teal-300` on the now-dark surface.
- `.weather-share-report`: container becomes `--bg-primary` (dark page, white share card on top).
- `.organisation-group-approval`: translucent white panel → `--bg-card`.
- **Fixed-white share cards** (`.weather-share-card`, `.weather-share-dialog__card`): their scope **re-pins every token to its Day value** (text charcoal, bg white, accent amber-600, borders sand), so the exported WhatsApp graphic and its preview keep dark-on-white in both themes — the custom-property cascade makes all descendant rules resolve to Day values automatically.

**Pre-existing bug fixed en route:** `.pwa-update-banner` used an **undefined `--primary`** token — transparent banner with white text (unreadable in any theme) and a white primary button with invisible label. Banner is now `--charcoal` with white text; the primary button keeps white background + dark `--charcoal` label.

**Guards added** (`appShellTokens.test.ts` +3): every hero hue family must have a dark Night gradient (incl. both standalone heroes), the share-card scope must re-pin Day tokens, and the charcoal/white guards now excise the fixed-dark banner region.

**Verification:** build ✓, eslint 92 (baseline), style/theme suites 58 pass, full suite 69 failed / 1425 passed — identical pre-existing baseline.

### 2026-12-21 — Fix: Automatic resolved to Night for the first hours of the local day

**Reported:** "It is 8:10am, but the auto is still showing dark appearance."

**Criteria (as implemented):** `automatic` is not a clock schedule. It compares the current instant against sunrise/sunset for the shared location (`isDaylight`), computed with NOAA solar equations. `light` and `dark` are fixed; `system` follows `prefers-color-scheme`. With **no** stored coordinate (`bvb.appearance.location`) `automatic` falls back to `system` — that is documented behaviour and a common reason "auto" appears to ignore the clock.

**The bug.** `getSunTimes` anchored the sun window to the **UTC** calendar day:

```ts
const midnightUtc = Date.UTC(
  date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(),
);
```

In Sydney (UTC+11 in December) at 08:10 local the UTC date is still the *previous* day, so the window came from yesterday's sunrise/sunset and `isDaylight` reported night. **Effect: in any timezone ahead of UTC, Automatic reported Night for the first ~local hours of every day** (and the reverse behind UTC). Verified with the app's own fallback venue: sunrise 05:40, sunset 20:05, and 08:10 was returning `false`.

**The fix.** Derive the *local* calendar date from the location's longitude and evaluate the equations against that date's UTC midnight, so the returned instants are absolute and correct:

```ts
const offsetMs = localOffsetMinutes(point) * MS_PER_MINUTE;
const localDayStart = Math.floor((date.getTime() + offsetMs) / MS_PER_DAY) * MS_PER_DAY;
```

`dayOfYear` and the fractional-year `gamma` are derived from the same local date, so a southern-hemisphere summer evening near New Year is no longer placed in the wrong year.

The longitude-derived offset ignores DST and political timezones, so it is accurate to about an hour. That is acceptable here: the window is compared against absolute instants, so a small offset only matters when sunrise or sunset falls within that hour of local midnight.

**Tests.** The existing suite only probed UTC midnight and local midday, which is exactly why this slipped through. Three added: the reported 08:10 Sydney case, a local-hour sweep across the whole day (dark 00–05, light 06–20, dark 21–23), and a UTC−8 case for symmetry. **Both Sydney tests fail when the UTC-day anchor is restored** — verified by re-injection.

**Verification:** build ✓ 452ms, theme suite 39 pass (was 36), full suite **69 failed (identical pre-existing baseline) / 1461 passed**.

---
*This document is a draft and will be updated after Phase 1 review.*