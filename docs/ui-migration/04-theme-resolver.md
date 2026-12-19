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
*This document is a draft and will be updated after Phase 1 review.*