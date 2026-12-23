# Phase 10 — Identity, Profiles, Organisations and Social

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `01-route-inventory.md`, `02-design-specification.md`, `03-css-tokens.md`

## 1. Objectives and Scope

**Scope**: Migrate account and community experiences without weakening privacy.

**Preserve**:
- Account ownership and profile relationships
- Profile visibility and public-profile behaviour
- Organisation membership requirements
- Official versus self-reported portfolio history
- Location privacy and map visibility
- Media visibility follows existing rules
- UI hiding is not a substitute for API authorisation

**Do NOT**:
- Leak private locations or profile information in map markers, previews, search results or shared links

## 2. Scope

- Account and identity settings
- Player and coach profiles
- Profile merge workflows
- Public profiles and portfolio
- Organisation hierarchy and directory
- Groups and memberships
- Locations and maps
- Discovery, friends, followers, silencing and blocking

## 2. AI implementation prompt

> Migrate identity, profiles, organisations, groups and social features. Preserve account ownership, profile relationships, merge rules, public-profile behaviour, organisation membership requirements, group permissions and social interaction semantics. Keep official and self-reported records distinguishable. Audit every map, preview and public response for location and profile privacy. Test role and ownership boundaries as well as both themes.

---

## 3. Progress log

### 2026-12-20 — Batch A: public-profile editor theming (user-reported)

User report: `/public-profile/edit` colours "not matching well" in Night.

**Cause:** `src/pages/PublicProfileEditPage.css` was **entirely hard-coded light hex** — white tab/panel surfaces (`#fff`), cool-grey borders (`#e2e8f0`), slate text (`#64748b`/`#334155`) and a blue active tab (`#3b82f6`) — a white island on the deep-navy Night background.

**Fixed (semantic tokens, Day near-identical):**
- Tab strip / active tab / panel surfaces → `--bg-secondary`; hairlines → `--border-light`; tab text → `--text-secondary`, hover → `--text-primary`; hover wash → `--surface-hover`.
- Active tab keeps its blue identity: `--blue-500` in Day, lightened to `--blue-300` in Night via a scoped override (blue-500 on navy is too low-contrast); focus ring → `--focus-ring` (design-system standard).
- Guard tests added (`PublicProfileEditPage.styles.test.ts`, 3) — no hard-coded hex may return.

**Also fixed on the same page (user DOM audit):**
- `.btn` / `.btn-primary` had **no base definition anywhere** — "View public profile" / "Save changes" rendered as unstyled browser defaults. Added a shared base in `App.css` using the `.admin-btn` visual language with semantic tokens (Day: white-on-amber-600; Night: navy-on-gold).
- The unclassed "Social media" `<fieldset>` rendered as a raw browser groove; scoped `.auth-field fieldset/legend` styles added.

**Remaining on this page (minor, noted):** `.admin-btn-add` keeps its self-consistent light-teal chip in Night (readable); `.account-location-icon` blue-600 icon passes the 3:1 non-text bar on the navy card.

---

### 2026-12-20 — Batch B: public-profile page header + fallback-syntax sweep (user-reported)

User report: `/profiles/romalopes` header colours "not good — White + gray" in dark mode.

**Cause:** the public-profile styles used **fallback-bearing primitive syntax** — `var(--sand-50, #fafaf9)` — which every prior `var(--sand-50)`-pattern sweep silently skipped (the closing paren isn't adjacent to the token name). The header therefore kept its light sand panel while the global `h1` had already become near-white in Night: white text on a light panel.

**Fixed:**
- **131 redundant fallbacks stripped** across `App.css` / `index.css` / `hire-analysis.css` / `PublicProfileEditPage.css` (scripted; tokens now always exist, so `, fallback` was dead weight and hid the values from every token sweep). Three nested-var fallbacks (`var(--x, var(--y))`) were hand-repaired after the script mangled their closing parens; build confirms.
- Re-ran the role-preserving sweep over the newly exposed primitives: `sand-600/700` text → `--text-secondary`, `sand-900/800` text → `--text-primary` (+ the earlier slate/amber/white patterns re-matched) — 43 further swaps, all Day-identical or hue-equivalent.
- Public profile header now: surface `--bg-primary` (Day sand-50 identical; Night deep navy), hairline `--border-light`, avatar icon + experience line `--text-secondary`, role badge Night-tuned (`--accent-soft` / `--amber-300`).
- **Legacy alias layer** added to `index.css`: `--primary`, `--primary-dark`, `--text`, `--background`, `--surface`, `--surface-active`, `--danger`, `--danger-soft` map onto the semantic tokens (Night gets lighter danger shades). The install prompt, offline page and membership-error styles referenced these never-defined pre-theme names and rendered transparent/unreadable.
- **Three more undefined-token bugs found by the audit and fixed:** `.visibility-selector` hover/selected/focus states (`--option-bg`/`--option-border` defined nowhere — selected option was invisible) → `--surface-hover`/`--border-dark`/`--focus-ring`/`--accent-soft`; `.organisation-tree-node__action-item--destructive` (`--error-600`/`--error-50` dropped) → `--danger`/`--danger-soft`; `.organisations-roster` (`--bg-subtle, #fbfaf7` fallback = another latent white island) → `--bg-tertiary`.
- `.btn-secondary` base added next to `.btn`/`.btn-primary` (the header's "Manage public profile" button had no styles either).

**Guards added (4, all passing):** header must use semantic surfaces (no `var(--sand-`) with avatar/secondary text; banner button must stay charcoal-on-white in both themes; legacy aliases must exist in both theme blocks; **App.css must reference zero undefined custom properties** (only the documented dropped `--charcoal-rgb` declaration remains). Build ✓ 379ms, eslint at the 92-problem baseline, full vitest 69 failed (pre-existing) / **1432 passed**.

---

### 2026-12-20 — Batch C: unified section tab strip (user-reported)

User report: the tab strips on `/profiles/:slug` and `/public-profile/edit` looked like two different components.

**Cause:** two divergent visual languages had evolved — the public page used an amber underline strip while the editor used a "folder tab" look (raised `--bg-secondary` panel connected to the panel below, blue-500 active text with a Night blue-300 override). Same role="tablist" semantics, completely different skins.

**Fixed — one shared visual language ("Unified section tab strip" block in `App.css`):**
- Single rule set covering both `.public-profile-tabs__list`/`.public-profile-tabs button` and `.modal-tabs`/`.modal-tab`: theme-aware `--border-light` hairline, 3px `--accent` underline on the active tab (overlapping the hairline via `margin-bottom: -2px` + `z-index`), `--text-primary` active label (AA contrast in both themes — the accent line, not the label, carries the selection colour), `--surface-hover` wash on hover, inset 2px `--focus-ring` focus (also fixes the public strip's 3px outline being clipped by its `overflow-x: auto` wrapper on mobile).
- `PublicProfileEditPage.css` no longer styles the strip at all — it keeps only `.modal-tab-panel` (semantic surfaces) and the pointer-focus suppression. The editor's blue identity and its Night override are gone (blue stays reserved for links/primary actions); amber accent is the app-wide selection colour.
- `.profile-lightbox button:focus-visible` kept as its own rule (was previously bundled with the public tabs).

**Guards updated/added (3):** editor file must not re-style `.modal-tab` (no second tab language may return); the shared block must cover both components with `--border-light`/`--accent`/`--focus-ring` and no sand/blue/amber primitives; prior guards unchanged. Targeted suites ✓, build ✓ 376ms.

---
*This document is a draft and will be updated after Phase 1 review.*