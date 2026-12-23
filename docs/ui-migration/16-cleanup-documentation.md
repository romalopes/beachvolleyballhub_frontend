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

### 2026-12-21 — Audit: duplicate tokens, unused tokens, no-op overrides

Three scripted checks over `src/index.css`, all measured rather than eyeballed:

**Duplicate token declarations — none.** 199 Day tokens and 29 Night overrides, no key declared twice in either block.

**No-op Night overrides — 3, intentional.** `--text-muted`, `--difficulty-advanced-text` and `--warning-border` are re-declared in the Night block with the *same* value as Day. These are deliberate — they record that the token was considered for the theme and left alone — and `TOKEN_REFERENCE.md` §4 documents them as such. Not removed.

**Unused tokens — 55 of 199 never referenced.** Split by kind:

| Kind | Count | Verdict |
|---|---|---|
| Palette steps (`--sand-500`, `--lime-*`, `--sky-*`, …) | 35 | **Keep.** A palette is a scale, not dead code — the steps exist so a future component can reach for them |
| Design-spec tokens never applied | 20 | **Recorded, not removed** — see below |

The 20 are: `--ink`, `--radius-full`, `--text-on-primary`, `--border-focus`, `--border-disabled`, `--line-height-base`, `--line-height-heading`, `--max-width-container`, `--max-width-page`, `--gutter-vertical`, `--gutter-horizontal`, `--breakpoint-sm/md/lg/xl`, `--control-height`, `--touch-target-min`, `--z-index-base`, `--z-index-overlay`, `--z-index-modal`.

Each appears **twice** in `src/` — the definition in `index.css` and one assertion in `designTokens.test.ts` — and **zero** times as a `var()` use. Phase 3 added them from the design spec; nothing ever consumed them. Two consequences worth knowing:

- `--breakpoint-*` can never work anyway: CSS custom properties are not available inside media queries. They are documentary.
- `--touch-target-min: 48px` and `--control-height` describe a touch-target rule that is **not actually enforced** — the app uses literal padding values.

They are left in place because Phase 16 says to remove only what is *proven* unused, and these are a deliberate part of the approved token set that later work is expected to adopt. **They are, however, a real gap:** the design spec declares intent the implementation has not applied. Either Phase 5 should start consuming them, or they should be deleted so the token layer stops implying a guarantee it does not make.

### Checklist status after audit

| Phase 16 item | Result |
|---|---|
| Obsolete theme overrides | None found (3 no-ops are intentional and documented) |
| Duplicate tokens | None |
| Unexplained hardcoded palette colours | `TestAccess.css` now has 0; remaining hex are self-consistent light chips (documented in `TOKEN_REFERENCE.md` §6) |
| Unused variants | 20 unused semantic tokens, recorded above |
| Temporary flags | **Audited — clean.** 0 TODO/FIXME/HACK/XXX markers anywhere in `src/`. Three `featureFlags` exist (`mobileLayoutEnabled` 5 uses, `pwaEnabled` 3, `offlineEnabled` 1), all default `true` in every env file and all genuinely branched on — no dead off-path |
| Debug-only production UI | **Audited — one defect fixed.** A `toast` shim in `WeatherShareDialog` only did `console.log`, so a **failed native share gave the user no feedback at all**. Replaced with a visible `role="alert"` message in the dialog's existing error style; the four success `console.log`s removed (those outcomes were already visible via `copiedUrl`). Still open: **14 `alert()` calls** across `HireAnalysisPage`, `Following`, `BlockedAccounts`, `FriendRequests` — blocking browser dialogs used for validation and failure messages. Each needs an inline error surface, so they are recorded rather than bulk-rewritten in an audit pass |
| Duplicate navigation | **Audited — clean.** Navigation is defined once in `navGroups` and consumed by `Sidebar` (plus `MobileBottomNav` for the mobile bar). No second nav source. The other `<nav>` hits are in-page sections (profile tabs, following, friend requests), not duplicate chrome |
| Unnecessary dependencies | **Audited — none found.** A naive scan flagged `@capacitor/android`, `@capacitor/ios`, `@capacitor/keyboard` and `vercel` as unused because nothing in `src/` imports them. All four are legitimate: Capacitor is referenced by `capacitor.config.ts`, `src/services/capacitor.ts` and the native `android/`+`ios/` projects; `vercel` is a CLI invoked by the `vercel` npm script |

---
*This document is a draft and will be updated after Phase 1 review.*