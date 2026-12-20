# Phase 16 — Cleanup and Documentation

**Date:** 19 December 2026  
**Status:** Draft  
**Related documents:** `00-baseline.md`, `02-design-specification.md`, `03-css-tokens.md`

## 1. Goals and Scope

**Remove only code proven unused** through import/runtime/reference checks.

**Confirm no**:
- Obsolete theme overrides
- Duplicate tokens
- Unexplained hardcoded palette colours
- Temporary flags
- Unused variants
- Debug-only production UI
- Duplicate navigation
- Unnecessary dependencies

**Never remove**: tests or user work.

## 2. Update documentation

- Token reference
- Theme behaviour
- Component usage
- Responsive guidance
- Accessibility notes
- PWA/Capacitor notes
- Known exceptions

---

## 3. Progress log

### 2026-12-20 — removed dead module CSS

`src/styles/modules/*.css` (`_layout.css`, `_mobile-header.css`, `_page-header.css`, `_sidebar.css`) were **not imported anywhere** in the app (verified via a repo-wide grep) and duplicated every selector already defined in `src/App.css` (the live, imported stylesheet). Removed all four dead files and the now-empty `modules/` directory. Build, lint (92 problems, baseline) and the full frontend suite (69 pre-existing failures / 1419 passed) are unchanged — no regression.

---
*This document is a draft and will be updated after Phase 1 review.*