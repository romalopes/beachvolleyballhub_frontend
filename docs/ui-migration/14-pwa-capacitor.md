# Phase 14 — PWA and Capacitor

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `02-design-specification.md`, `04-theme-resolver.md`

## 1. Goals and Scope

### PWA

- Verify manifest theme/background colours, icons, launch presentation
- Verify install prompt, cached route startup, offline screen/navigation
- Verify service-worker update and offline theme preference
- Do NOT change API/weather/asset caching without technical justification

### Capacitor

- On supported Android/iOS verify:
  - Status/navigation bars
  - Splash screen
  - Safe areas
  - Keyboard resize/overlay
  - Drawer/modal positioning
  - Back navigation
  - App resume
  - Theme persistence

### Device/OS documentation

- Record device/OS versions, steps and results

---

## 2. Progress log

### 2026-12-20 — Capacitor status bar follows the theme

`src/services/capacitor.ts`:
- `setStatusBarStyle(dark)` now also sets the background colour (Day `#FDFBF7`, Night `#002B36`) matching the CSS semantic tokens.
- `initializeCapacitor()` no longer hard-codes `Style.Light`/`#FDFBF7`; it resolves the effective theme via `effectiveAppearancePreference` + `resolveTheme` (System fallback, honouring any admin-restricted allowed list) and applies the matching status-bar style.

**PWA manifest / `index.html`:** `theme_color: #D97706` and `background_color: #FDFBF7` already match the Day palette; they are static build-time values and intentionally left as the Day defaults (a PWA manifest cannot follow the runtime theme). Native device verification of the status bar / splash / keyboard remains pending device availability.

---
*This document is a draft and will be updated after Phase 1 review.*