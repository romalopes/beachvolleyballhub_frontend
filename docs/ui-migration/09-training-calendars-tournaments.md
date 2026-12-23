# Phase 9 — Training, Calendars and Tournaments

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `01-route-inventory.md`, `02-design-specification.md`, `03-css-tokens.md`

## 1. Objectives and Scope

**Scope**: Migrate training, scheduling, calendars, tournaments and divisions preserving all existing semantics.

**Preserve**:
- Recurrence and occurrence semantics
- Time zones and date handling
- Participant and organiser permissions
- Filters, sorting and pagination
- Responsive calendar and dense schedule views
- Existing validation and submission behaviour

**Do NOT**:
- Simplify away existing workflow steps

## 2. AI implementation prompt

> Migrate training, scheduling, calendar, tournament and division workflows to the approved design system. Preserve recurrence rules, occurrence handling, dates, time zones, permissions, participants, filters and validation. Do not simplify away existing workflow steps. Ensure dense schedule views remain usable on mobile and test all relevant states in both themes.

---

## 3. Progress log

### 2026-12-21 — Batch A: calendar selection states (user-reported)

**User report:** on `/tournaments?month=2027-03`, the selected date was unreadable in Night — *"Saturday, March 6 has font white, and background is in yellow"*.

**Cause:** the selected/hover fills used the **fixed light primitive** `--amber-100` (`#FEF3C7`), which does not change with the theme, while the text used `--text-primary` — which resolves to near-white (`--ocean-50`) in Night. The defect spanned **two rules** (the fill on `.selected`, the text on the child), so the per-rule `nightSurfaceGuard` could not see it, and `--amber-*` was not in its light-background list.

**Fixed in `src/index.css` — 9 spots across the calendar/agenda:**

| Selector | Was | Now |
|---|---|---|
| `.compact-day.selected` | `--amber-100` + `--amber-200` ring | `--accent-soft` + `--accent-border` ring |
| `.compact-day:hover` | `--amber-100` | `--accent-soft` |
| `.compact-day.today` | `--amber-100` ring | `--accent-border` ring |
| `.agenda-day-group.selected` | `--amber-100` | `--accent-soft` **+ 3px `--accent` left bar** |
| `.agenda-view-all-btn` (+hover) | `--accent` on `--amber-100` | `--accent-strong` on `--accent-soft` |
| `.agenda-event-row:hover` | `--amber-100` | `--accent-soft` |
| `.home-analysis-view-btn` (+hover) | `--accent` on `--amber-100` | `--accent-strong` on `--accent-soft` |
| `input/textarea/select:focus` | `--amber-100` halo (**global**) | `--accent-soft` halo |

`--accent-soft` resolves to a warm tint in Day and a raised navy in Night, so the inherited `--text-primary` is legible in both. `--accent-strong` replaces `--accent` for accent-on-accent text: the old pairing sat near **2.9:1 in Day** and got worse in Night (amber-400 text on a still-light fill), while `--accent-strong` clears AA in both.

**Two related defects fixed while in the file:**
- `.compact-day.outside-month` used `--slate-300` — a fixed light grey that all but vanished on the warm **Day** surface (~1.6:1). Now `--text-secondary` (AA in both); the `--bg-primary` fill and absent markers still read as de-emphasised.
- The **global** input focus halo had the same light-amber trap, flaring as a bright ring around every focused field in Night.

**Kept:** the small `--amber-600`/`--amber-700` fills (dark, with white text) and the 6px `--amber-600` training marker dot — self-consistent status/identity colours.

**Guards:** `nightSurfaceGuard` now includes `--amber-100/200` in its light-background set (scans every CSS file); a new appShell guard asserts the calendar selectors stay on theme-aware tokens. Calendar component tests 4 files pass. Build ✓ 396ms, eslint 92 baseline, full vitest 69 failed (pre-existing) / **1442 passed**.

### 2026-12-21 — Batch B: hover states too pale (user-reported, follow-up to Batch A)

**User report:** *"when I hover over the tournament, the colors are too light."*

**Cause — a regression introduced by Batch A.** The hover fill was switched to `--accent-soft`, which resolves to `--amber-50` (`#FFFBEB`) in Day — all but invisible on the white `--bg-secondary` card. Worse, `--accent-soft` is *also* the selected-day fill, so hover looked identical to selection (or to nothing happening).

**Fixed:**
- `.agenda-event-row:hover/:focus-visible` and `.compact-day:hover` → **`--surface-hover`** (the interactive-row token): a warmer/greyer surface change in Day (`--sand-100`) and a raised navy in Night (`--ocean-800`). Selection keeps `--accent-soft` + its accent border, so hover and selection are now clearly distinct. The amber border, shadow and 2px slide carry the affordance.
- `.agenda-event-row:focus-visible` outline `--amber-500` → `--focus-ring` (same fixed-primitive class).
- **Tournament marker icon** `.agenda-event-type-icon .tournament-icon` used `--teal-600` (`#0F766E`) with no Night override — ~**2.6:1** on the navy card, below the 3:1 bar for non-text content, so the `▲` all but vanished. Added a Night-scoped `--teal-300` override (~10:1), preserving the tournament/training colour distinction.

**Guard updated:** the calendar guard now splits the two cases — selected/today/button selectors must carry an accent token, while hover selectors must use `--surface-hover` and may use neither `--accent-soft` nor any `--amber-` primitive.

**Verification:** appShellTokens 20 + nightSurfaceGuard 1 pass. Build ✓ 371ms, eslint 92 baseline, full vitest 69 failed (pre-existing) / 1442 passed.

### 2026-12-21 — Batch C: calendar "Today" button rendered UA black (user-reported)

**User report:** *"still in /tournaments, 'today' is black for the dark appearance. It is conflicting with the dark blue background. It should be white."*

**Cause — not a token bug at all.** The global `button` reset in `index.css` set `background: none` but **never set `color`**. Firefox and Safari therefore apply the UA `ButtonText` colour (black) to buttons instead of inheriting, so `.admin-btn` — which also declares no colour — rendered **black text on the dark blue Night surface**. Chrome inherits, which is why this only showed in some browsers.

**Fixed:**
- Global `button { … }` reset now declares `color: inherit`, so every button without an explicit colour follows the ambient text token (`body { color: var(--text-primary) }`) consistently across browsers.
- `.admin-btn` declares `color: var(--text-primary)` explicitly rather than relying on inheritance — the calendar "Today" button and the previous/next chevrons use it bare.
- Kept surgical: no background was added to `.admin-btn`, since it is used in many contexts and the report was only about text colour.

**Variants unaffected:** `.admin-btn-add/-remove/-approve/-danger/-success` all declare their own colour and sit after the base rule, so they still win.

**Guard added:** the global `button` reset must carry `color: inherit`, the `.admin-btn` base must carry an explicit `color: var(--text-primary)` (anchored to the exact rule — `.admin-btn` is also a substring of scoped rules like `.home-location-search-controls .admin-btn`), and every variant must keep its own semantic colour.

**Verification:** appShellTokens **21** pass. Build ✓ 378ms, eslint 92 baseline, full vitest 69 failed (pre-existing) / **1443 passed**.

---
*This document is a draft and will be updated after Phase 1 review.*