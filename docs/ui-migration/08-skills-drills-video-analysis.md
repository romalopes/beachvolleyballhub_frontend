# Phase 8 — Skills, Drills, Video and Analysis

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `01-route-inventory.md`, `02-design-specification.md`, `03-css-tokens.md`

## 1. Objectives and Scope

**Scope**: Migrate skills, drills, video, and analysis interfaces preserving all existing functionality.

**Preserve**:
- Skill calculations and source rules
- Drill content, media/diagram relationships
- Playback, annotations and editing workflows
- Difficulty and skill levels communicated without colour alone

**Do NOT**:
- Communicate difficulty or skill level by colour alone
- Reduce information density or change domain behaviour

## 2. 2. Scope

**Skills**: Preserve calculation/source rules; make labels, progress and comparisons understandable without colour alone.

**Drills**: Distinguish title, objective, instructions, equipment, difficulty and duration where fields exist; preserve media/diagram relationships; keep list scanning and editing efficient.

**Video/Analysis**: Preserve playback, aspect ratio, visible controls, upload/progress/error states, annotations and analysis tools. Avoid overlays that obscure content. Keep mobile controls touch-friendly.

## 2. AI implementation prompt

> Migrate skills, drills, video and analysis. Preserve skill calculations, drill content, media relationships, playback, annotations and editing workflows. Keep lists efficient. Do not communicate difficulty or skill level by colour alone. Test video controls, upload states, diagrams, responsive media and keyboard operation in both themes.

---

## 3. Progress log

### 2026-12-20 — Batch A: difficulty + video surfaces

**Difficulty (no colour-only):** added semantic difficulty tokens to `src/index.css` for Day and Night (`--difficulty-beginner/intermediate/advanced-bg/text`) and mapped `.difficulty.beginner/intermediate/advanced` in `src/App.css` to them. The label text is always rendered alongside, so difficulty is never conveyed by colour alone.

**Video surfaces migrated** (`src/App.css`): `.video-card:hover` → `--accent`; `.video-thumbnail` skeleton → semantic `--bg-tertiary`/`--border-light`; `.video-fallback`, `.video-placeholder`, `.video-card-thumb`, `.video-card-thumb-empty` → `--surface-hover`/`--text-secondary`; `.video-provider-badge` → `--accent-soft`/`--accent`; `.video-card-tag` → `--surface-hover`; `.card-edit-btn:hover` → `--accent-soft`/`--accent`.

**Status colours preserved:** `.admin-btn-approve`/`.admin-table-status` teal, `.drill-*` participant/player status colours, error/delete red remain semantically distinct.

**Deferred (in progress, not complete):** the rest of the skills/drills/video/analysis area in `src/App.css` still uses day-only primitives (`~393` refs across `.library-hero`, `.drill-*`, `.training-drill-*`, `.analysis-*`). Completion requires careful per-selector migration of `--white`/`--charcoal`/`--slate-*`/`--amber-*` while preserving dark surfaces and status colours — tracked for the next batch.

### 2026-12-20 — Batch B: neutral surface panels migrated to semantic bg tokens

**Approach:** audited every skills/drills/video/analysis selector with a light primitive background and classified each into (a) *neutral surface panels* — paired with `--text-*` that becomes light in Night, therefore unreadable; or (b) *status/identity tints* — a light tint paired with a matching dark hue (e.g. `--teal-50`/`--teal-600`) that stays self-consistent and readable on a dark background, and which the project keeps by convention.

**Migrated (neutral surfaces, Day-preserved, Night-adaptive):**
- `.video-thumb-placeholder`, `.videos-thumbnail` → `--bg-tertiary` (was `--slate-100`).
- `.analysis-packages-key`, `.analysis-packages-include.off`, `.analysis-packages-status-off` → `--bg-tertiary` + `--border-light` (was `--slate-100`/`--slate-200`).
- `.drill-btn:hover:not(:disabled)` → `--surface-hover` (was `--slate-100`; Day value identical).

**Kept as self-consistent status/identity tints (readable in Night):** `.tag-teal`, `.analysis-status-badge.status-published`, `.analysis-readiness.is-ready`, `.analysis-packages-include.on`, `.video-list-selector button.active`, `.video-form-mode button.active`, `.videos-section-count`, `.video-tag-chips` — teal-50 bg + teal-500/600/700 text.

**Already Night-covered by the curated override list (no change):** `.drill-legend`, `.drill-json-preview`, `.drill-builder-add/remove-btn`, `.drill-orientation-btn`, `.drill-definition-panel-tab:hover`, `.drill-builder-chip.selected` (lines ~22190-22197).

**Guards added (2):** the six neutral panels must carry a semantic bg token and not a `--slate-`/`--sand-`/`--white` background; the status/identity tints must keep their teal pairing. Build ✓ 364ms, targeted suites ✓.

**Remaining (Phase 8 still open):** other feature-level primitives across the skills/drills/analysis area that are not neutral-surface panels (status/identity hues, accent buttons, fixed-dark surfaces) — each audited as self-consistent and left intentionally. Full per-selector sweep of any remaining genuinely-broken Day primitives, plus visual comparison, deferred to later batches / Phase 15.

---
*This document is a draft and will be updated after Phase 1 review.*