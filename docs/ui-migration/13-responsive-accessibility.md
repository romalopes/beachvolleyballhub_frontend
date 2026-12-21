# Phase 13 — Responsive and Accessibility Verification

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `02-design-specification.md`, `04-theme-resolver.md`

## 1. Goals and Scope

**Test actual project breakpoints** around small/large mobile, tablet portrait/landscape, standard and wide desktop.

**Check**:
- No unintended overflow
- Usable table/grid strategy
- Unclipped dialogs/menus
- Navigation that does not obscure content
- Readable forms
- Media aspect ratio
- Map controls
- Sticky elements not covering focus
- Keyboard not obscuring mobile actions
- Safe areas

**Accessibility checks**:
- Semantic headings/landmarks
- Accessible names, labels/error associations
- Visible focus
- Keyboard-operable navigation/dialogs/tabs
- Focus management
- Contrast in both themes
- Status not conveyed by colour alone
- Reduced motion
- Zoom/reflow
- Meaningful image alternatives

## 2. Fix migration-introduced issues and report pre-existing issues separately with reproduction steps.

---

## 3. Progress log

### 2026-12-21 — Contrast in both themes (first slice)

A report that the home-page weather warning was "too dark red" in dark mode led to a measured audit of the **dark alert-text class**. The finding generalises well beyond that one string:

**No fixed red/orange primitive can serve both themes.** Measured on `--bg-secondary` (white in Day, `ocean-900 #16294A` in Night):

| Token | Day | Night |
|---|---|---|
| `orange-900` | 9.37:1 ✓ | **1.55:1** ✗ |
| `red-800` | 8.31:1 ✓ | **1.74:1** ✗ |
| `red-700` | 6.47:1 ✓ | **2.24:1** ✗ |
| `red-600` | 4.83:1 ✓ | **3.00:1** ✗ |
| `orange-600` | — | **4.07:1** ✗ |

Everything dark enough for Day collapses in Night; everything light enough for Night collapses in Day. The alert text therefore has to be **per-theme**, which is what the semantic layer is for.

**Fixed (6 sites, all verified broken before the change):**

| Site | Was | Now | Night result |
|---|---|---|---|
| `.weather-warning` *(the report)* | `--orange-900` | **`--warning`** (new token) | 1.55 → **8.59:1** |
| `.health-email-error` | `--red-700` | `--danger` | 2.24 → **5.24:1** |
| `.analysis-search-error` | `--red-700` | `--danger` | 2.24 → **5.24:1** |
| `.analysis-delete-button:hover` | `--red-700` | `--danger` | 2.24 → **5.24:1** |
| `.home-social__search-error` | `--red-600` | `--danger` | 3.00 → **5.24:1** |
| `.account-location-search-error` | `--red-700` | `--danger` | 2.24 → **5.24:1** |

Plus `.drill-builder-add-btn:hover` (`orange-600` → **`orange-300`** via a Night override, 3.20 → 6.75:1) — handled as an override rather than a token swap so the button keeps its orange identity in Day.

**New token:** `--warning` / `--warning-border`. Day keeps `--orange-900` (so the reported Day appearance is unchanged), Night lightens to `--orange-300`. The border moves from the raw `--amber-500` to `--warning-border` so the pair can be retuned together.

**Deliberately left alone:** six sites (`analysis-library-error h2`, `status-rejected`, `occurrence-status-cancelled`, `health-fail`, `admin-btn-danger`, `tournament-badge-…-archived`) also use `--red-700/800`, but they declare their **own light fill** (`--red-50`/`--red-100`). Those fills are fixed primitives that stay light in Night, so the dark text is still readable there — `red-800` on `red-50` measures **7.60:1**. Switching them to `--danger` would have *broken* them, since `--danger` goes light in Night onto a still-light fill.

### Guard

`cssStructureGuard.test.ts` now carries a sixth check: dark alert primitives (`--red/-orange-600…950`) may not be used as text colour **unless** the rule (or an ancestor sharing its class) declares a light fill, or a `html[data-theme="night"]` override re-pins the class. **Proven to fire** by re-injecting the original `.weather-warning` regression.

The check initially produced two false positives, both fixed before the guard was trusted: it only inspected the immediate rule body (so it flagged `.analysis-library-error h2`, whose *parent* supplies the light fill), and it ignored Night overrides entirely (so the add-drill button stayed flagged after being fixed).

### Verification

- Build ✓ 375ms · eslint 90 (baseline) · all stylesheets brace-balanced
- Full vitest: **69 failed (identical pre-existing baseline) / 1449 passed** (+1 guard)
- `src/styles/`: **40 passed**

### Still pending for this phase

Breakpoints and overflow, keyboard/focus management, reduced motion, zoom/reflow, image alternatives — and the open question of whether to add an e2e/screenshot harness (none exists in `package.json`).

### 2026-12-21 — Correction: the dead `--charcoal-rgb` focus halo

A Phase 12 log entry claimed `--charcoal-rgb` had been removed. **It had not** — it was still live at `src/App.css:12491`:

```css
.form-group input:focus,
.form-group select:focus {
  box-shadow: 0 0 0 2px rgba(var(--charcoal-rgb), 0.2);
}
```

`--charcoal-rgb` is defined nowhere, so `rgba(, 0.2)` is invalid and the browser dropped the **entire declaration**. Those inputs therefore had **no visible focus halo at all** — a WCAG 2.4.7 (Focus Visible) failure, not a cosmetic nit.

Worse, the existing "never references an undefined custom property" guard had **parked it on a whitelist** (`expect(undefinedRefs).toEqual(["--charcoal-rgb"])`) rather than failing. A guard that blesses the exact defect it was written to catch provides no protection.

**Fixed:** the pair now follows the app's focus convention — `--focus-ring` on the border, `--accent-soft` as the halo. The whitelist is gone (`expect(undefinedRefs).toEqual([])`), and the scan now strips comments first, so a `var(--x)` written inside an explanatory comment is no longer counted as a live reference (it was producing a false positive on the very comment documenting the fix).

**Verified:** `appShellTokens` 21/21 with an empty whitelist, and the check still fails when a genuinely undefined token is re-injected.

### Guard inventory (verified counts)

| File | Tests |
|---|---|
| `appShellTokens.test.ts` | 21 |
| `cssStructureGuard.test.ts` | 6 |
| `designTokens.test.ts` | 12 |
| `nightSurfaceGuard.test.ts` | 1 |
| **`src/styles/` total** | **40** |