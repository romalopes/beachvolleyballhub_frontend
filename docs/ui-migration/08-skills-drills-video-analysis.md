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

---
*This document is a draft and will be updated after Phase 1 review.*