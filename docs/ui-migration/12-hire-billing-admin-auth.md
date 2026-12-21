# Phase 12 — Hire Analysis, Billing, Administration and Authentication

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `01-route-inventory.md`, `02-design-specification.md`, `03-css-tokens.md`

## 1. Objectives and Scope

**Scope**: Complete the migration across operational and account workflows.

**Preserve**:
- Hire Analysis request and assignment workflows
- Pricing and invoice semantics (no unsupported payment gateway)
- Subscription and invoice semantics
- Administrative tables and controls
- Resource management
- Settings, contact, logs and diagnostics
- Login, signup, verification, password reset and validation accessible

**Do NOT**:
- Redesign diagnostics as marketing cards
- Expose sensitive information through visual summaries

## 2. AI implementation prompt

> Migrate Hire Analysis, billing, subscriptions, administration, settings, authentication and operational screens. Preserve every workflow, permission, status transition, validation rule and sensitive-data boundary. Keep diagnostic and administrative interfaces information-dense and functional. Test unauthorised access, error states and form submissions in both themes.

---

## 3. Progress log

### 2026-12-21 — Batch A: Hire Analysis + admin/auth surfaces on semantic tokens

`src/hire-analysis.css` had **zero** Night-specific rules while still using light primitives, so every state built on them was unreadable in Night. All 13 primitive references are now semantic:

| Surface | Was | Now |
|---|---|---|
| Active step number | `--amber-500` fill / `--white` text | `--accent-soft` / `--accent-strong` |
| Completed step number | `--teal-500` fill / `--white` text | `--bg-tertiary` / `--border` / `--text-primary` |
| Step focus ring | `--amber-500` outline | `--focus-ring` |
| Form + video-input focus | `--amber-100` halo | `--accent-soft` halo, `--focus-ring` border |
| Error banner / invite errors | `--amber-100` border, `--red-700` text | `--border`, `--accent` |
| `.btn-remove` hover, progress bar, success icon, current step, done connector | `--amber-100` / `--teal-500` | `--accent-soft` / `--surface-hover` |

The `--charcoal-rgb` dropped declaration is gone from the token layer.

### 2026-12-21 — Batch B: App.css amber-100 sweep (and three self-inflicted regressions caught)

48 `--amber-100` references removed from `src/App.css` across admin, auth, assessment, organisation, tournament and people surfaces — light borders on `--accent-soft` fills became `--border`, focus halos became `--accent-soft`, and the two `--amber-100` hover fills became `--surface-hover`.

**Reviewing that sweep against the committed tree found three regressions it introduced, now fixed:**

1. **Unterminated CSS rule.** An edit dropped the `}` closing `.tournaments-filters .organisation-multi-select-input-wrap input:focus`, so `.tournaments-filters .tournament-filter-mine` and every following selector were absorbed into that declaration block. **The bundler silently recovered and never failed**, which is exactly why this needed a guard.
2. **Opaque focus halos.** `--focus-ring` resolves to a *fully opaque* `--amber-500`/`--amber-400`; used as a 3px spread `box-shadow` it reads as a harsh solid block rather than a halo. 12 sites (10 in `App.css`, 2 in `hire-analysis.css`) were switched to `--accent-soft`, the codebase's documented halo token — the `--focus-ring` **border** still carries the contrast.
3. **Dead hovers.** Three `:hover` rules ended up with a background identical to their resting background, deleting the affordance. `.admin-btn-remove:hover` and the assessment variant now use `--surface-hover`; `.weather-share-report__maps-link:hover` (a fixed-white export card) uses `--slate-200`.

### 2026-12-21 — New guard: `src/styles/cssStructureGuard.test.ts`

Three structural checks the bundler does **not** enforce, each proven to fail when its defect is re-injected:

- every stylesheet under `src/` is brace-balanced (no stray closers);
- `--focus-ring` is never used as a `box-shadow` halo (border/outline use is correct and unaffected);
- no `:hover` rule whose declarations are all byte-identical to its resting rule.

Writing the third check surfaced two bugs in the check itself, both fixed before it was trusted: the resting-selector map was **overwritten** by media-query redeclarations of the same selector (erasing the base `background`), and `Object.entries`/`Object.keys` were used on a `Map`, which silently yields `[]` and made every comparison vacuously pass.

### Verification

- Build ✓ 405ms · eslint **90 problems** (down from the 92 baseline — the `outline: none.` typo in `.friends-page .search-box input:focus` is fixed)
- Full vitest: **69 failed (identical pre-existing baseline) / 1446 passed** (+3 new guards)
- `src/styles/` + assessments: **79 passed**
- All four stylesheets confirmed brace-balanced
- Remaining `--amber-100` in `App.css` (5): three are `--hero-gradient` stops (design tokens for the library hero, not interactive surfaces) and one is `.profile-role-badge`, which already has an `html[data-theme='night']` override