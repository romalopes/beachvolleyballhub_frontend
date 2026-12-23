# Phase 11 — Assessments and Rankings

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `01-route-inventory.md`, `02-design-specification.md`, `03-css-tokens.md`

## 1. Objectives and Scope

**Scope**: Migrate assessment and performance-data interfaces.

**Preserve**:
- Existing assessment and ranking rules
- Skill-level labels: B, BB, BBB, A, AA, AAA and AAAA
- Internal, public and unlisted visibility semantics
- Coach, curator and administrator permissions
- Dense score-grid usability and responsive behaviour

**Do NOT**:
- Use colour as the only indicator of level, score or status

## 2. AI implementation prompt

> Migrate assessment definitions, sessions, rosters, score grids, ranking views and sharing workflows. Preserve all calculation rules, skill labels, permissions and visibility settings. Make dense score entry practical on desktop and mobile. Ensure levels and statuses remain understandable without colour. Add tests for visibility and permission boundaries.

---

## 3. Progress log

### 2026-12-21 — Batch A: score-grid audit + invalid-entry accessibility

**Audit of the 91 `.assessment*` selectors** (plus `.roster-*` / `.score-*`) found only **18 raw-primitive references**, and the high-risk score grid is already structurally sound:

| Requirement (v3 plan §16) | State found |
|---|---|
| Row/column labels | ✓ `aria-label` per cell names the player + discipline |
| Sticky headers | ✓ `.session-score-table th { position: sticky; top: 0 }` |
| Horizontal scrolling | ✓ wrapper `overflow-x: auto` + table `min-width: 640px` (scrolls rather than shrinking text) |
| Selected / invalid / disabled cells | ✓ `.invalid`, `:disabled`, `:focus` states exist |
| Keyboard navigation | ✓ `handleKeyDown` + cell ref grid |
| Skill labels B/BB/BBB/A/AA/AAA/AAAA | ✓ untouched in `src/constants/player.ts` |

**Fixed (real defects found):**
- **Invalid score was colour-only.** The plan and Phase 13 both require status not to be conveyed by colour alone, but an out-of-range cell only changed border/background/text colour. `SpreadsheetScoreGrid.tsx` now sets `aria-invalid` and `aria-describedby` pointing at a `visually-hidden` message stating the allowed range (`Invalid score. Enter a whole number from 1 to 10 on the 1-10 scale.`), and the CSS adds `border-style: dashed` — a shape cue that survives monochrome and colour-blind rendering.
- **Off-system focus halo.** `.score-cell-input:focus` used `box-shadow: 0 0 0 3px var(--amber-100)`, a light primitive that flared on the navy Night surface → `var(--accent-soft)`.
- **Theme-inconsistent border.** `.assessment-definition-actions .admin-btn-add` (the charcoal "Publish" button) had `border-color: var(--text-primary)`, which inverts to a light ring on the dark fill in Night → matches the fill (`--charcoal`).

**Kept as intentional:** the self-consistent status tints (`.assessment-definition-total.balanced` green-50/green-700, `.roster-badge.score` teal, the teal "add" button, `.assessment-definition-order` and `.assessment-inline-score-table thead th`, which are already re-covered by the curated Night-override list).

**Guards added (1) + existing guard corrected (1):** the score grid must keep its sticky header, `min-width` scroll, token focus halo and dashed invalid cue. The pre-existing "never hard-codes `--charcoal` as text colour" guard was over-broad — its `/color:/` pattern also matched `border-color:` — so it is now anchored with `(?<![-\w])` to real text-colour declarations only.

**Tests:** 3 new component tests (aria-invalid, range message, valid stays unflagged) — `SpreadsheetScoreGrid.test.tsx` 17 passed; appShellTokens 19 passed. Build ✓ 376ms, eslint 92 baseline, full vitest 69 failed (pre-existing) / **1441 passed**.

**Remaining (Phase 11):** rankings/consolidation views and the share page have not yet had a dedicated visual pass; responsive behaviour of the grid on small mobile belongs to the Phase 13 sweep.

### 2026-12-22 - Batch B: share page styled, consolidation pass

**The share page had no CSS at all.** An audit of every className in src/pages and src/components against the stylesheets found `AssessmentSessionSharePage.tsx` with 32 unstyled classes (`assessment-share-report__*`) and, worse, the inclusion chips returned Tailwind utility names (`text-green-700 bg-green-100`, `text-amber-700`, `text-red-700`, `text-gray-700`) - the project has no Tailwind, so the chip was literally unstyled.

**Fixed:**
- Added a tokenised `.assessment-share-report` block to `App.css` (loading/error/success, header, sticky top bar, action buttons with a primary variant, session header, participant cards grid, inclusion chips, disciplines list, disclaimer, 640px media query). All colours are semantic (`--bg-primary`, `--bg-secondary`, `--bg-card`, `--border`, `--accent`, `--accent-contrast`, `--text-*`, `--danger-soft`) so it follows Day and Night; focus-visible rings use `--focus-ring`.
- Replaced the Tailwind-string `getInclusionColor` with a semantic `getInclusionClass` returning `assessment-share-report__inclusion--{included,incomplete,excluded,default}`.
- Styled the previously-missing `.incomplete-disciplines-badge` (used in SessionRankingTable and RankingConsolidationDetail).
- `VisibilityBadge` / `VisibilityIcon` (`components/assessments/VisibilityBadge.tsx`) were written entirely in Tailwind utility classes (`text-green-700`, `bg-green-100`, `rounded-full`, `w-4 h-4`) on two live pages, so every visibility chip was unstyled. Rewritten to semantic `.visibility-badge--{public,unlisted,internal,private}` chips + `--sm/--lg` sizes, with a tokenised block in App.css, a guard in appShellTokens and a new `VisibilityBadge.test.tsx`.

**Tests:** new `assessment-share-report` guard in `appShellTokens.test.ts` (block uses tokens; every inclusion variant has a colour; the source has no Tailwind utility strings) and a badge guard; new `AssessmentSessionSharePage.test.tsx` (2 tests - success render with inclusion classes and error state).

**Consolidation pass:** `RankingConsolidations` / `RankingConsolidationDetail` classes are otherwise tokenised (`.consolidation-status.published` teal-50/teal-600 self-consistent light chip; `.consolidation-withdrawn-banner` on semantic `--bg-secondary`); no raw-primitive defect found.

**Verification:** build OK, eslint 83 (68 errors) unchanged, full vitest **175 files / 1543 tests passed**, styles 45 passed, CSS brace-balanced.

**Fixed (2026-12-22 — Batch C): LocationDetail now shows independent groups**

- LocationDetail page now fetches and displays independent groups (groups without an organisation that have this location as their default location).
- Added a new "Independent Groups" section below the Organisations section with the same visual style.
- Each group shows its name, visibility (Open/Private based on `requires_approval`), and a note listing which groups use this location as their default venue.
- Added `Group` type import and `groups`/`groupsLoading` state with async loading.
- Added guard tests in `appShellTokens.test.ts` for the new `.visibility-badge` variants.
- Uses semantic token classes: `.visibility-badge--{public,unlisted,internal,private}` with `--sm/--lg` size modifiers.

**Verification:** build OK, eslint unchanged, full vitest **175 files / 1543 tests passed**.

**Remaining (Phase 11):** responsive sweep of the score grid on small mobile (Phase 13).

---
*This document is a draft and will be updated after Phase 1 review.*