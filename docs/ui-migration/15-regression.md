# Phase 15 — Regression and Visual Comparison

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `02-design-specification.md`, `03-css-tokens.md`

## 1. Goals and Scope

**Run production build**, TypeScript, lint, unit/component, relevant integration/e2e and relevant API tests if API code changed.

**Compare screenshots** for:
- Home, navigation, complex form, organisation directory, public profile, assessment grid, calendar, weather/map, Hire Analysis and admin
- Day/Night at desktop/mobile sizes

## 2. Manual Smoke Tests

1. Login/logout
2. Navigate major route families
3. Open/close mobile navigation
4. Change appearance preference
5. Change OS theme in System mode
6. Change location in Automatic mode
7. Refresh offline
8. Submit valid and invalid forms
9. Open map and verify privacy
10. Enter assessment scores
11. View public profile logged out
12. Verify role-restricted actions

## 3. Progress log

### 2026-12-21 — Playwright harness introduced

This phase was blocked: the plan calls for 12 smoke journeys plus Day/Night screenshots, and no e2e or screenshot tooling existed in `package.json`. Playwright has now been added (`@playwright/test`, chromium).

```sh
npm run test:e2e            # full suite
npm run test:e2e -- smoke.spec.ts
E2E_TEST_ACCESS_PASSWORD=… npm run test:e2e   # gate-enabled runs
```

**Prerequisites:** Vite on `:5174` and the Rails API on `:3001` must both be running. The config reuses an existing dev server rather than spawning a second one.

`e2e/` is excluded from vitest (`vite.config.ts`), which would otherwise try to run the `*.spec.ts` files under jsdom.

#### What is covered — `e2e/smoke.spec.ts` (10 tests, all passing)

| Area | Coverage |
|---|---|
| App shell | boots; applies the requested theme; appearance control present |
| Auth screens | `/login`, `/signup`, `/forgot-password` render in **both** themes |
| Test-access gate | password form appears when the gate is on and no token is held; **Exit Test Mode stays hidden without a gate session** |

One deliberate asymmetry worth recording: **Day leaves `data-theme` unset**, because Day *is* the `:root` default and only Night sets the attribute. The unit suite already pins this ("removes data-theme when resolved theme is day"). The first draft of this spec asserted `data-theme === "day"` and failed — the test was wrong, not the app.

#### What is covered — `e2e/responsive.spec.ts` (Phase 13's measurement half)

Six widths × four routes for horizontal overflow, plus reduced-motion and keyboard-focus checks. See `13-responsive-accessibility.md`.

#### Open harness issues — 29 of 36 passing

Recorded rather than hidden:

1. **`/login` overflow tests time out** at four widths (~45s each). The page appears to trigger a navigation that tears down the evaluation context mid-assertion; the same symptom hit the focus test, which was fixed by awaiting a stable field. The login flow needs the same treatment.
2. **Reduced-motion test** selects `.page`, which is not present on every route it lands on.
3. **Transient token failure** — one run had `buyTestAccessToken` return `null` mid-suite even though the endpoint was healthy when checked immediately afterwards (gate on, 401 without a token, password issues a 7-day token). The helper buys a token per test; it should buy once per worker.

None indicate a product regression. The unit suite is the regression gate (**69 failed — proven pre-existing — / 1458 passed**); this harness adds browser-level signal on top.

#### Not covered

Authenticated journeys — assessments, admin, billing — need real credentials that must not live in the repository, so they remain manual steps. Recording that explicitly is preferable to writing tests that silently skip.

---
*This document is a draft and will be updated after Phase 1 review.*