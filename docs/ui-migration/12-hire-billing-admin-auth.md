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

### 2026-12-21 — Batch C: two silent-defect classes found by audit (not by the sweeps)

A survey of the 460 primitives still in `App.css` established that **most are self-consistent status tints, not defects** — the `nightSurfaceGuard` passing already proves no light-background + theme-text pair survives outside the documented exceptions. The remaining real problems were two classes the existing guards did not cover:

**1. Declarations terminated with `.` instead of `;`** — four, all in the `.friends-page` block, all silently dropped by the browser:

| Line | Declaration | Effect while broken |
|---|---|---|
| 21353 | `pointer-events: none.` | search-clear stayed clickable over the input |
| 21383 | `transition: all var(--transition).` | no hover animation |
| 21388 | `color: var(--text-primary).` | hover colour change lost |
| 21398 | `border-top: 1px solid var(--border).` | pagination divider missing |

Same class as the `outline: none.` found and fixed in Batch B — which is why it is now guarded rather than fixed in isolation.

**2. Light text on a light fill.** `--white` on `--amber-500` (#F59E0B) measures **2.15:1**, below even the 3:1 non-text bar, and identically bad in *both* themes. Five sites hardcoded that pairing:

- `.filter-btn.active`
- **`.auth-submit`** — the primary login/signup CTA
- `.analysis-form-progress .active b`
- `.analysis-player-option.selected .analysis-check`
- `.home-social__requests-badge` — an 11px unread-count badge, **found by the new guard, not by the manual audit**

All five now use `--accent-strong` + `--accent-contrast`: **5.02:1** in Day (clears the 4.5:1 text bar) and it flips to dark text on bright amber in Night (**11.92:1**). The codebase already had these tokens — `.btn-primary` uses `--accent`/`--accent-contrast` — these sites simply bypassed them.

**A follow-on regression avoided:** `.auth-submit:hover` was `--amber-600`, which after the fill change would have *lightened* the button in Day and dropped Night's dark text onto a darker fill (5.40:1). It is now `--accent`, which holds ≥3:1 in both themes (Day 3.19:1, Night 10.30:1).

### Guards extended to 5 (`cssStructureGuard.test.ts`)

Two added, **each proven to fail when its defect is re-injected**:

- every declaration is terminated with `;` — flags a `.` closing a `var()`/keyword, line-anchored so multi-line gradients and shadows are unaffected;
- no light text on a light amber fill (`--amber-[345]00`/`--white` background + `--white`/light text colour), with the fixed-white share-card scopes excluded.

This batch is the argument for the guard-first approach: the contrast check caught a **fifth** real defect that the manual audit had missed.

### Verification (Batch C)

- Build ✓ 399ms · eslint 90 (baseline) · all stylesheets brace-balanced
- Full vitest: **69 failed (identical pre-existing baseline) / 1448 passed** (+2 new guards)
- `src/styles/` + assessments: **81 passed**
- No `var(--…)` stray periods and no white-on-amber-500 pairings remain anywhere under `src/`

### 2026-12-21 — Batch D: billing/auth verification + the test-access gate on tokens

**Audit result: the remaining billing/auth surfaces are already clean.** All 70 `.billing*` / `.invoice*` / `.subscription*` / `.plan*` / `.auth*` selectors were re-checked against the five defect classes the guards cover, and every one passes:

- the 4 remaining `--amber-100` references are three `--hero-gradient` stops and `.profile-role-badge`, which has a `html[data-theme='night']` override;
- the hardcoded hex in `.provenance-badge--official`, `.owner-preview-notice` and `.social-actions--blocked` are all **self-consistent light chips** (`#dcfce7`/`#166534`, `#fef3c7`/`#92400e`, `#fef2f2`/`#991b1b`) — the same reasoning that exempts the `--red-50` badges in Phase 13. Their fills stay light in Night, so the dark text still reads;
- `hire-analysis.css` is down to a **single** primitive reference (`.step.completed .step-label`, a teal on a teal chip).

Browser verification: `/login`, `/signup` and `/forgot-password` now render in **both** themes under Playwright (see `15-regression.md`). The authenticated screens — `Billing.tsx`, `settings/Invoices.tsx`, `settings/Subscriptions.tsx` — still need real credentials, so they remain a manual check. That is recorded rather than glossed over.

**`TestAccess.css` migrated — the open decision is resolved.** `App.tsx` wraps `TestAccessGate` in `ThemeProvider`, so the gate always had access to the semantic layer; it simply was not using it. The file carried its own palette (`var(--bg, #10151c)`, `var(--panel, #6a7e9b)`, `#3b82f6`, `#2f6fe0`, `#f87171`, and five `rgba(255,255,255,…)` values), which pinned it permanently dark.

It is now **0 hardcoded hex, 0 fallbacks, 0 raw `rgba`, 19 semantic tokens**. Notable changes:

- `.test-access-btn` uses `--accent-strong` + `--accent-contrast`, the same pairing as `.btn-primary` — the previous `#3b82f6` blue was off-system entirely;
- the input focus ring follows the app convention (`--focus-ring` border, `--accent-soft` halo) instead of a hardcoded `rgba(90,156,255,0.6)` outline;
- `.test-access-error` is `--danger`, so it lightens correctly in Night instead of staying `#f87171`.

A first pass reintroduced `var(--shadow-lg, 0 10px 40px rgba(...))` — a fallback, which this migration spent effort *removing* elsewhere. `--shadow-lg` already exists in the token layer, so the fallback was dropped.

This also removes the last "own palette" entry from the known-exceptions list in `TOKEN_REFERENCE.md` §6.

### Verification (Batch D)

- Build ✓ 375ms · eslint 90 (baseline) · all stylesheets brace-balanced
- Full vitest: **69 failed (identical proven-pre-existing baseline) / 1458 passed**
- Playwright smoke: **10/10 passing**