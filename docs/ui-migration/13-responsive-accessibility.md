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
| `appShellTokens.test.ts` | 22 |
| `cssStructureGuard.test.ts` | 7 |
| `designTokens.test.ts` | 12 |
| `nightSurfaceGuard.test.ts` | 1 |
| **`src/styles/` total** | **42** |

### 2026-12-21 — Remaining criteria: reduced motion, images, focus, breakpoints

**Reduced motion — fixed.** Only two selectors opted out (the impersonation pulse dot and the social skeleton) against **~111** `animation`/`transition` declarations and **13** keyframes, including the `fadeIn` that plays on *every* route change (`.page`, `App.css:41`) and the hover `translateY` lifts. A user asking the OS for less motion received all of it.

Added a global baseline to `src/index.css` after the `body` rule: it collapses `animation-duration`, `transition-duration` and `transition-delay`, caps `animation-iteration-count` at 1, and forces `scroll-behavior: auto`. Colour and background hover feedback still applies — it simply stops being animated. No layout changes, nothing hidden.

`0.01ms` rather than `0s`: some engines drop a zero-duration animation event entirely, and components that listen for `animationend` would never fire.

The guard also pins `animation-iteration-count` separately from duration — a capped duration alone would still let an infinite spinner loop thousands of times per second. **Verified to fail** by disabling the block.

**Image alternatives — already compliant, no change.** All 20 `<img>` tags are correct: decorative ones carry `alt=""` (`PlacesToPlay`, `OrganisationIdentity`, `WeatherShareCard`, the share-dialog logo via `aria-hidden`) and meaningful ones describe their content. The only no-`alt` hits are two `onerror=alert(1)` XSS fixtures in a test, not product UI.

**Focus visibility — already compliant, no change.** Every `outline: none` on a `:focus` rule either supplies a replacement or is the deliberate pointer-suppression pattern paired with a `:focus-visible` rule. The one flagged case, `.modal-tab:focus`, is correct: `App.css:20281` gives `.modal-tab:focus-visible` a 2px `--focus-ring` outline. Keyboard focus is visible; only the mouse-click ring is suppressed.

**Breakpoints and overflow — measured, two pre-existing findings.**

CSS cannot answer "does this overflow", so the Playwright harness (`e2e/responsive.spec.ts`) drives six widths — 375, 430, 768, 1024, 1280, 1920 — across four routes and reports elements escaping the viewport.

Fixed one **real defect** it surfaced: `.appearance-toggle-options` used `grid-template-columns: repeat(4, 1fr)`. A bare `1fr` resolves to `minmax(auto, 1fr)`, so the tracks refused to shrink below their content; in the ~231px sidebar the four options needed 273px and the **fourth was clipped away by `.sidebar { overflow: hidden }`** — present in the accessibility tree but unreachable by pointer. Now `repeat(4, minmax(0, 1fr))`.

Two pre-existing overflows are recorded in `KNOWN_OVERFLOW` rather than silently allowlisted, per this phase's "report pre-existing issues separately" rule:

- **Fixed-dark weather panel** — `.weather-now` wants `minmax(180px, 1fr)` and `.weather-day-strip` `3 × minmax(68px, 1fr)`; both exceed the column they are given at constrained widths and `.weather-box` clips them. Retuning means changing a panel that stays dark in both themes.
- **`.drill-stats` on `/drills`** — 304px of content in a 291px track.

**Also noted:** the `--breakpoint-sm/md/lg/xl` tokens in `index.css` are documentary only. CSS custom properties are not available inside media queries, so they cannot drive breakpoints; the stylesheet uses literal widths (640, 900, 768, 1024…). Not a defect, but the tokens should not be mistaken for a live source of truth.

### 2026-12-21 — Responsive follow-up: two real overflows fixed, harness made fast

**`.main` lacked `min-width: 0`.** As a flex item it defaulted to `min-width: auto`
and refused to shrink below its content, so the page box was **4px wider than a
375px viewport** on `/drills` — a horizontal scrollbar — even though no single
child was wider than the viewport. Diagnostic sequence: no element reported its
own content overflowing, and no element's right edge exceeded the viewport
except the three layout containers at exactly 379. That combination points at a
flex container, and `min-width: 0` fixed it.

**`.drill-stats` did not wrap.** It is a flex row holding up to four items
(player range, ideal count, training stage, difficulty chip). On a narrow card
they needed **304px in a 291px track** and spilled out. Now `flex-wrap: wrap`.

**The harness was measuring nothing on `/login`.** Those four tests "failed"
after 45s each. The cause was not layout: `/login` embeds the Turnstile widget,
whose request never goes idle, so `waitForLoadState("networkidle")` always
burned its full 45s timeout. Replaced with a bounded wait on the layout being
present. `startApp` also had a real flaw — it did `goto(path)` *before* seeding
the test-access token, so the first boot ran unauthenticated, hit the gate and
bounced through `/test-access?expired=1`; it now seeds storage from a neutral
same-origin document first. Result: the responsive spec went from **14 passing
in 4.5 minutes** to **26 passing in 31 seconds**.

**Still open — recorded, not hidden.** The fixed-dark weather "now" panel
overflows its own column by ~19px at every width (`div.weather-now` needs 189px
in a 170px box; `.weather-day-strip` and its day buttons likewise).
It holds a 2-column grid (copy + weather icon) *and* a 3-column metrics grid
inside a `minmax(170px, 0.8fr)` column. **Four attempts were made and measured**
— the column ratio, the icon size, the track minimums, and a narrower ratio —
and none reduced the overflow, because the content genuinely does not fit the
designed column. The last two speculative edits (icon clamp, column ratio) were
reverted rather than left as untested churn. Fixing it means a visual redesign
of that panel, which is not an audit-pass change. It is listed in
`KNOWN_OVERFLOW` with that reasoning, so a *new* offender still fails.

### Verification (this batch)

- Build ✓ 369ms · eslint **86** (baseline was 90) · all stylesheets brace-balanced
- Full vitest: **69 failed (identical proven-pre-existing baseline) / 1461 passed**
- `src/styles/`: **42 passed**
- Playwright: **37/37 passing in ~40s** (smoke + focus + responsive)